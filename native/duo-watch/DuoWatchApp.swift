// Todo Super App for Apple Watch: Life, Family and Work on your wrist, switched at the top.
// Rebuilt Dec 13, 2026 (the owner: "family is on two lines, I can't edit things, add things, mark off things, to-do
// list, notes… it needs a whole new update"):
//   · Saves straight to your account (server/watchDuo.ts) with the watch's own session from the phone, so a to-do
//     checked off here is checked off everywhere even when the hub isn't open on the iPhone. With no internet, the
//     change goes through the iPhone as before (native/watch-kit/AriseWatchLink.swift), and the watch shows it at once.
//   · To-dos: check off with a tap; add, edit (name, day, time, list, important, notes) and delete.
//   · Notes: read, add, edit and delete. Grocery list: add, check off, delete, clear the cart.
//   · Calendar: the week, add an event, delete one you made. Chores, habits, medicine, bills, meals, countdowns.
// What changes is sent as edits (shared/watchEdits.ts): toggle · add · edit · delete · note-add · note-edit ·
// note-delete · grocery · grocery-add · grocery-delete · grocery-clear · event-add · event-delete · chore · habit ·
// pill · bill, each with "hub"; checking off says which way ("done"), so sending it twice changes nothing.
import SwiftUI
import WatchKit

@main
struct DuoWatchApp: App {
    @WKApplicationDelegateAdaptor(DuoWatchDelegate.self) var delegate
    var body: some Scene { WindowGroup { DuoWatchHome() } }
}

final class DuoWatchDelegate: NSObject, WKApplicationDelegate {
    func applicationDidFinishLaunching() {
        Task { @MainActor in
            if UserDefaults.standard.bool(forKey: "watchSample") { AriseWatchLink.shared.preview(duoWatchSample()); return }
            _ = DuoSync.shared  // decides what to take from the iPhone before its first copy arrives
            AriseWatchLink.shared.start()
            await DuoSync.shared.pull()
        }
    }
    func applicationDidBecomeActive() {
        Task { @MainActor in
            if UserDefaults.standard.bool(forKey: "watchSample") { return }
            AriseWatchLink.shared.refresh()
            await DuoSync.shared.pull()
        }
    }
}

/** A made-up day for the simulator screenshots (-watchSample YES). */
func duoWatchSample() -> [String: Any] {
    let day = duoToday(), tomorrow = duoAddDays(day, 1), before = duoAddDays(day, -2)
    let life: [String: Any] = [
        "features": ["calendar", "chores", "grocery", "habits", "pills", "money", "meals", "countdowns", "notes"],
        "lists": [["id": "home", "name": "Home"], ["id": "errands", "name": "Errands"], ["id": "school", "name": "School"]],
        "tasks": [["id": "1", "title": "Renew car registration", "due": before, "time": "", "done": false, "list": "Errands", "listId": "errands", "notes": "", "important": true],
                  ["id": "2", "title": "Sign Ava's field trip form", "due": day, "time": "", "done": false, "list": "School", "listId": "school", "notes": "Due back Friday", "important": false],
                  ["id": "3", "title": "Take out the recycling", "due": day, "time": "19:00", "done": true, "list": "Home", "listId": "home", "notes": "", "important": false],
                  ["id": "4", "title": "Call the dentist", "due": tomorrow, "time": "10:00", "done": false, "list": "Home", "listId": "home", "notes": "", "important": false]],
        "events": [["id": "e1", "date": day, "title": "Soccer practice", "time": "23:59", "location": "Riverside Park", "mine": true], ["id": "e2", "date": tomorrow, "title": "Piano lesson", "time": "15:30", "location": "", "mine": true]],
        "chores": [["id": "c1", "title": "Feed the dog", "who": "Leo", "emoji": "🦖", "points": 2, "done": true], ["id": "c2", "title": "Unload dishwasher", "who": "Ava", "emoji": "🦄", "points": 3, "done": false]],
        "groceries": [["id": "g1", "name": "Milk", "qty": "1 gal", "aisle": "Dairy", "done": false], ["id": "g2", "name": "Bananas", "qty": "", "aisle": "Produce", "done": false], ["id": "g3", "name": "Bread", "qty": "", "aisle": "Bakery", "done": true]],
        "habits": [["id": "h1", "name": "Read 20 minutes", "emoji": "📚", "done": false, "streak": 4], ["id": "h2", "name": "Walk", "emoji": "🚶", "done": true, "streak": 9]],
        "pills": [["pillId": "p1", "name": "Vitamin D", "dose": "1 tablet", "time": "08:00", "who": "", "status": "taken"], ["pillId": "p2", "name": "Allergy", "dose": "10 mg", "time": "20:00", "who": "Ava", "status": ""]],
        "money": ["label": "Left this month", "amount": 642.18, "until": "", "spent": 857.82, "budgeted": 1500, "billsLeft": 180],
        "bills": [["id": "b1", "name": "Phone", "left": 60, "owed": 60, "due": tomorrow, "state": "soon", "autopay": false, "next": 60], ["id": "b2", "name": "Internet", "left": 0, "owed": 70, "due": "", "state": "paid", "autopay": true, "next": 0]],
        "meals": [["slot": "Breakfast", "dishes": ["Oatmeal"]], ["slot": "Dinner", "dishes": ["Tacos", "Rice"]]],
        "countdowns": [["id": "k1", "title": "Beach trip", "date": tomorrow, "emoji": "🏖️", "days": 1]],
        "notes": [["id": "n1", "title": "Wi-Fi", "text": "Network: Home5G · password on the fridge", "at": day], ["id": "n2", "title": "Gift ideas", "text": "Mom: scarf\nLeo: dino puzzle", "at": day]],
    ]
    let work: [String: Any] = [
        "features": ["calendar", "notes"],
        "lists": [["id": "class", "name": "Class"]],
        "tasks": [["id": "w1", "title": "Grade unit 3 quizzes", "due": day, "time": "", "done": false, "list": "Class", "listId": "class", "notes": "", "important": true],
                  ["id": "w2", "title": "Email the IEP team", "due": tomorrow, "time": "09:00", "done": false, "list": "", "listId": "", "notes": "", "important": false]],
        "events": [["id": "we1", "date": day, "title": "Staff meeting", "time": "15:30", "location": "Library", "mine": true]],
        "notes": [["id": "wn1", "title": "Parent call", "text": "Mom asked about reading at home.", "at": day]],
    ]
    var p: [String: Any] = ["today": day, "name": "Jeremy", "hubs": ["life": life, "family": life, "work": work]]
    for (k, v) in life { p[k] = v }
    return p
}

/** The phone app's violet. */
let duoViolet = Color(red: 0x78 / 255, green: 0x66 / 255, blue: 0xe1 / 255)

// MARK: - Days and times

private let dayFormat: DateFormatter = { let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; f.locale = Locale(identifier: "en_US_POSIX"); return f }()
private let timeFormat: DateFormatter = { let f = DateFormatter(); f.dateFormat = "HH:mm"; f.locale = Locale(identifier: "en_US_POSIX"); return f }()
func duoToday() -> String { dayFormat.string(from: Date()) }
func duoAddDays(_ day: String, _ n: Int) -> String {
    guard let d = dayFormat.date(from: day), let next = Calendar.current.date(byAdding: .day, value: n, to: d) else { return day }
    return dayFormat.string(from: next)
}
func duoDate(_ day: String) -> Date? { dayFormat.date(from: day) }
/** "2026-11-09" -> "Today", "Tomorrow" or "Mon, Nov 9". */
func duoDay(_ day: String, today: String) -> String {
    if day == today { return "Today" }
    if day == duoAddDays(today, 1) { return "Tomorrow" }
    if day == duoAddDays(today, -1) { return "Yesterday" }
    guard let d = duoDate(day) else { return day }
    return d.formatted(.dateTime.weekday(.abbreviated).month(.abbreviated).day())
}
/** "17:30" -> "5:30 PM". */
func duoTime(_ t: String) -> String {
    guard let d = timeFormat.date(from: t) else { return t }
    return d.formatted(date: .omitted, time: .shortened)
}
func duoMoney(_ x: Double) -> String { x.formatted(.currency(code: "USD")) }
func duoNewId() -> String { "watch-" + UUID().uuidString.replacingOccurrences(of: "-", with: "").prefix(12).lowercased() }
/** The next Saturday (this weekend) and the next Monday (next week). */
func duoWeekend(_ today: String) -> String {
    guard let d = duoDate(today) else { return today }
    let dow = Calendar.current.component(.weekday, from: d) // 1 Sunday … 7 Saturday
    return duoAddDays(today, dow == 7 ? 7 : 7 - dow)
}
func duoNextWeek(_ today: String) -> String {
    guard let d = duoDate(today) else { return today }
    let dow = Calendar.current.component(.weekday, from: d)
    let n = (9 - dow) % 7
    return duoAddDays(today, n == 0 ? 7 : n)
}

// MARK: - Saving to the account

