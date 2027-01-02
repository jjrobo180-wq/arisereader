// The Kindle Fridge Screen through Siri, Spotlight and the Shortcuts app (app only; AriseShortcuts.swift lists the
// phrases). Each one asks for the words, then opens the app with an arisetodo://kindle link that the web side carries
// out and confirms (client/src/lib/kindleLinks.ts):
//   "Leave a note on the Kindle in Todo Super App"     -> a note on the fridge screen
//   "Add to the Kindle list in Todo Super App"          -> the grocery list the Kindle shows
//   "Announce on the Kindle in Todo Super App"          -> huge on the Kindle until someone taps OK
import AppIntents
import Foundation

enum AriseKindleLink {
    /// arisetodo://kindle?do=note|add|announce&text=…
    static func url(_ what: String, _ text: String) -> URL {
        var parts = URLComponents()
        parts.scheme = "arisetodo"
        parts.host = "kindle"
        parts.queryItems = [URLQueryItem(name: "do", value: what), URLQueryItem(name: "text", value: text.trimmingCharacters(in: .whitespacesAndNewlines))]
        return parts.url ?? URL(string: "arisetodo://kindle")!
    }
}

@available(iOS 16.0, *)
struct KindleNoteIntent: AppIntent {
    static var title: LocalizedStringResource = "Leave a Note on the Kindle"
    static var description = IntentDescription("Puts a note on your Kindle Fridge Screen.")
    static var openAppWhenRun: Bool = true

    @Parameter(title: "Note", requestValueDialog: "What should the note say?")
    var note: String

    @MainActor
    func perform() async throws -> some IntentResult {
        AriseIntelligenceLink.open(AriseKindleLink.url("note", note))
        return .result()
    }
}

@available(iOS 16.0, *)
struct KindleAddIntent: AppIntent {
    static var title: LocalizedStringResource = "Add to the Kindle List"
    static var description = IntentDescription("Adds something to the shopping list your Kindle Fridge Screen shows.")
    static var openAppWhenRun: Bool = true

    @Parameter(title: "Item", requestValueDialog: "What should I add to the list?")
    var item: String

    @MainActor
    func perform() async throws -> some IntentResult {
        AriseIntelligenceLink.open(AriseKindleLink.url("add", item))
        return .result()
    }
}

@available(iOS 16.0, *)
struct KindleAnnounceIntent: AppIntent {
    static var title: LocalizedStringResource = "Announce on the Kindle"
    static var description = IntentDescription("Shows a message big on your Kindle Fridge Screen until someone taps OK.")
    static var openAppWhenRun: Bool = true

    @Parameter(title: "Message", requestValueDialog: "What should I announce?")
    var message: String

    @MainActor
    func perform() async throws -> some IntentResult {
        AriseIntelligenceLink.open(AriseKindleLink.url("announce", message))
        return .result()
    }
}
