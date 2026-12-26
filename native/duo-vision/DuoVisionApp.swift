// Todo Super App for Apple Vision Pro (visionOS 2+), a native SwiftUI app made for the space around you.
// - Glass windows, with the tab bar as an ornament along the window's side: Today, Tasks, Calendar, Groceries, You.
// - Tasks, Calendar and Groceries can each open in a window of their own, to place around the room (on the
//   fridge for the grocery list, beside the desk for the to-dos).
// - Look at a to-do, a chore or a grocery and tap your fingers to check it off. Each shows "Done" with Undo in an
//   ornament under the window for a few seconds.
// Signing in works like the Apple TV app (native/duo-tv): the headset shows a code (and a QR code), you type it at
// arisetodo.com/tv on a phone or computer that's signed in (server/tvLink.ts), and the session is kept in the
// keychain. Its data and changes are the TV's: GET /api/arise-todo/tv, /api/tv/family and /api/tv/work, and
// POST .../act (shared/tvActions.ts: toggle, add, chore, grocery).
import SwiftUI
import UIKit
import Security
import CoreImage.CIFilterBuiltins

let visionAPI = URL(string: "https://arisetodo.com")!

@main
struct DuoVisionApp: App {
    @StateObject private var model = VisionModel()
    var body: some Scene {
        WindowGroup(id: "main") {
            VisionRoot().environmentObject(model)
        }
        .defaultSize(width: 1100, height: 760)

        // Windows of their own, to place around the room.
        WindowGroup(id: "tasks") {
            VisionWindow(title: "Tasks") { VisionTasks() }.environmentObject(model)
        }
        .defaultSize(width: 620, height: 760)
        WindowGroup(id: "calendar") {
            VisionWindow(title: "Calendar") { VisionCalendar() }.environmentObject(model)
        }
        .defaultSize(width: 900, height: 640)
        WindowGroup(id: "groceries") {
            VisionWindow(title: "Groceries") { VisionGroceries() }.environmentObject(model)
        }
        .defaultSize(width: 520, height: 760)
    }
}

// MARK: - Colors (the phone app's, client/src/components/family-hub)

enum Arise {
    static let violet = Color(hex: "#7866e1")
    static let rose = Color(hex: "#e11d48")
    static let green = Color(hex: "#10b981")
    static let amber = Color(hex: "#f59e0b")
    static let teal = Color(hex: "#0d9488")
    /** The violet for text on glass, light enough to read (the darker one is for checkmarks and bars). */
    static let violetText = Color(hex: "#b9adff")
}

extension Color {
    init(hex: String) {
        let h = hex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        let v = Int(h, radix: 16) ?? 0x94a3b8
        self.init(red: Double((v >> 16) & 255) / 255, green: Double((v >> 8) & 255) / 255, blue: Double(v & 255) / 255)
    }
}

// MARK: - Data (the same JSON the Apple TV app reads, server/tvLink.ts)

struct VSummary: Decodable {
    struct Task: Decodable, Identifiable { let id: String; let title: String; let due: String; let time: String; let list: String; let who: String }
    struct Event: Decodable, Identifiable {
        var id: String { date + time + title }
        let date: String; let title: String; let time: String; let endTime: String; let location: String
        let color: String?
    }
    struct Chore: Decodable, Identifiable { let id: String; let title: String; let who: String; let emoji: String; let color: String; let points: Int; let done: Bool }
    struct Grocery: Decodable, Identifiable {
        /** Sent since Dec 13, 2026; an older server leaves it out, and then the item can't be checked off here. */
        let gid: String?
        let name: String; let qty: String; let aisle: String
        var id: String { gid ?? (name + qty + aisle) }
        enum CodingKeys: String, CodingKey { case gid = "id", name, qty, aisle }
    }
    struct Apps: Decodable { let grocery: [Grocery]? }

    let name: String
    let day: String
    let tasks: [Task]
    let events: [Event]
    let chores: [Chore]
    var apps: Apps? = nil

    var openTasks: [Task] { tasks }
    var todayEvents: [Event] { events.filter { $0.date == day } }
}

struct VWork: Decodable {
    let available: Bool
    let name: String?
    let day: String?
    let tasks: [VSummary.Task]?
    let events: [VSummary.Event]?
    var asSummary: VSummary { VSummary(name: name ?? "", day: day ?? VisionModel.today(), tasks: tasks ?? [], events: events ?? [], chores: [], apps: nil) }
}