/**
 * The watch's own line to the account (server/watchDuo.ts). The phone gives the watch a session ("server" in what
 * it sends); with it, the watch fetches every hub and saves each change itself. Changes go out one at a time, in
 * order; one that can't reach the account goes through the iPhone instead.
 */
@MainActor
final class DuoSync: ObservableObject {
    static let shared = DuoSync()
    @Published private(set) var saving = 0
    @Published private(set) var lastSaved: Date?
    @Published private(set) var offline = false
    private let link = AriseWatchLink.shared
    private var queue: [(hub: String, edit: [String: Any])] = []
    private var running = false
    private let keptKey = "duo.server"
    /** Checked off (or back on) here and not yet in a copy the watch was given: kept over every copy that comes until
     *  one has it, so a to-do checked off on the watch stays checked off (six hours at most). */
    private var pending: [[String: Any]]
    private let pendingKey = "duo.pending"

    private init() {
        pending = UserDefaults.standard.array(forKey: "duo.pending") as? [[String: Any]] ?? []
        link.fromPhone = { [weak self] obj in self?.fromPhone(obj) }
    }

    /** Where the account is and the watch's session: from the phone's last copy, or kept from before. */
    var server: (url: String, token: String)? {
        if let s = link.payload["server"] as? [String: Any], let url = s["url"] as? String, let token = s["token"] as? String, !url.isEmpty, !token.isEmpty {
            if UserDefaults.standard.string(forKey: keptKey + ".token") != token {
                UserDefaults.standard.set(url, forKey: keptKey + ".url"); UserDefaults.standard.set(token, forKey: keptKey + ".token")
            }
            return (url, token)
        }
        if let url = UserDefaults.standard.string(forKey: keptKey + ".url"), let token = UserDefaults.standard.string(forKey: keptKey + ".token") { return (url, token) }
        return nil
    }
    var connected: Bool { server != nil && !UserDefaults.standard.bool(forKey: "watchSample") }

    /** The newest copy of every hub, from the account. */
    func pull() async {
        guard connected, let s = server, saving == 0, queue.isEmpty, let url = URL(string: "\(s.url)/api/watch/duo?day=\(duoToday())") else { return }
        var req = URLRequest(url: url)
        req.setValue("Bearer \(s.token)", forHTTPHeaderField: "Authorization")
        req.timeoutInterval = 15
        do {
            let (data, res) = try await URLSession.shared.data(for: req)
            let code = (res as? HTTPURLResponse)?.statusCode ?? 0
            if code == 401 { lostSession(); return }
            if code != 200 { offline = true; return }
            guard let obj = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any], saving == 0, queue.isEmpty else { return }
            take(obj)
            offline = false
        } catch { offline = true }
    }

    /** One change: shown on the watch at once, then saved to the account (or sent through the iPhone). */
    func edit(hub: String, _ action: [String: Any], local: (inout [String: Any]) -> Void) {
        var a = action
        a["hub"] = hub
        a["at"] = Date().timeIntervalSince1970 * 1000
        link.changeLocal(local)
        guard connected else { link.sendToPhone(a); return }
        queue.append((hub, a))
        run()
    }

    private func run() {
        guard !running, !queue.isEmpty else { return }
        running = true
        let next = queue.removeFirst()
        saving += 1
        Task {
            let ok = await post(hub: next.hub, edit: next.edit)
            saving -= 1
            if !ok { link.sendToPhone(next.edit) } else { lastSaved = Date() }
            running = false
            run()
        }
    }

    private func post(hub: String, edit: [String: Any]) async -> Bool {
        guard let s = server, let url = URL(string: "\(s.url)/api/watch/duo/edit") else { return false }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("Bearer \(s.token)", forHTTPHeaderField: "Authorization")
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.timeoutInterval = 15
        guard let body = try? JSONSerialization.data(withJSONObject: ["hub": hub, "day": duoToday(), "edits": [edit]]) else { return false }
        req.httpBody = body
        do {
            let (data, res) = try await URLSession.shared.data(for: req)
            let code = (res as? HTTPURLResponse)?.statusCode ?? 0
            if code == 401 { lostSession(); return false }
            guard code == 200 else { offline = true; return false }
            offline = false
            // The account's copy, once nothing else is waiting to go (so a change still on its way doesn't flicker back).
            if queue.isEmpty, let obj = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] { take(obj) }
            return true
        } catch {
            offline = true
            return false
        }
    }

    /** The account's copy, keeping the session the phone gave. */
    private func take(_ obj: [String: Any]) {
        var p = obj
        if let s = link.payload["server"] { p["server"] = s }
        keep(&p)
        link.replace(p)
    }

    /** A copy from the iPhone. While the watch reaches the account itself, the account's copy is the newer one: only a
     *  new session from the phone is taken. Otherwise (no session yet, no internet) the phone's copy, with what was just
     *  checked off here kept. */
    private func fromPhone(_ obj: [String: Any]) -> [String: Any]? {
        if connected && !offline && !link.payload.isEmpty {
            if let s = obj["server"] as? [String: Any], let t = s["token"] as? String, !t.isEmpty, t != server?.token {
                link.changeLocal { $0["server"] = s }
            }
            return nil
        }
        var p = obj
        keep(&p)
        return p
    }

    /** Remembers that something was checked off (or back on) here, until a copy has it. */
    func remember(hub: String, key: String, id: String, done: Bool) {
        pending.removeAll { $0["hub"] as? String == hub && $0["key"] as? String == key && $0["id"] as? String == id }
        pending.append(["hub": hub, "key": key, "id": id, "done": done, "at": Date().timeIntervalSince1970])
        if pending.count > 100 { pending.removeFirst(pending.count - 100) }
        UserDefaults.standard.set(pending, forKey: pendingKey)
    }

    /** Puts what was checked off here over a copy that doesn't have it yet; forgets it once a copy does. */
    private func keep(_ p: inout [String: Any]) {
        guard !pending.isEmpty else { return }
        let now = Date().timeIntervalSince1970
        var still: [[String: Any]] = []
        for e in pending {
            guard let hub = e["hub"] as? String, let key = e["key"] as? String, let id = e["id"] as? String, let done = e["done"] as? Bool,
                  let at = e["at"] as? Double, now - at < 6 * 3600 else { continue }
            var shown = false, had = true
            if var hubs = p["hubs"] as? [String: Any], var part = hubs[hub] as? [String: Any], var l = part[key] as? [[String: Any]],
               let i = l.firstIndex(where: { $0["id"] as? String == id }) {
                shown = true
                if (l[i]["done"] as? Bool ?? false) != done { had = false; l[i]["done"] = done; part[key] = l; hubs[hub] = part; p["hubs"] = hubs }
            }
            if hub == "life", var l = p[key] as? [[String: Any]], let i = l.firstIndex(where: { $0["id"] as? String == id }) {
                shown = true
                if (l[i]["done"] as? Bool ?? false) != done { had = false; l[i]["done"] = done; p[key] = l }
            }
            if !shown || !had { still.append(e) }
        }
        if still.count != pending.count { pending = still; UserDefaults.standard.set(pending, forKey: pendingKey) }
    }

    /** The session stopped working (signed out everywhere): the iPhone makes a new one. */
    private func lostSession() {
        UserDefaults.standard.removeObject(forKey: keptKey + ".url"); UserDefaults.standard.removeObject(forKey: keptKey + ".token")
        link.changeLocal { p in p.removeValue(forKey: "server") }
        link.sendToPhone(["type": "relink"])
    }
}

// MARK: - Sleep

extension DuoSync {
    /** Going to sleep, I'm awake, cancel, or how rested (1-5): saved to Sleep Score on the account
     *  (server/watchDuo.ts, shared/watchSleep.ts), the same nights the phone shows. Answers with what to say. */
    func sleep(_ type: String, q: Int? = nil) async -> String {
        guard connected, let s = server, let url = URL(string: "\(s.url)/api/watch/duo/sleep") else {
            return "Open Todo Super App on your iPhone once to connect your watch."
        }
        // Shown at once; the account's copy follows.
        link.changeLocal { p in
            var part = p["sleep"] as? [String: Any] ?? [:]
            if type == "start" { part["asleepAt"] = Date().timeIntervalSince1970 * 1000 } else if type != "rate" { part.removeValue(forKey: "asleepAt") }
            p["sleep"] = part
        }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("Bearer \(s.token)", forHTTPHeaderField: "Authorization")
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.timeoutInterval = 15
        var body: [String: Any] = ["type": type, "day": duoToday()]
        if let q { body["q"] = q }
        req.httpBody = try? JSONSerialization.data(withJSONObject: body)
        saving += 1
        defer { saving -= 1 }
        do {
            let (data, res) = try await URLSession.shared.data(for: req)
            let code = (res as? HTTPURLResponse)?.statusCode ?? 0
            if code == 401 { lostSession(); return "Open Todo Super App on your iPhone to connect your watch again." }
            guard code == 200, let obj = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { offline = true; return "That didn't save. Try again." }
            offline = false
            lastSaved = Date()
            take(obj)
            return obj["said"] as? String ?? ""
        } catch {
            offline = true
            return "No connection. Try again in a moment."
        }
    }
}

