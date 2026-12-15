package co.pinup.app

import java.text.NumberFormat
import java.text.Normalizer
import java.util.Locale

/** Reconoce los SMS de cobro del banco (las mismas reglas que usa la interfaz). */
object SmsLogic {
    data class Charge(val amount: Long, val place: String, val income: Boolean = false)

    private val amountRx = Regex("""(?:\$|cop|valor|por)\s*:?\s*\$?\s*(\d[\d.,]*\d|\d)""", RegexOption.IGNORE_CASE)
    private val spendRx = Regex("compra|pago|pagaste|transacc|cobro|retiro|debito|avance|compraste|cargo")
    private val incomeRx = Regex("recibiste|recibio|recibido|abono|consignac|deposito|te enviaron|te transfirieron|transferencia recibida|te llego|ingreso|reembolso|devoluc")
    private val fromRx = Regex("""\bde\s+([A-Za-zÁÉÍÓÚÑáéíóúñ][A-Za-z0-9ÁÉÍÓÚÑáéíóúñ .&'\-]{1,30}?)(?=\s+(?:el\s|El\s|a las|por\s|en\s|a tu|\d{1,2}[/:-]\d)|[.,;]|\s*$)""")
    private val placeRx = Regex(
        """\b(?:en|EN|En|comercio:?)\s+([A-Za-z0-9ÁÉÍÓÚÑáéíóúñ][A-Za-z0-9ÁÉÍÓÚÑáéíóúñ .*&'\-]{1,40}?)(?=\s+(?:el\s|El\s|a las|desde|con\s|por\s|T\.|\d{1,2}[/:-]\d)|[.,;]|\s*$)"""
    )
    private val marks = Regex("\\p{Mn}+")

    fun norm(s: String): String =
        Normalizer.normalize(s.lowercase(Locale.ROOT), Normalizer.Form.NFD).replace(marks, "")

    /** "45.900,00" -> 45900, "45,900.00" -> 45900, "45.900" -> 45900 */
    fun parseMoney(raw: String): Long {
        val s = raw.filter { it.isDigit() || it == '.' || it == ',' }
        if (s.isEmpty()) return 0
        val lp = maxOf(s.lastIndexOf('.'), s.lastIndexOf(','))
        if (lp < 0) return s.toLongOrNull() ?: 0
        val dec = s.length - lp - 1
        if (dec == 3) return s.filter { it.isDigit() }.toLongOrNull() ?: 0
        val int = s.substring(0, lp).filter { it.isDigit() }.ifEmpty { "0" }
        val frac = s.substring(lp + 1).ifEmpty { "0" }
        return Math.round("$int.$frac".toDouble())
    }

    /** Cobro (income = false) o dinero recibido (income = true). null si no es ninguno. */
    fun classify(body: String): Charge? {
        val oneLine = body.replace(Regex("\\s*\\n\\s*"), " ")
        val n = norm(oneLine)
        val m = amountRx.find(oneLine) ?: return null
        val amount = parseMoney(m.groupValues[1])
        if (amount <= 0) return null
        if (incomeRx.containsMatchIn(n) && !Regex("compra|pagaste|retiro").containsMatchIn(n)) {
            val from = fromRx.find(oneLine)?.groupValues?.get(1)?.trim().orEmpty()
                .let { if (Regex("^(tu|su|la|el)\\s", RegexOption.IGNORE_CASE).containsMatchIn(it)) "" else it }
            return Charge(amount, from, income = true)
        }
        if (!spendRx.containsMatchIn(n)) return null
        val place = placeRx.find(oneLine)?.groupValues?.get(1)?.trim().orEmpty()
        return Charge(amount, place)
    }

    fun money(v: Long): String =
        (if (v < 0) "-$" else "$") + NumberFormat.getIntegerInstance(Locale("es", "CO")).format(Math.abs(v))
}
