package com.waiwiser.studylamb

import android.app.Activity
import android.content.Intent
import android.provider.ContactsContract
import androidx.activity.result.ActivityResult
import co.gomarketme.kotlin.GoMarketMe
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull

/** GoMarketMe creator codes, plus the system contact picker (no Contacts permission needed). */
@CapacitorPlugin(name = "StudyLambGrowth")
class StudyLambGrowthPlugin : Plugin() {
    private val scope = CoroutineScope(Dispatchers.Main)

    @PluginMethod
    fun start(call: PluginCall) {
        val key = context.getString(R.string.gomarketme_api_key)
        if (key.isBlank()) {
            call.resolve(JSObject().put("started", false))
            return
        }
        scope.launch {
            if (!GoMarketMe.isInitialized) GoMarketMe.initialize(activity, key)
            withTimeoutOrNull(10_000) { while (!GoMarketMe.isInitialized) delay(200) }
            call.resolve(JSObject().put("started", GoMarketMe.isInitialized))
        }
    }

    @PluginMethod
    fun redeemCode(call: PluginCall) {
        val code = call.getString("code") ?: ""
        scope.launch {
            try {
                GoMarketMe.redeemReferralCode(code)
                call.resolve(JSObject().put("confirmed", true))
            } catch (e: Exception) {
                call.reject("Code not accepted")
            }
        }
    }

    @PluginMethod
    fun syncPurchases(call: PluginCall) {
        scope.launch {
            try {
                GoMarketMe.syncAllTransactions()
                call.resolve()
            } catch (e: Exception) {
                call.reject("Sync failed")
            }
        }
    }

    @PluginMethod
    fun pickContacts(call: PluginCall) {
        val intent = Intent(Intent.ACTION_PICK, ContactsContract.CommonDataKinds.Phone.CONTENT_URI)
        startActivityForResult(call, intent, "contactPicked")
    }

    @ActivityCallback
    private fun contactPicked(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        val phones = JSArray()
        val uri = result.data?.data
        if (result.resultCode == Activity.RESULT_OK && uri != null) {
            val columns = arrayOf(ContactsContract.CommonDataKinds.Phone.NUMBER)
            context.contentResolver.query(uri, columns, null, null, null)?.use { c ->
                if (c.moveToFirst()) phones.put(c.getString(0))
            }
        }
        call.resolve(JSObject().put("phones", phones))
    }
}