/** Sleep on the watch: last night's score, the week, and Going to sleep / I'm awake. */
struct DuoSleepPage: View {
    @ObservedObject private var link = AriseWatchLink.shared
    @ObservedObject private var sync = DuoSync.shared
    @State private var busy = false
    @State private var said = ""
    private var part: [String: Any] { link.payload["sleep"] as? [String: Any] ?? [:] }
    private var asleepAt: Date? { (part["asleepAt"] as? Double).map { Date(timeIntervalSince1970: $0 / 1000) } }
    private var last: [String: Any]? { part["last"] as? [String: Any] }
    private var goal: Double { part["goalH"] as? Double ?? 8 }

    var body: some View {
        List {
            if let at = asleepAt {
                VStack(spacing: 4) {
                    Image(systemName: "moon.zzz.fill").font(.title3).foregroundStyle(.indigo)
                    Text(timerInterval: at...Date.distantFuture, countsDown: false)
                        .font(.system(size: 30, weight: .semibold, design: .rounded)).monospacedDigit()
                    Text("Asleep since \(at.formatted(date: .omitted, time: .shortened))").font(.footnote).foregroundStyle(.secondary)
                }
                .frame(maxWidth: .infinity).listRowBackground(Color.clear)
                Button { tap("awake") } label: { Label("I'm awake", systemImage: "sun.max.fill").frame(maxWidth: .infinity) }
                    .tint(.orange).disabled(busy)
                Button(role: .destructive) { tap("cancel") } label: { Text("Cancel").frame(maxWidth: .infinity) }.disabled(busy)
            } else {
                if let l = last, let score = l["score"] as? Int {
                    HStack(spacing: 10) {
                        Gauge(value: Double(score), in: 0...100) { EmptyView() } currentValueLabel: { Text("\(score)").font(.system(.body, design: .rounded).bold()) }
                            .gaugeStyle(.accessoryCircularCapacity).tint(score >= 85 ? .green : score >= 70 ? .indigo : score >= 55 ? .orange : .red)
                        VStack(alignment: .leading, spacing: 1) {
                            Text((l["isToday"] as? Bool ?? false) ? "Last night" : "Last logged").font(.caption2).foregroundStyle(.secondary)
                            Text(hours(l["hours"] as? Double ?? 0)).font(.system(.title3, design: .rounded).bold())
                            Text(l["word"] as? String ?? "").font(.caption2).foregroundStyle(.secondary)
                        }
                    }
                    .listRowBackground(Color.clear)
                    if let bed = l["bed"] as? Double, let wake = l["wake"] as? Double {
                        Text("\(time(bed)) to \(time(wake))").font(.footnote).foregroundStyle(.secondary).listRowBackground(Color.clear)
                    }
                    if (l["isToday"] as? Bool ?? false) && !(l["rated"] as? Bool ?? true) {
                        VStack(alignment: .leading, spacing: 4) {
                            Text("How rested?").font(.caption2).foregroundStyle(.secondary)
                            HStack(spacing: 4) {
                                ForEach(1...5, id: \.self) { q in
                                    Button { tap("rate", q: q) } label: { Text("\(q)").font(.footnote.bold()).frame(maxWidth: .infinity, minHeight: 28) }
                                        .buttonStyle(.bordered).disabled(busy).accessibilityLabel("Rested \(q) of 5")
                                }
                            }
                        }
                        .listRowBackground(Color.clear)
                    }
                } else {
                    Text("No nights yet. Tap Going to sleep at bedtime.").font(.footnote).foregroundStyle(.secondary)
                }
                Button { tap("start") } label: { Label("Going to sleep", systemImage: "moon.fill").frame(maxWidth: .infinity) }
                    .tint(.indigo).disabled(busy)
                if let week = part["week"] as? [Double], week.contains(where: { $0 > 0 }) {
                    Section("This week") {
                        HStack(alignment: .bottom, spacing: 4) {
                            ForEach(Array(week.enumerated()), id: \.offset) { _, h in
                                Capsule().fill(h >= goal - 0.25 ? Color.indigo : Color.gray.opacity(h > 0 ? 0.6 : 0.25))
                                    .frame(maxWidth: .infinity).frame(height: max(4, 44 * min(h, goal + 2) / (goal + 2)))
                            }
                        }
                        .frame(height: 46)
                        .accessibilityLabel("Hours slept, the last 7 nights")
                        if let avg = part["avg"] as? Double, avg > 0 { Text("Average \(hours(avg)) · goal \(hours(goal))").font(.caption2).foregroundStyle(.secondary) }
                    }
                }
                if let bed = part["bed"] as? String, let wake = part["wake"] as? String {
                    Text("Bedtime \(duoTime(bed)) · up at \(duoTime(wake))").font(.footnote).foregroundStyle(.secondary)
                }
            }
            if !said.isEmpty { Text(said).font(.footnote) }
            Section {
                Text("Wear your watch to bed with Sleep turned on in the Sleep app: nights with deep and REM sleep come in through Apple Health.")
                    .font(.caption2).foregroundStyle(.secondary)
            }
        }
        .navigationTitle("Sleep")
        .task { await sync.pull() }
    }

    private func tap(_ type: String, q: Int? = nil) {
        busy = true
        WKInterfaceDevice.current().play(type == "start" ? .start : type == "awake" ? .success : .click)
        Task { said = await sync.sleep(type, q: q); busy = false }
    }
    private func hours(_ h: Double) -> String { "\(Int(h))h \(String(format: "%02d", Int((h - Double(Int(h))) * 60 + 0.5) % 60))m" }
    private func time(_ ms: Double) -> String { Date(timeIntervalSince1970: ms / 1000).formatted(date: .omitted, time: .shortened) }
}

// MARK: - Reading the payload

struct DuoTask: Identifiable, Hashable {
    let id: String, title: String, due: String, time: String, done: Bool, list: String, listId: String, notes: String, important: Bool
    init?(_ d: [String: Any]) {
        guard let id = d["id"] as? String, let title = d["title"] as? String else { return nil }
        self.id = id; self.title = title
        due = d["due"] as? String ?? ""; time = d["time"] as? String ?? ""
        done = d["done"] as? Bool ?? false; list = d["list"] as? String ?? ""
        listId = d["listId"] as? String ?? ""; notes = d["notes"] as? String ?? ""; important = d["important"] as? Bool ?? false
    }
}
struct DuoList: Identifiable, Hashable {
    let id: String, name: String
    init?(_ d: [String: Any]) {
        guard let id = d["id"] as? String, let name = d["name"] as? String else { return nil }
        self.id = id; self.name = name
    }
}
struct DuoEvent: Identifiable {
    let id: String, date: String, title: String, time: String, location: String, mine: Bool
    init?(_ d: [String: Any]) {
        guard let title = d["title"] as? String, let date = d["date"] as? String else { return nil }
        self.title = title; self.date = date
        time = d["time"] as? String ?? ""; location = d["location"] as? String ?? ""
        id = (d["id"] as? String).map { "\($0)|\(date)" } ?? "\(date)|\(time)|\(title)"
        mine = d["mine"] as? Bool ?? false
    }
    var eventId: String { String(id.split(separator: "|").first ?? "") }
}
struct DuoChore: Identifiable {
    let id: String, title: String, who: String, emoji: String, points: Int, done: Bool
    init?(_ d: [String: Any]) {
        guard let id = d["id"] as? String, let title = d["title"] as? String else { return nil }
        self.id = id; self.title = title
        who = d["who"] as? String ?? ""; emoji = d["emoji"] as? String ?? ""
        points = (d["points"] as? NSNumber)?.intValue ?? 0; done = d["done"] as? Bool ?? false
    }
}
struct DuoGrocery: Identifiable {
    let id: String, name: String, qty: String, aisle: String, done: Bool
    init?(_ d: [String: Any]) {
        guard let id = d["id"] as? String, let name = d["name"] as? String else { return nil }
        self.id = id; self.name = name; qty = d["qty"] as? String ?? ""; aisle = d["aisle"] as? String ?? ""; done = d["done"] as? Bool ?? false
    }
}
struct DuoHabit: Identifiable {
    let id: String, name: String, emoji: String, done: Bool, streak: Int
    init?(_ d: [String: Any]) {
        guard let id = d["id"] as? String, let name = d["name"] as? String else { return nil }
        self.id = id; self.name = name; emoji = d["emoji"] as? String ?? ""; done = d["done"] as? Bool ?? false
        streak = (d["streak"] as? NSNumber)?.intValue ?? 0
    }
}
struct DuoDose: Identifiable {
    var id: String { pillId + time }
    let pillId: String, name: String, dose: String, time: String, who: String, status: String
    init?(_ d: [String: Any]) {
        guard let pillId = d["pillId"] as? String, let name = d["name"] as? String else { return nil }
        self.pillId = pillId; self.name = name; dose = d["dose"] as? String ?? ""; time = d["time"] as? String ?? ""
        who = d["who"] as? String ?? ""; status = d["status"] as? String ?? ""
    }
}
struct DuoBill: Identifiable {
    let id: String, name: String, left: Double, owed: Double, due: String, state: String, autopay: Bool
    init?(_ d: [String: Any]) {
        guard let id = d["id"] as? String, let name = d["name"] as? String else { return nil }
        self.id = id; self.name = name
        left = (d["left"] as? NSNumber)?.doubleValue ?? 0; owed = (d["owed"] as? NSNumber)?.doubleValue ?? 0
        due = d["due"] as? String ?? ""; state = d["state"] as? String ?? ""; autopay = d["autopay"] as? Bool ?? false
    }
}
struct DuoMeal: Identifiable {
    var id: String { slot }
    let slot: String, dishes: [String]
    init?(_ d: [String: Any]) {
        guard let slot = d["slot"] as? String else { return nil }
        self.slot = slot; dishes = d["dishes"] as? [String] ?? []
    }
}
struct DuoCountdown: Identifiable {
    let id: String, title: String, date: String, emoji: String, days: Int
    init?(_ d: [String: Any]) {
        guard let id = d["id"] as? String, let title = d["title"] as? String else { return nil }
        self.id = id; self.title = title; date = d["date"] as? String ?? ""; emoji = d["emoji"] as? String ?? ""
        days = (d["days"] as? NSNumber)?.intValue ?? 0
    }
}
struct DuoNote: Identifiable, Hashable {
    let id: String, title: String, text: String, at: String
    init?(_ d: [String: Any]) {
        guard let id = d["id"] as? String else { return nil }
        self.id = id; title = d["title"] as? String ?? ""; text = d["text"] as? String ?? ""; at = d["at"] as? String ?? ""
    }
    var heading: String { title.isEmpty ? (text.split(separator: "\n").first.map(String.init) ?? "Note") : title }
}

