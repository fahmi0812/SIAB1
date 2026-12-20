package id.siab1.kiosk.ui

import android.annotation.SuppressLint
import android.app.ActivityManager
import android.app.AlertDialog
import android.content.Intent
import android.content.res.Configuration
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.os.Build
import android.os.Bundle
import android.os.CountDownTimer
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebStorage
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.ImageView
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import id.siab1.kiosk.AppConfig
import id.siab1.kiosk.R
import id.siab1.kiosk.databinding.ActivityExamBinding
import id.siab1.kiosk.kiosk.DevicePrepGuide
import id.siab1.kiosk.kiosk.KioskController
import id.siab1.kiosk.kiosk.LockState
import id.siab1.kiosk.kiosk.MultiWindowDetector
import id.siab1.kiosk.net.ApiClient
import id.siab1.kiosk.util.Prefs
import id.siab1.kiosk.util.SignatureUtil
import id.siab1.kiosk.web.Siab1Bridge
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException

class ExamActivity : AppCompatActivity() {
    private companion object {
        const val EXAM_SUBMITTED_EXIT_DELAY_MS = 30_000L
        const val COUNTDOWN_TICK_MS = 1_000L
        const val MAX_ANSWER_JOURNAL_ENTRIES = 200
        const val BLANK_PAGE_URL = "about:blank"
        const val SPLIT_SCREEN_GRACE_MS = 10_000L
        const val SPLIT_SCREEN_POLL_MS = 1_500L
        const val FOCUS_LOST_DELAY_MS = 800L
        const val VIOLATION_THROTTLE_MS = 3_000L
    }

    private lateinit var binding: ActivityExamBinding
    private lateinit var kiosk: KioskController
    private val io = Executors.newSingleThreadExecutor()
    private val guardHandler = Handler(Looper.getMainLooper())
    private var kioskWarningAcknowledged = false
    private var kioskWarningDialog: AlertDialog? = null
    private var examSubmittedDialog: AlertDialog? = null
    private var multiWindowDialog: AlertDialog? = null
    private var imagePreviewDialog: AlertDialog? = null
    private var exitDialog: AlertDialog? = null
    private var examExitTimer: CountDownTimer? = null
    private var lockActivationInProgress = false
    private var splitScreenActive = false
    private var splitScreenStrikeCount = 0
    private var splitScreenAutoSubmitTriggered = false
    private var lastSplitScreenReportAtMs = 0L
    private var focusLostActive = false
    private var lastOverlayReportAtMs = 0L
    @Volatile
    private var examClosed = false

    private val splitScreenAutoSubmitRunnable = Runnable {
        if (!examClosed && !isFinishing && !isDestroyed && kiosk.examActive) {
            val result = MultiWindowDetector.inspect(this)
            if (isInMultiWindowMode || (result.compromised && result.allowAutoSubmit)) {
                triggerSplitScreenAutoSubmit()
            }
        }
    }

    private val focusLostRunnable = Runnable {
        if (
            examClosed ||
            isFinishing ||
            isDestroyed ||
            hasWindowFocus() ||
            !kiosk.examActive ||
            lockActivationInProgress ||
            isInternalDialogShowing()
        ) {
            return@Runnable
        }
        focusLostActive = true
        applySecurityShield(
            visible = true,
            title = getString(R.string.security_shield_focus_title),
            message = getString(R.string.security_shield_focus_message),
        )
        try {
            val manager = getSystemService(ACTIVITY_SERVICE) as ActivityManager
            manager.moveTaskToFront(taskId, 0)
        } catch (_: Exception) {
        }
        reportViolationThrottled(
            type = "overlay_app",
            count = 1,
            details = "window_focus_lost",
        )
    }