enum VisionHub: String, CaseIterable, Identifiable {
    case life, family, work
    var id: String { rawValue }
    var label: String { self == .life ? "LifeHub" : self == .family ? "FamilyHub" : "WorkHub" }
}

struct VisionToast: Identifiable {
    let id = UUID()
    let text: String
    var undo: (@MainActor () async -> Void)? = nil
}

@MainActor
final class VisionModel: ObservableObject {
    @Published var token: String? = VisionModel.sample ? "sample" : VisionKeychain.read()
    /** Launched with -duoSample YES (the simulator screenshots in vision-sim.yml): a made-up family, no account. */
    static let sample = UserDefaults.standard.bool(forKey: "duoSample")
    @Published var life: VSummary?
    @Published var family: VSummary?
    @Published var work: VWork?
    @Published var hub: VisionHub = VisionHub(rawValue: UserDefaults.standard.string(forKey: "visionHub") ?? "") ?? .life {
        didSet { UserDefaults.standard.set(hub.rawValue, forKey: "visionHub") }
    }
    @Published var error: String?
    @Published var code: String?
    @Published var updated: Date?
    /** Checked on the headset, shown checked until the next load takes them off the list. */
    @Published var checked: Set<String> = []
    @Published var toast: VisionToast?
    private var poll: String?
    private var toastTask: Task<Void, Never>?

    /** What the windows show: the hub that's picked (falling back to LifeHub). */
    var shown: VSummary? {
        switch hub {
        case .work: return work?.available == true ? work?.asSummary : life
        case .family: return family ?? life
        case .life: return life
        }
    }
    var hubs: [VisionHub] { [.life] + (family != nil ? [.family] : []) + (work?.available == true ? [.work] : []) }

    nonisolated static func today() -> String { let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; return f.string(from: Date()) }