/** One hub's side of the payload, and the changes made to it on the watch. */
@MainActor
struct DuoHub {
    let link: AriseWatchLink
    let hub: String
    var part: [String: Any] {
        if let hubs = link.payload["hubs"] as? [String: Any], let p = hubs[hub] as? [String: Any] { return p }
        return hub == "life" ? link.payload : [:]
    }
    /** Whether this hub is there at all (Work once WorkHub has been opened, Family once there's a family). */
    var sent: Bool { (link.payload["hubs"] as? [String: Any])?[hub] != nil || (hub == "life" && link.payload["tasks"] != nil) }
    func list(_ key: String) -> [[String: Any]] { part[key] as? [[String: Any]] ?? [] }
    var features: Set<String> { Set(part["features"] as? [String] ?? (hub != "work" ? ["calendar", "chores"] : ["calendar"])) }
    var today: String { duoToday() }
    var tasks: [DuoTask] { list("tasks").compactMap(DuoTask.init) }
    var lists: [DuoList] { list("lists").compactMap(DuoList.init) }
    var name: String { hub == "work" ? "Work" : hub == "family" ? "Family" : "Life" }

    /** Sends a change for this hub, and changes the watch's copy of `key` the same way at once. */
    func send(_ action: [String: Any], key: String, change: @escaping (inout [[String: Any]]) -> Void) {
        let hub = self.hub
        DuoSync.shared.edit(hub: hub, action) { p in
            if var hubs = p["hubs"] as? [String: Any], var part = hubs[hub] as? [String: Any] {
                var l = part[key] as? [[String: Any]] ?? []
                change(&l); part[key] = l; hubs[hub] = part; p["hubs"] = hubs
            }
            if hub == "life" { var l = p[key] as? [[String: Any]] ?? []; change(&l); p[key] = l }
        }
    }
    /** Checks something off (or back on), saying which way. */
    func set(_ key: String, id: String, done: Bool, type: String, field: String = "done") {
        if field == "done" { DuoSync.shared.remember(hub: hub, key: key, id: id, done: done) }
        send(["type": type, "id": id, "done": done], key: key) { l in
            if let i = l.firstIndex(where: { $0["id"] as? String == id }) { l[i][field] = done }
        }
    }
    func remove(_ key: String, id: String, type: String) {
        send(["type": type, "id": id], key: key) { l in l.removeAll { $0["id"] as? String == id } }
    }
}

// MARK: - Home

struct DuoWatchHome: View {
    @ObservedObject private var link = AriseWatchLink.shared
    @ObservedObject private var sync = DuoSync.shared
    @AppStorage("duo.hub") private var hub = "life"
    @State private var adding = false
    @State private var noting = false
    @State private var editing: DuoTask?
    @State private var deleting: DuoTask?
    private var h: DuoHub { DuoHub(link: link, hub: hub) }

    var body: some View {
        NavigationStack {
            List {
                switcher.listRowBackground(Color.clear).listRowInsets(EdgeInsets(top: 0, leading: 2, bottom: 4, trailing: 2))
                if !h.sent {
                    Text(hub == "work" ? "Open WorkHub on your iPhone once, and your work to-dos show up here." : "Open Todo Super App on your iPhone once, and your day shows up here.")
                        .font(.footnote).foregroundStyle(.secondary)
                } else {
                    DuoSummary(h: h).listRowBackground(Color.clear)
                    HStack(spacing: 6) {
                        quick("To-do", "plus") { adding = true }
                        if h.hub == "work" || h.features.contains("notes") { quick("Note", "square.and.pencil") { noting = true } }
                    }
                    .listRowBackground(Color.clear).listRowInsets(EdgeInsets(top: 2, leading: 2, bottom: 2, trailing: 2))
                    DuoTaskRows(h: h, filter: .today, limit: 8, editing: $editing, deleting: $deleting)
                    Section("Apps") {
                        NavigationLink { DuoTasksPage(h: h) } label: { tile("All to-dos", "checklist", .blue, badge: h.tasks.filter { !$0.done }.count) }
                        if h.features.contains("calendar") { NavigationLink { DuoCalendarPage(h: h) } label: { tile("Calendar", "calendar", .red, badge: h.list("events").compactMap(DuoEvent.init).filter { $0.date == h.today }.count) } }
                        if h.hub == "work" || h.features.contains("notes") { NavigationLink { DuoNotesPage(h: h) } label: { tile("Notes", "note.text", .yellow, badge: 0) } }
                        if h.features.contains("grocery") { NavigationLink { DuoGroceryPage(h: h) } label: { tile("Grocery list", "cart.fill", .green, badge: h.list("groceries").compactMap(DuoGrocery.init).filter { !$0.done }.count) } }
                        if h.features.contains("chores") { NavigationLink { DuoChoresPage(h: h) } label: { tile("Chores", "star.fill", .orange, badge: h.list("chores").compactMap(DuoChore.init).filter { !$0.done }.count) } }
                        if h.features.contains("habits") { NavigationLink { DuoHabitsPage(h: h) } label: { tile("Habits", "flame.fill", .pink, badge: h.list("habits").compactMap(DuoHabit.init).filter { !$0.done }.count) } }
                        if h.features.contains("pills") { NavigationLink { DuoPillsPage(h: h) } label: { tile("Medicine", "pills.fill", .teal, badge: h.list("pills").compactMap(DuoDose.init).filter { $0.status.isEmpty }.count) } }
                        if h.features.contains("money") { NavigationLink { DuoMoneyPage(h: h) } label: { tile("Money & bills", "dollarsign.circle.fill", .mint, badge: h.list("bills").compactMap(DuoBill.init).filter { $0.left > 0 }.count) } }
                        if h.features.contains("meals") { NavigationLink { DuoMealsPage(h: h) } label: { tile("Today's meals", "fork.knife", .brown, badge: 0) } }
                        if h.features.contains("countdowns") { NavigationLink { DuoCountdownsPage(h: h) } label: { tile("Countdowns", "hourglass", .purple, badge: 0) } }
                        // Sleep Score (Dec 13, 2026): the same nights as the phone, from the account.
                        if link.payload["sleep"] != nil { NavigationLink { DuoSleepPage() } label: { tile("Sleep", "moon.zzz.fill", .indigo, badge: 0) } }
                    }
                }
                Section { DuoSyncNote() }
            }
            .navigationTitle(h.name)
            .refreshable { await sync.pull() }
            .sheet(isPresented: $adding) { DuoTaskEditor(h: h, task: nil) }
            .sheet(isPresented: $noting) { DuoNoteEditor(h: h, note: nil) }
            .duoTaskSheets(h: h, editing: $editing, deleting: $deleting)
        }
        .tint(duoViolet)
        .onAppear {
            if UserDefaults.standard.bool(forKey: "watchSample") && link.payload.isEmpty { link.preview(duoWatchSample()) }
            if let s = UserDefaults.standard.string(forKey: "duoHub"), s == "work" || s == "life" || s == "family" { hub = s }
            // A hub that isn't there (any more) goes back to Life, once the watch has its copy to tell.
            if !link.payload.isEmpty && !hubs.contains(hub) { hub = "life" }
        }
    }

    /** The hubs there are: Life always, Family and Work once there's something for them. */
    private var hubs: [String] {
        let sent = link.payload["hubs"] as? [String: Any] ?? [:]
        return ["life"] + (sent["family"] != nil ? ["family"] : []) + (sent["work"] != nil ? ["work"] : [])
    }

