package id.siab1.kiosk.kiosk

import android.app.Activity
import android.os.Build
import android.util.DisplayMetrics
import android.view.WindowInsets

object MultiWindowDetector {
    private const val WIDTH_RATIO_THRESHOLD = 0.85f
    private const val HEIGHT_RATIO_THRESHOLD_API30 = 0.85f

    data class DetectionResult(
        val compromised: Boolean,
        val reason: String,
        val allowAutoSubmit: Boolean = false,
    )

    fun inspect(activity: Activity): DetectionResult {
        if (activity.isInMultiWindowMode) {
            return DetectionResult(true, "multi_window", allowAutoSubmit = true)
        }
        if (activity.isInPictureInPictureMode) {
            return DetectionResult(true, "pip_mode", allowAutoSubmit = true)
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val wm = activity.windowManager
            val currentMetrics = wm.currentWindowMetrics
            val maxMetrics = wm.maximumWindowMetrics
            val bounds = currentMetrics.bounds
            val maxBounds = maxMetrics.bounds
            if (maxBounds.width() > 0 && maxBounds.height() > 0 && bounds.width() > 0 && bounds.height() > 0) {
                val imeVisible = currentMetrics.windowInsets.isVisible(WindowInsets.Type.ime())
                val widthTooSmall = bounds.width() < maxBounds.width() * WIDTH_RATIO_THRESHOLD
                val heightTooSmall =
                    !imeVisible && bounds.height() < maxBounds.height() * HEIGHT_RATIO_THRESHOLD_API30
                if (widthTooSmall || heightTooSmall) {
                    return DetectionResult(
                        compromised = true,
                        reason = "floating_window",
                        allowAutoSubmit = widthTooSmall || !imeVisible,
                    )
                }
            }
        } else {
            val decorView = activity.window?.decorView
            if (decorView != null && decorView.width > 0 && decorView.height > 0) {
                val realMetrics = DisplayMetrics()
                @Suppress("DEPRECATION")
                activity.windowManager.defaultDisplay.getRealMetrics(realMetrics)
                val realW = realMetrics.widthPixels
                if (realW > 0) {
                    val widthTooSmall = decorView.width < realW * WIDTH_RATIO_THRESHOLD
                    if (widthTooSmall) {
                        return DetectionResult(true, "floating_window", allowAutoSubmit = true)
                    }
                }
            }
        }

        return DetectionResult(false, "ok")
    }
}
