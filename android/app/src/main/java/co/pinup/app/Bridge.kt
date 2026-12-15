package co.pinup.app

import android.provider.Telephony
import android.webkit.JavascriptInterface
import org.json.JSONArray
import org.json.JSONObject

/** Lo que la interfaz web puede pedirle al teléfono (window.Android). */
class Bridge(private val a: MainActivity) {

    @JavascriptInterface
    fun hasSmsPermission(): Boolean = a.hasSms()

    @JavascriptInterface
    fun requestSmsPermission() = a.runOnUiThread { a.askPerms(fromUser = true) }

    @JavascriptInterface
    fun setBudget(json: String) = Store.setBudget(a, json)

    @JavascriptInterface
    fun notify(title: String, text: String) = Notifier.show(a, title, text)

    @JavascriptInterface
    fun ready() = a.runOnUiThread { a.onPageReady() }

    /** Cobros e ingresos en la bandeja de entrada desde la fecha dada (milisegundos). */
    @JavascriptInterface
    fun readInbox(since: Double): String {
        val out = JSONArray()
        if (!a.hasSms()) return out.toString()
        val cols = arrayOf(Telephony.Sms.ADDRESS, Telephony.Sms.BODY, Telephony.Sms.DATE)
        a.contentResolver.query(
            Telephony.Sms.Inbox.CONTENT_URI, cols,
            "${Telephony.Sms.DATE} >= ?", arrayOf(since.toLong().toString()),
            "${Telephony.Sms.DATE} ASC"
        )?.use { c ->
            while (c.moveToNext() && out.length() < 500) {
                val body = c.getString(1) ?: continue
                if (SmsLogic.classify(body) == null) continue
                out.put(JSONObject().put("from", c.getString(0) ?: "").put("body", body).put("ts", c.getLong(2)))
            }
        }
        return out.toString()
    }
}