    /** Life | Family | Work, each on one line, like the switch at the top of the phone app. */
    private var switcher: some View {
        HStack(spacing: 3) {
            ForEach(hubs.count > 1 ? hubs : ["life", "work"], id: \.self) { id in
                Button {
                    WKInterfaceDevice.current().play(.click)
                    withAnimation(.snappy) { hub = id }
                } label: {
                    Text(id == "work" ? "Work" : id == "family" ? "Family" : "Life")
                        .font(.system(size: 13, weight: .semibold, design: .rounded))
                        .lineLimit(1).minimumScaleFactor(0.65).allowsTightening(true)
                        .frame(maxWidth: .infinity, minHeight: 30)
                        .padding(.horizontal, 3)
                        .background(Capsule().fill(hub == id ? duoViolet : Color.white.opacity(0.13)))
                        .foregroundStyle(.white)
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(hub == id ? .isSelected : [])
            }
        }
    }

    private func quick(_ name: String, _ symbol: String, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Label(name, systemImage: symbol).font(.system(size: 14, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.7)
                .frame(maxWidth: .infinity, minHeight: 36)
                .background(RoundedRectangle(cornerRadius: 12).fill(duoViolet.opacity(0.9)))
                .foregroundStyle(.white)
        }
        .buttonStyle(.plain)
    }

    private func tile(_ name: String, _ symbol: String, _ color: Color, badge: Int) -> some View {
        HStack(spacing: 8) {
            Image(systemName: symbol).font(.system(size: 13, weight: .semibold)).foregroundStyle(.white)
                .frame(width: 26, height: 26).background(Circle().fill(color.gradient))
            Text(name).font(.footnote.bold()).lineLimit(1).minimumScaleFactor(0.8)
            Spacer(minLength: 0)
            if badge > 0 { Text("\(badge)").font(.caption2.bold()).padding(.horizontal, 6).padding(.vertical, 2).background(Capsule().fill(duoViolet.opacity(0.4))) }
        }
    }
}

/** Under each list: saved to the account, or how fresh the iPhone's copy is. */
struct DuoSyncNote: View {
    @ObservedObject private var sync = DuoSync.shared
    @ObservedObject private var link = AriseWatchLink.shared
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            if sync.saving > 0 {
                Label("Saving…", systemImage: "arrow.triangle.2.circlepath").font(.caption2).foregroundStyle(.secondary)
            } else if sync.connected && !sync.offline {
                Label(sync.lastSaved.map { "Saved \($0.formatted(.relative(presentation: .named)))" } ?? "Up to date with your account", systemImage: "checkmark.icloud").font(.caption2).foregroundStyle(.secondary)
            } else if sync.offline {
                Label("No internet: changes go through your iPhone", systemImage: "iphone").font(.caption2).foregroundStyle(.secondary)
            }
            AriseUpdatedNote(empty: "Open Todo Super App on your iPhone once, and your day shows up here.")
        }
    }
}

/** "Good evening, Jeremy" with a ring for how much of today is done, and what's next on the calendar. */
struct DuoSummary: View {
    let h: DuoHub
    var body: some View {
        let today = h.today
        let todayAll = h.tasks.filter { $0.due == today || (!$0.done && !$0.due.isEmpty && $0.due < today) }
        let chores = h.list("chores").compactMap(DuoChore.init)
        let doneCount = todayAll.filter(\.done).count + chores.filter(\.done).count
        let total = todayAll.count + chores.count
        let due = todayAll.filter { !$0.done }.count
        let hour = Calendar.current.component(.hour, from: Date())
        let part = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening"
        let name = h.link.text("name")
        let events = h.list("events").compactMap(DuoEvent.init).filter { $0.date == today }
        let now = timeFormat.string(from: Date())
        let next = events.first { !$0.time.isEmpty && $0.time >= now } ?? events.first { $0.time.isEmpty }
        return HStack(spacing: 10) {
            ZStack {
                Circle().stroke(duoViolet.opacity(0.25), lineWidth: 5)
                Circle().trim(from: 0, to: total == 0 ? 1 : CGFloat(doneCount) / CGFloat(total))
                    .stroke(total > 0 && doneCount == total ? .green : duoViolet, style: StrokeStyle(lineWidth: 5, lineCap: .round))
                    .rotationEffect(.degrees(-90))
                Text(total == 0 ? "✓" : "\(doneCount)/\(total)").font(.system(size: 11, weight: .bold)).minimumScaleFactor(0.6)
            }
            .frame(width: 42, height: 42)
            VStack(alignment: .leading, spacing: 1) {
                Text(name.isEmpty ? part : "\(part), \(name)").font(.footnote.bold()).lineLimit(2).minimumScaleFactor(0.8)
                Text(due == 0 ? "Nothing due today" : "\(due) due today").font(.caption2).foregroundStyle(.secondary)
                if let e = next { Text("\(e.time.isEmpty ? "All day" : duoTime(e.time)) · \(e.title)").font(.caption2).foregroundStyle(duoViolet).lineLimit(1) }
            }
        }
    }
}

// MARK: - To-dos

enum DuoTaskFilter { case today, later, anytime, done }

struct DuoTaskRows: View {
    let h: DuoHub
    let filter: DuoTaskFilter
    var limit = 60
    @Binding var editing: DuoTask?
    @Binding var deleting: DuoTask?
    var body: some View {
        let today = h.today
        let all = h.tasks
        let items: [DuoTask] = {
            switch filter {
            case .today: return all.filter { !$0.done && !$0.due.isEmpty && $0.due <= today }.sorted { ($0.important ? 0 : 1, $0.due, $0.time) < ($1.important ? 0 : 1, $1.due, $1.time) }
            case .later: return all.filter { !$0.done && $0.due > today }.sorted { ($0.due, $0.time) < ($1.due, $1.time) }
            case .anytime: return all.filter { !$0.done && $0.due.isEmpty }
            case .done: return all.filter(\.done)
            }
        }()
        let title: String = { switch filter { case .today: return "Today"; case .later: return "Coming up"; case .anytime: return "Anytime"; case .done: return "Done" } }()
        if filter == .today || !items.isEmpty {
            Section {
                if items.isEmpty { Text("Nothing due today 🎉").font(.footnote).foregroundStyle(.secondary) }
                ForEach(items.prefix(limit)) { t in row(t, today: today) }
                if items.count > limit { NavigationLink("\(items.count - limit) more") { DuoTasksPage(h: h) }.font(.footnote) }
            } header: { Text(title) } footer: {
                if filter == .today && !items.isEmpty { Text("Tap to check off. Swipe for edit or delete.").font(.system(size: 10)) }
            }
        }
    }
    private func toggle(_ t: DuoTask) {
        WKInterfaceDevice.current().play(t.done ? .click : .success)
        h.set("tasks", id: t.id, done: !t.done, type: "toggle")
    }
    private func row(_ t: DuoTask, today: String) -> some View {
        let overdue = !t.done && !t.due.isEmpty && t.due < today
        return Button { toggle(t) } label: {
            HStack(alignment: .top, spacing: 8) {
                Image(systemName: t.done ? "checkmark.circle.fill" : "circle").font(.system(size: 18))
                    .foregroundStyle(t.done ? .green : overdue ? .red : .secondary)
                VStack(alignment: .leading, spacing: 1) {
                    HStack(spacing: 3) {
                        if t.important && !t.done { Image(systemName: "exclamationmark").font(.caption2.bold()).foregroundStyle(.orange) }
                        Text(t.title).font(.footnote).strikethrough(t.done).foregroundStyle(t.done ? .secondary : .primary).lineLimit(3)
                    }
                    let when = overdue ? "Overdue · " + duoDay(t.due, today: today) : t.due == today || t.due.isEmpty ? "" : duoDay(t.due, today: today)
                    let sub = [when, t.time.isEmpty ? "" : duoTime(t.time), t.list].filter { !$0.isEmpty }.joined(separator: " · ")
                    if !sub.isEmpty { Text(sub).font(.caption2).foregroundStyle(overdue ? .red : .secondary).lineLimit(1) }
                    if !t.notes.isEmpty { Text(t.notes).font(.caption2).foregroundStyle(.secondary).lineLimit(1) }
                }
            }
        }
        .swipeActions(edge: .trailing) {
            Button { editing = t } label: { Image(systemName: "pencil") }.tint(duoViolet)
            Button { deleting = t } label: { Image(systemName: "trash") }.tint(.red)
        }
        .swipeActions(edge: .leading) {
            Button { toggle(t) } label: { Image(systemName: t.done ? "arrow.uturn.backward" : "checkmark") }.tint(t.done ? .gray : .green)
        }
    }
}

