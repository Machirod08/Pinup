package co.pinup.app

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/** Cola de SMS de cobro que llegaron con la app cerrada, y la foto del presupuesto del mes. */
object Store {
    private const val PREFS = "pinup"
    private const val PENDING = "pending"
    private const val BUDGET = "budget"

    private fun prefs(c: Context) = c.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    @Synchronized
    fun addPending(c: Context, from: String, body: String, ts: Long) {
        val arr = JSONArray(prefs(c).getString(PENDING, "[]"))
        arr.put(JSONObject().put("from", from).put("body", body).put("ts", ts))
        prefs(c).edit().putString(PENDING, arr.toString()).apply()
    }

    @Synchronized
    fun drainPending(c: Context): String {
        val s = prefs(c).getString(PENDING, "[]") ?: "[]"
        prefs(c).edit().putString(PENDING, "[]").apply()
        return s
    }

    @Synchronized
    fun setBudget(c: Context, json: String) = prefs(c).edit().putString(BUDGET, json).apply()

    @Synchronized
    fun budget(c: Context): JSONObject? =
        prefs(c).getString(BUDGET, null)?.let { runCatching { JSONObject(it) }.getOrNull() }

    fun flag(c: Context, key: String) = prefs(c).getBoolean(key, false)
    fun setFlag(c: Context, key: String) = prefs(c).edit().putBoolean(key, true).apply()
}