    private func request(_ path: String) -> URLRequest {
        var req = URLRequest(url: visionAPI.appending(path: path).appending(queryItems: [URLQueryItem(name: "day", value: Self.today())]))
        if let token { req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        req.cachePolicy = .reloadIgnoringLocalCacheData
        return req
    }

    func load() async {
        guard token != nil else { return }
        if Self.sample {
            life = try? JSONDecoder().decode(VSummary.self, from: Data(visionSampleJSON(Self.today()).utf8))
            updated = Date(); error = nil
            return
        }
        async let f: Void = loadFamily()
        async let w: Void = loadWork()
        do {
            let (data, res) = try await URLSession.shared.data(for: request("/api/arise-todo/tv"))
            let status = (res as? HTTPURLResponse)?.statusCode ?? 0
            if status == 401 { signOut(); return }
            if status == 200 {
                life = try JSONDecoder().decode(VSummary.self, from: data)
                updated = Date(); error = nil
            } else {
                error = ((try? JSONSerialization.jsonObject(with: data)) as? [String: Any])?["message"] as? String ?? "Your hub isn't reachable right now."
            }
        } catch {
            self.error = "Can't reach Todo Super App. Check the internet connection."
        }
        _ = await f
        _ = await w
        checked.removeAll()
    }

    private func loadFamily() async {
        struct Available: Decodable { let available: Bool }
        guard let (data, res) = try? await URLSession.shared.data(for: request("/api/tv/family")), (res as? HTTPURLResponse)?.statusCode == 200 else { return }
        if (try? JSONDecoder().decode(Available.self, from: data))?.available == true, let s = try? JSONDecoder().decode(VSummary.self, from: data) {
            family = s
        } else {
            family = nil; if hub == .family { hub = .life }
        }
    }

    private func loadWork() async {
        guard let (data, res) = try? await URLSession.shared.data(for: request("/api/tv/work")), (res as? HTTPURLResponse)?.statusCode == 200 else { return }
        if let w = try? JSONDecoder().decode(VWork.self, from: data), w.available { work = w } else { work = nil; if hub == .work { hub = .life } }
    }

    /** Sends a change for the hub that's showing. Returns what the server said, or nil (with a message) if it didn't save. */
    @discardableResult
    func act(_ body: [String: Any]) async -> (created: String?, message: String)? {
        if Self.sample { return (nil, "Saved") }
        let path = hub == .work && work?.available == true ? "/api/tv/work/act" : hub == .family && family != nil ? "/api/tv/family/act" : "/api/arise-todo/tv/act"
        var req = request(path)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: body)
        do {
            let (data, res) = try await URLSession.shared.data(for: req)
            let status = (res as? HTTPURLResponse)?.statusCode ?? 0
            if status == 401 { signOut(); return nil }
            let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] ?? [:]
            guard status == 200 else { show(VisionToast(text: json["message"] as? String ?? "That didn't save. Try again.")); return nil }
            return (json["created"] as? String, json["message"] as? String ?? "Saved")
        } catch {
            show(VisionToast(text: "Can't reach Todo Super App. Check the internet connection."))
            return nil
        }
    }

    /** "Done: Call the dentist", with Undo, under the window for a few seconds. */
    func show(_ t: VisionToast) {
        toast = t
        toastTask?.cancel()
        let id = t.id
        toastTask = Task { [weak self] in
            try? await Task.sleep(for: .seconds(6))
            guard !Task.isCancelled, let self, self.toast?.id == id else { return }
            self.toast = nil
        }
    }

    func toggle(_ t: VSummary.Task) async {
        if checked.contains(t.id) { return }
        checked.insert(t.id)
        guard let r = await act(["action": "toggle", "id": t.id]) else { checked.remove(t.id); return }
        show(VisionToast(text: r.message, undo: { [weak self] in
            guard let self else { return }
            var body: [String: Any] = ["action": "toggle", "id": t.id]
            if let c = r.created { body["undoCreated"] = c }
            if await self.act(body) != nil { self.show(VisionToast(text: "Back on the list: \(t.title)")); await self.load() }
        }))
        await load()
    }

    func chore(_ c: VSummary.Chore) async {
        checked.insert("chore:" + c.id)
        guard let r = await act(["action": "chore", "id": c.id]) else { checked.remove("chore:" + c.id); return }
        show(VisionToast(text: r.message + (c.done ? " (not done)" : " ✓"), undo: { [weak self] in
            guard let self else { return }
            if await self.act(["action": "chore", "id": c.id]) != nil { self.toast = nil; await self.load() }
        }))
        await load()
    }

    func grocery(_ g: VSummary.Grocery) async {
        guard let gid = g.gid else { show(VisionToast(text: "Update Todo Super App on your phone to check groceries off here.")); return }
        if checked.contains("grocery:" + gid) { return }
        checked.insert("grocery:" + gid)
        guard let r = await act(["action": "grocery", "id": gid]) else { checked.remove("grocery:" + gid); return }
        show(VisionToast(text: r.message, undo: { [weak self] in
            guard let self else { return }
            if await self.act(["action": "grocery", "id": gid]) != nil { self.show(VisionToast(text: "Back on the list: \(g.name)")); await self.load() }
        }))
        await load()
    }

    func add(_ title: String, due: String) async -> Bool {
        guard let r = await act(["action": "add", "title": title, "due": due]) else { return false }
        var undo: (@MainActor () async -> Void)? = nil
        if let id = r.created {
            undo = { [weak self] in
                guard let self else { return }
                if await self.act(["action": "toggle", "id": id]) != nil { self.toast = nil; await self.load() }
            }
        }
        show(VisionToast(text: r.message, undo: undo))
        await load()
        return true
    }

    /** Gets a code to show, then waits for it to be typed in on a phone or computer. */
    func startSignIn() async {
        code = nil; error = nil
        var req = URLRequest(url: visionAPI.appending(path: "/api/tv-link/start"))
        req.httpMethod = "POST"; req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: ["app": "vision"])
        guard let (data, _) = try? await URLSession.shared.data(for: req),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let c = obj["code"] as? String, let p = obj["poll"] as? String else {
            error = "Can't reach Todo Super App. Check the internet connection."
            return
        }
        code = c; poll = p
        while token == nil, poll == p {
            try? await Task.sleep(for: .seconds(3))
            var q = URLRequest(url: visionAPI.appending(path: "/api/tv-link/poll"))
            q.httpMethod = "POST"; q.setValue("application/json", forHTTPHeaderField: "Content-Type")
            q.httpBody = try? JSONSerialization.data(withJSONObject: ["poll": p])
            guard let (d, _) = try? await URLSession.shared.data(for: q),
                  let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { continue }
            let status = o["status"] as? String
            if status == "done", let t = o["token"] as? String {
                VisionKeychain.save(t); token = t; code = nil
                await load()
                return
            }
            if status == "expired" { await startSignIn(); return }
        }
    }

    func signOut() {
        VisionKeychain.save(nil); token = nil; life = nil; family = nil; work = nil; poll = nil; checked = []
    }
}