    private val periodicGuardRunnable = object : Runnable {
        override fun run() {
            if (examClosed || isFinishing || isDestroyed) return
            if (kiosk.examActive) {
                syncMultiWindowGuard()
            }
            guardHandler.postDelayed(this, SPLIT_SCREEN_POLL_MS)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityExamBinding.inflate(layoutInflater)
        setContentView(binding.root)
        kiosk = KioskController(this)
        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    if (!kiosk.examActive) {
                        finish()
                    }
                }
            },
        )
        setupWebView()
        syncMultiWindowGuard()
        binding.root.post { syncMultiWindowGuard() }
        schedulePeriodicGuard()
        loadDashboard()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun setupWebView() {
        val webView = binding.examWebView
        val settings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.allowFileAccess = false
        settings.allowContentAccess = false
        settings.mediaPlaybackRequiresUserGesture = false
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        settings.cacheMode = WebSettings.LOAD_DEFAULT
        settings.userAgentString = ApiClient.USER_AGENT
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            settings.safeBrowsingEnabled = true
        }
        webView.addJavascriptInterface(
            Siab1Bridge { name, args -> runOnUiThread { dispatchHandler(name, args) } },
            "SIAB1Bridge",
        )
        val startScript = documentStartScript()
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            WebViewCompat.addDocumentStartJavaScript(
                webView,
                startScript,
                setOf(AppConfig.trustedOrigin()),
            )
        }
        webView.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                binding.examProgress.visibility = if (newProgress >= 100) View.GONE else View.VISIBLE
            }
        }
        webView.webViewClient = object : WebViewClient() {
            override fun onPageStarted(view: WebView?, url: String?, favicon: android.graphics.Bitmap?) {
                if (examClosed) {
                    // Let the post-submit purge blank the page. Anything else is
                    // still refused while the countdown is on screen.
                    if (url != BLANK_PAGE_URL) {
                        view?.stopLoading()
                    }
                    return
                }
                val mainUrl = view?.url
                val isMainFrame = url != null && mainUrl != null && urlsMatch(url, mainUrl)
                if (url != null && AppConfig.isTrustedUrl(url)) {
                    if (isMainFrame || mainUrl.isNullOrBlank() || AppConfig.isTrustedUrl(mainUrl)) {
                        view?.evaluateJavascript(startScript, null)
                    }
                    return
                }
                if (isMainFrame || mainUrl.isNullOrBlank() || !AppConfig.isTrustedUrl(mainUrl)) {
                    view?.stopLoading()
                }
            }

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (examClosed) return true
                if (!request.isForMainFrame) return false
                var url = request.url.toString()
                if (AppConfig.forceHttps && url.startsWith("http://")) {
                    url = "https://" + url.removePrefix("http://")
                }
                if (!AppConfig.isTrustedUrl(url)) return true
                if (url != request.url.toString()) {
                    view.loadUrl(url, ApiClient.get().webViewHeaders())
                    return true
                }
                return false
            }
        }
    }

    private fun loadDashboard() {
        binding.examWebView.loadUrl(AppConfig.studentDashboardUrl(), ApiClient.get().webViewHeaders())
    }

    private fun documentStartScript(): String {
        val token = Prefs.token
        val userJson = Prefs.userJson
        val signature = SignatureUtil.sha256Fingerprint(this)
        val tokenJs = if (token.isNullOrBlank()) "null" else JSONObject.quote(token)
        val userJs = if (userJson.isNullOrBlank()) "null" else JSONObject.quote(userJson)
        val buildJs = JSONObject.quote(AppConfig.buildToken)
        val sigJs = if (signature == "ERROR") "null" else JSONObject.quote(signature)
        return """
            window.flutter_inappwebview = { callHandler: function(name) { var args = Array.prototype.slice.call(arguments,1); return window.SIAB1Bridge.post(name, JSON.stringify(args)); } };
            try {
              var token = $tokenJs;
              var userJson = $userJs;
              var buildToken = $buildJs;
              var appSig = $sigJs;
              if (token) { localStorage.setItem('access_token', token); }
              if (userJson) { localStorage.setItem('user', userJson); }
              localStorage.setItem('sxb_build_token', buildToken);
              if (appSig) { localStorage.setItem('sxb_app_signature', appSig); }
            } catch (e) {}
        """.trimIndent()
    }

    private fun dispatchHandler(name: String, args: JSONArray) {
        when (name) {
            "openImagePreview" -> openImagePreview(args)
            "securityHandler" -> { }
            "setSessionId" -> handleSetSessionId(args)
            "answerJournalEvent" -> handleAnswerJournal(args)
            "examStateUpdate" -> handleExamState(args)
            "timerSync" -> handleTimerSync(args)
            "examSubmitted" -> handleExamSubmitted()
            "logViolation" -> handleLogViolation(args)
            "userLogout" -> handleLogout()
            "forceKicked" -> handleForceKicked(args)
            "forceSubmit" -> handleForceSubmit(args)
            "examCancelled" -> handleExamCancelled(args)
        }
    }

    private fun handleSetSessionId(args: JSONArray) {
        if (args.length() == 0) return
        Prefs.sessionId = args.optString(0)
        if (args.length() > 1) {
            Prefs.examId = args.optString(1)
        }
        activateExamLock()
    }

    private fun activateExamLock() {
        lockActivationInProgress = true
        kiosk.startExamLock()
        syncMultiWindowGuard()
        schedulePeriodicGuard()
        binding.root.postDelayed({
            lockActivationInProgress = false
            if (!examClosed && kiosk.currentLockState() == LockState.NONE && !kioskWarningAcknowledged) {
                showKioskWarning()
            }
        }, 1200L)
    }

    private fun showKioskWarning() {
        if (isFinishing || isDestroyed || examClosed || kioskWarningDialog?.isShowing == true) return
        kioskWarningDialog = AlertDialog.Builder(this)
            .setTitle(R.string.kiosk_warning_title)
            .setMessage(R.string.kiosk_warning_body)
            .setCancelable(false)
            .setPositiveButton(R.string.retry) { _, _ -> activateExamLock() }
            .setNeutralButton(R.string.device_prep_open_settings) { _, _ ->
                if (!DevicePrepGuide.openSafeSettings(this)) {
                    Toast.makeText(this, R.string.device_prep_settings_unavailable, Toast.LENGTH_SHORT).show()
                }
            }
            .setNegativeButton(R.string.continue_limited_protection) { _, _ ->
                kioskWarningAcknowledged = true
                Toast.makeText(this, R.string.kiosk_limited_active, Toast.LENGTH_LONG).show()
                val sessionId = Prefs.sessionId
                if (!sessionId.isNullOrBlank()) {
                    submitIo {
                        ApiClient.get().logViolation(sessionId, "security_warning", 1, "pinning_inactive")
                    }
                }
            }
            .create()
        kioskWarningDialog?.show()
    }

    private fun submitIo(block: () -> Unit) {
        if (io.isShutdown) return
        try {
            io.execute(block)
        } catch (_: RejectedExecutionException) {
        }
    }

    private fun handleAnswerJournal(args: JSONArray) {
        if (args.length() == 0 || Prefs.sessionId.isNullOrBlank() || examClosed || io.isShutdown) return
        val payload = args.optJSONObject(0) ?: return
        submitIo {
            if (examClosed) return@submitIo
            val existing = Prefs.answerJournal
            val rawQueue = try {
                if (existing.isNullOrBlank()) JSONArray() else JSONArray(existing)
            } catch (_: Exception) {
                JSONArray()
            }
            rawQueue.put(payload)
            val queue = if (rawQueue.length() > MAX_ANSWER_JOURNAL_ENTRIES) {
                JSONArray().apply {
                    val start = rawQueue.length() - MAX_ANSWER_JOURNAL_ENTRIES
                    for (i in start until rawQueue.length()) {
                        put(rawQueue.get(i))
                    }
                }
            } else {
                rawQueue
            }
            Prefs.answerJournal = queue.toString()
        }
    }

    private fun handleExamState(args: JSONArray) {
        if (args.length() == 0 || examClosed || io.isShutdown) return
        val payload = args.optJSONObject(0) ?: return
        submitIo {
            if (examClosed) return@submitIo
            Prefs.examState = payload.toString()
        }
    }

    private fun handleTimerSync(args: JSONArray) {
        if (args.length() == 0 || Prefs.sessionId.isNullOrBlank() || examClosed || io.isShutdown) return
        val payload = args.optJSONObject(0) ?: return
        submitIo {
            if (examClosed) return@submitIo
            Prefs.timerSync = payload.toString()
        }
    }

    private fun handleExamSubmitted() {
        if (examClosed || isFinishing || isDestroyed) return
        examClosed = true
        kiosk.stopExamLock()
        stopSecurityGuards()
        // stopExamLock() drops FLAG_SECURE. The countdown keeps this activity
        // visible for another 30s, so re-arm it here and only release it in
        // closeAfterExamSubmitted() to keep capture blocked the whole time.
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        binding.examWebView.stopLoading()
        Prefs.clearAuth()
        if (!io.isShutdown) {
            submitIo { Prefs.clearSession() }
        }
        showExamSubmittedCountdown()
    }

    private fun purgeExamWebContent() {
        // Prefs.clearAuth() only clears native storage. The rendered exam page
        // and its localStorage token stay in the WebView, so drop both before
        // the countdown dialog holds the activity open.
        val webView = binding.examWebView
        webView.loadUrl(BLANK_PAGE_URL)
        webView.clearHistory()
        webView.clearCache(true)
        WebStorage.getInstance().deleteAllData()
    }

    private fun showExamSubmittedCountdown() {
        purgeExamWebContent()
        val initialSeconds = (EXAM_SUBMITTED_EXIT_DELAY_MS / COUNTDOWN_TICK_MS).toInt()
        val dialog = AlertDialog.Builder(this)
            .setTitle(R.string.exam_submitted_title)
            .setMessage(
                resources.getQuantityString(
                    R.plurals.exam_submitted_countdown,
                    initialSeconds,
                    initialSeconds,
                ),
            )
            .setCancelable(false)
            .setPositiveButton(R.string.close_now) { _, _ -> closeAfterExamSubmitted() }
            .create()
        examSubmittedDialog = dialog
        dialog.show()

        examExitTimer = object : CountDownTimer(
            EXAM_SUBMITTED_EXIT_DELAY_MS,
            COUNTDOWN_TICK_MS,
        ) {
            override fun onTick(millisUntilFinished: Long) {
                val secondsRemaining = ((millisUntilFinished + 999L) / 1_000L).toInt()
                examSubmittedDialog?.setMessage(
                    resources.getQuantityString(
                        R.plurals.exam_submitted_countdown,
                        secondsRemaining,
                        secondsRemaining,
                    ),
                )
            }

            override fun onFinish() {
                closeAfterExamSubmitted()
            }
        }.start()
    }

    private fun closeAfterExamSubmitted() {
        examExitTimer?.cancel()
        examExitTimer = null
        examSubmittedDialog?.dismiss()
        examSubmittedDialog = null
        window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
        finishAndRemoveTask()
    }

    private fun handleLogViolation(args: JSONArray) {
        val sessionId = Prefs.sessionId ?: return
        if (args.length() < 2) return
        val type = args.optString(0)
        val count = args.optInt(1, 1)
        val details = if (args.length() > 2) args.optString(2) else null
        submitIo {
            ApiClient.get().logViolation(sessionId, type, count, details)
        }
    }

    private fun handleLogout() {
        examClosed = true
        kiosk.stopExamLock()
        stopSecurityGuards()
        Prefs.clearAuth()
        submitIo { Prefs.clearSession() }
        goLogin()
    }

    private fun handleForceKicked(args: JSONArray) {
        val reason = if (args.length() > 0) args.optString(0) else getString(R.string.force_kicked_body)
        examClosed = true
        kiosk.stopExamLock()
        stopSecurityGuards()
        Prefs.clearSession()
        submitIo { Prefs.clearSession() }
        showExitDialog(
            title = getString(R.string.force_kicked_title),
            reason = reason,
            body = getString(R.string.force_kicked_body),
            color = 0xFFEF4444.toInt(),
        )
    }

    private fun handleForceSubmit(args: JSONArray) {
        val reason = if (args.length() > 0) {
            args.optString(0)
        } else {
            "Dikumpulkan oleh pengawas"
        }
        Toast.makeText(this, "Ujian dikumpulkan: $reason", Toast.LENGTH_LONG).show()
    }

    private fun handleExamCancelled(args: JSONArray) {
        val reason = if (args.length() > 0) args.optString(0) else getString(R.string.exam_cancelled_body)
        examClosed = true
        kiosk.stopExamLock()
        stopSecurityGuards()
        Prefs.clearSession()
        submitIo { Prefs.clearSession() }
        showExitDialog(
            title = getString(R.string.exam_cancelled_title),
            reason = reason,
            body = getString(R.string.exam_cancelled_body),
            color = 0xFFF59E0B.toInt(),
        )
    }

    private fun showExitDialog(title: String, reason: String, body: String, color: Int) {
        val dialog = AlertDialog.Builder(this)
            .setTitle(title)
            .setMessage("$reason\n\n$body")
            .setCancelable(false)
            .setPositiveButton(R.string.back_home) { d, _ ->
                d.dismiss()
                Prefs.clearAuth()
                goLogin()
            }
            .create()
        dialog.setOnShowListener {
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setTextColor(color)
        }
        exitDialog = dialog
        dialog.show()
    }

    private fun openImagePreview(args: JSONArray) {
        if (args.length() == 0) return
        val raw = args.optString(0).trim()
        if (raw.isEmpty()) return
        val title = if (args.length() > 1 && args.optString(1).isNotBlank()) {
            args.optString(1)
        } else {
            getString(R.string.image_preview)
        }
        val resolved = resolveUrl(raw) ?: return
        submitIo {
            val bytes = ApiClient.get().fetchBytes(resolved) ?: return@submitIo
            val bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return@submitIo
            runOnUiThread {
                val view = layoutInflater.inflate(R.layout.dialog_image_preview, null)
                view.findViewById<TextView>(R.id.previewTitle).text = title
                view.findViewById<ImageView>(R.id.previewImage).setImageBitmap(bitmap)
                val dialog = AlertDialog.Builder(this)
                    .setView(view)
                    .setPositiveButton(android.R.string.ok, null)
                    .create()
                dialog.setOnDismissListener {
                    if (imagePreviewDialog === dialog) {
                        imagePreviewDialog = null
                    }
                }
                imagePreviewDialog = dialog
                dialog.show()
            }
        }
    }

    private fun urlsMatch(left: String, right: String): Boolean {
        return try {
            val a = java.net.URI(left)
            val b = java.net.URI(right)
            a.scheme.equals(b.scheme, ignoreCase = true) &&
                a.host.equals(b.host, ignoreCase = true) &&
                a.path == b.path
        } catch (_: Exception) {
            left == right
        }
    }

    private fun resolveUrl(raw: String): String? {
        if (raw.startsWith("https://") || raw.startsWith("http://")) {
            return if (AppConfig.forceHttps && raw.startsWith("http://")) {
                "https://" + raw.removePrefix("http://")
            } else {
                raw
            }
        }
        val current = binding.examWebView.url
        if (!current.isNullOrBlank()) {
            return try {
                java.net.URI(current).resolve(raw).toString()
            } catch (_: Exception) {
                AppConfig.normalizedServerUrl() + raw.trimStart('/')
            }
        }
        return AppConfig.normalizedServerUrl() + raw.trimStart('/')
    }

    private fun goLogin() {
        val intent = Intent(this, LoginActivity::class.java)
        intent.flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK
        startActivity(intent)
        finish()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            guardHandler.removeCallbacks(focusLostRunnable)
            focusLostActive = false
            if (kiosk.examActive) {
                kiosk.applyImmersive()
            }
            if (!splitScreenActive && !examClosed) {
                applySecurityShield(visible = false)
            }
            syncMultiWindowGuard()
            return
        }
        if (
            !hasFocus &&
            kiosk.examActive &&
            !examClosed &&
            !lockActivationInProgress &&
            kioskWarningDialog?.isShowing != true &&
            examSubmittedDialog?.isShowing != true &&
            multiWindowDialog?.isShowing != true &&
            imagePreviewDialog?.isShowing != true &&
            exitDialog?.isShowing != true
        ) {
            guardHandler.removeCallbacks(focusLostRunnable)
            guardHandler.postDelayed(focusLostRunnable, FOCUS_LOST_DELAY_MS)
        }
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        if (kiosk.examActive) {
            return when (keyCode) {
                KeyEvent.KEYCODE_VOLUME_UP,
                KeyEvent.KEYCODE_VOLUME_DOWN,
                KeyEvent.KEYCODE_HOME,
                KeyEvent.KEYCODE_BACK,
                KeyEvent.KEYCODE_MENU,
                KeyEvent.KEYCODE_APP_SWITCH,
                -> true
                else -> super.onKeyDown(keyCode, event)
            }
        }
        return super.onKeyDown(keyCode, event)
    }

    override fun onKeyLongPress(keyCode: Int, event: KeyEvent?): Boolean {
        if (kiosk.examActive && keyCode == KeyEvent.KEYCODE_BACK) {
            return true
        }
        return super.onKeyLongPress(keyCode, event)
    }

    override fun onResume() {
        super.onResume()
        syncMultiWindowGuard()
        binding.root.post { syncMultiWindowGuard() }
        schedulePeriodicGuard()
        if (
            kiosk.examActive &&
            !examClosed &&
            !kioskWarningAcknowledged &&
            !lockActivationInProgress &&
            !splitScreenActive &&
            kiosk.currentLockState() == LockState.NONE
        ) {
            showKioskWarning()
        }
    }

    override fun onMultiWindowModeChanged(isInMultiWindowMode: Boolean, newConfig: Configuration) {
        super.onMultiWindowModeChanged(isInMultiWindowMode, newConfig)
        syncMultiWindowGuard()
        binding.root.post { syncMultiWindowGuard() }
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        syncMultiWindowGuard()
        binding.root.post { syncMultiWindowGuard() }
    }

    private fun isInternalDialogShowing(): Boolean {
        return kioskWarningDialog?.isShowing == true ||
            examSubmittedDialog?.isShowing == true ||
            multiWindowDialog?.isShowing == true ||
            imagePreviewDialog?.isShowing == true ||
            exitDialog?.isShowing == true
    }

    private fun applySecurityShield(
        visible: Boolean,
        title: CharSequence? = null,
        message: CharSequence? = null,
    ) {
        if (visible) {
            binding.examWebView.visibility = View.INVISIBLE
            if (title != null) {
                binding.securityShieldTitle.text = title
            }
            if (message != null) {
                binding.securityShieldMessage.text = message
            }
            binding.securityShieldOverlay.visibility = View.VISIBLE
        } else if (!splitScreenActive && !focusLostActive && !examClosed) {
            binding.securityShieldOverlay.visibility = View.GONE
            binding.examWebView.visibility = View.VISIBLE
        }
    }

    private fun reportViolationThrottled(type: String, count: Int, details: String) {
        val sessionId = Prefs.sessionId
        if (sessionId.isNullOrBlank()) return
        val now = SystemClock.elapsedRealtime()
        when (type) {
            "split_screen" -> {
                if (now - lastSplitScreenReportAtMs < VIOLATION_THROTTLE_MS) return
                lastSplitScreenReportAtMs = now
            }
            "overlay_app" -> {
                if (now - lastOverlayReportAtMs < VIOLATION_THROTTLE_MS) return
                lastOverlayReportAtMs = now
            }
        }
        submitIo {
            ApiClient.get().logViolation(sessionId, type, count, details)
        }
    }

    private fun triggerSplitScreenAutoSubmit() {
        if (examClosed || splitScreenAutoSubmitTriggered || !kiosk.examActive) return
        splitScreenAutoSubmitTriggered = true
        guardHandler.removeCallbacks(splitScreenAutoSubmitRunnable)
        binding.securityShieldTitle.text = getString(R.string.security_shield_multi_window_title)
        binding.securityShieldMessage.text = getString(R.string.security_shield_auto_submit_message)
        binding.examWebView.evaluateJavascript(
            "if (window.examSystem && typeof window.examSystem.submitExam === 'function') { window.examSystem.submitExam(false); }",
            null,
        )
    }

    private fun schedulePeriodicGuard() {
        guardHandler.removeCallbacks(periodicGuardRunnable)
        if (!examClosed && !isFinishing && !isDestroyed) {
            guardHandler.postDelayed(periodicGuardRunnable, SPLIT_SCREEN_POLL_MS)
        }
    }

    private fun stopSecurityGuards() {
        guardHandler.removeCallbacks(focusLostRunnable)
        guardHandler.removeCallbacks(splitScreenAutoSubmitRunnable)
        guardHandler.removeCallbacks(periodicGuardRunnable)
        splitScreenActive = false
        focusLostActive = false
        multiWindowDialog?.dismiss()
        multiWindowDialog = null
        binding.securityShieldOverlay.visibility = View.GONE
        binding.examWebView.visibility = View.VISIBLE
    }

    private fun syncMultiWindowGuard() {
        if (examClosed || isFinishing || isDestroyed) {
            guardHandler.removeCallbacks(splitScreenAutoSubmitRunnable)
            multiWindowDialog?.dismiss()
            multiWindowDialog = null
            return
        }
        val result = MultiWindowDetector.inspect(this)
        val compromised = isInMultiWindowMode || result.compromised
        val canAutoSubmit = isInMultiWindowMode || result.allowAutoSubmit
        if (compromised) {
            val reason = if (result.compromised) result.reason else "multi_window"
            val wasActive = splitScreenActive
            splitScreenActive = true
            if (!wasActive) {
                splitScreenStrikeCount += 1
            }
            if (canAutoSubmit) {
                if (!wasActive) {
                    guardHandler.removeCallbacks(splitScreenAutoSubmitRunnable)
                    guardHandler.postDelayed(splitScreenAutoSubmitRunnable, SPLIT_SCREEN_GRACE_MS)
                }
            } else {
                guardHandler.removeCallbacks(splitScreenAutoSubmitRunnable)
            }
            val shieldMessage = if (splitScreenAutoSubmitTriggered) {
                getString(R.string.security_shield_auto_submit_message)
            } else {
                getString(R.string.security_shield_multi_window_message)
            }
            applySecurityShield(
                visible = true,
                title = getString(R.string.security_shield_multi_window_title),
                message = shieldMessage,
            )
            if (multiWindowDialog?.isShowing != true) {
                val view = layoutInflater.inflate(R.layout.dialog_multi_window, null)
                val dialog = AlertDialog.Builder(this)
                    .setView(view)
                    .setCancelable(false)
                    .create()
                dialog.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
                multiWindowDialog = dialog
                dialog.show()
            }
            if (kiosk.examActive) {
                reportViolationThrottled(
                    type = "split_screen",
                    count = splitScreenStrikeCount.coerceAtLeast(1),
                    details = "reason=$reason",
                )
                if (canAutoSubmit && splitScreenStrikeCount >= 3) {
                    triggerSplitScreenAutoSubmit()
                }
            }
        } else {
            splitScreenActive = false
            guardHandler.removeCallbacks(splitScreenAutoSubmitRunnable)
            multiWindowDialog?.dismiss()
            multiWindowDialog = null
            if (!focusLostActive) {
                applySecurityShield(visible = false)
            } else {
                applySecurityShield(
                    visible = true,
                    title = getString(R.string.security_shield_focus_title),
                    message = getString(R.string.security_shield_focus_message),
                )
            }
        }
    }

    override fun onDestroy() {
        guardHandler.removeCallbacksAndMessages(null)
        kioskWarningDialog?.dismiss()
        multiWindowDialog?.dismiss()
        multiWindowDialog = null
        imagePreviewDialog?.dismiss()
        imagePreviewDialog = null
        exitDialog?.dismiss()
        exitDialog = null
        examExitTimer?.cancel()
        examExitTimer = null
        examSubmittedDialog?.dismiss()
        examSubmittedDialog = null
        window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        if (kiosk.examActive) {
            kiosk.stopExamLock()
        }
        binding.examWebView.apply {
            stopLoading()
            removeJavascriptInterface("SIAB1Bridge")
            destroy()
        }
        if (!io.isShutdown) {
            io.shutdownNow()
        }
        if (examClosed) {
            Prefs.clearSession()
        }
        super.onDestroy()
    }
}
