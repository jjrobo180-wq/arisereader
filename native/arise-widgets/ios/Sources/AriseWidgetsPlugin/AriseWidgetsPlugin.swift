// Hands the widgets what to show. The app (JavaScript, client/src/lib/widgets.ts) sends up to three
// "slots"; they're saved where the widget extension can read them (an App Group named after the app's
// bundle id: group.<bundle id>) and the widgets are told to redraw.
//   publish({ slots: [{ title, value, detail?, tint?, until?, progress?, items? }] }) -> {}
//   takeActions() -> { actions: [{ id, action, amount, at, item? }] }   (taps on widget buttons and checklists)
//   startFocus({ id, title, minutes, tint? }) -> { startedAt, endsAt }    (the focus timer's Live Activity)
//   stopFocus() -> {}     focusState() -> { id?, title?, startedAt?, endsAt? }
//   setBadge({ count }) -> {}   (the number on the app icon: Life Score's things left to track today; 0 clears it)
import Foundation
import Security
import UserNotifications
import Capacitor
import UIKit
import WidgetKit
#if canImport(ActivityKit)
import ActivityKit

/// The focus timer on the Lock Screen and in the Dynamic Island. The widget extension
/// (native/widget-extension/AriseWidgets.swift) has the same struct and draws it: iOS matches them by name.
@available(iOS 16.1, *)
struct DuoFocusAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        var endsAt: Date
    }
    var taskId: String
    var title: String
    var tint: String
    var startedAt: Date
}
#endif