enum VisionKeychain {
    private static let query: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "arise-duo-vision", kSecAttrAccount as String: "session"]
    static func read() -> String? {
        var q = query; q[kSecReturnData as String] = true
        var out: AnyObject?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let data = out as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }
    static func save(_ token: String?) {
        SecItemDelete(query as CFDictionary)
        guard let token, let data = token.data(using: .utf8) else { return }
        var q = query; q[kSecValueData as String] = data
        SecItemAdd(q as CFDictionary, nil)
    }
}

// MARK: - Dates

private func dayDate(_ day: String) -> Date? { let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; return f.date(from: day) }
private func prettyDay(_ day: String, _ style: Date.FormatStyle = .dateTime.weekday(.wide).month(.wide).day()) -> String {
    dayDate(day).map { $0.formatted(style) } ?? day
}
private func prettyTime(_ t: String) -> String {
    let f = DateFormatter(); f.dateFormat = "HH:mm"
    guard let d = f.date(from: t) else { return t }
    return d.formatted(date: .omitted, time: .shortened)
}
private func addDays(_ day: String, _ n: Int) -> String {
    guard let d = dayDate(day), let next = Calendar.current.date(byAdding: .day, value: n, to: d) else { return day }
    let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; return f.string(from: next)
}

// MARK: - The main window: an ornament tab bar along its side

enum VisionTab: String, CaseIterable { case today, tasks, calendar, groceries, you }

struct VisionRoot: View {
    @EnvironmentObject var model: VisionModel
    @State private var tab: VisionTab = VisionTab(rawValue: UserDefaults.standard.string(forKey: "visionTab") ?? "") ?? .today
    var body: some View {
        Group {
            if model.token == nil {
                VisionSignIn()
            } else {
                TabView(selection: $tab) {
                    VisionWindow(title: "Today") { VisionToday() }
                        .tabItem { Label("Today", systemImage: "sun.max") }.tag(VisionTab.today)
                    VisionWindow(title: "Tasks", detach: "tasks") { VisionTasks() }
                        .tabItem { Label("Tasks", systemImage: "checklist") }.tag(VisionTab.tasks)
                    VisionWindow(title: "Calendar", detach: "calendar") { VisionCalendar() }
                        .tabItem { Label("Calendar", systemImage: "calendar") }.tag(VisionTab.calendar)
                    VisionWindow(title: "Groceries", detach: "groceries") { VisionGroceries() }
                        .tabItem { Label("Groceries", systemImage: "cart") }.tag(VisionTab.groceries)
                    VisionWindow(title: "You") { VisionYou() }
                        .tabItem { Label("You", systemImage: "person.crop.circle") }.tag(VisionTab.you)
                }
            }
        }
    }
}

/** A window's page: a title, the hub switch, a button to open it in a window of its own, and the Undo ornament. */
struct VisionWindow<Content: View>: View {
    @EnvironmentObject var model: VisionModel
    @Environment(\.openWindow) private var openWindow
    let title: String
    var detach: String? = nil
    @ViewBuilder var content: () -> Content

    var body: some View {
        NavigationStack {
            Group {
                if model.token == nil {
                    VisionSignIn()
                } else if model.shown == nil {
                    VStack(spacing: 16) {
                        if let e = model.error {
                            Text(e).font(.title3).multilineTextAlignment(.center)
                            Button("Try again") { Task { await model.load() } }
                        } else {
                            ProgressView("Loading your hub…")
                        }
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                } else {
                    content()
                }
            }
            .navigationTitle(title)
            .toolbar {
                if model.hubs.count > 1 {
                    ToolbarItem(placement: .topBarLeading) {
                        Picker("Hub", selection: $model.hub) {
                            ForEach(model.hubs) { Text($0.label).tag($0) }
                        }
                        .pickerStyle(.segmented)
                        .frame(width: CGFloat(model.hubs.count) * 120)
                    }
                }
                if let detach {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button { openWindow(id: detach) } label: { Label("Open in its own window", systemImage: "macwindow.badge.plus") }
                            .help("Open \(title) in its own window to place around the room")
                    }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button { Task { await model.load() } } label: { Label("Refresh", systemImage: "arrow.clockwise") }
                }
            }
        }
        .ornament(attachmentAnchor: .scene(.bottom), contentAlignment: .top) {
            if let t = model.toast {
                HStack(spacing: 16) {
                    Text(t.text).font(.headline).lineLimit(1)
                    if let undo = t.undo {
                        Button("Undo") { Task { model.toast = nil; await undo() } }
                            .buttonStyle(.borderedProminent)
                    }
                }
                .padding(.horizontal, 24).padding(.vertical, 14)
                .glassBackgroundEffect()
            }
        }
        .task {
            if model.token != nil && model.shown == nil { await model.load() }
            // Kept fresh while the window is open, like the TV (every two minutes).
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(120))
                if model.token != nil { await model.load() }
            }
        }
    }
}

