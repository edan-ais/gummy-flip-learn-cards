package com.waiwiser.studylamb

import android.app.Activity
import android.util.Log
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
            try { GoMarketMe.referralCodeSettings(); Log.i("GMPROBE", "settings ok") } catch (e: Exception) { Log.i("GMPROBE", "settings failed ${e.message}") }
            try { GoMarketMe.redeemReferralCode("TESTCHECK") } catch (e: Exception) { Log.i("GMPROBE", "redeem answered: ${e.message}") }
        }
    }
}