struct DuoTasksPage: View {
    let h: DuoHub
    @State private var adding = false
    @State private var showDone = false
    @State private var editing: DuoTask?
    @State private var deleting: DuoTask?
    var body: some View {
        List {
            Button { adding = true } label: { Label("Add a to-do", systemImage: "plus.circle.fill").foregroundStyle(duoViolet) }
            DuoTaskRows(h: h, filter: .today, editing: $editing, deleting: $deleting)
            DuoTaskRows(h: h, filter: .later, editing: $editing, deleting: $deleting)
            DuoTaskRows(h: h, filter: .anytime, editing: $editing, deleting: $deleting)
            let done = h.tasks.filter(\.done).count
            if done > 0 {
                Toggle("Show done (\(done))", isOn: $showDone)
                if showDone { DuoTaskRows(h: h, filter: .done, editing: $editing, deleting: $deleting) }
            }
        }
        .navigationTitle("To-dos")
        .sheet(isPresented: $adding) { DuoTaskEditor(h: h, task: nil) }
        .duoTaskSheets(h: h, editing: $editing, deleting: $deleting)
    }
}

extension View {
    /** Editing a to-do (swiped "edit") and asking before one is deleted (swiped "delete"). */
    func duoTaskSheets(h: DuoHub, editing: Binding<DuoTask?>, deleting: Binding<DuoTask?>) -> some View {
        self
            .sheet(item: editing) { t in DuoTaskEditor(h: h, task: t) }
            .confirmationDialog(deleting.wrappedValue.map { "Delete \"\($0.title)\"?" } ?? "", isPresented: Binding(get: { deleting.wrappedValue != nil }, set: { if !$0 { deleting.wrappedValue = nil } }), titleVisibility: .visible) {
                Button("Delete", role: .destructive) {
                    if let t = deleting.wrappedValue { WKInterfaceDevice.current().play(.click); h.remove("tasks", id: t.id, type: "delete") }
                    deleting.wrappedValue = nil
                }
                Button("Cancel", role: .cancel) { deleting.wrappedValue = nil }
            }
    }
}

/** A new to-do or one being changed: the name (typed, scribbled or said), the day, a time, the list, important,
 *  notes; and for one that's there, done and delete. */
struct DuoTaskEditor: View {
    let h: DuoHub
    let task: DuoTask?
    @Environment(\.dismiss) private var dismiss
    @State private var title = ""
    @State private var when = "today"
    @State private var pickedDay = Date()
    @State private var hasTime = false
    @State private var time = Date()
    @State private var listId = ""
    @State private var important = false
    @State private var notes = ""
    @State private var confirmDelete = false
    @State private var ready = false

    var body: some View {
        Form {
            Section { TextField(task == nil ? "What needs doing?" : "To-do", text: $title) }
            Section("When") {
                Picker("Day", selection: $when) {
                    Text("Today").tag("today")
                    Text("Tomorrow").tag("tomorrow")
                    Text("This weekend").tag("weekend")
                    Text("Next week").tag("nextweek")
                    Text("No date").tag("none")
                    Text("Pick a day…").tag("pick")
                }
                if when == "pick" { DatePicker("Day", selection: $pickedDay, displayedComponents: .date) }
                if when != "none" {
                    Toggle("At a time", isOn: $hasTime)
                    if hasTime { DatePicker("Time", selection: $time, displayedComponents: .hourAndMinute) }
                }
            }
            Section {
                Toggle("Important", isOn: $important)
                if !h.lists.isEmpty {
                    Picker("List", selection: $listId) {
                        if h.hub == "work" { Text("No list").tag("") }
                        ForEach(h.lists) { Text($0.name).tag($0.id) }
                    }
                }
                TextField("Notes", text: $notes, axis: .vertical).lineLimit(1...4)
            }
            Section {
                Button { save() } label: { Label(task == nil ? "Add" : "Save", systemImage: "checkmark").frame(maxWidth: .infinity) }
                    .tint(duoViolet).disabled(title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                if let t = task {
                    Button {
                        WKInterfaceDevice.current().play(t.done ? .click : .success)
                        h.set("tasks", id: t.id, done: !t.done, type: "toggle")
                        dismiss()
                    } label: { Label(t.done ? "Not done" : "Mark done", systemImage: t.done ? "arrow.uturn.backward" : "checkmark.circle").frame(maxWidth: .infinity) }
                    Button(role: .destructive) { confirmDelete = true } label: { Label("Delete", systemImage: "trash").frame(maxWidth: .infinity) }
                }
            }
        }
        .navigationTitle(task == nil ? "New to-do" : "Edit")
        .onAppear { load() }
        .confirmationDialog("Delete this to-do?", isPresented: $confirmDelete, titleVisibility: .visible) {
            Button("Delete", role: .destructive) {
                if let t = task { h.remove("tasks", id: t.id, type: "delete") }
                WKInterfaceDevice.current().play(.click)
                dismiss()
            }
            Button("Cancel", role: .cancel) {}
        }
    }

    private func load() {
        guard !ready else { return }
        ready = true
        listId = h.hub == "work" ? "" : (h.lists.first?.id ?? "")
        guard let t = task else { return }
        title = t.title; notes = t.notes; important = t.important
        if !t.listId.isEmpty { listId = t.listId }
        let today = h.today
        if t.due.isEmpty { when = "none" }
        else if t.due == today { when = "today" }
        else if t.due == duoAddDays(today, 1) { when = "tomorrow" }
        else { when = "pick"; pickedDay = duoDate(t.due) ?? Date() }
        if !t.time.isEmpty, let d = timeFormat.date(from: t.time) {
            hasTime = true
            let c = Calendar.current.dateComponents([.hour, .minute], from: d)
            time = Calendar.current.date(bySettingHour: c.hour ?? 9, minute: c.minute ?? 0, second: 0, of: Date()) ?? Date()
        }
    }

    private var due: String {
        let today = h.today
        switch when {
        case "today": return today
        case "tomorrow": return duoAddDays(today, 1)
        case "weekend": return duoWeekend(today)
        case "nextweek": return duoNextWeek(today)
        case "pick": return dayFormat.string(from: pickedDay)
        default: return ""
        }
    }

    private func save() {
        let name = title.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !name.isEmpty else { return }
        let day = due, at = !day.isEmpty && hasTime ? timeFormat.string(from: time) : ""
        let note = notes.trimmingCharacters(in: .whitespacesAndNewlines)
        let listName = h.lists.first { $0.id == listId }?.name ?? ""
        if let t = task {
            h.send(["type": "edit", "id": t.id, "title": name, "due": day, "time": at, "notes": note, "important": important, "listId": listId], key: "tasks") { l in
                if let i = l.firstIndex(where: { $0["id"] as? String == t.id }) {
                    l[i]["title"] = name; l[i]["due"] = day; l[i]["time"] = at; l[i]["notes"] = note; l[i]["important"] = important
                    if !listId.isEmpty { l[i]["listId"] = listId; l[i]["list"] = listName }
                }
            }
        } else {
            let id = duoNewId()
            h.send(["type": "add", "id": id, "title": name, "due": day, "time": at, "notes": note, "important": important, "listId": listId], key: "tasks") { l in
                l.insert(["id": id, "title": name, "due": day, "time": at, "done": false, "list": listName, "listId": listId, "notes": note, "important": important], at: 0)
            }
        }
        WKInterfaceDevice.current().play(.success)
        dismiss()
    }
}

// MARK: - Notes

struct DuoNotesPage: View {
    let h: DuoHub
    @State private var adding = false
    var body: some View {
        let notes = h.list("notes").compactMap(DuoNote.init)
        List {
            Button { adding = true } label: { Label("New note", systemImage: "square.and.pencil").foregroundStyle(duoViolet) }
            if notes.isEmpty { Text("No notes yet.").font(.footnote).foregroundStyle(.secondary) }
            ForEach(notes) { n in
                NavigationLink { DuoNoteView(h: h, id: n.id) } label: {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(n.heading).font(.footnote.bold()).lineLimit(2)
                        if !n.text.isEmpty && n.text != n.heading { Text(n.text).font(.caption2).foregroundStyle(.secondary).lineLimit(2) }
                    }
                }
                .swipeActions { Button(role: .destructive) { h.remove("notes", id: n.id, type: "note-delete") } label: { Image(systemName: "trash") } }
            }
        }
        .navigationTitle("Notes")
        .sheet(isPresented: $adding) { DuoNoteEditor(h: h, note: nil) }
    }
}

