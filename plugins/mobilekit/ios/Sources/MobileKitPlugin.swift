import AuthenticationServices
import CoreMotion
import StoreKit
import SwiftRs
import Tauri
import UIKit
import WebKit

class BarsArgs: Decodable {
  let dark: Bool
}

class AwakeArgs: Decodable {
  let on: Bool
}

class OpenUrlArgs: Decodable {
  let url: String
}

class ShareTextArgs: Decodable {
  let text: String
  let title: String?
}

class AuthArgs: Decodable {
  let url: String
  let scheme: String?
}

class AppleArgs: Decodable {
  let nonce: String
}

class AppleButtonArgs: Decodable {
  let show: Bool
  let x: Double?
  let y: Double?
  let width: Double?
  let height: Double?
  let radius: Double?
}

class AnalyticsEventArgs: Decodable {
  let name: String
  let params: [String: String]?
}

class AnalyticsScreenArgs: Decodable {
  let name: String
}

class AnalyticsConsentArgs: Decodable {
  let enabled: Bool
}

/// Anonymous usage stats. Firebase is linked into the app target (scripts/ios-setup.rb adds the
/// package and force-loads it), not into this plugin, so it is reached through the Objective-C runtime.
/// Without Firebase in the app every call here does nothing.
enum UsageStats {
  static var ready = false

  static func start() {
    guard Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist") != nil,
      let app = NSClassFromString("FIRApp") as? NSObject.Type,
      NSClassFromString("FIRAnalytics") != nil
    else { return }
    if app.perform(NSSelectorFromString("defaultApp")) == nil {
      _ = app.perform(NSSelectorFromString("configure"))
    }
    ready = true
  }

  static func log(_ name: String, _ params: [String: String]?) {
    guard ready, let a = NSClassFromString("FIRAnalytics") as? NSObject.Type else { return }
    _ = a.perform(NSSelectorFromString("logEventWithName:parameters:"), with: name, with: params)
  }

  static func setEnabled(_ on: Bool) {
    guard ready, let a: AnyClass = NSClassFromString("FIRAnalytics") else { return }
    let sel = NSSelectorFromString("setAnalyticsCollectionEnabled:")
    guard let m = class_getClassMethod(a, sel) else { return }
    typealias Fn = @convention(c) (AnyClass, Selector, Bool) -> Void
    unsafeBitCast(method_getImplementation(m), to: Fn.self)(a, sel, on)
  }
}

struct Tapped: Encodable {}

class ProductsArgs: Decodable {
  let ids: [String]
}

class PurchaseArgs: Decodable {
  let id: String
  let basePlan: String?
  /// The signed-in user's id, sent to Apple as the appAccountToken; the server checks it.
  let account: String?
}

struct DeviceInfo: Encodable {
  let sdk: Int
  let model: String
}

struct Layout: Encodable {
  let top: Double
  let bottom: Double
  let banner: Double
}

struct AuthResult: Encodable {
  let url: String
}

struct AppleResult: Encodable {
  let idToken: String
  let givenName: String?
  let familyName: String?
}

struct Steps: Encodable {
  let steps: Int
  let available: Bool
  let denied: Bool?
}

struct Plan: Encodable {
  let id: String
  let basePlan: String
  let offerId: String
  let price: String
  let period: String
  let trial: String
}

struct Plans: Encodable {
  let plans: [Plan]
}

struct Purchase: Encodable {
  let products: [String]
  let token: String  // the signed transaction (JWS); the server checks Apple's signature
  let state: String
  let autoRenewing: Bool
  let orderId: String
}

struct Purchases: Encodable {
  let purchases: [Purchase]
  let platform: String
}

