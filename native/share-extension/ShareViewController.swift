// "Share to Todo Super App": the iPhone share sheet's Todo Super App button (a share extension, bundle id
// com.arisereader.arisetodo.share, added by .github/scripts/add_share_extension.rb).
//
// Share a screenshot of a text, an email or anything else (or some text, or a link) and it:
//   1. reads the words in the picture on the phone (Apple's text recognition; nothing is uploaded),
//   2. finds the to-dos and when they're due: Apple's on-device model on iPhones that have Apple Intelligence,
//      otherwise the same rules the app uses (shared/shareTodos.ts, bundled as ShareTodos.js and run here with
//      JavaScriptCore). Dates and times are always read by those rules, so they mean the same everywhere,
//   3. shows them to check over (edit a title, change the day, untick one, pick LifeHub or WorkHub),
//   4. leaves them for the app as taps with id "duo.share" or "duo.share.work", like the widgets' taps, in a
//      keychain item the two share (SharedPending below). The app adds them to the list the moment it's open
//      or next opened (AriseWidgets.takeActions → client/src/lib/widgets.ts → AriseTodo / TeacherHub).
import UIKit
import SwiftUI
import Vision
import JavaScriptCore
import UniformTypeIdentifiers
import Security
#if canImport(FoundationModels)
import FoundationModels
#endif

@objc(ShareViewController)
final class ShareViewController: UIViewController {
    private let model = ShareModel()

    override func viewDidLoad() {
        super.viewDidLoad()
        let sheet = ShareSheet(model: model, close: { [weak self] in self?.close() })
        let host = UIHostingController(rootView: sheet)
        addChild(host)
        host.view.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(host.view)
        NSLayoutConstraint.activate([
            host.view.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            host.view.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            host.view.topAnchor.constraint(equalTo: view.topAnchor),
            host.view.bottomAnchor.constraint(equalTo: view.bottomAnchor),
        ])
        host.didMove(toParent: self)
        let items = (extensionContext?.inputItems as? [NSExtensionItem]) ?? []
        model.load(items)
    }

    private func close() {
        extensionContext?.completeRequest(returningItems: nil, completionHandler: nil)
    }
}

// MARK: - The rules from the app (shared/shareTodos.ts), run with JavaScriptCore

final class ShareRules {
    private let api: JSValue?

    init() {
        let context = JSContext()
        if let url = Bundle.main.url(forResource: "ShareTodos", withExtension: "js"),
           let source = try? String(contentsOf: url, encoding: .utf8) {
            context?.evaluateScript(source)
        }
        api = context?.objectForKeyedSubscript("AriseShare")
    }

    private func call(_ name: String, _ args: [Any]) -> JSValue? {
        guard let api = api, !api.isUndefined else { return nil }
        return api.invokeMethod(name, withArguments: args)
    }

    func extract(_ text: String, today: String, hour: Int) -> [[String: Any]] {
        (call("extract", [text, today, hour])?.toArray() as? [[String: Any]]) ?? []
    }

    func when(_ words: String, today: String, hour: Int) -> (due: String, time: String) {
        let d = (call("parseWhen", [words, today, hour])?.toDictionary() as? [String: Any]) ?? [:]
        return ((d["due"] as? String) ?? "", (d["time"] as? String) ?? "")
    }

    func label(due: String, time: String, today: String) -> String {
        call("label", [due, time, today])?.toString() ?? (due.isEmpty ? "No date" : due)
    }

    func cleanTitle(_ title: String) -> String {
        let t = call("cleanTitle", [title])?.toString() ?? title
        return t.isEmpty ? title : t
    }

    func fallback(_ text: String) -> String {
        call("fallbackTitle", [text])?.toString() ?? "Look at the screenshot I shared"
    }
}

// MARK: - Apple's on-device model (iPhones with Apple Intelligence)

#if canImport(FoundationModels)
@available(iOS 26.0, *)
@Generable
struct FoundTodo {
    @Guide(description: "What the reader needs to do, starting with a verb, under 10 words. Example: Send Ms. Lee the field trip form")
    var title: String
    @Guide(description: "The exact words from the text that say when it's due or happens, like 'Friday', 'tomorrow at 3pm' or 'Dec 4'. Empty when the text doesn't say.")
    var when: String
}

