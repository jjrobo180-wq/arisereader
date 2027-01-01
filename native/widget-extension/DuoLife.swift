// MARK: - Todo Super App: Accountability, Chores and Sleep widgets (Dec 13, 2026)
// Added to AriseWidgets.swift by .github/scripts/add_widget.rb with DuoFit.swift (the app's widget list has an id
// ending in ".designs"). Quiet like the app: white with #37352f text and a black accent, charcoal in dark mode.
//   Accountability (small, medium) · Chores (small, medium) · Sleep (small, medium)
// All read one slot the app sends, "duo.life", key "life" (shared/lifeWidgets.ts, lib/duoBoard.ts
// publishLifeWidgets). Everything is worked out there, so these only draw. A tap opens that plugin.

private extension KeyedDecodingContainer {
    func lifeV<T: Decodable>(_ key: Key, _ fallback: T) -> T { (try? decodeIfPresent(T.self, forKey: key)) ?? fallback }
}

struct LifeAcctNext: Codable, Hashable {
    var title: String = ""; var by: String = ""; var late: Bool = false
    init() {}
    init(title: String, by: String, late: Bool) { self.title = title; self.by = by; self.late = late }
    enum CodingKeys: String, CodingKey { case title, by, late }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        title = c.lifeV(.title, ""); by = c.lifeV(.by, ""); late = c.lifeV(.late, false)
    }
}
struct LifeAcctPartner: Codable {
    var name: String = ""; var done: Int = 0; var due: Int = 0; var rate: Int = 0
    init() {}
    init(name: String, done: Int, due: Int, rate: Int) { self.name = name; self.done = done; self.due = due; self.rate = rate }
    enum CodingKeys: String, CodingKey { case name, done, due, rate }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        name = c.lifeV(.name, ""); done = c.lifeV(.done, 0); due = c.lifeV(.due, 0); rate = c.lifeV(.rate, 0)
    }
}
struct LifeAcctGoal: Codable, Hashable {
    var title: String = ""; var who: String = ""; var pct: Int = 0; var text: String = ""; var onTrack: Bool = true
    init() {}
    init(title: String, who: String, pct: Int, text: String, onTrack: Bool) { self.title = title; self.who = who; self.pct = pct; self.text = text; self.onTrack = onTrack }
    enum CodingKeys: String, CodingKey { case title, who, pct, text, onTrack }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        title = c.lifeV(.title, ""); who = c.lifeV(.who, ""); pct = c.lifeV(.pct, 0); text = c.lifeV(.text, ""); onTrack = c.lifeV(.onTrack, true)
    }
}
struct LifeAcct: Codable {
    var space: String = ""; var done: Int = 0; var due: Int = 0; var rate: Int = 0
    var week: [Int] = []
    var next: [LifeAcctNext] = []
    var partner: LifeAcctPartner? = nil
    var goals: [LifeAcctGoal] = []
    var review: Int = 0
    init() {}
    enum CodingKeys: String, CodingKey { case space, done, due, rate, week, next, partner, goals, review }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        space = c.lifeV(.space, ""); done = c.lifeV(.done, 0); due = c.lifeV(.due, 0); rate = c.lifeV(.rate, 0)
        week = c.lifeV(.week, [Int]()); next = c.lifeV(.next, [LifeAcctNext]())
        partner = try? c.decodeIfPresent(LifeAcctPartner.self, forKey: .partner)
        goals = c.lifeV(.goals, [LifeAcctGoal]()); review = c.lifeV(.review, 0)
    }
}
struct LifeChoreLine: Codable, Hashable {
    var name: String = ""; var points: Int = 0; var emoji: String = ""
    init() {}
    init(name: String, points: Int) { self.name = name; self.points = points }
    enum CodingKeys: String, CodingKey { case name, points, emoji }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        name = c.lifeV(.name, ""); points = c.lifeV(.points, 0); emoji = c.lifeV(.emoji, "")
    }
}
struct LifeChoreNext: Codable, Hashable {
    var title: String = ""; var who: String = ""; var points: Int = 0
    init() {}
    init(title: String, who: String, points: Int) { self.title = title; self.who = who; self.points = points }
    enum CodingKeys: String, CodingKey { case title, who, points }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        title = c.lifeV(.title, ""); who = c.lifeV(.who, ""); points = c.lifeV(.points, 0)
    }
}
struct LifeReward: Codable {
    var name: String = ""; var have: Int = 0; var cost: Int = 0
    init() {}
    init(name: String, have: Int, cost: Int) { self.name = name; self.have = have; self.cost = cost }
    enum CodingKeys: String, CodingKey { case name, have, cost }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        name = c.lifeV(.name, ""); have = c.lifeV(.have, 0); cost = c.lifeV(.cost, 0)
    }
}
struct LifeChores: Codable {
    var done: Int = 0; var due: Int = 0
    var board: [LifeChoreLine] = []
    var next: [LifeChoreNext] = []
    var reward: LifeReward? = nil
    init() {}
    enum CodingKeys: String, CodingKey { case done, due, board, next, reward }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        done = c.lifeV(.done, 0); due = c.lifeV(.due, 0)
        board = c.lifeV(.board, [LifeChoreLine]()); next = c.lifeV(.next, [LifeChoreNext]())
        reward = try? c.decodeIfPresent(LifeReward.self, forKey: .reward)
    }
}
struct LifeSleep: Codable {
    var score: Int = 0; var label: String = ""
    var hours: String = ""; var bed: String = ""; var wake: String = ""
    var week: [Double] = []
    var goalH: Double = 8; var debt: String = ""
    var windDown: String = ""; var bedtime: String = ""
    var tip: String = ""
    init() {}
    enum CodingKeys: String, CodingKey { case score, label, hours, bed, wake, week, goalH, debt, windDown, bedtime, tip }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        score = c.lifeV(.score, 0); label = c.lifeV(.label, "")
        hours = c.lifeV(.hours, ""); bed = c.lifeV(.bed, ""); wake = c.lifeV(.wake, "")
        week = c.lifeV(.week, [Double]()); goalH = c.lifeV(.goalH, 8.0); debt = c.lifeV(.debt, "")
        windDown = c.lifeV(.windDown, ""); bedtime = c.lifeV(.bedtime, ""); tip = c.lifeV(.tip, "")
    }
}
// The family's day and the grocery list (Dec 13, 2026), made for Apple HomeView's kitchen screen as much as the
// iPhone's: HomeView shows iPhone widgets ("From iPhone"). Made by shared/homeWidgets.ts.
struct HomeEvent: Codable, Hashable {
    var id: String = ""; var time: String = ""; var title: String = ""; var who: String = ""; var color: String = ""; var past: Bool = false
    init() {}
    init(id: String, time: String, title: String, who: String, color: String, past: Bool) { self.id = id; self.time = time; self.title = title; self.who = who; self.color = color; self.past = past }
    enum CodingKeys: String, CodingKey { case id, time, title, who, color, past }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = c.lifeV(.id, ""); time = c.lifeV(.time, ""); title = c.lifeV(.title, ""); who = c.lifeV(.who, ""); color = c.lifeV(.color, ""); past = c.lifeV(.past, false)
    }
}
struct HomeGrocery: Codable, Hashable {
    var id: String = ""; var name: String = ""; var qty: String = ""; var aisle: String = ""
    init() {}
    init(id: String, name: String, qty: String, aisle: String) { self.id = id; self.name = name; self.qty = qty; self.aisle = aisle }
    enum CodingKeys: String, CodingKey { case id, name, qty, aisle }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = c.lifeV(.id, ""); name = c.lifeV(.name, ""); qty = c.lifeV(.qty, ""); aisle = c.lifeV(.aisle, "")
    }
}
struct HomeW: Codable {
    var events: [HomeEvent] = []; var more: Int = 0; var tomorrow: [HomeEvent] = []
    var groceries: [HomeGrocery] = []; var groceryLeft: Int = 0
    init() {}
    enum CodingKeys: String, CodingKey { case events, more, tomorrow, groceries, groceryLeft }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        events = c.lifeV(.events, [HomeEvent]()); more = c.lifeV(.more, 0); tomorrow = c.lifeV(.tomorrow, [HomeEvent]())
        groceries = c.lifeV(.groceries, [HomeGrocery]()); groceryLeft = c.lifeV(.groceryLeft, 0)
    }
}
struct LifeWidgetData: Codable {
    var date: String = ""
    var acct: LifeAcct? = nil
    var chores: LifeChores? = nil
    var sleep: LifeSleep? = nil
    var home: HomeW? = nil
    init() {}
    enum CodingKeys: String, CodingKey { case date, acct, chores, sleep, home }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        date = c.lifeV(.date, "")
        acct = try? c.decodeIfPresent(LifeAcct.self, forKey: .acct)
        chores = try? c.decodeIfPresent(LifeChores.self, forKey: .chores)
        sleep = try? c.decodeIfPresent(LifeSleep.self, forKey: .sleep)
        home = try? c.decodeIfPresent(HomeW.self, forKey: .home)
    }

    /// What the widget gallery shows before the app has sent anything.
    static var sample: LifeWidgetData {
        var s = LifeWidgetData()
        s.date = "Sun, Dec 13"
        var a = LifeAcct()
        a.space = "Gym buddies"; a.done = 3; a.due = 5; a.rate = 60; a.week = [80, 100, 60, -1, 75, 100, 60]
        a.next = [LifeAcctNext(title: "30 min walk", by: "6 PM", late: false), LifeAcctNext(title: "Log dinner", by: "8 PM", late: false), LifeAcctNext(title: "Read 20 pages", by: "", late: true)]
        a.partner = LifeAcctPartner(name: "Maya", done: 4, due: 5, rate: 80)
        a.goals = [LifeAcctGoal(title: "4 workouts a week", who: "You", pct: 75, text: "3 of 4", onTrack: true)]
        s.acct = a
        var c = LifeChores()
        c.done = 4; c.due = 7
        c.board = [LifeChoreLine(name: "Mia", points: 42), LifeChoreLine(name: "Leo", points: 35), LifeChoreLine(name: "Ava", points: 18)]
        c.next = [LifeChoreNext(title: "Empty the dishwasher", who: "Leo", points: 5), LifeChoreNext(title: "Feed the dog", who: "Ava", points: 3)]
        c.reward = LifeReward(name: "Movie night pick", have: 42, cost: 60)
        s.chores = c
        var z = LifeSleep()
        z.score = 84; z.label = "Good"; z.hours = "7h 32m"; z.bed = "10:48 PM"; z.wake = "6:20 AM"
        z.week = [6.8, 7.4, 7.9, 6.2, 7.1, 8.3, 7.5]; z.goalH = 8; z.debt = "2h 10m"
        z.windDown = "10:00 PM"; z.bedtime = "10:30 PM"; z.tip = "Same bedtime every night helps more than a lie-in."
        s.sleep = z
        var h = HomeW()
        h.events = [HomeEvent(id: "1", time: "7:30 AM", title: "School drop-off", who: "🧒👧", color: "#2563eb", past: true),
                    HomeEvent(id: "2", time: "4:00 PM", title: "Soccer practice", who: "🧒", color: "#16a34a", past: false),
                    HomeEvent(id: "3", time: "6:30 PM", title: "Family dinner", who: "", color: "#ea580c", past: false),
                    HomeEvent(id: "4", time: "8:00 PM", title: "Piano lesson", who: "👧", color: "#7c3aed", past: false)]
        h.tomorrow = [HomeEvent(id: "5", time: "9:00 AM", title: "Dentist", who: "👩", color: "#db2777", past: false)]
        h.groceries = [HomeGrocery(id: "a", name: "Milk", qty: "2", aisle: "Dairy"), HomeGrocery(id: "b", name: "Eggs", qty: "12", aisle: "Dairy"),
                       HomeGrocery(id: "c", name: "Bananas", qty: "", aisle: "Produce"), HomeGrocery(id: "d", name: "Spinach", qty: "", aisle: "Produce"),
                       HomeGrocery(id: "e", name: "Bread", qty: "1", aisle: "Bakery"), HomeGrocery(id: "f", name: "Coffee", qty: "", aisle: "Pantry")]
        h.groceryLeft = 6
        s.home = h
        return s
    }
    static var empty: LifeWidgetData { LifeWidgetData() }
}

