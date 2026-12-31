package com.anuragstpl.mobilekit

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.WindowManager
import android.webkit.WebView
import androidx.browser.customtabs.CustomTabsIntent
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import app.tauri.PermissionState
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.Permission
import app.tauri.annotation.PermissionCallback
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSArray
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import com.android.billingclient.api.AcknowledgePurchaseParams
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.ProductDetails
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.PurchasesUpdatedListener
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams
import com.google.android.play.core.review.ReviewManagerFactory
import com.google.firebase.analytics.FirebaseAnalytics
import java.time.LocalDate

@InvokeArg
class BarsArgs {
    var dark: Boolean = false
}

@InvokeArg
class AwakeArgs {
    var on: Boolean = false
}

@InvokeArg
class OpenUrlArgs {
    var url: String = ""
}

@InvokeArg
class ShareTextArgs {
    var text: String = ""
    var title: String = ""
}

@InvokeArg
class AuthArgs {
    var url: String = ""
    var scheme: String = "fittogether"
}

@InvokeArg
class AnalyticsEventArgs {
    var name: String = ""
    var params: Map<String, String> = mapOf()
}

@InvokeArg
class AnalyticsScreenArgs {
    var name: String = ""
}

@InvokeArg
class AnalyticsConsentArgs {
    var enabled: Boolean = true
}

@InvokeArg
class ProductsArgs {
    var ids: Array<String> = arrayOf()
}

@InvokeArg
class PurchaseArgs {
    var id: String = ""
    var basePlan: String = ""
    /** The signed-in user's id: Google returns it with the purchase, so the server can check
     *  that a subscription is claimed by the account that bought it. */
    var account: String = ""
}

/**
 * Native helpers for FitTogether's web screens: safe-area layout, share sheet, sign-in in a
 * Custom Tab, today's step count and the Pro subscription (Google Play Billing).
 */
@TauriPlugin(
    permissions = [Permission(strings = [Manifest.permission.ACTIVITY_RECOGNITION], alias = "activity")]
)
class MobileKitPlugin(private val activity: Activity) : Plugin(activity) {
    private var insetTop = 0
    private var insetBottom = 0

    /** Anonymous usage stats (Firebase Analytics). No advertising ID: see the manifest. */
    private val analytics: FirebaseAnalytics by lazy { FirebaseAnalytics.getInstance(activity) }

    private val density: Float
        get() = activity.resources.displayMetrics.density

    companion object {
        private var pendingAuth: Invoke? = null
        private var authOpenedAt = 0L

        /** Called by AuthCallbackActivity with fittogether://auth?... */
        fun deliverAuthCallback(url: String) {
            val inv = pendingAuth ?: return
            pendingAuth = null
            inv.resolve(JSObject().apply { put("url", url) })
        }
    }

    // ---- Links ---------------------------------------------------------------------------

