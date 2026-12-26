// Opens Arise Intelligence (the app's AI chat) from outside the app: the Control Center and Lock Screen button
// (native/widget-extension), Siri, Spotlight, the Action Button and the Shortcuts app (AriseShortcuts.swift).
// This file is built into both the app and its widget extension: a control that opens the app needs its intent in
// both, and it runs in the app. The web side picks the link up (client/src/lib/duoLinks.ts listenForAiLinks).
import AppIntents
import Foundation
#if canImport(Capacitor)
import Capacitor
import UIKit
#endif

enum AriseIntelligenceLink {
    /// arisetodo://ai with what to do: a question to send now (q + send), talk mode (talk), read the answer aloud (voice).
    static func url(question: String = "", talk: Bool = false) -> URL {
        var parts = URLComponents()
        parts.scheme = "arisetodo"
        parts.host = "ai"
        var items: [URLQueryItem] = []
        let q = question.trimmingCharacters(in: .whitespacesAndNewlines)
        if !q.isEmpty { items += [URLQueryItem(name: "q", value: q), URLQueryItem(name: "send", value: "1"), URLQueryItem(name: "voice", value: "1")] }
        if talk { items.append(URLQueryItem(name: "talk", value: "1")) }
        parts.queryItems = items.isEmpty ? nil : items
        return parts.url ?? URL(string: "arisetodo://ai")!
    }

    /// Hands the link to the app's web side, the same way an arisetodo:// link from a widget arrives.
    static func open(_ url: URL) {
        #if canImport(Capacitor)
        DispatchQueue.main.async {
            _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, open: url, options: [:])
        }
        #endif
    }
}

@available(iOS 16.0, *)
struct OpenAriseIntelligenceIntent: AppIntent {
    static var title: LocalizedStringResource = "Open Arise Intelligence"
    static var description = IntentDescription("Opens Arise Intelligence, ready to listen.")
    static var openAppWhenRun: Bool = true

    @MainActor
    func perform() async throws -> some IntentResult {
        AriseIntelligenceLink.open(AriseIntelligenceLink.url(talk: true))
        return .result()
    }
}