// MARK: - Rows you look at and tap

struct VisionCheckRow: View {
    let title: String
    var detail: String = ""
    var tint: Color = Arise.violet
    let done: Bool
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            HStack(spacing: 16) {
                Image(systemName: done ? "checkmark.circle.fill" : "circle")
                    .font(.system(size: 30))
                    .foregroundStyle(done ? Arise.green : tint)
                VStack(alignment: .leading, spacing: 3) {
                    Text(title).font(.title3.weight(.medium)).strikethrough(done).lineLimit(2)
                    if !detail.isEmpty { Text(detail).font(.subheadline).foregroundStyle(.secondary).lineLimit(1) }
                }
                Spacer(minLength: 0)
            }
            .padding(.vertical, 12).padding(.horizontal, 18)
            .frame(maxWidth: .infinity, alignment: .leading)
            .contentShape(.hoverEffect, RoundedRectangle(cornerRadius: 18))
        }
        .buttonStyle(.plain)
        .hoverEffect()
        .disabled(done)
    }
}

struct VisionCard<Content: View>: View {
    let title: String
    var symbol: String = ""
    @ViewBuilder var content: () -> Content
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Label(title, systemImage: symbol.isEmpty ? "circle.fill" : symbol).font(.headline).foregroundStyle(.secondary)
                .padding(.horizontal, 18)
            content()
        }
        .padding(.vertical, 18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 28))
    }
}

struct VisionEmpty: View {
    let text: String
    var body: some View { Text(text).font(.title3).foregroundStyle(.secondary).padding(.horizontal, 18).padding(.vertical, 8) }
}

func taskDetail(_ t: VSummary.Task, today: String) -> String {
    var parts: [String] = []
    if !t.due.isEmpty { parts.append(t.due < today ? "Late · \(prettyDay(t.due, .dateTime.month(.abbreviated).day()))" : t.due == today ? "Today" : prettyDay(t.due, .dateTime.weekday(.abbreviated).month(.abbreviated).day())) }
    if !t.time.isEmpty { parts.append(prettyTime(t.time)) }
    if !t.list.isEmpty { parts.append(t.list) }
    if !t.who.isEmpty { parts.append(t.who) }
    return parts.joined(separator: " · ")
}

// MARK: - Today