func loadLifeWidgetData() -> LifeWidgetData? {
    guard let data = UserDefaults(suiteName: group())?.data(forKey: "slots"),
          let all = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
          let slot = all["duo.life"] as? [String: Any], let raw = slot["life"],
          let d = try? JSONSerialization.data(withJSONObject: raw) else { return nil }
    return try? JSONDecoder().decode(LifeWidgetData.self, from: d)
}

// MARK: Look (the app's quiet look)

enum LifeLook {
    static func dyn(_ light: UInt32, _ dark: UInt32) -> Color {
        func ui(_ hex: UInt32) -> UIColor { UIColor(red: CGFloat((hex >> 16) & 0xFF) / 255, green: CGFloat((hex >> 8) & 0xFF) / 255, blue: CGFloat(hex & 0xFF) / 255, alpha: 1) }
        return Color(UIColor { $0.userInterfaceStyle == .dark ? ui(dark) : ui(light) })
    }
    static let background = dyn(0xFFFFFF, 0x191919)
    static let text = dyn(0x37352F, 0xE6E6E4)
    static let muted = dyn(0x787774, 0x9B9A97)
    static let hairline = dyn(0xEBEBEA, 0x2F2F2F)
    static let track = dyn(0xEFEFED, 0x2C2C2C)
    static let accent = dyn(0x191919, 0xF1F1EF)
    static let late = dyn(0xD44C47, 0xFF7369)
    static let good = dyn(0x448361, 0x4DAB9A)
}