/// Native helpers for FitTogether's web screens: safe-area layout, share sheet, sign-in in
/// a system browser sheet, Sign in with Apple, today's steps from the motion chip, and
/// App Store subscriptions (StoreKit 2).
class MobileKitPlugin: Plugin, ASWebAuthenticationPresentationContextProviding,
  ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding
{
  weak var webView: WKWebView?
  var appleButtonView: ASAuthorizationAppleIDButton?
  var authSession: ASWebAuthenticationSession?
  var appleInvoke: Invoke?
  let pedometer = CMPedometer()
  var updates: Task<Void, Never>?

  @objc public override func load(webview: WKWebView) {
    self.webView = webview
    // Anonymous usage stats. Firebase reads GoogleService-Info.plist from the app bundle; the
    // app's Info.plist turns off IDFV, ad signals and ad-network registration.
    UsageStats.start()
    // Renewals and purchases made on another device arrive here; finish them so StoreKit
    // stops re-sending them. The app checks Pro with the server on the next restore.
    updates = Task.detached {
      for await result in Transaction.updates {
        if case .verified(let t) = result { await t.finish() }
      }
    }
    NotificationCenter.default.addObserver(
      forName: UIApplication.keyboardWillChangeFrameNotification, object: nil, queue: .main
    ) { [weak self] _ in self?.sendLayout() }
  }

  func window() -> UIWindow {
    if let w = webView?.window { return w }
    let scene = UIApplication.shared.connectedScenes.first as? UIWindowScene
    return scene?.windows.first ?? UIWindow()
  }

  func layout() -> Layout {
    let insets = webView?.window?.safeAreaInsets ?? .zero
    return Layout(top: Double(insets.top), bottom: Double(insets.bottom), banner: 0)
  }

  func sendLayout() {
    try? trigger("layout", data: layout())
  }

  // ---- Usage stats ----------------------------------------------------------------------

  @objc public func analyticsEvent(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(AnalyticsEventArgs.self)
    UsageStats.log(args.name, args.params)
    invoke.resolve()
  }

  @objc public func analyticsScreen(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(AnalyticsScreenArgs.self)
    UsageStats.log("screen_view", ["screen_name": args.name, "screen_class": args.name])
    invoke.resolve()
  }

  @objc public func analyticsConsent(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(AnalyticsConsentArgs.self)
    UsageStats.setEnabled(args.enabled)
    invoke.resolve()
  }

  @objc public func getLayout(_ invoke: Invoke) {
    DispatchQueue.main.async { invoke.resolve(self.layout()) }
  }

  /// Status bar text colour follows the view controller; the teal workout screen wants light text.
  @objc public func setSystemBars(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(BarsArgs.self)
    DispatchQueue.main.async {
      self.manager.viewController?.overrideUserInterfaceStyle = args.dark ? .dark : .light
      self.manager.viewController?.setNeedsStatusBarAppearanceUpdate()
      invoke.resolve()
    }
  }

  /// The App Store's rating prompt. Apple decides whether it appears, so this always resolves.
  @objc public func requestReview(_ invoke: Invoke) throws {
    DispatchQueue.main.async {
      if let scene = UIApplication.shared.connectedScenes
        .first(where: { $0.activationState == .foregroundActive }) as? UIWindowScene
      {
        if #available(iOS 16.0, *) {
          AppStore.requestReview(in: scene)
        } else {
          SKStoreReviewController.requestReview(in: scene)
        }
      }
      invoke.resolve()
    }
  }

  @objc public func keepAwake(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(AwakeArgs.self)
    DispatchQueue.main.async {
      UIApplication.shared.isIdleTimerDisabled = args.on
      invoke.resolve()
    }
  }

  @objc public func deviceInfo(_ invoke: Invoke) {
    invoke.resolve(DeviceInfo(sdk: 0, model: UIDevice.current.model))
  }

  @objc public func shareText(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(ShareTextArgs.self)
    DispatchQueue.main.async {
      guard let vc = self.manager.viewController else {
        invoke.reject("The app view is not ready yet")
        return
      }
      let sheet = UIActivityViewController(activityItems: [args.text], applicationActivities: nil)
      sheet.popoverPresentationController?.sourceView = vc.view
      sheet.popoverPresentationController?.sourceRect = CGRect(
        x: vc.view.bounds.midX, y: vc.view.bounds.maxY - 80, width: 1, height: 1)
      vc.present(sheet, animated: true)
      invoke.resolve()
    }
  }

  /// Opens a web page (a recommended product) in Safari. https only.
  @objc public func openUrl(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(OpenUrlArgs.self)
    guard args.url.hasPrefix("https://"), let url = URL(string: args.url) else {
      invoke.reject("Only https links can be opened")
      return
    }
    DispatchQueue.main.async {
      UIApplication.shared.open(url)
      invoke.resolve()
    }
  }

  @objc public func openSettings(_ invoke: Invoke) {
    DispatchQueue.main.async {
      if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
      invoke.resolve()
    }
  }

  // MARK: sign-in

  func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
    return window()
  }

  func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
    return window()
  }

  /// Opens the provider's sign-in page (Google, through Supabase) in Apple's browser sheet and
  /// hands back the fittogether://auth address it returns to.
  @objc public func authSession(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(AuthArgs.self)
    guard let url = URL(string: args.url), url.scheme == "https" else {
      invoke.reject("Bad sign-in address")
      return
    }
    DispatchQueue.main.async {
      let s = ASWebAuthenticationSession(url: url, callbackURLScheme: args.scheme ?? "fittogether") {
        callback, error in
        self.authSession = nil
        if let callback = callback {
          invoke.resolve(AuthResult(url: callback.absoluteString))
        } else if let e = error as? ASWebAuthenticationSessionError, e.code == .canceledLogin {
          invoke.reject("cancelled")
        } else {
          invoke.reject(error?.localizedDescription ?? "Sign-in didn't finish")
        }
      }
      s.presentationContextProvider = self
      s.prefersEphemeralWebBrowserSession = false
      self.authSession = s
      if !s.start() { invoke.reject("Couldn't open the sign-in page") }
    }
  }

  /// Native Sign in with Apple. The nonce is the SHA-256 of a random string the app keeps;
  /// Supabase checks the raw string against the token.
  @objc public func appleSignIn(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(AppleArgs.self)
    DispatchQueue.main.async {
      let request = ASAuthorizationAppleIDProvider().createRequest()
      request.requestedScopes = [.fullName, .email]
      request.nonce = args.nonce
      let c = ASAuthorizationController(authorizationRequests: [request])
      c.delegate = self
      c.presentationContextProvider = self
      self.appleInvoke = invoke
      c.performRequests()
    }
  }

  /// Apple's own "Continue with Apple" button, drawn by iOS over the web page at the place the
  /// welcome screen keeps free for it (Apple asks apps to use its button). A tap is sent to the
  /// page as an `appleButton` event; the page then calls apple_sign_in.
  @objc public func appleButton(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(AppleButtonArgs.self)
    DispatchQueue.main.async {
      guard args.show, let webView = self.webView else {
        self.appleButtonView?.removeFromSuperview()
        self.appleButtonView = nil
        invoke.resolve()
        return
      }
      let b: ASAuthorizationAppleIDButton
      if let existing = self.appleButtonView {
        b = existing
      } else {
        b = ASAuthorizationAppleIDButton(authorizationButtonType: .continue, authorizationButtonStyle: .whiteOutline)
        b.addTarget(self, action: #selector(self.appleButtonTapped), for: .touchUpInside)
        webView.addSubview(b)
        self.appleButtonView = b
      }
      b.cornerRadius = CGFloat(args.radius ?? 14)
      b.frame = CGRect(x: args.x ?? 0, y: args.y ?? 0, width: args.width ?? 300, height: args.height ?? 50)
      invoke.resolve()
    }
  }

  @objc func appleButtonTapped() {
    try? trigger("appleButton", data: Tapped())
  }

  func authorizationController(
    controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization
  ) {
    defer { appleInvoke = nil }
    guard let cred = authorization.credential as? ASAuthorizationAppleIDCredential,
      let data = cred.identityToken, let token = String(data: data, encoding: .utf8)
    else {
      appleInvoke?.reject("Apple didn't send a sign-in token")
      return
    }
    appleInvoke?.resolve(
      AppleResult(idToken: token, givenName: cred.fullName?.givenName, familyName: cred.fullName?.familyName))
  }

  func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
    defer { appleInvoke = nil }
    if let e = error as? ASAuthorizationError, e.code == .canceled {
      appleInvoke?.reject("cancelled")
    } else {
      appleInvoke?.reject(error.localizedDescription)
    }
  }

  // MARK: steps

  /// Steps since midnight from the phone's motion chip. iOS asks for Motion & Fitness access
  /// the first time.
  @objc public func stepsToday(_ invoke: Invoke) {
    guard CMPedometer.isStepCountingAvailable() else {
      invoke.resolve(Steps(steps: 0, available: false, denied: nil))
      return
    }
    let status = CMPedometer.authorizationStatus()
    if status == .denied || status == .restricted {
      invoke.resolve(Steps(steps: 0, available: false, denied: true))
      return
    }
    let start = Calendar.current.startOfDay(for: Date())
    pedometer.queryPedometerData(from: start, to: Date()) { data, error in
      if let data = data {
        invoke.resolve(Steps(steps: data.numberOfSteps.intValue, available: true, denied: nil))
      } else if let e = error as NSError?, e.code == Int(CMErrorMotionActivityNotAuthorized.rawValue) {
        invoke.resolve(Steps(steps: 0, available: false, denied: true))
      } else {
        invoke.resolve(Steps(steps: 0, available: false, denied: nil))
      }
    }
  }

  // MARK: subscriptions (StoreKit 2)

  func periodText(_ p: Product.SubscriptionPeriod) -> String {
    let unit: String
    switch p.unit {
    case .day: unit = "D"
    case .week: unit = "W"
    case .month: unit = "M"
    case .year: unit = "Y"
    @unknown default: unit = "M"
    }
    return "P\(p.value)\(unit)"  // ISO 8601, like Google Play's billing periods
  }

  @objc public func billingProducts(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(ProductsArgs.self)
    Task {
      do {
        let products = try await Product.products(for: args.ids)
        var plans: [Plan] = []
        for p in products {
          let sub = p.subscription
          var trial = ""
          if let intro = sub?.introductoryOffer, intro.paymentMode == .freeTrial,
            await sub?.isEligibleForIntroOffer ?? false
          {
            trial = periodText(intro.period)
          }
          plans.append(
            Plan(
              id: p.id, basePlan: p.id, offerId: "", price: p.displayPrice,
              period: sub.map { periodText($0.subscriptionPeriod) } ?? "", trial: trial))
        }
        invoke.resolve(Plans(plans: plans))
      } catch {
        invoke.reject(error.localizedDescription)
      }
    }
  }

  func describe(_ t: Transaction, jws: String) -> Purchase {
    return Purchase(
      products: [t.productID], token: jws, state: t.revocationDate == nil ? "purchased" : "revoked",
      autoRenewing: true, orderId: String(t.originalID))
  }

  @objc public func billingPurchase(_ invoke: Invoke) throws {
    let args = try invoke.parseArgs(PurchaseArgs.self)
    Task {
      do {
        guard let product = try await Product.products(for: [args.id]).first else {
          invoke.reject("This plan isn't available in your App Store yet")
          return
        }
        var options: Set<Product.PurchaseOption> = []
        if let a = args.account, let token = UUID(uuidString: a) { options.insert(.appAccountToken(token)) }
        let result: Product.PurchaseResult
        if #available(iOS 17.0, *), let scene = await MainActor.run(body: { self.window().windowScene }) {
          result = try await product.purchase(confirmIn: scene, options: options)
        } else {
          result = try await product.purchase(options: options)
        }
        switch result {
        case .success(let verification):
          guard case .verified(let t) = verification else {
            invoke.reject("The App Store couldn't verify this purchase")
            return
          }
          await t.finish()
          invoke.resolve(Purchases(purchases: [describe(t, jws: verification.jwsRepresentation)], platform: "ios"))
        case .userCancelled:
          invoke.reject("cancelled")
        case .pending:
          invoke.reject("Your purchase is waiting for approval")
        @unknown default:
          invoke.reject("The purchase didn't finish")
        }
      } catch {
        invoke.reject(error.localizedDescription)
      }
    }
  }

  @objc public func billingRestore(_ invoke: Invoke) {
    Task {
      try? await AppStore.sync()
      var out: [Purchase] = []
      for await result in Transaction.currentEntitlements {
        if case .verified(let t) = result, t.productType == .autoRenewable {
          out.append(describe(t, jws: result.jwsRepresentation))
        }
      }
      invoke.resolve(Purchases(purchases: out, platform: "ios"))
    }
  }
}

@_cdecl("init_plugin_mobilekit")
func initPlugin() -> Plugin {
  return MobileKitPlugin()
}