struct VisionToday: View {
    @EnvironmentObject var model: VisionModel
    var body: some View {
        if let s = model.shown {
            let due = s.tasks.filter { !$0.due.isEmpty && $0.due <= s.day }
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(prettyDay(s.day)).font(.title3).foregroundStyle(.secondary)
                        Text(s.name.isEmpty ? "Your day" : "Hi, \(s.name.split(separator: " ").first.map(String.init) ?? s.name).").font(.extraLargeTitle2)
                    }
                    HStack(alignment: .top, spacing: 22) {
                        VisionCard(title: "Due today", symbol: "checklist") {
                            if due.isEmpty { VisionEmpty(text: "Nothing due. Nice.") }
                            ForEach(due.prefix(8)) { t in
                                VisionCheckRow(title: t.title, detail: taskDetail(t, today: s.day), tint: t.due < s.day ? Arise.rose : Arise.violet, done: model.checked.contains(t.id)) {
                                    Task { await model.toggle(t) }
                                }
                            }
                        }
                        VStack(spacing: 22) {
                            VisionCard(title: "Agenda", symbol: "calendar") {
                                if s.todayEvents.isEmpty { VisionEmpty(text: "Nothing on the calendar today.") }
                                ForEach(s.todayEvents.prefix(6)) { e in VisionEventRow(event: e) }
                            }
                            if !s.chores.isEmpty {
                                VisionCard(title: "Chores", symbol: "star") {
                                    ForEach(s.chores) { c in
                                        VisionCheckRow(title: "\(c.emoji) \(c.title)".trimmingCharacters(in: .whitespaces), detail: [c.who, c.points > 0 ? "\(c.points) pts" : ""].filter { !$0.isEmpty }.joined(separator: " · "),
                                                       tint: Color(hex: c.color.isEmpty ? "#7866e1" : c.color), done: c.done || model.checked.contains("chore:" + c.id)) {
                                            Task { await model.chore(c) }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
                .padding(32)
            }
        }
    }
}

struct VisionEventRow: View {
    let event: VSummary.Event
    var body: some View {
        HStack(alignment: .top, spacing: 14) {
            RoundedRectangle(cornerRadius: 3).fill(Color(hex: event.color ?? "#7866e1")).frame(width: 6, height: 40)
            VStack(alignment: .leading, spacing: 3) {
                Text(event.title).font(.title3.weight(.medium)).lineLimit(2)
                Text([event.time.isEmpty ? "All day" : prettyTime(event.time) + (event.endTime.isEmpty ? "" : " – " + prettyTime(event.endTime)), event.location]
                    .filter { !$0.isEmpty }.joined(separator: " · ")).font(.subheadline).foregroundStyle(.secondary).lineLimit(1)
            }
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 18).padding(.vertical, 8)
    }
}

// MARK: - Tasks

struct VisionTasks: View {
    @EnvironmentObject var model: VisionModel
    @State private var newTitle = ""
    @State private var forToday = true
    @State private var saving = false
    var body: some View {
        if let s = model.shown {
            let late = s.tasks.filter { !$0.due.isEmpty && $0.due < s.day }
            let today = s.tasks.filter { $0.due == s.day }
            let soon = s.tasks.filter { $0.due > s.day }.sorted { $0.due < $1.due }
            let someday = s.tasks.filter { $0.due.isEmpty }
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    HStack(spacing: 12) {
                        TextField("Add a to-do", text: $newTitle)
                            .textFieldStyle(.roundedBorder)
                            .onSubmit(addTask)
                        Toggle("Today", isOn: $forToday).toggleStyle(.button)
                        Button("Add", action: addTask).buttonStyle(.borderedProminent)
                            .disabled(newTitle.trimmingCharacters(in: .whitespaces).isEmpty || saving)
                    }
                    if s.tasks.isEmpty { VisionEmpty(text: "No to-dos. Add one above.") }
                    group("Late", late, s.day, Arise.rose)
                    group("Today", today, s.day, Arise.violet)
                    group("Coming up", soon, s.day, Arise.teal)
                    group("Someday", someday, s.day, .secondary)
                }
                .padding(28)
            }
        }
    }

    @ViewBuilder private func group(_ title: String, _ items: [VSummary.Task], _ day: String, _ tint: Color) -> some View {
        if !items.isEmpty {
            VisionCard(title: "\(title) · \(items.count)", symbol: "circle.fill") {
                ForEach(items) { t in
                    VisionCheckRow(title: t.title, detail: taskDetail(t, today: day), tint: tint, done: model.checked.contains(t.id)) {
                        Task { await model.toggle(t) }
                    }
                }
            }
        }
    }

    private func addTask() {
        let title = newTitle.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !title.isEmpty, !saving else { return }
        saving = true
        Task {
            if await model.add(title, due: forToday ? VisionModel.today() : "") { newTitle = "" }
            saving = false
        }
    }
}

// MARK: - Calendar: the next seven days, a column a day

struct VisionCalendar: View {
    @EnvironmentObject var model: VisionModel
    var body: some View {
        if let s = model.shown {
            let days = (0..<7).map { addDays(s.day, $0) }
            ScrollView(.horizontal) {
                HStack(alignment: .top, spacing: 16) {
                    ForEach(days, id: \.self) { d in
                        let events = s.events.filter { $0.date == d }
                        let tasks = s.tasks.filter { $0.due == d }
                        VStack(alignment: .leading, spacing: 6) {
                            Text(d == s.day ? "Today" : prettyDay(d, .dateTime.weekday(.wide)))
                                .font(.title3.weight(.semibold)).foregroundStyle(d == s.day ? Arise.violetText : .primary)
                            Text(prettyDay(d, .dateTime.month(.abbreviated).day())).font(.subheadline).foregroundStyle(.secondary)
                            Divider().padding(.vertical, 4)
                            if events.isEmpty && tasks.isEmpty { Text("Free").foregroundStyle(.tertiary) }
                            ForEach(events) { e in
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(e.title).font(.headline).lineLimit(2)
                                    Text(e.time.isEmpty ? "All day" : prettyTime(e.time)).font(.caption).foregroundStyle(.secondary)
                                }
                                .padding(10)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .background(Color(hex: e.color ?? "#7866e1").opacity(0.25), in: RoundedRectangle(cornerRadius: 14))
                            }
                            ForEach(tasks) { t in
                                Button { Task { await model.toggle(t) } } label: {
                                    Label(t.title, systemImage: model.checked.contains(t.id) ? "checkmark.circle.fill" : "circle")
                                        .font(.subheadline).lineLimit(2)
                                        .frame(maxWidth: .infinity, alignment: .leading)
                                        .contentShape(.hoverEffect, RoundedRectangle(cornerRadius: 10))
                                }
                                .buttonStyle(.plain).hoverEffect()
                                .disabled(model.checked.contains(t.id))
                            }
                            Spacer(minLength: 0)
                        }
                        .padding(16)
                        .frame(width: 200)
                        .frame(minHeight: 420, alignment: .top)
                        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 24))
                    }
                }
                .padding(28)
            }
        }
    }
}