@available(iOS 26.0, *)
@Generable
struct FoundTodos {
    @Guide(description: "Every task, errand, reply, deadline or event the reader of this message needs to act on or remember. Empty when there's nothing to do.")
    var todos: [FoundTodo]
}

@available(iOS 26.0, *)
enum OnDeviceModel {
    static var ready: Bool {
        if case .available = SystemLanguageModel.default.availability { return true }
        return false
    }

    static func todos(in text: String) async -> [FoundTodo]? {
        guard ready else { return nil }
        let session = LanguageModelSession(instructions: """
        You turn a screenshot of a text message, an email or a web page into a short to-do list for the person \
        who received it. Only include things they need to do, reply to, buy, pay, bring, sign, attend or remember. \
        Skip greetings, small talk, sign-offs, ads and the phone's own words (the clock, "Delivered", buttons).
        """)
        do {
            let reply = try await session.respond(to: String(text.prefix(6000)), generating: FoundTodos.self)
            return reply.content.todos
        } catch {
            return nil
        }
    }
}
#endif

// MARK: - What the sheet shows

struct FoundItem: Identifiable {
    let id = UUID()
    var title: String
    var due: String
    var time: String
    var on = true
}

@MainActor
final class ShareModel: ObservableObject {
    enum Stage { case reading, ready, saved, failed }

    @Published var stage: Stage = .reading
    @Published var items: [FoundItem] = []
    @Published var words = ""
    @Published var hub = "life"
    @Published var picture: UIImage?
    @Published var note = ""
    @Published var byModel = false

    let rules = ShareRules()
    private var link = ""
    private var source = "Share"

    var today: String { Self.day(Date()) }
    var hour: Int { Calendar.current.component(.hour, from: Date()) }
    var chosen: [FoundItem] { items.filter { $0.on && !$0.title.trimmingCharacters(in: .whitespaces).isEmpty } }

    static func day(_ d: Date) -> String {
        let c = Calendar.current.dateComponents([.year, .month, .day], from: d)
        return String(format: "%04d-%02d-%02d", c.year ?? 2026, c.month ?? 1, c.day ?? 1)
    }

    func load(_ inputs: [NSExtensionItem]) {
        Task {
            var texts: [String] = []
            var images: [UIImage] = []
            for input in inputs {
                for provider in input.attachments ?? [] {
                    if provider.hasItemConformingToTypeIdentifier(UTType.image.identifier) {
                        if let image = await Self.image(provider) { images.append(image) }
                    } else if provider.hasItemConformingToTypeIdentifier(UTType.url.identifier) {
                        if let url = await Self.url(provider) {
                            if url.isFileURL, let text = try? String(contentsOf: url, encoding: .utf8) { texts.append(text) }
                            else if !url.isFileURL { link = url.absoluteString }
                        }
                    } else if provider.hasItemConformingToTypeIdentifier(UTType.plainText.identifier) {
                        if let text = await Self.text(provider) { texts.append(text) }
                    }
                }
                if let shared = input.attributedContentText?.string, !shared.isEmpty, !texts.contains(shared) { texts.append(shared) }
            }
            picture = images.first
            source = images.isEmpty ? (link.isEmpty ? "Shared text" : "Shared link") : "Screenshot"
            for image in images.prefix(5) { texts.append(await Self.read(image)) }
            words = texts.joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
            await find()
        }
    }

