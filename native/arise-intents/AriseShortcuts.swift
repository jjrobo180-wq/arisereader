// Arise Intelligence through Siri, Spotlight, the Action Button and the Shortcuts app (app only).
//   "Hey Siri, ask Todo Super App"            -> Siri asks what you want to know, then the app opens and answers out loud
//   "Hey Siri, talk to Todo Super App"        -> the app opens in talk mode (it listens, answers out loud, listens again)
//   "Open Arise Intelligence in Todo Super App"
// Siri also knows the app as "Arise" and "Arise Intelligence" (INAlternativeAppNames, arisetodo/ios-app/configure-ios.py).
import AppIntents
import Foundation

@available(iOS 16.0, *)
struct AskAriseIntelligenceIntent: AppIntent {
    static var title: LocalizedStringResource = "Ask Arise Intelligence"
    static var description = IntentDescription("Ask Arise Intelligence anything. It knows your to-dos, calendar, food, workouts, sleep, money and plugins, and can change them for you.")
    static var openAppWhenRun: Bool = true

    @Parameter(title: "Question", requestValueDialog: "What do you want to ask Arise Intelligence?")
    var question: String

    @MainActor
    func perform() async throws -> some IntentResult {
        AriseIntelligenceLink.open(AriseIntelligenceLink.url(question: question))
        return .result()
    }
}

@available(iOS 16.0, *)
struct TalkToAriseIntelligenceIntent: AppIntent {
    static var title: LocalizedStringResource = "Talk to Arise Intelligence"
    static var description = IntentDescription("Opens Arise Intelligence in talk mode: say what you want, hear the answer, keep talking.")
    static var openAppWhenRun: Bool = true

    @MainActor
    func perform() async throws -> some IntentResult {
        AriseIntelligenceLink.open(AriseIntelligenceLink.url(talk: true))
        return .result()
    }
}

@available(iOS 17.0, *)
struct AriseIntelligenceShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: AskAriseIntelligenceIntent(),
            phrases: [
                "Ask \(.applicationName)",
                "Ask \(.applicationName) a question",
                "Ask Arise Intelligence in \(.applicationName)",
            ],
            shortTitle: "Ask Arise Intelligence",
            systemImageName: "sparkles"
        )
        AppShortcut(
            intent: TalkToAriseIntelligenceIntent(),
            phrases: [
                "Talk to \(.applicationName)",
                "Start talking to \(.applicationName)",
                "Talk to Arise Intelligence in \(.applicationName)",
            ],
            shortTitle: "Talk to Arise Intelligence",
            systemImageName: "waveform"
        )
        AppShortcut(
            intent: KindleAddIntent(),
            phrases: [
                "Add to the Kindle list in \(.applicationName)",
                "Add to my Kindle list in \(.applicationName)",
            ],
            shortTitle: "Add to the Kindle List",
            systemImageName: "cart.badge.plus"
        )
        AppShortcut(
            intent: KindleNoteIntent(),
            phrases: [
                "Leave a note on the Kindle in \(.applicationName)",
                "Leave a Kindle note in \(.applicationName)",
            ],
            shortTitle: "Note on the Kindle",
            systemImageName: "note.text"
        )
        AppShortcut(
            intent: KindleAnnounceIntent(),
            phrases: [
                "Announce on the Kindle in \(.applicationName)",
                "Make a Kindle announcement in \(.applicationName)",
            ],
            shortTitle: "Announce on the Kindle",
            systemImageName: "megaphone"
        )
        AppShortcut(
            intent: OpenAriseIntelligenceIntent(),
            phrases: [
                "Open Arise Intelligence in \(.applicationName)",
            ],
            shortTitle: "Open Arise Intelligence",
            systemImageName: "bubble.left.and.text.bubble.right"
        )
    }
}