private func lifeFont(_ size: CGFloat, _ weight: Font.Weight = .semibold) -> Font { .system(size: size, weight: weight) }
private let acctOpen = URL(string: "arisetodo://open?s=accountability")
private let choresOpen = URL(string: "arisetodo://open?s=chores")
private let sleepOpen = URL(string: "arisetodo://open?s=sleep")
private func lifeRatio(_ a: Int, _ b: Int) -> Double { b > 0 ? min(1, max(0, Double(a) / Double(b))) : 0 }

/// The small label at the top of each widget: a symbol and the plugin's name.
struct LifeHeader: View {
    let symbol: String; let title: String
    var body: some View {
        HStack(spacing: 5) {
            Image(systemName: symbol).font(.system(size: 11, weight: .semibold))
            Text(title.uppercased()).font(lifeFont(10.5, .semibold)).tracking(0.6)
        }
        .foregroundStyle(LifeLook.muted)
    }
}

/// A thin progress line.
struct LifeBar: View {
    let value: Double
    var height: CGFloat = 5
    var color: Color = LifeLook.accent
    var body: some View {
        GeometryReader { g in
            ZStack(alignment: .leading) {
                Capsule().fill(LifeLook.track)
                Capsule().fill(color).frame(width: max(height, g.size.width * min(1, max(0, value))))
            }
        }
        .frame(height: height)
    }
}

