from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]


def _source(relative_path: str) -> str:
    return (ROOT / relative_path).read_text(encoding="utf-8")


def test_device_prep_guide_covers_all_oem_families_and_safe_settings_only() -> None:
    guide = _source(
        "android-kiosk/app/src/main/java/id/siab1/kiosk/kiosk/DevicePrepGuide.kt"
    )

    for family in (
        "OPPO_REALME",
        "VIVO",
        "XIAOMI",
        "SAMSUNG",
        "TRANSSION",
        "HUAWEI_HONOR",
        "GENERIC",
    ):
        assert family in guide

    for keyword in (
        "oppo",
        "realme",
        "oneplus",
        "vivo",
        "iqoo",
        "xiaomi",
        "redmi",
        "poco",
        "samsung",
        "infinix",
        "tecno",
        "itel",
        "huawei",
        "honor",
    ):
        assert f'"{keyword}"' in guide

    assert "Settings.ACTION_SETTINGS" in guide
    assert "ActivityNotFoundException" in guide
    assert "SecurityException" in guide
    for forbidden in (
        "com.coloros.safecenter",
        "com.miui.powerkeeper",
        "com.vivo.",
        "com.oppo.safe",
        "com.iqoo.secure",
        "com.huawei.systemmanager",
    ):
        assert forbidden not in guide


def test_device_prep_choices_persist_in_runtime_prefs_not_encrypted_prefs() -> None:
    prefs = _source(
        "android-kiosk/app/src/main/java/id/siab1/kiosk/util/Prefs.kt"
    )
    login = _source(
        "android-kiosk/app/src/main/java/id/siab1/kiosk/ui/LoginActivity.kt"
    )

    for prop in ("var devicePrepAckDate", "var devicePrepChoice"):
        block = prefs.split(prop)[1].split("fun ", 1)[0].split("var ", 1)[0]
        assert "runtimePrefs.getString" in block
        assert "runtimePrefs.edit()" in block
        assert "prefs.getString" not in block
        assert "prefs.edit()" not in block

    clear_session = prefs.split("fun clearSession()")[1].split("fun clearAuth()")[0]
    assert "KEY_DEVICE_PREP_ACK_DATE" not in clear_session
    assert "KEY_DEVICE_PREP_CHOICE" not in clear_session

    assert 'Prefs.devicePrepChoice = "ready"' in login
    assert 'Prefs.devicePrepChoice = "skipped"' in login
    assert "Prefs.devicePrepAckDate = DevicePrepGuide.todayKey()" in login
    assert "DevicePrepGuide.shouldShowToday(Prefs.devicePrepAckDate)" in login


def test_multi_window_hard_guard_in_login_and_exam_activities() -> None:
    login = _source(
        "android-kiosk/app/src/main/java/id/siab1/kiosk/ui/LoginActivity.kt"
    )
    exam = _source(
        "android-kiosk/app/src/main/java/id/siab1/kiosk/ui/ExamActivity.kt"
    )
    login_xml = _source(
        "android-kiosk/app/src/main/res/layout/activity_login.xml"
    )
    dialog_xml = _source(
        "android-kiosk/app/src/main/res/layout/dialog_device_prep.xml"
    )

    assert "isInMultiWindowMode" in login
    assert "onMultiWindowModeChanged" in login
    assert "R.string.multi_window_blocked" in login

    assert "isInMultiWindowMode" in exam
    assert "syncMultiWindowGuard()" in exam
    assert "onMultiWindowModeChanged" in exam
    assert ".setCancelable(false)" in exam

    assert 'android:id="@+id/multiWindowBanner"' in login_xml
    assert 'android:id="@+id/loginMultiWindowShield"' in login_xml
    assert 'android:id="@+id/devicePrepButton"' in login_xml
    assert 'android:id="@+id/btnOpenSettings"' in dialog_xml
    assert 'android:id="@+id/btnReady"' in dialog_xml
    assert 'android:id="@+id/btnSkip"' in dialog_xml


def test_five_layer_anti_split_screen_and_floating_window_hardening() -> None:
    manifest = _source("android-kiosk/app/src/main/AndroidManifest.xml")
    detector = _source(
        "android-kiosk/app/src/main/java/id/siab1/kiosk/kiosk/MultiWindowDetector.kt"
    )
    login = _source(
        "android-kiosk/app/src/main/java/id/siab1/kiosk/ui/LoginActivity.kt"
    )
    exam = _source(
        "android-kiosk/app/src/main/java/id/siab1/kiosk/ui/ExamActivity.kt"
    )
    exam_xml = _source(
        "android-kiosk/app/src/main/res/layout/activity_exam.xml"
    )

    assert manifest.count('android:resizeableActivity="false"') >= 4
    assert manifest.count('android:supportsPictureInPicture="false"') >= 3

    assert "object MultiWindowDetector" in detector
    assert "isInMultiWindowMode" in detector
    assert "isInPictureInPictureMode" in detector
    assert "currentWindowMetrics" in detector
    assert "maximumWindowMetrics" in detector
    assert "val allowAutoSubmit: Boolean = false" in detector
    assert "!imeVisible && bounds.height()" in detector
    assert "HEIGHT_RATIO_THRESHOLD_LEGACY" not in detector
    assert "decorView.height <" not in detector

    assert "MultiWindowDetector.inspect(this)" in login
    assert "loginMultiWindowShield" in login
    assert "onConfigurationChanged" in login

    assert "MultiWindowDetector.inspect(this)" in exam
    assert "result.allowAutoSubmit" in exam
    assert "securityShieldOverlay" in exam
    assert '"split_screen"' in exam
    assert '"overlay_app"' in exam
    assert '"security_warning"' in exam
    assert "window.examSystem.submitExam(false)" in exam
    assert "onWindowFocusChanged" in exam
    assert "device_prep_open_settings" in exam

    assert 'android:id="@+id/securityShieldOverlay"' in exam_xml
    assert 'android:id="@+id/securityShieldTitle"' in exam_xml
    assert 'android:id="@+id/securityShieldMessage"' in exam_xml


def test_violation_telemetry_includes_device_brand_and_prep_choice() -> None:
    api = _source(
        "android-kiosk/app/src/main/java/id/siab1/kiosk/net/ApiClient.kt"
    )
    log_fn = api.split("fun logViolation(")[1].split("fun ", 1)[0]

    assert '.put("device_brand", DevicePrepGuide.deviceSummary())' in log_fn
    assert '.put("device_prep_choice", Prefs.devicePrepChoice ?: "unknown")' in log_fn