@objc(AriseWidgetsPlugin)
public class AriseWidgetsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AriseWidgetsPlugin"
    public let jsName = "AriseWidgets"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "publish", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "takeActions", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setBackdrop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "startFocus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopFocus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "focusState", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setBadge", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveSession", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "readSession", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearSession", returnType: CAPPluginReturnPromise)
    ]

    // MARK: The sign-in, kept in the iPhone's keychain
    // The web view's own storage (cookies, localStorage) is written to disk only now and then, so force-closing the
    // app or installing an update could lose it and sign the person out. The keychain keeps it for sure
    // (client/src/lib/nativeSession.ts). Signing out clears it.

    private var sessionQuery: [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "com.arisereader.arisetodo.session", kSecAttrAccount as String: "session"]
    }

    @objc func saveSession(_ call: CAPPluginCall) {
        guard let value = call.getString("value"), !value.isEmpty, value.count <= 20000, let data = value.data(using: .utf8) else { call.reject("Nothing to save."); return }
        let query = sessionQuery
        let update: [String: Any] = [kSecValueData as String: data, kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]
        var status = SecItemUpdate(query as CFDictionary, update as CFDictionary)
        if status == errSecItemNotFound {
            var add = query
            add[kSecValueData as String] = data
            add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
            status = SecItemAdd(add as CFDictionary, nil)
        }
        if status == errSecSuccess { call.resolve() } else { call.reject("The sign-in couldn't be kept (\(status)).") }
    }

    @objc func readSession(_ call: CAPPluginCall) {
        var read = sessionQuery
        read[kSecReturnData as String] = true
        read[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: CFTypeRef?
        if SecItemCopyMatching(read as CFDictionary, &out) == errSecSuccess, let data = out as? Data, let value = String(data: data, encoding: .utf8) {
            call.resolve(["value": value])
        } else {
            call.resolve([:])
        }
    }

    @objc func clearSession(_ call: CAPPluginCall) {
        SecItemDelete(sessionQuery as CFDictionary)
        call.resolve()
    }

    /// The red number on the app icon. iOS shows it only if notifications are allowed with badges.
    @objc func setBadge(_ call: CAPPluginCall) {
        let count = max(0, call.getInt("count") ?? 0)
        if #available(iOS 16.0, *) {
            UNUserNotificationCenter.current().setBadgeCount(count) { _ in call.resolve() }
        } else {
            DispatchQueue.main.async {
                UIApplication.shared.applicationIconBadgeNumber = count
                call.resolve()
            }
        }
    }

    override public func load() { AriseZoomLock.install(on: bridge?.webView) }

    private var defaults: UserDefaults? { UserDefaults(suiteName: "group." + (Bundle.main.bundleIdentifier ?? "")) }

    /// Saves slots by their id (a slot sent again replaces the old one; others stay) and redraws the widgets.
    /// Colors the areas around the page (behind the status bar and the Home indicator) to match the look.
    @objc func setBackdrop(_ call: CAPPluginCall) {
        let hex = (call.getString("color") ?? "").trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        guard hex.count == 6, let value = UInt32(hex, radix: 16) else { call.reject("Use a color like #2b2320."); return }
        let color = UIColor(red: CGFloat((value >> 16) & 255) / 255, green: CGFloat((value >> 8) & 255) / 255, blue: CGFloat(value & 255) / 255, alpha: 1)
        DispatchQueue.main.async { [weak self] in
            guard let webView = self?.bridge?.webView else { call.reject("The app isn't ready."); return }
            webView.isOpaque = false
            // iOS draws a soft fade under the clock and the Home bar over scrolling pages; on a dark page it showed as a
            // grey band (the owner, Dec 5, 2026). The strips are the page's own colour, so the fade is turned off.
            if #available(iOS 26.0, *) {
                webView.scrollView.topEdgeEffect.isHidden = true
                webView.scrollView.bottomEdgeEffect.isHidden = true
            }
            webView.backgroundColor = color
            webView.scrollView.backgroundColor = color
            webView.underPageBackgroundColor = color
            webView.superview?.backgroundColor = color
            self?.bridge?.viewController?.view.backgroundColor = color
            call.resolve()
        }
    }

    @objc func publish(_ call: CAPPluginCall) {
        guard let slots = call.getArray("slots") as? [[String: Any]], let defaults = defaults else {
            call.reject("The widgets' shared storage isn't available in this build.")
            return
        }
        var all: [String: Any] = [:]
        if let old = defaults.data(forKey: "slots"), let json = try? JSONSerialization.jsonObject(with: old) as? [String: Any] { all = json }
        for slot in slots {
            if let id = slot["id"] as? String, !id.isEmpty { all[id] = slot }
        }
        guard let data = try? JSONSerialization.data(withJSONObject: all) else {
            call.reject("slots must be plain data")
            return
        }
        defaults.set(data, forKey: "slots")
        if #available(iOS 14.0, *) { WidgetCenter.shared.reloadAllTimelines() }
        call.resolve()
    }

    /// The buttons tapped on a widget since the app last asked: [{ id, action, amount, at }], and the to-dos shared
    /// with "Share to Arise To Do" ({ id: "duo.share" or "duo.share.work", action: "add", item: JSON }). Clears them.
    @objc func takeActions(_ call: CAPPluginCall) {
        var pending: [[String: Any]] = []
        if let defaults = defaults {
            pending = (defaults.array(forKey: "pending") as? [[String: Any]]) ?? []
            defaults.removeObject(forKey: "pending")
        }
        pending += takeShared()
        call.resolve(["actions": pending])
    }

    /// What the share extension (native/share-extension) left in the keychain item the two share.
    private func takeShared() -> [[String: Any]] {
        let query: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "com.arisereader.arisetodo.share", kSecAttrAccount as String: "pending"]
        var read = query
        read[kSecReturnData as String] = true
        read[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: CFTypeRef?
        guard SecItemCopyMatching(read as CFDictionary, &out) == errSecSuccess, let data = out as? Data else { return [] }
        SecItemDelete(query as CFDictionary)
        return ((try? JSONSerialization.jsonObject(with: data)) as? [[String: Any]]) ?? []
    }

    // MARK: Focus timer (Live Activity)

    /// Starts the focus timer for a task (any timer already running ends first).
    @objc func startFocus(_ call: CAPPluginCall) {
        #if canImport(ActivityKit)
        guard #available(iOS 16.2, *) else { call.reject("The Lock Screen timer needs iOS 16.2 or newer."); return }
        guard ActivityAuthorizationInfo().areActivitiesEnabled else {
            call.reject("Live Activities are turned off for this app. Turn them on in Settings, then try again.")
            return
        }
        let id = String((call.getString("id") ?? "").prefix(120))
        let title = String((call.getString("title") ?? "Focus").prefix(80))
        let minutes = max(1, min(240, call.getDouble("minutes") ?? 25))
        let tint = call.getString("tint") ?? "#7c6cf0"
        let start = Date()
        let end = start.addingTimeInterval(minutes * 60)
        Task {
            for old in Activity<DuoFocusAttributes>.activities { await old.end(nil, dismissalPolicy: .immediate) }
            do {
                _ = try Activity.request(attributes: DuoFocusAttributes(taskId: id, title: title, tint: tint, startedAt: start),
                                         content: ActivityContent(state: DuoFocusAttributes.ContentState(endsAt: end), staleDate: end),
                                         pushType: nil)
                call.resolve(["startedAt": start.timeIntervalSince1970 * 1000, "endsAt": end.timeIntervalSince1970 * 1000])
            } catch {
                call.reject("The Lock Screen timer couldn't start: \(error.localizedDescription)")
            }
        }
        #else
        call.reject("The Lock Screen timer isn't in this build.")
        #endif
    }

    /// Ends the focus timer (and takes it off the Lock Screen and the Dynamic Island).
    @objc func stopFocus(_ call: CAPPluginCall) {
        #if canImport(ActivityKit)
        guard #available(iOS 16.2, *) else { call.resolve(); return }
        Task {
            for a in Activity<DuoFocusAttributes>.activities { await a.end(nil, dismissalPolicy: .immediate) }
            call.resolve()
        }
        #else
        call.resolve()
        #endif
    }

    /// The focus timer that's running, if any.
    @objc func focusState(_ call: CAPPluginCall) {
        #if canImport(ActivityKit)
        guard #available(iOS 16.2, *), let a = Activity<DuoFocusAttributes>.activities.first(where: { $0.activityState == .active || $0.activityState == .stale }) else { call.resolve([:]); return }
        call.resolve(["id": a.attributes.taskId, "title": a.attributes.title,
                      "startedAt": a.attributes.startedAt.timeIntervalSince1970 * 1000,
                      "endsAt": a.content.state.endsAt.timeIntervalSince1970 * 1000])
        #else
        call.resolve([:])
        #endif
    }
}
