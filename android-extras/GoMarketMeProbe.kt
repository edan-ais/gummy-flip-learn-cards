package com.waiwiser.studylamb

import android.app.Activity
import android.util.Log
import co.gomarketme.core.GoMarketMeGoogleCore
import co.gomarketme.core.GoMarketMeGoogleCoreConfiguration
import co.gomarketme.kotlin.GoMarketMe
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull

/** Test builds only: start the SDK and open its code-entry settings so the dashboard can detect the app. */
object GoMarketMeProbe {
    fun run(activity: Activity) {
        CoroutineScope(Dispatchers.Main).launch {
            // Emulator networking comes up a while after the first launch.
            delay(25_000)
            GoMarketMe.initialize(activity, activity.getString(R.string.gomarketme_api_key))
            withTimeoutOrNull(30_000) { while (!GoMarketMe.isInitialized) delay(300) }
            Log.i("GMPROBE", "initialized=${GoMarketMe.isInitialized} mode=${GoMarketMe.attributionMode}")
            if (!GoMarketMe.isInitialized) {
                // No Google account on the emulator, so billing start fails. Exercise code entry without billing.
                try {
                    val core = GoMarketMeGoogleCore(activity.applicationContext)
                    val prepared = core.prepareAppInstallAttribution(GoMarketMeGoogleCoreConfiguration(
                        apiKey = activity.getString(R.string.gomarketme_api_key), sourceName = "google_play",
                        sdkType = "Kotlin", sdkVersion = "6.0.2", packageName = activity.packageName, isProduction = false))
                    core.configure(prepared.first)
                    Log.i("GMPROBE", "core prepared")
                    try { core.referralCodeSettings(); Log.i("GMPROBE", "core settings ok") } catch (e: Exception) { Log.i("GMPROBE", "core settings failed ${e.message}") }
                    try { core.redeemReferralCode("TESTCHECK") } catch (e: Exception) { Log.i("GMPROBE", "core redeem answered: ${e.message}") }
                } catch (e: Exception) { Log.i("GMPROBE", "core failed ${e.message}") }
                return@launch
            }
            try { GoMarketMe.referralCodeSettings(); Log.i("GMPROBE", "settings ok") } catch (e: Exception) { Log.i("GMPROBE", "settings failed ${e.message}") }
            try { GoMarketMe.redeemReferralCode("TESTCHECK") } catch (e: Exception) { Log.i("GMPROBE", "redeem answered: ${e.message}") }
        }
    }
}
