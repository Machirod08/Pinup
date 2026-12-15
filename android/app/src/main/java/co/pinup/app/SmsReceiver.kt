package co.pinup.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony

/** Recibe cada SMS nuevo; si es un cobro o un ingreso lo deja en cola y avisa. */
class SmsReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
        val parts = Telephony.Sms.Intents.getMessagesFromIntent(intent) ?: return
        // Un SMS largo llega en varias partes: se juntan por remitente.
        val byFrom = LinkedHashMap<String, Pair<StringBuilder, Long>>()
        for (p in parts) {
            val from = p.originatingAddress.orEmpty()
            val entry = byFrom.getOrPut(from) { StringBuilder() to p.timestampMillis }
            entry.first.append(p.messageBody.orEmpty())
        }
        var any = false
        for ((from, v) in byFrom) {
            val body = v.first.toString()
            val ch = SmsLogic.classify(body) ?: continue
            Store.addPending(ctx, from, body, v.second)
            if (ch.income) Notifier.income(ctx, ch) else Notifier.charge(ctx, ch, body)
            any = true
        }
        if (any) MainActivity.live?.get()?.deliverPending()
    }
}