/** One note, to read; Edit and Delete under it. */
struct DuoNoteView: View {
    let h: DuoHub
    let id: String
    @Environment(\.dismiss) private var dismiss
    @State private var editing = false
    @State private var confirmDelete = false
    var body: some View {
        let note = h.list("notes").compactMap(DuoNote.init).first { $0.id == id }
        ScrollView {
            VStack(alignment: .leading, spacing: 8) {
                if let n = note {
                    if !n.title.isEmpty { Text(n.title).font(.headline) }
                    Text(n.text.isEmpty ? "Nothing written yet." : n.text).font(.footnote).foregroundStyle(n.text.isEmpty ? .secondary : .primary)
                    HStack {
                        Button { editing = true } label: { Label("Edit", systemImage: "pencil") }.tint(duoViolet)
                        Button(role: .destructive) { confirmDelete = true } label: { Image(systemName: "trash") }
                    }
                    .padding(.top, 6)
                } else {
                    Text("This note was deleted.").font(.footnote).foregroundStyle(.secondary)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .navigationTitle("Note")
        .sheet(isPresented: $editing) { if let n = note { DuoNoteEditor(h: h, note: n) } }
        .confirmationDialog("Delete this note?", isPresented: $confirmDelete, titleVisibility: .visible) {
            Button("Delete", role: .destructive) { h.remove("notes", id: id, type: "note-delete"); dismiss() }
            Button("Cancel", role: .cancel) {}
        }
    }
}

/** A new note or one being changed: typed, scribbled or said. */
struct DuoNoteEditor: View {
    let h: DuoHub
    let note: DuoNote?
    @Environment(\.dismiss) private var dismiss
    @State private var title = ""
    @State private var text = ""
    @State private var ready = false
    var body: some View {
        Form {
            TextField("Title (optional)", text: $title)
            TextField("Write your note", text: $text, axis: .vertical).lineLimit(3...12)
            Button {
                let t = title.trimmingCharacters(in: .whitespacesAndNewlines), words = text.trimmingCharacters(in: .whitespacesAndNewlines)
                guard !(t.isEmpty && words.isEmpty) else { return }
                let now = duoToday()
                if let n = note {
                    h.send(["type": "note-edit", "id": n.id, "title": t, "text": words], key: "notes") { l in
                        if let i = l.firstIndex(where: { $0["id"] as? String == n.id }) { l[i]["title"] = t; l[i]["text"] = words; l[i]["at"] = now }
                    }
                } else {
                    let id = duoNewId()
                    h.send(["type": "note-add", "id": id, "title": t, "text": words], key: "notes") { l in l.insert(["id": id, "title": t, "text": words, "at": now], at: 0) }
                }
                WKInterfaceDevice.current().play(.success)
                dismiss()
            } label: { Label(note == nil ? "Save note" : "Save", systemImage: "checkmark").frame(maxWidth: .infinity) }
            .tint(duoViolet)
            .disabled(title.trimmingCharacters(in: .whitespaces).isEmpty && text.trimmingCharacters(in: .whitespaces).isEmpty)
        }
        .navigationTitle(note == nil ? "New note" : "Edit note")
        .onAppear { if !ready, let n = note { title = n.title; text = n.text }; ready = true }
    }
}

// MARK: - Calendar

struct DuoCalendarPage: View {
    let h: DuoHub
    @State private var adding = false
    var body: some View {
        let events = h.list("events").compactMap(DuoEvent.init)
        let days = Array(Set(events.map(\.date))).sorted()
        List {
            Button { adding = true } label: { Label("Add an event", systemImage: "calendar.badge.plus").foregroundStyle(duoViolet) }
            if events.isEmpty { Text("Nothing on the calendar this week.").font(.footnote).foregroundStyle(.secondary) }
            ForEach(days, id: \.self) { day in
                Section(duoDay(day, today: h.today)) {
                    ForEach(events.filter { $0.date == day }) { e in
                        HStack(alignment: .top, spacing: 8) {
                            RoundedRectangle(cornerRadius: 2).fill(duoViolet).frame(width: 4)
                            VStack(alignment: .leading, spacing: 1) {
                                Text(e.title).font(.footnote).lineLimit(3)
                                Text([e.time.isEmpty ? "All day" : duoTime(e.time), e.location].filter { !$0.isEmpty }.joined(separator: " · ")).font(.caption2).foregroundStyle(.secondary).lineLimit(2)
                            }
                        }
                        .swipeActions {
                            if e.mine {
                                Button(role: .destructive) {
                                    let eid = e.eventId
                                    h.send(["type": "event-delete", "id": eid], key: "events") { l in l.removeAll { $0["id"] as? String == eid } }
                                } label: { Image(systemName: "trash") }
                            }
                        }
                    }
                }
            }
        }
        .navigationTitle("Calendar")
        .sheet(isPresented: $adding) { DuoEventEditor(h: h) }
    }
}

struct DuoEventEditor: View {
    let h: DuoHub
    @Environment(\.dismiss) private var dismiss
    @State private var title = ""
    @State private var day = Date()
    @State private var hasTime = true
    @State private var time = Calendar.current.date(bySettingHour: Calendar.current.component(.hour, from: Date()) + 1, minute: 0, second: 0, of: Date()) ?? Date()
    @State private var place = ""
    var body: some View {
        Form {
            TextField("What's happening?", text: $title)
            DatePicker("Day", selection: $day, displayedComponents: .date)
            Toggle("At a time", isOn: $hasTime)
            if hasTime { DatePicker("Time", selection: $time, displayedComponents: .hourAndMinute) }
            TextField("Where (optional)", text: $place)
            Button {
                let t = title.trimmingCharacters(in: .whitespacesAndNewlines)
                guard !t.isEmpty else { return }
                let id = duoNewId(), date = dayFormat.string(from: day), at = hasTime ? timeFormat.string(from: time) : "", loc = place.trimmingCharacters(in: .whitespacesAndNewlines)
                h.send(["type": "event-add", "id": id, "title": t, "date": date, "time": at, "location": loc], key: "events") { l in
                    l.append(["id": id, "date": date, "title": t, "time": at, "location": loc, "mine": true])
                    l.sort { (($0["date"] as? String ?? ""), ($0["time"] as? String ?? "")) < (($1["date"] as? String ?? ""), ($1["time"] as? String ?? "")) }
                }
                WKInterfaceDevice.current().play(.success)
                dismiss()
            } label: { Label("Add", systemImage: "checkmark").frame(maxWidth: .infinity) }
            .tint(duoViolet).disabled(title.trimmingCharacters(in: .whitespaces).isEmpty)
        }
        .navigationTitle("New event")
    }
}

// MARK: - Chores, grocery list

struct DuoChoresPage: View {
    let h: DuoHub
    var body: some View {
        let chores = h.list("chores").compactMap(DuoChore.init)
        List {
            if chores.isEmpty { Text("No chores today.").font(.footnote).foregroundStyle(.secondary) }
            ForEach(chores) { c in
                Button { WKInterfaceDevice.current().play(c.done ? .click : .success); h.set("chores", id: c.id, done: !c.done, type: "chore") } label: {
                    HStack(spacing: 8) {
                        Image(systemName: c.done ? "checkmark.square.fill" : "square").foregroundStyle(c.done ? .green : .secondary)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(c.title).font(.footnote).strikethrough(c.done).lineLimit(2)
                            let sub = [c.who.isEmpty ? "Anyone" : "\(c.emoji) \(c.who)".trimmingCharacters(in: .whitespaces), c.points > 0 ? "+\(c.points) ⭐" : ""].filter { !$0.isEmpty }.joined(separator: " · ")
                            Text(sub).font(.caption2).foregroundStyle(.secondary).lineLimit(1)
                        }
                    }
                }
            }
        }
        .navigationTitle("Chores")
    }
}

struct DuoGroceryPage: View {
    let h: DuoHub
    @State private var adding = false
    var body: some View {
        let items = h.list("groceries").compactMap(DuoGrocery.init)
        let left = items.filter { !$0.done }, got = items.filter(\.done)
        List {
            Button { adding = true } label: { Label("Add items", systemImage: "plus.circle.fill").foregroundStyle(duoViolet) }
            Section(left.isEmpty ? "All set" : "\(left.count) to get") { ForEach(left) { row($0) } }
            if !got.isEmpty {
                Section("In the cart") {
                    ForEach(got) { row($0) }
                    Button(role: .destructive) {
                        h.send(["type": "grocery-clear"], key: "groceries") { l in l.removeAll { ($0["done"] as? Bool) == true } }
                    } label: { Label("Clear the cart", systemImage: "trash") }
                }
            }
        }
        .navigationTitle("Grocery list")
        .sheet(isPresented: $adding) { DuoAddGrocery(h: h) }
    }
    private func row(_ g: DuoGrocery) -> some View {
        Button { WKInterfaceDevice.current().play(g.done ? .click : .success); h.set("groceries", id: g.id, done: !g.done, type: "grocery") } label: {
            HStack(spacing: 8) {
                Image(systemName: g.done ? "checkmark.circle.fill" : "circle").foregroundStyle(g.done ? .green : .secondary)
                VStack(alignment: .leading, spacing: 1) {
                    Text(g.name).font(.footnote).strikethrough(g.done).lineLimit(2)
                    let sub = [g.qty, g.aisle].filter { !$0.isEmpty }.joined(separator: " · ")
                    if !sub.isEmpty { Text(sub).font(.caption2).foregroundStyle(.secondary).lineLimit(1) }
                }
            }
        }
        .swipeActions { Button(role: .destructive) { h.remove("groceries", id: g.id, type: "grocery-delete") } label: { Image(systemName: "trash") } }
    }
}

struct DuoAddGrocery: View {
    let h: DuoHub
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    var body: some View {
        Form {
            TextField("Milk, eggs and bread", text: $name)
            Text("Say or type several at once: \"milk, eggs and bread\".").font(.caption2).foregroundStyle(.secondary)
            Button {
                let names = name.replacingOccurrences(of: " and ", with: ",").split(separator: ",").map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }
                for n in names.prefix(15) {
                    let id = duoNewId()
                    h.send(["type": "grocery-add", "id": id, "name": n], key: "groceries") { l in l.insert(["id": id, "name": n, "qty": "", "aisle": "", "done": false], at: 0) }
                }
                WKInterfaceDevice.current().play(.success)
                dismiss()
            } label: { Label("Add", systemImage: "checkmark").frame(maxWidth: .infinity) }
            .tint(duoViolet).disabled(name.trimmingCharacters(in: .whitespaces).isEmpty)
        }
        .navigationTitle("Add items")
    }
}

// MARK: - Habits, medicine

struct DuoHabitsPage: View {
    let h: DuoHub
    var body: some View {
        let habits = h.list("habits").compactMap(DuoHabit.init)
        List {
            if habits.isEmpty { Text("Add habits in the Habits app on your iPhone.").font(.footnote).foregroundStyle(.secondary) }
            ForEach(habits) { x in
                Button {
                    WKInterfaceDevice.current().play(x.done ? .click : .success)
                    DuoSync.shared.remember(hub: h.hub, key: "habits", id: x.id, done: !x.done)
                    h.send(["type": "habit", "id": x.id, "done": !x.done], key: "habits") { l in
                        if let i = l.firstIndex(where: { $0["id"] as? String == x.id }) {
                            l[i]["done"] = !x.done
                            l[i]["streak"] = max(0, ((l[i]["streak"] as? NSNumber)?.intValue ?? 0) + (x.done ? -1 : 1))
                        }
                    }
                } label: {
                    HStack(spacing: 8) {
                        Text(x.emoji.isEmpty ? "•" : x.emoji).font(.title3).frame(width: 30, height: 30).background(Circle().fill(x.done ? Color.green.opacity(0.35) : Color.white.opacity(0.1)))
                        VStack(alignment: .leading, spacing: 1) {
                            Text(x.name).font(.footnote).lineLimit(2)
                            Text(x.done ? "Done today" + (x.streak > 1 ? " · \(x.streak) days in a row" : "") : x.streak > 0 ? "\(x.streak) days in a row" : "Not yet today").font(.caption2).foregroundStyle(x.done ? .green : .secondary)
                        }
                    }
                }
            }
        }
        .navigationTitle("Habits")
    }
}

struct DuoPillsPage: View {
    let h: DuoHub
    var body: some View {
        let doses = h.list("pills").compactMap(DuoDose.init)
        List {
            if doses.isEmpty { Text("No medicine due today.").font(.footnote).foregroundStyle(.secondary) }
            ForEach(doses) { d in
                VStack(alignment: .leading, spacing: 4) {
                    HStack {
                        Text(d.name).font(.footnote.bold()).lineLimit(2)
                        Spacer(minLength: 0)
                        Text(duoTime(d.time)).font(.caption2).foregroundStyle(.secondary)
                    }
                    let sub = [d.dose, d.who].filter { !$0.isEmpty }.joined(separator: " · ")
                    if !sub.isEmpty { Text(sub).font(.caption2).foregroundStyle(.secondary) }
                    if d.status.isEmpty {
                        HStack {
                            Button("Taken") { mark(d, "taken") }.tint(.green)
                            Button("Skip") { mark(d, "skipped") }.tint(.gray)
                        }
                        .buttonStyle(.bordered).font(.caption)
                    } else {
                        Button { mark(d, nil) } label: {
                            Label(d.status == "taken" ? "Taken" : "Skipped", systemImage: d.status == "taken" ? "checkmark.circle.fill" : "minus.circle").font(.caption).foregroundStyle(d.status == "taken" ? .green : .secondary)
                        }
                        .buttonStyle(.plain)
                        .accessibilityHint("Tap to undo")
                    }
                }
            }
        }
        .navigationTitle("Medicine")
    }
    private func mark(_ d: DuoDose, _ status: String?) {
        WKInterfaceDevice.current().play(status == "taken" ? .success : .click)
        h.send(["type": "pill", "pillId": d.pillId, "time": d.time, "status": status ?? ""], key: "pills") { l in
            if let i = l.firstIndex(where: { $0["pillId"] as? String == d.pillId && $0["time"] as? String == d.time }) { l[i]["status"] = status ?? "" }
        }
    }
}

// MARK: - Money and bills

struct DuoMoneyPage: View {
    let h: DuoHub
    @State private var paying: DuoBill?
    var body: some View {
        let m = h.part["money"] as? [String: Any] ?? [:]
        let amount = (m["amount"] as? NSNumber)?.doubleValue ?? 0
        let spent = (m["spent"] as? NSNumber)?.doubleValue ?? 0, budgeted = (m["budgeted"] as? NSNumber)?.doubleValue ?? 0
        let until = m["until"] as? String ?? ""
        let bills = h.list("bills").compactMap(DuoBill.init)
        List {
            VStack(alignment: .leading, spacing: 3) {
                Text((m["label"] as? String ?? "Left this month") + (until.isEmpty ? "" : " until \(duoDay(until, today: h.today))")).font(.caption2).foregroundStyle(.secondary)
                Text(duoMoney(amount)).font(.title3.bold()).foregroundStyle(amount < 0 ? .red : .primary).minimumScaleFactor(0.6)
                if budgeted > 0 {
                    ProgressView(value: min(1, spent / budgeted)).tint(spent > budgeted ? .red : duoViolet)
                    Text("\(duoMoney(spent)) of \(duoMoney(budgeted)) spent").font(.caption2).foregroundStyle(.secondary)
                }
            }
            .listRowBackground(Color.clear)
            Section("Bills") {
                if bills.isEmpty { Text("No bills this month.").font(.footnote).foregroundStyle(.secondary) }
                ForEach(bills) { b in
                    Button { if b.left > 0 { paying = b } } label: {
                        HStack(spacing: 8) {
                            Image(systemName: b.left <= 0 ? "checkmark.circle.fill" : b.state == "late" ? "exclamationmark.circle.fill" : "circle").foregroundStyle(b.left <= 0 ? .green : b.state == "late" ? .red : .secondary)
                            VStack(alignment: .leading, spacing: 1) {
                                Text(b.name).font(.footnote).lineLimit(1)
                                Text(b.left <= 0 ? "Paid" : [b.state == "late" ? "Past due" : b.due.isEmpty ? "" : "Due " + duoDay(b.due, today: h.today), b.autopay ? "Autopay" : ""].filter { !$0.isEmpty }.joined(separator: " · ")).font(.caption2).foregroundStyle(b.state == "late" && b.left > 0 ? .red : .secondary)
                            }
                            Spacer(minLength: 0)
                            Text(duoMoney(b.left > 0 ? b.left : b.owed)).font(.caption.monospacedDigit())
                        }
                    }
                }
            }
        }
        .navigationTitle("Money")
        .confirmationDialog(paying.map { "Mark \($0.name) paid (\(duoMoney($0.left)))?" } ?? "", isPresented: Binding(get: { paying != nil }, set: { if !$0 { paying = nil } }), titleVisibility: .visible) {
            Button("Mark paid") {
                if let b = paying {
                    WKInterfaceDevice.current().play(.success)
                    h.send(["type": "bill", "id": b.id], key: "bills") { l in if let i = l.firstIndex(where: { $0["id"] as? String == b.id }) { l[i]["left"] = 0; l[i]["state"] = "paid" } }
                }
                paying = nil
            }
            Button("Cancel", role: .cancel) { paying = nil }
        }
    }
}

// MARK: - Meals, countdowns

struct DuoMealsPage: View {
    let h: DuoHub
    var body: some View {
        let meals = h.list("meals").compactMap(DuoMeal.init)
        List {
            if meals.isEmpty { Text("Nothing planned for today. Plan meals in the Kitchen app on your iPhone.").font(.footnote).foregroundStyle(.secondary) }
            ForEach(meals) { m in
                Section(m.slot) { ForEach(m.dishes, id: \.self) { Text($0).font(.footnote) } }
            }
        }
        .navigationTitle("Meals")
    }
}

struct DuoCountdownsPage: View {
    let h: DuoHub
    var body: some View {
        let items = h.list("countdowns").compactMap(DuoCountdown.init)
        List {
            if items.isEmpty { Text("No countdowns coming up.").font(.footnote).foregroundStyle(.secondary) }
            ForEach(items) { c in
                HStack(spacing: 8) {
                    Text(c.emoji.isEmpty ? "⏳" : c.emoji).font(.title3)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(c.title).font(.footnote).lineLimit(2)
                        Text(duoDay(c.date, today: h.today)).font(.caption2).foregroundStyle(.secondary)
                    }
                    Spacer(minLength: 0)
                    Text(c.days == 0 ? "Today" : "\(c.days)d").font(.footnote.bold()).foregroundStyle(duoViolet)
                }
            }
        }
        .navigationTitle("Countdowns")
    }
}
