package com.waiwiser.studylamb

import android.app.Activity
import android.util.Log
import kotlin.concurrent.thread
import java.net.HttpURLConnection
import java.net.URL
import org.json.JSONObject

/**
 * Test builds only. The emulator has no Google account, so the SDK cannot finish starting. Send the same
 * code-entry requests the SDK sends from this app so the dashboard can see the Android code field.
 */
object GoMarketMeProbe {
    private const val BASE = "https://4v9008q1a5.execute-api.us-west-2.amazonaws.com/prod/v1"

    fun run(activity: Activity) {
        val key = activity.getString(R.string.gomarketme_api_key)
        val pkg = activity.packageName
        thread {
            Thread.sleep(25_000)
            val ref = "test-" + java.util.UUID.randomUUID()
            val common = mapOf("sdk_type" to "Kotlin", "sdk_version" to "6.0.2", "package_name" to pkg, "platform" to "android")
            fun body(extra: Map<String, Any> = emptyMap()) = JSONObject(common + mapOf("is_production" to false, "app_install_ref" to ref) + extra).toString()
            call("init", "$BASE/sdk-initialization", key, body())
            val q = (common + mapOf("is_production" to "false", "app_install_ref" to ref)).entries.joinToString("&") { "${it.key}=${it.value}" }
            call("settings", "$BASE/mobile/referral-code-setting?$q", key, null)
            for (src in listOf("app", "sdk_ui", "custom", "app_ui")) {
                call("redeem-$src", "$BASE/mobile/referral-code/redeem", key, body(mapOf("referral_code" to "TESTCHECK", "referral_entry_source" to src)))
            }
        }
    }

    private fun call(name: String, url: String, key: String, body: String?) {
        try {
            val c = URL(url).openConnection() as HttpURLConnection
            c.setRequestProperty("x-api-key", key)
            if (body != null) {
                c.requestMethod = "POST"; c.doOutput = true
                c.setRequestProperty("Content-Type", "application/json")
                c.outputStream.use { it.write(body.toByteArray()) }
            }
            val s = c.responseCode
            val text = (if (s < 400) c.inputStream else c.errorStream)?.bufferedReader()?.readText() ?: ""
            Log.i("GMPROBE", "$name $s ${text.replace(key, "***").take(160)}")
        } catch (e: Exception) { Log.i("GMPROBE", "$name failed ${e.message}") }
    }
}
