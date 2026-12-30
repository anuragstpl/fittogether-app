package com.anuragstpl.mobilekit

import android.app.Activity
import android.os.Bundle

/**
 * Receives fittogether://auth?... when a sign-in page in a Custom Tab finishes, passes
 * the address to the plugin and closes, which brings the app back to the front.
 */
class AuthCallbackActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        intent?.data?.toString()?.let { MobileKitPlugin.deliverAuthCallback(it) }
        val launch = packageManager.getLaunchIntentForPackage(packageName)
        if (launch != null) {
            launch.addFlags(android.content.Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or android.content.Intent.FLAG_ACTIVITY_SINGLE_TOP)
            startActivity(launch)
        }
        finish()
    }
}