// MARK: - Groceries, by aisle

struct VisionGroceries: View {
    @EnvironmentObject var model: VisionModel
    var body: some View {
        // The grocery list is the family's (LifeHub and FamilyHub); WorkHub shows LifeHub's.
        let s = model.hub == .family ? (model.family ?? model.life) : model.life
        let items = s?.apps?.grocery ?? []
        let aisles = Array(Set(items.map { $0.aisle.isEmpty ? "Other" : $0.aisle })).sorted()
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                if s?.apps?.grocery == nil {
                    VisionEmpty(text: "Turn on Grocery list in Todo Super App on your phone to see it here.")
                } else if items.isEmpty {
                    VisionEmpty(text: "The grocery list is empty.")
                }
                ForEach(aisles, id: \.self) { aisle in
                    VisionCard(title: aisle, symbol: "cart") {
                        ForEach(items.filter { ($0.aisle.isEmpty ? "Other" : $0.aisle) == aisle }) { g in
                            VisionCheckRow(title: g.name, detail: g.qty, tint: Arise.green, done: g.gid.map { model.checked.contains("grocery:" + $0) } ?? false) {
                                Task { await model.grocery(g) }
                            }
                        }
                    }
                }
            }
            .padding(28)
        }
    }
}

// MARK: - You

struct VisionYou: View {
    @EnvironmentObject var model: VisionModel
    @Environment(\.openWindow) private var openWindow
    var body: some View {
        Form {
            Section("Signed in") {
                Text(model.life?.name.isEmpty == false ? model.life!.name : "Your Todo Super App account")
                if let u = model.updated { Text("Updated \(u.formatted(date: .omitted, time: .shortened))").foregroundStyle(.secondary) }
            }
            Section("Place around the room") {
                Button { openWindow(id: "tasks") } label: { Label("Tasks window", systemImage: "checklist") }
                Button { openWindow(id: "calendar") } label: { Label("Calendar window", systemImage: "calendar") }
                Button { openWindow(id: "groceries") } label: { Label("Groceries window", systemImage: "cart") }
            }
            Section {
                Button(role: .destructive) { model.signOut() } label: { Label("Sign out", systemImage: "rectangle.portrait.and.arrow.right") }
            } footer: {
                Text("Change anything else in Todo Super App on your iPhone, iPad or computer. It shows here in a moment.")
            }
        }
        .padding(20)
    }
}

// MARK: - Sign in

struct VisionSignIn: View {
    @EnvironmentObject var model: VisionModel
    var body: some View {
        HStack(spacing: 60) {
            VStack(alignment: .leading, spacing: 18) {
                Text("Todo Super App").font(.title2.weight(.semibold)).foregroundStyle(Arise.violetText)
                Text("Your day, all around you.").font(.extraLargeTitle)
                Text("To-dos, chores, the calendar and the grocery list, in windows you can place anywhere. Look at something and tap to check it off.")
                    .font(.title3).foregroundStyle(.secondary)
            }
            .frame(maxWidth: 460, alignment: .leading)
            VStack(spacing: 18) {
                if let code = model.code {
                    Text("Sign in with your phone").font(.title2.weight(.bold))
                    if let qr = VisionQR.image("https://arisetodo.com/tv?code=\(code)") {
                        Image(uiImage: qr).interpolation(.none).resizable().frame(width: 220, height: 220)
                            .padding(12).background(.white, in: RoundedRectangle(cornerRadius: 20))
                        Text("Scan this with your phone's camera, or go to").foregroundStyle(.secondary)
                    } else {
                        Text("On your phone or computer, go to").foregroundStyle(.secondary)
                    }
                    Text("arisetodo.com/tv").font(.title.weight(.heavy)).foregroundStyle(Arise.violetText)
                    Text("and type this code").foregroundStyle(.secondary)
                    // The whole code always shows (it was cut to "B 4 S W G…" at 60 points).
                    Text(code.map(String.init).joined(separator: " ")).font(.system(size: 46, weight: .heavy, design: .monospaced))
                        .lineLimit(1).minimumScaleFactor(0.5).fixedSize(horizontal: false, vertical: true)
                    HStack(spacing: 10) { ProgressView(); Text("Waiting for your phone…").foregroundStyle(.secondary) }
                } else if let e = model.error {
                    Text(e).font(.title3).multilineTextAlignment(.center)
                    Button("Try again") { Task { await model.startSignIn() } }
                } else {
                    ProgressView()
                }
            }
            .padding(40)
            .frame(width: 460)
            .glassBackgroundEffect(in: RoundedRectangle(cornerRadius: 36))
        }
        .padding(50)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .task { if model.code == nil { await model.startSignIn() } }
    }
}

