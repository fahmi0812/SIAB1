package id.siab1.kiosk.kiosk

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.os.Build
import android.provider.Settings
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

enum class OemFamily {
    OPPO_REALME,
    VIVO,
    XIAOMI,
    SAMSUNG,
    TRANSSION,
    HUAWEI_HONOR,
    GENERIC,
}

object DevicePrepGuide {
    data class Guide(
        val family: OemFamily,
        val brandLabel: String,
        val steps: List<String>,
    )

    fun resolve(manufacturer: String?, brand: String?): Guide {
        val token = "${manufacturer.orEmpty()} ${brand.orEmpty()}".lowercase(Locale.ROOT)
        return when {
            token.contains("oppo") || token.contains("realme") || token.contains("oneplus") -> Guide(
                family = OemFamily.OPPO_REALME,
                brandLabel = "OPPO / realme / OnePlus",
                steps = listOf(
                    "Matikan Bilah Samping Cerdas (Smart Sidebar): Pengaturan → Fitur khusus / Alat Praktis → Bilah Samping Cerdas.",
                    "Tutup Jendela Fleksibel / Jendela Mengambang dan Game Space agar tidak muncul di atas ujian.",
                    "Aktifkan Jangan Ganggu (Do Not Disturb) agar notifikasi atau panggilan tidak memicu pelanggaran.",
                ),
            )
            token.contains("vivo") || token.contains("iqoo") -> Guide(
                family = OemFamily.VIVO,
                brandLabel = "vivo / iQOO",
                steps = listOf(
                    "Matikan Mode Game Ultra (Ultra Game Mode) & jendela kecil: Pengaturan → Mode Game Ultra.",
                    "Matikan Easy Touch & S-Capture (geser 3 jari): Pengaturan → Pintasan dan Aksesibilitas.",
                    "Aktifkan Jangan Ganggu (Do Not Disturb) agar notifikasi mengambang tidak mengganggu ujian.",
                ),
            )
            token.contains("xiaomi") || token.contains("redmi") || token.contains("poco") -> Guide(
                family = OemFamily.XIAOMI,
                brandLabel = "Xiaomi / Redmi / POCO",
                steps = listOf(
                    "Matikan Bilah Samping / Kotak Alat Samping: Setelan → Pengaturan tambahan → Jendela mengambang → Kotak alat samping.",
                    "Matikan Game Turbo & Jendela Mengambang: Setelan → Fitur Spesial → Game Turbo (atau aplikasi Keamanan).",
                    "Aktifkan Jangan Ganggu (Do Not Disturb) agar pop-up pesan tidak mengambil fokus layar.",
                ),
            )
            token.contains("samsung") -> Guide(
                family = OemFamily.SAMSUNG,
                brandLabel = "Samsung",
                steps = listOf(
                    "Matikan Panel Edge (Edge Panels): Pengaturan → Tampilan → Panel Edge.",
                    "Hindari Tampilan Pop-up / Multi Window & notifikasi mengambang: Pengaturan → Fitur lanjutan → Multi window.",
                    "Aktifkan Jangan Ganggu (Do Not Disturb) agar panggilan atau notifikasi tidak memicu pelanggaran.",
                ),
            )
            token.contains("infinix") || token.contains("tecno") || token.contains("itel") -> Guide(
                family = OemFamily.TRANSSION,
                brandLabel = "Infinix / TECNO / itel",
                steps = listOf(
                    "Matikan Smart Panel: Pengaturan → Fungsi Khusus (Special Function) → Smart Panel.",
                    "Matikan Mode Game & Jendela Mengambang (Floating Window) sebelum mulai ujian.",
                    "Aktifkan Jangan Ganggu (Do Not Disturb) agar notifikasi peek tidak muncul saat ujian.",
                ),
            )
            token.contains("huawei") || token.contains("honor") -> Guide(
                family = OemFamily.HUAWEI_HONOR,
                brandLabel = "Huawei / Honor",
                steps = listOf(
                    "Matikan Dock Multi-Jendela (Multi-Window dock): Pengaturan → Fitur Aksesibilitas → Multi-Jendela.",
                    "Tutup semua Jendela Mengambang sebelum masuk ruang ujian.",
                    "Aktifkan Jangan Ganggu (Do Not Disturb) agar pop-up pesan tidak mengambil fokus layar.",
                ),
            )
            else -> Guide(
                family = OemFamily.GENERIC,
                brandLabel = "Perangkat Android",
                steps = listOf(
                    "Matikan fitur Bilah Samping, Jendela Mengambang, atau Mode Game bila aktif di Pengaturan HP.",
                    "Pastikan aplikasi ujian tidak dibuka dalam mode Layar Terbagi (Split Screen).",
                    "Aktifkan Jangan Ganggu (Do Not Disturb) agar notifikasi/panggilan tidak mengganggu ujian.",
                ),
            )
        }
    }

    fun current(): Guide = resolve(Build.MANUFACTURER, Build.BRAND)

    fun deviceSummary(): String {
        val manufacturer = Build.MANUFACTURER?.trim().orEmpty().ifEmpty { "unknown" }
        val brand = Build.BRAND?.trim().orEmpty().ifEmpty { "unknown" }
        return "$manufacturer/$brand (API ${Build.VERSION.SDK_INT})"
    }

    fun todayKey(): String = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())

    fun shouldShowToday(ackDate: String?): Boolean = ackDate != todayKey()

    fun openSafeSettings(activity: Activity): Boolean {
        return try {
            activity.startActivity(Intent(Settings.ACTION_SETTINGS))
            true
        } catch (_: ActivityNotFoundException) {
            false
        } catch (_: SecurityException) {
            false
        }
    }
}