/// Seven small bars, oldest first; a negative value is a day with nothing (a dot).
struct LifeWeekBars: View {
    let values: [Double]
    let top: Double
    var height: CGFloat = 34
    var body: some View {
        HStack(alignment: .bottom, spacing: 4) {
            ForEach(Array(values.suffix(7).enumerated()), id: \.offset) { i, v in
                let last = i == min(values.count, 7) - 1
                if v < 0 {
                    Circle().fill(LifeLook.track).frame(width: 4, height: 4).frame(maxWidth: .infinity, minHeight: height, alignment: .bottom)
                } else {
                    RoundedRectangle(cornerRadius: 2, style: .continuous)
                        .fill(last ? LifeLook.accent : LifeLook.muted.opacity(0.45))
                        .frame(height: max(3, height * min(1, v / max(top, 0.1))))
                        .frame(maxWidth: .infinity, minHeight: height, alignment: .bottom)
                }
            }
        }
        .frame(height: height)
    }
}

/// Nothing sent yet for this plugin.
struct LifeEmpty: View {
    let symbol: String; let title: String; let text: String
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            LifeHeader(symbol: symbol, title: title)
            Spacer(minLength: 0)
            Text(text).font(lifeFont(14, .semibold)).foregroundStyle(LifeLook.text).lineLimit(3)
            Text("Open Todo Super App").font(lifeFont(11, .medium)).foregroundStyle(LifeLook.muted)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

// MARK: Accountability

struct LifeAcctView: View {
    let d: LifeWidgetData
    var forced: WidgetFamily? = nil
    @Environment(\.widgetFamily) private var widgetFamily
    private var family: WidgetFamily { forced ?? widgetFamily }
    var body: some View {
        if let a = d.acct {
            if family == .systemMedium { medium(a) } else { small(a) }
        } else {
            LifeEmpty(symbol: "person.2", title: "Accountability", text: "Hold each other to your goals.")
        }
    }
    private func count(_ a: LifeAcct, _ size: CGFloat) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 3) {
            Text("\(a.done)").font(lifeFont(size, .bold)).foregroundStyle(LifeLook.text)
            Text("of \(a.due) done").font(lifeFont(13, .medium)).foregroundStyle(LifeLook.muted)
        }
    }
    private func small(_ a: LifeAcct) -> some View {
        VStack(alignment: .leading, spacing: 7) {
            LifeHeader(symbol: "person.2", title: "Accountability")
            count(a, 30)
            LifeBar(value: lifeRatio(a.done, a.due))
            Spacer(minLength: 0)
            if let n = a.next.first {
                Text(n.title).font(lifeFont(13, .semibold)).foregroundStyle(n.late ? LifeLook.late : LifeLook.text).lineLimit(1)
                Text(n.late ? "Late" : (n.by.isEmpty ? "Today" : "By \(n.by)")).font(lifeFont(11, .medium)).foregroundStyle(LifeLook.muted)
            } else if let p = a.partner {
                Text("\(p.name): \(p.done) of \(p.due)").font(lifeFont(13, .semibold)).foregroundStyle(LifeLook.text).lineLimit(1)
            } else {
                Text(a.due > 0 && a.done >= a.due ? "All done today" : "Nothing due").font(lifeFont(13, .semibold)).foregroundStyle(LifeLook.text)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
    private func medium(_ a: LifeAcct) -> some View {
        HStack(alignment: .top, spacing: 14) {
            VStack(alignment: .leading, spacing: 7) {
                LifeHeader(symbol: "person.2", title: a.space.isEmpty ? "Accountability" : a.space)
                count(a, 30)
                Spacer(minLength: 0)
                LifeWeekBars(values: a.week.map { Double($0) }, top: 100, height: 32)
                Text("Last 7 days").font(lifeFont(10, .medium)).foregroundStyle(LifeLook.muted)
            }
            .frame(width: 126, alignment: .leading)
            Rectangle().fill(LifeLook.hairline).frame(width: 1)
            VStack(alignment: .leading, spacing: 6) {
                if a.next.isEmpty {
                    Text("Nothing left today").font(lifeFont(13, .semibold)).foregroundStyle(LifeLook.text)
                }
                ForEach(Array(a.next.prefix(3).enumerated()), id: \.offset) { _, n in
                    HStack(spacing: 6) {
                        Circle().strokeBorder(n.late ? LifeLook.late : LifeLook.muted, lineWidth: 1.2).frame(width: 11, height: 11)
                        Text(n.title).font(lifeFont(12.5, .medium)).foregroundStyle(n.late ? LifeLook.late : LifeLook.text).lineLimit(1)
                        Spacer(minLength: 0)
                        if !n.by.isEmpty { Text(n.by).font(lifeFont(10.5, .medium)).foregroundStyle(LifeLook.muted) }
                    }
                }
                Spacer(minLength: 0)
                if let g = a.goals.first {
                    HStack { Text(g.title).font(lifeFont(11, .semibold)).foregroundStyle(LifeLook.text).lineLimit(1); Spacer(minLength: 2); Text("\(g.pct)%").font(lifeFont(11, .semibold)).foregroundStyle(g.onTrack ? LifeLook.good : LifeLook.late) }
                    LifeBar(value: Double(g.pct) / 100, height: 4, color: g.onTrack ? LifeLook.accent : LifeLook.late)
                } else if let p = a.partner {
                    HStack { Text(p.name).font(lifeFont(11, .semibold)).foregroundStyle(LifeLook.text).lineLimit(1); Spacer(minLength: 2); Text("\(p.done) of \(p.due)").font(lifeFont(11, .medium)).foregroundStyle(LifeLook.muted) }
                    LifeBar(value: lifeRatio(p.done, p.due), height: 4)
                }
                if a.review > 0 { Text("\(a.review) check-in\(a.review == 1 ? "" : "s") to review").font(lifeFont(10.5, .medium)).foregroundStyle(LifeLook.muted) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

// MARK: Chores

struct LifeChoresView: View {
    let d: LifeWidgetData
    var forced: WidgetFamily? = nil
    @Environment(\.widgetFamily) private var widgetFamily
    private var family: WidgetFamily { forced ?? widgetFamily }
    var body: some View {
        if let c = d.chores {
            if family == .systemMedium { medium(c) } else { small(c) }
        } else {
            LifeEmpty(symbol: "checklist", title: "Chores", text: "Chores, points and rewards for the family.")
        }
    }
    private func count(_ c: LifeChores) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 3) {
            Text("\(c.done)").font(lifeFont(30, .bold)).foregroundStyle(LifeLook.text)
            Text("of \(c.due) done").font(lifeFont(13, .medium)).foregroundStyle(LifeLook.muted)
        }
    }
    private func reward(_ r: LifeReward) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack { Text(r.name).font(lifeFont(11, .semibold)).foregroundStyle(LifeLook.text).lineLimit(1); Spacer(minLength: 2); Text("\(r.have)/\(r.cost)").font(lifeFont(11, .medium)).foregroundStyle(LifeLook.muted) }
            LifeBar(value: lifeRatio(r.have, r.cost), height: 4)
        }
    }
    private func small(_ c: LifeChores) -> some View {
        VStack(alignment: .leading, spacing: 7) {
            LifeHeader(symbol: "checklist", title: "Chores")
            count(c)
            LifeBar(value: lifeRatio(c.done, c.due))
            Spacer(minLength: 0)
            if let top = c.board.first {
                HStack { Text(top.name).font(lifeFont(13, .semibold)).foregroundStyle(LifeLook.text).lineLimit(1); Spacer(minLength: 2); Text("\(top.points) pts").font(lifeFont(12, .medium)).foregroundStyle(LifeLook.muted) }
                Text("Leading this week").font(lifeFont(11, .medium)).foregroundStyle(LifeLook.muted)
            } else if let r = c.reward {
                reward(r)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
    private func medium(_ c: LifeChores) -> some View {
        HStack(alignment: .top, spacing: 14) {
            VStack(alignment: .leading, spacing: 7) {
                LifeHeader(symbol: "checklist", title: "Chores")
                count(c)
                LifeBar(value: lifeRatio(c.done, c.due))
                Spacer(minLength: 0)
                if let r = c.reward { reward(r) } else if let n = c.next.first {
                    Text(n.title).font(lifeFont(12, .semibold)).foregroundStyle(LifeLook.text).lineLimit(1)
                    Text(n.who.isEmpty ? "Next up" : "Next up · \(n.who)").font(lifeFont(10.5, .medium)).foregroundStyle(LifeLook.muted)
                }
            }
            .frame(width: 136, alignment: .leading)
            Rectangle().fill(LifeLook.hairline).frame(width: 1)
            VStack(alignment: .leading, spacing: 7) {
                Text("THIS WEEK").font(lifeFont(10, .semibold)).tracking(0.6).foregroundStyle(LifeLook.muted)
                if c.board.isEmpty { Text("No points yet").font(lifeFont(13, .semibold)).foregroundStyle(LifeLook.text) }
                ForEach(Array(c.board.prefix(4).enumerated()), id: \.offset) { i, b in
                    HStack(spacing: 8) {
                        Text("\(i + 1)").font(lifeFont(11, .semibold)).foregroundStyle(LifeLook.muted).frame(width: 12, alignment: .leading)
                        Text(b.name).font(lifeFont(13, i == 0 ? .bold : .medium)).foregroundStyle(LifeLook.text).lineLimit(1)
                        Spacer(minLength: 2)
                        Text("\(b.points)").font(lifeFont(13, .semibold)).foregroundStyle(LifeLook.text)
                    }
                }
                Spacer(minLength: 0)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

// MARK: Sleep

struct LifeSleepView: View {
    let d: LifeWidgetData
    var forced: WidgetFamily? = nil
    @Environment(\.widgetFamily) private var widgetFamily
    private var family: WidgetFamily { forced ?? widgetFamily }
    var body: some View {
        if let z = d.sleep {
            if family == .systemMedium { medium(z) } else { small(z) }
        } else {
            LifeEmpty(symbol: "moon", title: "Sleep", text: "Your sleep score, every morning.")
        }
    }
    private func ring(_ z: LifeSleep, _ size: CGFloat) -> some View {
        ZStack {
            Circle().stroke(LifeLook.track, lineWidth: size * 0.09)
            Circle().trim(from: 0, to: CGFloat(min(100, max(0, z.score))) / 100)
                .stroke(LifeLook.accent, style: StrokeStyle(lineWidth: size * 0.09, lineCap: .round)).rotationEffect(.degrees(-90))
            VStack(spacing: 0) {
                Text(z.score > 0 ? "\(z.score)" : "–").font(lifeFont(size * 0.34, .bold)).foregroundStyle(LifeLook.text)
                if !z.label.isEmpty { Text(z.label).font(lifeFont(size * 0.13, .medium)).foregroundStyle(LifeLook.muted) }
            }
        }
        .frame(width: size, height: size)
    }
    private func small(_ z: LifeSleep) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            LifeHeader(symbol: "moon", title: "Sleep")
            HStack(alignment: .center, spacing: 10) {
                ring(z, 64)
                VStack(alignment: .leading, spacing: 2) {
                    Text(z.hours.isEmpty ? "No night yet" : z.hours).font(lifeFont(15, .bold)).foregroundStyle(LifeLook.text).lineLimit(1).minimumScaleFactor(0.8)
                    if !z.bed.isEmpty { Text("\(z.bed) –").font(lifeFont(10.5, .medium)).foregroundStyle(LifeLook.muted).lineLimit(1) }
                    if !z.wake.isEmpty { Text(z.wake).font(lifeFont(10.5, .medium)).foregroundStyle(LifeLook.muted).lineLimit(1) }
                }
            }
            Spacer(minLength: 0)
            if !z.bedtime.isEmpty {
                Text("Bed by \(z.bedtime)").font(lifeFont(12.5, .semibold)).foregroundStyle(LifeLook.text).lineLimit(1)
                if !z.windDown.isEmpty { Text("Wind down \(z.windDown)").font(lifeFont(10.5, .medium)).foregroundStyle(LifeLook.muted).lineLimit(1) }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
    private func medium(_ z: LifeSleep) -> some View {
        HStack(alignment: .top, spacing: 14) {
            VStack(alignment: .leading, spacing: 8) {
                LifeHeader(symbol: "moon", title: "Sleep")
                HStack(spacing: 10) {
                    ring(z, 62)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(z.hours.isEmpty ? "No night yet" : z.hours).font(lifeFont(15, .bold)).foregroundStyle(LifeLook.text).lineLimit(1).minimumScaleFactor(0.8)
                        if !z.bed.isEmpty && !z.wake.isEmpty { Text("\(z.bed) – \(z.wake)").font(lifeFont(10.5, .medium)).foregroundStyle(LifeLook.muted).lineLimit(1).minimumScaleFactor(0.8) }
                        if !z.debt.isEmpty { Text("Debt \(z.debt)").font(lifeFont(10.5, .medium)).foregroundStyle(LifeLook.muted).lineLimit(1) }
                    }
                }
                Spacer(minLength: 0)
                LifeWeekBars(values: z.week, top: max(z.goalH, z.week.max() ?? 8), height: 26)
            }
            .frame(width: 150, alignment: .leading)
            Rectangle().fill(LifeLook.hairline).frame(width: 1)
            VStack(alignment: .leading, spacing: 6) {
                Text("TONIGHT").font(lifeFont(10, .semibold)).tracking(0.6).foregroundStyle(LifeLook.muted)
                if z.bedtime.isEmpty {
                    Text("Set a bedtime in Sleep").font(lifeFont(13, .semibold)).foregroundStyle(LifeLook.text)
                } else {
                    HStack { Text("Wind down").font(lifeFont(12, .medium)).foregroundStyle(LifeLook.muted); Spacer(minLength: 2); Text(z.windDown).font(lifeFont(12.5, .semibold)).foregroundStyle(LifeLook.text) }
                    HStack { Text("Bedtime").font(lifeFont(12, .medium)).foregroundStyle(LifeLook.muted); Spacer(minLength: 2); Text(z.bedtime).font(lifeFont(12.5, .semibold)).foregroundStyle(LifeLook.text) }
                }
                Spacer(minLength: 0)
                if !z.tip.isEmpty { Text(z.tip).font(lifeFont(11, .medium)).foregroundStyle(LifeLook.muted).lineLimit(3) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

// MARK: Widgets

struct LifeWidgetEntry: TimelineEntry {
    let date: Date
    let data: LifeWidgetData
}

struct LifeWidgetProvider: TimelineProvider {
    func placeholder(in context: Context) -> LifeWidgetEntry { LifeWidgetEntry(date: Date(), data: .sample) }
    func getSnapshot(in context: Context, completion: @escaping (LifeWidgetEntry) -> Void) {
        completion(LifeWidgetEntry(date: Date(), data: loadLifeWidgetData() ?? .sample))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<LifeWidgetEntry>) -> Void) {
        let now = Date()
        let midnight = Calendar.current.startOfDay(for: now).addingTimeInterval(86_400 + 60)
        completion(Timeline(entries: [LifeWidgetEntry(date: now, data: loadLifeWidgetData() ?? .empty)], policy: .after(min(midnight, now.addingTimeInterval(30 * 60)))))
    }
}

struct LifeAcctWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "Arise.duo.life.accountability", provider: LifeWidgetProvider()) { e in
            PremiumFill("accountability", drawn: [.systemSmall, .systemMedium]) { LifeAcctView(d: e.data) }.containerBackground(for: .widget) { LifeLook.background }.widgetURL(acctOpen)
        }
        .configurationDisplayName("Accountability").description("Today's to-dos, your last 7 days, your partner and your goals.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular, .accessoryCircular, .accessoryInline])
    }
}

struct LifeChoresWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "Arise.duo.life.chores", provider: LifeWidgetProvider()) { e in
            PremiumFill("chores", drawn: [.systemSmall, .systemMedium]) { LifeChoresView(d: e.data) }.containerBackground(for: .widget) { LifeLook.background }.widgetURL(choresOpen)
        }
        .configurationDisplayName("Chores").description("Chores done today, this week's points and the next reward.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular, .accessoryCircular, .accessoryInline])
    }
}

struct LifeSleepWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "Arise.duo.life.sleep", provider: LifeWidgetProvider()) { e in
            PremiumFill("fit-sleep", drawn: [.systemSmall, .systemMedium]) { LifeSleepView(d: e.data) }.containerBackground(for: .widget) { LifeLook.background }.widgetURL(sleepOpen)
        }
        .configurationDisplayName("Sleep").description("Last night's score and hours, your week, and tonight's bedtime.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular, .accessoryCircular, .accessoryInline])
    }
}

/// Every Accountability, Chores and Sleep widget at its real size, light and dark (preview/RenderPreviews.swift "duolife").
struct DuoLifeSheet: View {
    func tile<V: View>(_ w: CGFloat, _ h: CGFloat, _ v: V) -> some View {
        v.padding(16).frame(width: w, height: h).background(LifeLook.background).clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
    }
    func set(_ d: LifeWidgetData) -> some View {
        VStack(alignment: .leading, spacing: 18) {
            HStack(alignment: .top, spacing: 18) {
                tile(170, 170, LifeAcctView(d: d, forced: .systemSmall))
                tile(170, 170, LifeChoresView(d: d, forced: .systemSmall))
                tile(170, 170, LifeSleepView(d: d, forced: .systemSmall))
            }
            tile(364, 170, LifeAcctView(d: d, forced: .systemMedium))
            tile(364, 170, LifeChoresView(d: d, forced: .systemMedium))
            tile(364, 170, LifeSleepView(d: d, forced: .systemMedium))
            tile(170, 170, LifeAcctView(d: .empty, forced: .systemSmall))
        }
    }
    var body: some View {
        HStack(alignment: .top, spacing: 30) {
            set(.sample).padding(24).background(Color(white: 0.93)).environment(\.colorScheme, .light)
            set(.sample).padding(24).background(Color(white: 0.02)).environment(\.colorScheme, .dark)
        }
    }
}

// MARK: Family today and Groceries (Dec 13, 2026): big, calm and readable across a kitchen, for Apple HomeView
// (it shows iPhone widgets) as well as the iPhone, iPad and Mac. A tap on a grocery's circle checks it off; the app
// saves it ("duo.grocery" taps, lib/duoWidgets.ts applyDuoWidgetTaps) and the widget hides it at once.

private let calendarOpen = URL(string: "arisetodo://open?s=calendar")
private let groceryOpen = URL(string: "arisetodo://open?s=grocery")
private func homeColor(_ hex: String) -> Color {
    let h = hex.hasPrefix("#") ? String(hex.dropFirst()) : hex
    guard h.count == 6, let v = UInt32(h, radix: 16) else { return LifeLook.accent }
    return Color(red: Double((v >> 16) & 0xFF) / 255, green: Double((v >> 8) & 0xFF) / 255, blue: Double(v & 0xFF) / 255)
}
/// Groceries checked off on the widget that the app hasn't picked up yet.
private func homeCheckedOnWidget() -> Set<String> {
    let pending = (UserDefaults(suiteName: group())?.array(forKey: "pending") as? [[String: Any]]) ?? []
    return Set(pending.compactMap { ($0["id"] as? String) == "duo.grocery" ? $0["item"] as? String : nil })
}

struct HomeFamilyView: View {
    let d: LifeWidgetData
    var forced: WidgetFamily? = nil
    @Environment(\.widgetFamily) private var widgetFamily
    private var family: WidgetFamily { forced ?? widgetFamily }
    var body: some View {
        if let h = d.home {
            let upcoming = h.events.filter { !$0.past }
            VStack(alignment: .leading, spacing: family == .systemSmall ? 6 : 8) {
                HStack {
                    LifeHeader(symbol: "calendar", title: "Today")
                    Spacer(minLength: 4)
                    Text(d.date).font(lifeFont(11, .medium)).foregroundStyle(LifeLook.muted).lineLimit(1)
                }
                if family == .systemSmall {
                    if let e = upcoming.first {
                        Text(e.time).font(lifeFont(13, .semibold)).foregroundStyle(homeColor(e.color))
                        Text(e.title).font(lifeFont(17, .bold)).foregroundStyle(LifeLook.text).lineLimit(3)
                        if !e.who.isEmpty { Text(e.who).font(.system(size: 15)) }
                        Spacer(minLength: 0)
                        if upcoming.count > 1 { Text("+\(upcoming.count - 1) more today").font(lifeFont(11, .medium)).foregroundStyle(LifeLook.muted) }
                    } else {
                        Spacer(minLength: 0)
                        Text(h.events.isEmpty ? "Nothing on the calendar today" : "That's everything for today").font(lifeFont(15, .semibold)).foregroundStyle(LifeLook.text)
                        if let t = h.tomorrow.first { Text("Tomorrow \(t.time): \(t.title)").font(lifeFont(11, .medium)).foregroundStyle(LifeLook.muted).lineLimit(2) }
                    }
                } else {
                    let rows = family == .systemLarge ? 8 : 3
                    let shown = Array((family == .systemLarge ? h.events : (upcoming.isEmpty ? h.events : upcoming)).prefix(rows))
                    if shown.isEmpty {
                        Spacer(minLength: 0)
                        Text("Nothing on the calendar today").font(lifeFont(16, .semibold)).foregroundStyle(LifeLook.text)
                    }
                    ForEach(shown, id: \.self) { e in
                        HStack(spacing: 10) {
                            RoundedRectangle(cornerRadius: 2, style: .continuous).fill(homeColor(e.color)).frame(width: 4, height: family == .systemLarge ? 34 : 28)
                            VStack(alignment: .leading, spacing: 1) {
                                Text(e.title).font(lifeFont(family == .systemLarge ? 16 : 14, .semibold)).foregroundStyle(LifeLook.text).lineLimit(1)
                                Text(e.time).font(lifeFont(12, .medium)).foregroundStyle(LifeLook.muted)
                            }
                            Spacer(minLength: 4)
                            if !e.who.isEmpty { Text(e.who).font(.system(size: 15)).lineLimit(1) }
                        }
                        .opacity(e.past ? 0.45 : 1)
                    }
                    Spacer(minLength: 0)
                    let left = (family == .systemLarge ? h.events.count : upcoming.count) - shown.count + h.more
                    if left > 0 { Text("+\(left) more today").font(lifeFont(11, .medium)).foregroundStyle(LifeLook.muted) }
                    else if family == .systemLarge, let t = h.tomorrow.first { Text("Tomorrow \(t.time): \(t.title)").font(lifeFont(12, .medium)).foregroundStyle(LifeLook.muted).lineLimit(1) }
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        } else {
            LifeEmpty(symbol: "calendar", title: "Today", text: "Open Todo Super App once to show your family's day here.")
        }
    }
}

struct HomeGroceryView: View {
    let d: LifeWidgetData
    var forced: WidgetFamily? = nil
    @Environment(\.widgetFamily) private var widgetFamily
    private var family: WidgetFamily { forced ?? widgetFamily }
    var body: some View {
        if let h = d.home {
            let gone = homeCheckedOnWidget()
            let items = h.groceries.filter { !gone.contains($0.id) }
            let left = max(0, h.groceryLeft - (h.groceries.count - items.count))
            let rows = family == .systemLarge ? 10 : family == .systemMedium ? 6 : 3
            VStack(alignment: .leading, spacing: 7) {
                HStack {
                    LifeHeader(symbol: "cart", title: "Groceries")
                    Spacer(minLength: 4)
                    Text(left == 0 ? "All set" : "\(left) to get").font(lifeFont(11, .semibold)).foregroundStyle(LifeLook.muted)
                }
                if items.isEmpty {
                    Spacer(minLength: 0)
                    Text("The list is empty").font(lifeFont(16, .semibold)).foregroundStyle(LifeLook.text)
                    Spacer(minLength: 0)
                } else {
                    let shown = Array(items.prefix(rows))
                    let cols = family == .systemSmall ? 1 : 2
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10, alignment: .leading), count: cols), alignment: .leading, spacing: family == .systemLarge ? 10 : 7) {
                        ForEach(shown, id: \.self) { g in
                            Button(intent: CheckOffIntent(slot: "duo.grocery", item: g.id)) {
                                HStack(spacing: 7) {
                                    Image(systemName: "circle").font(.system(size: 15, weight: .regular)).foregroundStyle(LifeLook.muted)
                                    Text(g.qty.isEmpty ? g.name : "\(g.name) · \(g.qty)").font(lifeFont(family == .systemLarge ? 15 : 13, .medium)).foregroundStyle(LifeLook.text).lineLimit(1)
                                    Spacer(minLength: 0)
                                }
                                .contentShape(Rectangle())
                            }
                            .buttonStyle(.plain)
                        }
                    }
                    Spacer(minLength: 0)
                    if items.count > shown.count { Text("+\(items.count - shown.count) more").font(lifeFont(11, .medium)).foregroundStyle(LifeLook.muted) }
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        } else {
            LifeEmpty(symbol: "cart", title: "Groceries", text: "Open Todo Super App once to show the grocery list here.")
        }
    }
}

struct HomeFamilyWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "Arise.duo.home.today", provider: LifeWidgetProvider()) { e in
            HomeFamilyView(d: e.data).containerBackground(for: .widget) { LifeLook.background }.widgetURL(calendarOpen)
        }
        .configurationDisplayName("Family today").description("Everyone's day at a glance: what's next, who it's for, and tomorrow. Great on HomeView.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}

struct HomeGroceryWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "Arise.duo.home.grocery", provider: LifeWidgetProvider()) { e in
            HomeGroceryView(d: e.data).containerBackground(for: .widget) { LifeLook.background }.widgetURL(groceryOpen)
        }
        .configurationDisplayName("Groceries").description("The family's grocery list. Tap a circle to check something off. Great on HomeView.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}

/// The Accountability, Chores, Sleep, Family today and Groceries widgets (added to the bundle by add_widget.rb).
struct DuoLifeWidgets: WidgetBundle {
    var body: some Widget {
        LifeAcctWidget()
        LifeChoresWidget()
        LifeSleepWidget()
        HomeFamilyWidget()
        HomeGroceryWidget()
    }
}