    private func find() async {
        let text = words
        var found: [FoundItem] = []
        #if canImport(FoundationModels)
        if #available(iOS 26.0, *), !text.isEmpty, let todos = await OnDeviceModel.todos(in: text) {
            byModel = true
            for t in todos {
                let title = rules.cleanTitle(t.title.trimmingCharacters(in: .whitespacesAndNewlines))
                guard !title.isEmpty else { continue }
                let w = rules.when(t.when, today: today, hour: hour)
                found.append(FoundItem(title: title, due: w.due, time: w.time))
            }
        }
        #endif
        if !byModel && !text.isEmpty {
            found = rules.extract(text, today: today, hour: hour).compactMap { d in
                guard let title = d["title"] as? String, !title.isEmpty else { return nil }
                return FoundItem(title: title, due: (d["due"] as? String) ?? "", time: (d["time"] as? String) ?? "")
            }
        }
        if found.isEmpty {
            // Nothing looked like a to-do: one to-do from the first line (or the link), ticked, to edit.
            let title = !link.isEmpty && text.isEmpty ? "Look at this link" : rules.fallback(text)
            found = [FoundItem(title: title, due: "", time: "")]
        }
        items = Array(found.prefix(12))
        stage = text.isEmpty && link.isEmpty ? .failed : .ready
    }

    func label(_ item: FoundItem) -> String { rules.label(due: item.due, time: item.time, today: today) }

    func setDay(_ id: UUID, plusDays: Int?) {
        guard let i = items.firstIndex(where: { $0.id == id }) else { return }
        if let n = plusDays, let d = Calendar.current.date(byAdding: .day, value: n, to: Date()) { items[i].due = Self.day(d) }
        else { items[i].due = ""; items[i].time = "" }
    }

    func setDate(_ id: UUID, _ date: Date) {
        guard let i = items.firstIndex(where: { $0.id == id }) else { return }
        items[i].due = Self.day(date)
    }

    /// Leaves the to-dos for the app: in a keychain item the app and this extension share (the extension's only
    /// keychain group, <team>.com.arisereader.arisetodo.shared). The app's AriseWidgets.takeActions reads it with
    /// the widgets' taps, adds the to-dos and clears it.
    func save() {
        var pending = SharedPending.read()
        let now = Date().timeIntervalSince1970 * 1000
        var notes = note.trimmingCharacters(in: .whitespacesAndNewlines)
        if !link.isEmpty { notes = notes.isEmpty ? link : notes + "\n" + link }
        for item in chosen {
            let todo: [String: Any] = [
                "title": item.title.trimmingCharacters(in: .whitespacesAndNewlines),
                "due": item.due, "time": item.time, "notes": notes, "source": source,
            ]
            guard let data = try? JSONSerialization.data(withJSONObject: todo), let json = String(data: data, encoding: .utf8) else { continue }
            pending.append(["id": hub == "work" ? "duo.share.work" : "duo.share", "action": "add", "item": json, "amount": 0, "at": now])
        }
        stage = SharedPending.write(Array(pending.suffix(100))) ? .saved : .failed
    }

    // MARK: Reading what was shared

    private static func image(_ provider: NSItemProvider) async -> UIImage? {
        await withCheckedContinuation { (done: CheckedContinuation<UIImage?, Never>) in
            provider.loadItem(forTypeIdentifier: UTType.image.identifier, options: nil) { item, _ in
                if let image = item as? UIImage { done.resume(returning: image) }
                else if let url = item as? URL, let data = try? Data(contentsOf: url) { done.resume(returning: UIImage(data: data)) }
                else if let data = item as? Data { done.resume(returning: UIImage(data: data)) }
                else { done.resume(returning: nil) }
            }
        }
    }

    private static func url(_ provider: NSItemProvider) async -> URL? {
        await withCheckedContinuation { (done: CheckedContinuation<URL?, Never>) in
            provider.loadItem(forTypeIdentifier: UTType.url.identifier, options: nil) { item, _ in
                if let url = item as? URL { done.resume(returning: url) }
                else if let s = item as? String { done.resume(returning: URL(string: s)) }
                else if let data = item as? Data { done.resume(returning: URL(dataRepresentation: data, relativeTo: nil)) }
                else { done.resume(returning: nil) }
            }
        }
    }

    private static func text(_ provider: NSItemProvider) async -> String? {
        await withCheckedContinuation { (done: CheckedContinuation<String?, Never>) in
            provider.loadItem(forTypeIdentifier: UTType.plainText.identifier, options: nil) { item, _ in
                if let s = item as? String { done.resume(returning: s) }
                else if let a = item as? NSAttributedString { done.resume(returning: a.string) }
                else if let data = item as? Data { done.resume(returning: String(data: data, encoding: .utf8)) }
                else if let url = item as? URL { done.resume(returning: try? String(contentsOf: url, encoding: .utf8)) }
                else { done.resume(returning: nil) }
            }
        }
    }

    /// The words in a picture, top to bottom, read on the phone.
    private static func read(_ image: UIImage) async -> String {
        guard let cg = image.cgImage else { return "" }
        return await withCheckedContinuation { (done: CheckedContinuation<String, Never>) in
            DispatchQueue.global(qos: .userInitiated).async {
                let request = VNRecognizeTextRequest()
                request.recognitionLevel = .accurate
                request.usesLanguageCorrection = true
                if #available(iOS 16.0, *) { request.automaticallyDetectsLanguage = true }
                let handler = VNImageRequestHandler(cgImage: cg, options: [:])
                try? handler.perform([request])
                let lines = (request.results ?? [])
                    .sorted { a, b in
                        // Vision measures from the bottom: a higher midY is higher on the screen.
                        abs(a.boundingBox.midY - b.boundingBox.midY) > 0.008 ? a.boundingBox.midY > b.boundingBox.midY : a.boundingBox.minX < b.boundingBox.minX
                    }
                    .compactMap { $0.topCandidates(1).first?.string }
                done.resume(returning: lines.joined(separator: "\n"))
            }
        }
    }
}

