import UIKit
import WebKit

/// iOS 26 draws a grey "scroll edge effect" band behind the clock (and above the Home bar) whenever the page has
/// scrolled under it. Over a dark hub it showed as a neutral grey strip (#191919) on top of the page's own colour
/// (the owner, Dec 12, 2026, after many tries). It used to be switched off only when the page sent a new backdrop
/// colour, so it came back after iOS re-applied it (relaunch, returning to the app, the page scrolling under the
/// clock). Now it is switched off as soon as the plugin loads, every time the app comes back, and again whenever the
/// page scrolls, so it can never come back.
final class AriseEdgeEffects: NSObject {
    private static var offsetWatch: NSKeyValueObservation?
    private static var insetWatch: NSKeyValueObservation?
    private static var activeWatch: NSObjectProtocol?

    /// Turns the top and bottom edge effects off on this scroll view (nothing to do before iOS 26).
    static func hide(_ scroll: UIScrollView?) {
        guard let scroll = scroll else { return }
        if #available(iOS 26.0, *) {
            if !scroll.topEdgeEffect.isHidden { scroll.topEdgeEffect.isHidden = true }
            if !scroll.bottomEdgeEffect.isHidden { scroll.bottomEdgeEffect.isHidden = true }
        }
    }

    static func install(on webView: WKWebView?) {
        DispatchQueue.main.async {
            guard let webView = webView else { return }
            let scroll = webView.scrollView
            hide(scroll)
            // Cheap: two flag checks per change, and only while the page scrolls or its insets change.
            offsetWatch = scroll.observe(\.contentOffset, options: [.new]) { view, _ in hide(view) }
            insetWatch = scroll.observe(\.adjustedContentInset, options: [.new]) { view, _ in hide(view) }
            if let old = activeWatch { NotificationCenter.default.removeObserver(old) }
            activeWatch = NotificationCenter.default.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak webView] _ in
                hide(webView?.scrollView)
            }
        }
    }
}
