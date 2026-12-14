// MARK: - Arise To Do: Accountability, Chores and Sleep widgets (Dec 13, 2026)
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
struct LifeWidgetData: Codable {
    var date: String = ""
    var acct: LifeAcct? = nil
    var chores: LifeChores? = nil
    var sleep: LifeSleep? = nil
    init() {}
    enum CodingKeys: String, CodingKey { case date, acct, chores, sleep }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        date = c.lifeV(.date, "")
        acct = try? c.decodeIfPresent(LifeAcct.self, forKey: .acct)
        chores = try? c.decodeIfPresent(LifeChores.self, forKey: .chores)
        sleep = try? c.decodeIfPresent(LifeSleep.self, forKey: .sleep)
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
            Text("Open Arise To Do").font(lifeFont(11, .medium)).foregroundStyle(LifeLook.muted)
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
            LifeAcctView(d: e.data).containerBackground(for: .widget) { LifeLook.background }.widgetURL(acctOpen)
        }
        .configurationDisplayName("Accountability").description("Today's to-dos, your last 7 days, your partner and your goals.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

struct LifeChoresWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "Arise.duo.life.chores", provider: LifeWidgetProvider()) { e in
            LifeChoresView(d: e.data).containerBackground(for: .widget) { LifeLook.background }.widgetURL(choresOpen)
        }
        .configurationDisplayName("Chores").description("Chores done today, this week's points and the next reward.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

struct LifeSleepWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "Arise.duo.life.sleep", provider: LifeWidgetProvider()) { e in
            LifeSleepView(d: e.data).containerBackground(for: .widget) { LifeLook.background }.widgetURL(sleepOpen)
        }
        .configurationDisplayName("Sleep").description("Last night's score and hours, your week, and tonight's bedtime.")
        .supportedFamilies([.systemSmall, .systemMedium])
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

/// The Accountability, Chores and Sleep widgets (added to the bundle by add_widget.rb).
struct DuoLifeWidgets: WidgetBundle {
    var body: some Widget {
        LifeAcctWidget()
        LifeChoresWidget()
        LifeSleepWidget()
    }
}