/** A QR code for the sign-in page with this headset's code in it. */
enum VisionQR {
    static func image(_ text: String) -> UIImage? {
        let filter = CIFilter.qrCodeGenerator()
        filter.message = Data(text.utf8)
        filter.correctionLevel = "M"
        guard let out = filter.outputImage?.transformed(by: CGAffineTransform(scaleX: 10, y: 10)),
              let cg = CIContext().createCGImage(out, from: out.extent) else { return nil }
        return UIImage(cgImage: cg)
    }
}

// MARK: - A made-up family for the simulator screenshots (-duoSample YES)

func visionSampleJSON(_ day: String) -> String {
    let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"
    let base = f.date(from: day) ?? Date()
    func d(_ n: Int) -> String { f.string(from: Calendar.current.date(byAdding: .day, value: n, to: base) ?? base) }
    return """
    {"name":"Jeremy Smith","day":"\(day)",
     "tasks":[
      {"id":"t1","title":"Renew car registration","due":"\(d(-2))","time":"","list":"Errands","who":"Jeremy"},
      {"id":"t2","title":"Take out the recycling","due":"\(day)","time":"19:00","list":"Home","who":"Leo"},
      {"id":"t3","title":"Sign Ava's field trip form","due":"\(day)","time":"","list":"School","who":"Jeremy"},
      {"id":"t4","title":"Grocery run: milk, eggs, apples","due":"\(day)","time":"17:30","list":"Errands","who":""},
      {"id":"t5","title":"Science project poster","due":"\(d(2))","time":"","list":"School","who":"Ava"},
      {"id":"t6","title":"Call the dentist","due":"\(d(3))","time":"10:00","list":"Home","who":"Jeremy"},
      {"id":"t7","title":"Fix the porch light","due":"","time":"","list":"Home","who":""}],
     "events":[
      {"date":"\(day)","title":"Soccer practice","time":"16:00","endTime":"17:30","location":"Riverside Park","color":"#10b981"},
      {"date":"\(day)","title":"Family movie night","time":"19:30","endTime":"","location":"Living room","color":"#7566e8"},
      {"date":"\(d(1))","title":"Piano lesson","time":"15:30","endTime":"","location":"","color":"#ec4899"},
      {"date":"\(d(3))","title":"Parent-teacher night","time":"18:00","endTime":"","location":"Lincoln Elementary","color":"#f59e0b"},
      {"date":"\(d(5))","title":"Grandma's birthday","time":"","endTime":"","location":"","color":"#e11d48"}],
     "chores":[
      {"id":"c1","title":"Feed the dog","who":"Leo","emoji":"🦖","color":"#10b981","points":2,"done":true},
      {"id":"c2","title":"Unload dishwasher","who":"Ava","emoji":"🦄","color":"#ec4899","points":3,"done":false},
      {"id":"c3","title":"Make your bed","who":"Leo","emoji":"🦖","color":"#10b981","points":1,"done":false},
      {"id":"c4","title":"Water the plants","who":"","emoji":"","color":"","points":1,"done":false}],
     "apps":{"grocery":[{"id":"g1","name":"Milk","qty":"1 gal","aisle":"Dairy"},{"id":"g2","name":"Eggs","qty":"18","aisle":"Dairy"},{"id":"g3","name":"Apples","qty":"6","aisle":"Produce"},{"id":"g4","name":"Spinach","qty":"","aisle":"Produce"},{"id":"g5","name":"Pasta","qty":"2 boxes","aisle":"Pantry"},{"id":"g6","name":"Tortillas","qty":"","aisle":"Pantry"}]}}
    """
}