// MARK: - Handing the to-dos to the app

/// One keychain item the share extension writes and the app reads (native/arise-widgets AriseWidgetsPlugin).
enum SharedPending {
    static let service = "com.arisereader.arisetodo.share"
    static let account = "pending"

    private static var query: [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: account]
    }

    static func read() -> [[String: Any]] {
        var q = query
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let data = out as? Data,
              let list = (try? JSONSerialization.jsonObject(with: data)) as? [[String: Any]] else { return [] }
        return list
    }

    static func write(_ list: [[String: Any]]) -> Bool {
        guard let data = try? JSONSerialization.data(withJSONObject: list) else { return false }
        let status = SecItemUpdate(query as CFDictionary, [kSecValueData as String: data] as CFDictionary)
        if status == errSecSuccess { return true }
        guard status == errSecItemNotFound else { return false }
        var add = query
        add[kSecValueData as String] = data
        add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
        return SecItemAdd(add as CFDictionary, nil) == errSecSuccess
    }
}

// MARK: - The sheet

struct ShareSheet: View {
    @ObservedObject var model: ShareModel
    let close: () -> Void
    @State private var picking: UUID?
    @State private var pickedDate = Date()
    private let accent = Color(red: 0.96, green: 0.71, blue: 0.0)

    var body: some View {
        NavigationStack {
            Group {
                switch model.stage {
                case .reading:
                    VStack(spacing: 14) {
                        ProgressView().controlSize(.large)
                        Text("Reading it…").font(.headline)
                        Text("Finding the to-dos, right on your phone.").font(.subheadline).foregroundStyle(.secondary)
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                case .failed:
                    VStack(spacing: 12) {
                        Image(systemName: "text.viewfinder").font(.system(size: 44)).foregroundStyle(.secondary)
                        Text("No words found").font(.headline)
                        Text("Share a screenshot, some text or a link, and Todo Super App turns it into to-dos.")
                            .font(.subheadline).foregroundStyle(.secondary).multilineTextAlignment(.center)
                        Button("Close", action: close).buttonStyle(.bordered).padding(.top, 6)
                    }
                    .padding(32).frame(maxWidth: .infinity, maxHeight: .infinity)
                case .saved:
                    VStack(spacing: 12) {
                        Image(systemName: "checkmark.circle.fill").font(.system(size: 56)).foregroundStyle(accent)
                        Text(model.chosen.count == 1 ? "Added 1 to-do" : "Added \(model.chosen.count) to-dos").font(.title3.bold())
                        Text("They're in \(model.hub == "work" ? "WorkHub" : "LifeHub") as soon as Todo Super App opens.")
                            .font(.subheadline).foregroundStyle(.secondary).multilineTextAlignment(.center)
                    }
                    .padding(32).frame(maxWidth: .infinity, maxHeight: .infinity)
                    .task { try? await Task.sleep(nanoseconds: 1_300_000_000); close() }
                case .ready:
                    list
                }
            }
            .navigationTitle("Add to Todo Super App")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel", action: close) }
            }
        }
        .tint(accent)
        .sheet(item: Binding(get: { picking.map { PickID(id: $0) } }, set: { picking = $0?.id })) { p in
            NavigationStack {
                DatePicker("Due", selection: $pickedDate, displayedComponents: .date)
                    .datePickerStyle(.graphical).padding()
                    .navigationTitle("Due date").navigationBarTitleDisplayMode(.inline)
                    .toolbar {
                        ToolbarItem(placement: .confirmationAction) { Button("Done") { model.setDate(p.id, pickedDate); picking = nil } }
                        ToolbarItem(placement: .cancellationAction) { Button("Cancel") { picking = nil } }
                    }
            }
            .presentationDetents([.medium, .large])
        }
    }