    /** Opens a web page (a recommended product) in the phone's browser. https only. */
    @Command
    fun openUrl(invoke: Invoke) {
        val args = invoke.parseArgs(OpenUrlArgs::class.java)
        if (!args.url.startsWith("https://")) return invoke.reject("Only https links can be opened")
        activity.runOnUiThread {
            try {
                activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(args.url)))
                invoke.resolve()
            } catch (e: Exception) {
                invoke.reject(e.message ?: "Couldn't open the link")
            }
        }
    }

    // ---- Usage stats -------------------------------------------------------------------

    @Command
    fun analyticsEvent(invoke: Invoke) {
        val args = invoke.parseArgs(AnalyticsEventArgs::class.java)
        if (args.name.isEmpty()) return invoke.reject("name required")
        val b = Bundle()
        args.params.forEach { (k, v) -> b.putString(k, v) }
        analytics.logEvent(args.name, b)
        invoke.resolve()
    }

    @Command
    fun analyticsScreen(invoke: Invoke) {
        val args = invoke.parseArgs(AnalyticsScreenArgs::class.java)
        analytics.logEvent(FirebaseAnalytics.Event.SCREEN_VIEW, Bundle().apply {
            putString(FirebaseAnalytics.Param.SCREEN_NAME, args.name)
            putString(FirebaseAnalytics.Param.SCREEN_CLASS, args.name)
        })
        invoke.resolve()
    }

    @Command
    fun analyticsConsent(invoke: Invoke) {
        val args = invoke.parseArgs(AnalyticsConsentArgs::class.java)
        analytics.setAnalyticsCollectionEnabled(args.enabled)
        invoke.resolve()
    }

    override fun load(webView: WebView) {
        super.load(webView)
        ViewCompat.setOnApplyWindowInsetsListener(webView) { _, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            insetTop = bars.top
            insetBottom = maxOf(bars.bottom, ime.bottom)
            trigger("layout", layout())
            insets
        }
        webView.post { ViewCompat.requestApplyInsets(webView) }
    }

    private fun layout(): JSObject {
        val d = density
        return JSObject().apply {
            put("top", insetTop / d)
            put("bottom", insetBottom / d)
            put("banner", 0)
        }
    }

    @Command
    fun getLayout(invoke: Invoke) {
        activity.runOnUiThread { invoke.resolve(layout()) }
    }

    @Command
    fun setSystemBars(invoke: Invoke) {
        val args = invoke.parseArgs(BarsArgs::class.java)
        activity.runOnUiThread {
            val c = WindowCompat.getInsetsController(activity.window, activity.window.decorView)
            c.isAppearanceLightStatusBars = !args.dark
            c.isAppearanceLightNavigationBars = !args.dark
            invoke.resolve()
        }
    }

    @Command
    fun requestReview(invoke: Invoke) {
        activity.runOnUiThread {
            try {
                val manager = ReviewManagerFactory.create(activity)
                manager.requestReviewFlow().addOnCompleteListener { request ->
                    if (request.isSuccessful) {
                        manager.launchReviewFlow(activity, request.result).addOnCompleteListener { invoke.resolve() }
                    } else invoke.resolve()
                }
            } catch (e: Exception) {
                invoke.resolve()
            }
        }
    }

    @Command
    fun keepAwake(invoke: Invoke) {
        val args = invoke.parseArgs(AwakeArgs::class.java)
        activity.runOnUiThread {
            if (args.on) activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            else activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            invoke.resolve()
        }
    }

    @Command
    fun deviceInfo(invoke: Invoke) {
        invoke.resolve(JSObject().apply {
            put("sdk", Build.VERSION.SDK_INT)
            put("model", "${Build.MANUFACTURER} ${Build.MODEL}")
        })
    }

    @Command
    fun shareText(invoke: Invoke) {
        val args = invoke.parseArgs(ShareTextArgs::class.java)
        activity.runOnUiThread {
            try {
                val send = Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    putExtra(Intent.EXTRA_TEXT, args.text)
                }
                activity.startActivity(Intent.createChooser(send, args.title.ifBlank { null }))
                invoke.resolve()
            } catch (e: Exception) {
                invoke.reject(e.message ?: "Could not share")
            }
        }
    }

    @Command
    fun openSettings(invoke: Invoke) {
        activity.runOnUiThread {
            try {
                activity.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", activity.packageName, null)))
                invoke.resolve()
            } catch (e: Exception) {
                invoke.reject(e.message ?: "Could not open settings")
            }
        }
    }

    // ---- Sign-in in a Custom Tab ------------------------------------------------------

    @Command
    fun authSession(invoke: Invoke) {
        val args = invoke.parseArgs(AuthArgs::class.java)
        activity.runOnUiThread {
            pendingAuth?.reject("cancelled")
            pendingAuth = invoke
            authOpenedAt = System.currentTimeMillis()
            try {
                CustomTabsIntent.Builder().setShowTitle(true).build().launchUrl(activity, Uri.parse(args.url))
            } catch (e: Exception) {
                pendingAuth = null
                invoke.reject(e.message ?: "Could not open the sign-in page")
            }
        }
    }

    override fun onResume() {
        super.onResume()
        // Back in the app without a callback: the person closed the sign-in page.
        if (pendingAuth != null && System.currentTimeMillis() - authOpenedAt > 1500) {
            Handler(Looper.getMainLooper()).postDelayed({
                pendingAuth?.let { pendingAuth = null; it.reject("cancelled") }
            }, 1200)
        }
    }

    @Command
    fun appleSignIn(invoke: Invoke) {
        invoke.reject("Sign in with Apple is on iPhone only")
    }

    /** iPhone only (Apple's own button); nothing to show on Android. */
    @Command
    fun appleButton(invoke: Invoke) {
        invoke.resolve()
    }

    // ---- Steps -------------------------------------------------------------------------

    @Command
    fun stepsToday(invoke: Invoke) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && getPermissionState("activity") != PermissionState.GRANTED) {
            requestPermissionForAlias("activity", invoke, "stepsPermissionDone")
            return
        }
        readSteps(invoke)
    }

    @PermissionCallback
    private fun stepsPermissionDone(invoke: Invoke) {
        if (getPermissionState("activity") == PermissionState.GRANTED) readSteps(invoke)
        else invoke.resolve(JSObject().apply { put("steps", 0); put("available", false); put("denied", true) })
    }

    private fun readSteps(invoke: Invoke) {
        val sm = activity.getSystemService(Context.SENSOR_SERVICE) as SensorManager
        val sensor = sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER)
        if (sensor == null) {
            invoke.resolve(JSObject().apply { put("steps", 0); put("available", false) })
            return
        }
        val handler = Handler(Looper.getMainLooper())
        var done = false
        val listener = object : SensorEventListener {
            override fun onSensorChanged(event: SensorEvent) {
                if (done) return
                done = true
                sm.unregisterListener(this)
                invoke.resolve(JSObject().apply { put("steps", todaysSteps(event.values[0])); put("available", true) })
            }
            override fun onAccuracyChanged(s: Sensor?, a: Int) {}
        }
        sm.registerListener(listener, sensor, SensorManager.SENSOR_DELAY_NORMAL)
        handler.postDelayed({
            if (!done) {
                done = true
                sm.unregisterListener(listener)
                val prefs = activity.getSharedPreferences("fittogether_steps", Context.MODE_PRIVATE)
                val today = LocalDate.now().toString()
                val steps = if (prefs.getString("day", "") == today) (prefs.getFloat("last", 0f) - prefs.getFloat("base", 0f)).toInt().coerceAtLeast(0) else 0
                invoke.resolve(JSObject().apply { put("steps", steps); put("available", true) })
            }
        }, 3000)
    }

    /**
     * The step counter counts from the last reboot. The first reading of a day sets that
     * day's starting point (steps since the last reading of the day before count as today's);
     * a reboot during the day keeps what was counted before it.
     */
    private fun todaysSteps(total: Float): Int {
        val prefs = activity.getSharedPreferences("fittogether_steps", Context.MODE_PRIVATE)
        val today = LocalDate.now().toString()
        var base = prefs.getFloat("base", total)
        val last = prefs.getFloat("last", total)
        val day = prefs.getString("day", null)
        if (day == null) base = total
        else if (day != today) base = if (total >= last) last else 0f
        else if (total < last) base -= last
        prefs.edit().putString("day", today).putFloat("base", base).putFloat("last", total).apply()
        return (total - base).toInt().coerceAtLeast(0)
    }

    // ---- Pro subscription (Google Play Billing) ---------------------------------------

    private var billing: BillingClient? = null
    private var pendingPurchase: Invoke? = null
    private val details = HashMap<String, ProductDetails>()

    private val purchasesListener = PurchasesUpdatedListener { result, purchases ->
        val inv = pendingPurchase ?: return@PurchasesUpdatedListener
        pendingPurchase = null
        when (result.responseCode) {
            BillingClient.BillingResponseCode.OK -> {
                val list = purchases.orEmpty()
                list.forEach { acknowledge(it) }
                inv.resolve(purchasesJson(list))
            }
            BillingClient.BillingResponseCode.USER_CANCELED -> inv.reject("cancelled")
            else -> inv.reject(result.debugMessage.ifBlank { "The purchase did not go through" })
        }
    }

    private fun withBilling(invoke: Invoke, block: (BillingClient) -> Unit) {
        val existing = billing
        if (existing != null && existing.isReady) {
            block(existing)
            return
        }
        val client = existing ?: BillingClient.newBuilder(activity)
            .setListener(purchasesListener)
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .enableAutoServiceReconnection()
            .build()
        billing = client
        client.startConnection(object : BillingClientStateListener {
            override fun onBillingSetupFinished(result: BillingResult) {
                if (result.responseCode == BillingClient.BillingResponseCode.OK) block(client)
                else invoke.reject(result.debugMessage.ifBlank { "Google Play billing is not available" })
            }
            override fun onBillingServiceDisconnected() {}
        })
    }

    @Command
    fun billingProducts(invoke: Invoke) {
        val args = invoke.parseArgs(ProductsArgs::class.java)
        withBilling(invoke) { client ->
            val products = args.ids.map {
                QueryProductDetailsParams.Product.newBuilder().setProductId(it).setProductType(BillingClient.ProductType.SUBS).build()
            }
            client.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(products).build()) { result, found ->
                if (result.responseCode != BillingClient.BillingResponseCode.OK) {
                    invoke.reject(result.debugMessage.ifBlank { "Could not load the plans" })
                    return@queryProductDetailsAsync
                }
                val out = JSArray()
                for (p in found.productDetailsList) {
                    details[p.productId] = p
                    for (offer in p.subscriptionOfferDetails.orEmpty()) {
                        val phases = offer.pricingPhases.pricingPhaseList
                        val paid = phases.lastOrNull() ?: continue
                        val trial = phases.firstOrNull { it.priceAmountMicros == 0L }
                        out.put(JSObject().apply {
                            put("id", p.productId)
                            put("basePlan", offer.basePlanId)
                            put("offerId", offer.offerId ?: "")
                            put("price", paid.formattedPrice)
                            put("period", paid.billingPeriod)
                            put("trial", trial?.billingPeriod ?: "")
                        })
                    }
                }
                invoke.resolve(JSObject().apply { put("plans", out) })
            }
        }
    }

    @Command
    fun billingPurchase(invoke: Invoke) {
        val args = invoke.parseArgs(PurchaseArgs::class.java)
        withBilling(invoke) { client ->
            val p = details[args.id]
            if (p == null) {
                invoke.reject("Load the plans first")
                return@withBilling
            }
            val offers = p.subscriptionOfferDetails.orEmpty().filter { it.basePlanId == args.basePlan }
            // Prefer an offer with a free trial when there is one, else the plain base plan.
            val offer = offers.firstOrNull { o -> o.pricingPhases.pricingPhaseList.any { it.priceAmountMicros == 0L } } ?: offers.firstOrNull()
            if (offer == null) {
                invoke.reject("That plan is not available")
                return@withBilling
            }
            val builder = BillingFlowParams.newBuilder().setProductDetailsParamsList(
                listOf(BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(p).setOfferToken(offer.offerToken).build())
            )
            if (args.account.isNotBlank()) builder.setObfuscatedAccountId(args.account.take(64))
            val params = builder.build()
            activity.runOnUiThread {
                pendingPurchase = invoke
                val r = client.launchBillingFlow(activity, params)
                if (r.responseCode != BillingClient.BillingResponseCode.OK) {
                    pendingPurchase = null
                    invoke.reject(r.debugMessage.ifBlank { "Could not start the purchase" })
                }
            }
        }
    }

    @Command
    fun billingRestore(invoke: Invoke) {
        withBilling(invoke) { client ->
            client.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build()) { result, purchases ->
                if (result.responseCode != BillingClient.BillingResponseCode.OK) {
                    invoke.reject(result.debugMessage.ifBlank { "Could not check purchases" })
                    return@queryPurchasesAsync
                }
                purchases.forEach { acknowledge(it) }
                invoke.resolve(purchasesJson(purchases))
            }
        }
    }

    private fun acknowledge(p: Purchase) {
        if (p.purchaseState == Purchase.PurchaseState.PURCHASED && !p.isAcknowledged) {
            billing?.acknowledgePurchase(AcknowledgePurchaseParams.newBuilder().setPurchaseToken(p.purchaseToken).build()) {}
        }
    }

    private fun purchasesJson(list: List<Purchase>): JSObject {
        val arr = JSArray()
        for (p in list) {
            arr.put(JSObject().apply {
                put("products", JSArray(p.products))
                put("token", p.purchaseToken)
                put("state", when (p.purchaseState) {
                    Purchase.PurchaseState.PURCHASED -> "purchased"
                    Purchase.PurchaseState.PENDING -> "pending"
                    else -> "unknown"
                })
                put("autoRenewing", p.isAutoRenewing)
                put("orderId", p.orderId ?: "")
            })
        }
        return JSObject().apply { put("purchases", arr); put("platform", "android") }
    }

    override fun onDestroy() {
        billing?.endConnection()
        super.onDestroy()
    }
}
