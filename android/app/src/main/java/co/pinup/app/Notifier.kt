package co.pinup.app

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

object Notifier {
    private const val CH = "cobros"

    fun channel(c: Context) {
        val nm = c.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(
            NotificationChannel(CH, "Cobros y límites", NotificationManager.IMPORTANCE_DEFAULT).apply {
                description = "Avisos de cobros nuevos y de límites de gasto por módulo"
            }
        )
    }

    fun show(c: Context, title: String, text: String) {
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(c, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) return
        channel(c)
        val open = PendingIntent.getActivity(
            c, 0, Intent(c, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        val n = NotificationCompat.Builder(c, CH)
            .setSmallIcon(R.drawable.ic_stat)
            .setColor(0xFFFF2E7E.toInt())
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setContentIntent(open)
            .setAutoCancel(true)
            .build()
        try {
            NotificationManagerCompat.from(c).notify((System.currentTimeMillis() % Int.MAX_VALUE).toInt(), n)
        } catch (_: SecurityException) {
        }
    }

    /** Aviso de un cobro nuevo: adivina el módulo y compara con el límite del mes. */
    fun charge(c: Context, ch: SmsLogic.Charge, body: String) {
        val amt = SmsLogic.money(ch.amount)
        val where = ch.place.ifEmpty { "un comercio" }
        val b = Store.budget(c)
        val month = SimpleDateFormat("yyyy-MM", Locale.ROOT).format(Date())
        if (b == null || b.optString("month") != month) {
            show(c, "Nuevo cobro: $amt", "En $where. Abre Pinup para guardarlo en su módulo.")
            return
        }
        val mods = b.getJSONObject("mods")
        val modId = guess(b, ch.place.ifEmpty { body })
        val m = mods.optJSONObject(modId) ?: run {
            show(c, "Nuevo cobro: $amt", "En $where.")
            return
        }
        val name = m.optString("n")
        val lim = m.optLong("lim")
        val after = m.optLong("used") + ch.amount
        val free = b.optLong("free") - ch.amount
        m.put("used", after)
        b.put("free", free)
        Store.setBudget(c, b.toString())

        val left = lim - after
        val (title, text) = when {
            lim > 0 && after > lim ->
                "Te pasaste en $name" to "Cobro de $amt en $where. Superas el límite de $name por ${SmsLogic.money(-left)}."
            lim > 0 && after * 100 >= lim * 80 ->
                "$name va en ${after * 100 / lim}%" to "Cobro de $amt en $where. Te quedan ${SmsLogic.money(left)} en $name."
            else ->
                "Nuevo cobro: $amt" to "$where → $name. Te quedan ${SmsLogic.money(left)} en $name."
        }
        show(c, title, if (free < 0) "$text Ya no te queda dinero libre este mes." else text)
    }

    /** Aviso de dinero recibido: sube el dinero disponible del mes. */
    fun income(c: Context, ch: SmsLogic.Charge) {
        val amt = SmsLogic.money(ch.amount)
        val from = if (ch.place.isEmpty()) "" else " de ${ch.place}"
        val b = Store.budget(c)
        val month = SimpleDateFormat("yyyy-MM", Locale.ROOT).format(Date())
        if (b == null || b.optString("month") != month) {
            show(c, "Recibiste $amt", "Transferencia$from. Se suma a tu dinero disponible en Pinup.")
            return
        }
        val free = b.optLong("free") + ch.amount
        b.put("free", free)
        Store.setBudget(c, b.toString())
        show(c, "Recibiste $amt", "Transferencia$from. Ahora tienes ${SmsLogic.money(free)} disponibles este mes.")
    }

    /** kw es una lista de pares [palabra, módulo]: primero lo que corrigió el usuario, luego las palabras más largas. */
    private fun guess(b: JSONObject, text: String): String {
        val n = SmsLogic.norm(text)
        val kw = b.optJSONArray("kw") ?: return "estudios"
        for (i in 0 until kw.length()) {
            val pair = kw.optJSONArray(i) ?: continue
            val key = pair.optString(0).trim()
            if (key.isEmpty()) continue
            val hit = if (key.length <= 3) Regex("(^|[^a-z0-9])" + Regex.escape(key) + "($|[^a-z0-9])").containsMatchIn(n)
                else n.contains(key)
            if (hit) return pair.optString(1, "estudios")
        }
        return "estudios"
    }
}