    private var list: some View {
        VStack(spacing: 0) {
            Form {
                Section {
                    Picker("Add to", selection: $model.hub) {
                        Text("LifeHub").tag("life")
                        Text("WorkHub").tag("work")
                    }
                    .pickerStyle(.segmented)
                }
                Section {
                    ForEach($model.items) { $item in
                        HStack(alignment: .top, spacing: 12) {
                            Button { item.on.toggle() } label: {
                                Image(systemName: item.on ? "checkmark.circle.fill" : "circle")
                                    .font(.title2).foregroundStyle(item.on ? accent : Color.secondary)
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel(item.on ? "Will be added" : "Won't be added")
                            VStack(alignment: .leading, spacing: 6) {
                                TextField("To-do", text: $item.title, axis: .vertical)
                                    .font(.body.weight(.semibold))
                                    .opacity(item.on ? 1 : 0.45)
                                Menu {
                                    Button("Today") { model.setDay(item.id, plusDays: 0) }
                                    Button("Tomorrow") { model.setDay(item.id, plusDays: 1) }
                                    Button("In a week") { model.setDay(item.id, plusDays: 7) }
                                    Button("Pick a date…") { pickedDate = Date(); picking = item.id }
                                    Button("No date") { model.setDay(item.id, plusDays: nil) }
                                } label: {
                                    Label(model.label(item), systemImage: "calendar")
                                        .font(.footnote.weight(.semibold))
                                        .foregroundStyle(item.due.isEmpty && item.time.isEmpty ? Color.secondary : accent)
                                }
                            }
                        }
                        .padding(.vertical, 2)
                    }
                    .onDelete { model.items.remove(atOffsets: $0) }
                    Button {
                        model.items.append(FoundItem(title: "", due: "", time: ""))
                    } label: { Label("Add another", systemImage: "plus") }
                } header: {
                    Text(model.byModel ? "To-dos found with Apple Intelligence" : "To-dos found")
                } footer: {
                    Text("Tap a to-do to change it. Untick any you don't want.")
                }
                Section("Note (optional)") {
                    TextField("Add a note to each to-do", text: $model.note, axis: .vertical)
                }
                if !model.words.isEmpty || model.picture != nil {
                    Section {
                        DisclosureGroup("What it says") {
                            if let picture = model.picture {
                                Image(uiImage: picture).resizable().scaledToFit().frame(maxHeight: 220).clipShape(RoundedRectangle(cornerRadius: 10))
                            }
                            Text(model.words).font(.footnote).foregroundStyle(.secondary).textSelection(.enabled)
                        }
                    }
                }
            }
            Button { model.save() } label: {
                Text(model.chosen.count == 1 ? "Add 1 to-do" : "Add \(model.chosen.count) to-dos")
                    .font(.headline).frame(maxWidth: .infinity).padding(.vertical, 6)
            }
            .buttonStyle(.borderedProminent)
            .disabled(model.chosen.isEmpty)
            .padding(.horizontal).padding(.vertical, 12)
            .background(.bar)
        }
    }
}

private struct PickID: Identifiable { let id: UUID }
