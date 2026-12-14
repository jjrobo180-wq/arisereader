// MARK: - Arise To Do: Accountability, Chores and Sleep widgets (Dec 14, 2026)
// Added to AriseWidgets.swift by .github/scripts/add_widget.rb next to DuoDesigns.swift, DuoScores.swift and DuoFit.swift
// (the app's widget list has an id ending in ".designs"). Small and Medium, in the To Do app's quiet look: white with
// #37352f text and black for what matters, charcoal at night. All three read one slot the app sends, "duo.life", under
// its "life" key (shared/lifeWidgets.ts, client/src/lib/duoBoard.ts publishLifeWidgets). Each plugin fills its own
// part and everything is worked out before it's sent, so these only draw; a part that hasn't been sent yet says how to
// fill it in.

extension KeyedDecodingContainer {
    /// A value, or the fallback when it's missing or of another type (an older app sends less).
    func lifeGet<T: Decodable>(_ key: Key, _ fallback: T) -> T { (try? decodeIfPresent(T.self, forKey: key)) ?? fallback }
    /// A whole number, also when it was sent as 3.0.
    func lifeInt(_ key: Key) -> Int {
        let v = (try? decodeIfPresent(Double.self, forKey: key)) ?? 0
        return v.isFinite ? Int(min(1_000_000, max(-1_000_000, v)).rounded()) : 0
    }
    func lifeNums(_ key: Key) -> [Double] { ((try? decodeIfPresent([Double].self, forKey: key)) ?? []).map { $0.isFinite ? $0 : 0 } }
}

struct LifeAcctNext: Codable, Hashable {
    var title = ""; var by = ""; var late = false
    init(title: String = "", by: String = "", late: Bool = false) { self.title = title; self.by = by; self.late = late }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        title = c.lifeGet(.title, ""); by = c.lifeGet(.by, ""); late = c.lifeGet(.late, false)
    }
}
struct LifeAcctPartner: Codable, Hashable {
    var name = ""; var done = 0; var due = 0; var rate = 0
    init(name: String = "", done: Int = 0, due: Int = 0, rate: Int = 0) { self.name = name; self.done = done; self.due = due; self.rate = rate }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        name = c.lifeGet(.name, ""); done = c.lifeInt(.done); due = c.lifeInt(.due); rate = c.lifeInt(.rate)
    }
}
struct LifeAcctGoal: Codable, Hashable {
    var title = ""; var who = ""; var pct = 0; var text = ""; var onTrack = true
    init(title: String = "", who: String = "", pct: Int = 0, text: String = "", onTrack: Bool = true) { self.title = title; self.who = who; self.pct = pct; self.text = text; self.onTrack = onTrack }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        title = c.lifeGet(.title, ""); who = c.lifeGet(.who, ""); pct = c.lifeInt(.pct); text = c.lifeGet(.text, ""); onTrack = c.lifeGet(.onTrack, true)
    }
}
struct LifeAcct: Codable {
    var space = ""; var done = 0; var due = 0; var rate = 0
    /// Seven days, oldest first (today last): percent of to-dos done, -1 for a day with none due.
    var week: [Double] = []
    var next: [LifeAcctNext] = []
    var partner: LifeAcctPartner? = nil
    var goals: [LifeAcctGoal] = []
    var review = 0
    init() {}
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        space = c.lifeGet(.space, ""); done = c.lifeInt(.done); due = c.lifeInt(.due); rate = c.lifeInt(.rate)
        week = c.lifeNums(.week); next = c.lifeGet(.next, []); partner = try? c.decodeIfPresent(LifeAcctPartner.self, forKey: .partner)
        goals = c.lifeGet(.goals, []); review = c.lifeInt(.review)
    }
}

struct LifeChoreBoard: Codable, Hashable {
    var name = ""; var points = 0
    init(name: String = "", points: Int = 0) { self.name = name; self.points = points }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        name = c.lifeGet(.name, ""); points = c.lifeInt(.points)
    }
}
struct LifeChoreNext: Codable, Hashable {
    var title = ""; var who = ""; var points = 0
    init(title: String = "", who: String = "", points: Int = 0) { self.title = title; self.who = who; self.points = points }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        title = c.lifeGet(.title, ""); who = c.lifeGet(.who, ""); points = c.lifeInt(.points)
    }
}
struct LifeChoreReward: Codable, Hashable {
    var name = ""; var have = 0; var cost = 0
    init(name: String = "", have: Int = 0, cost: Int = 0) { self.name = name; self.have = have; self.cost = cost }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        name = c.lifeGet(.name, ""); have = c.lifeInt(.have); cost = c.lifeInt(.cost)
    }
}
struct LifeChores: Codable {
    var done = 0; var due = 0
    /// Points earned this week by each person, most first.
    var board: [LifeChoreBoard] = []
    var next: [LifeChoreNext] = []
    var reward: LifeChoreReward? = nil
    init() {}
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        done = c.lifeInt(.done); due = c.lifeInt(.due); board = c.lifeGet(.board, []); next = c.lifeGet(.next, [])
        reward = try? c.decodeIfPresent(LifeChoreReward.self, forKey: .reward)
    }
}

struct LifeSleep: Codable {
    /// Last night's score out of 100 (0: not logged) and its word ("Good").
    var score = 0; var label = ""
    var hours = ""; var bed = ""; var wake = ""
    /// Seven nights, oldest first (last night last): hours, 0 when none.
    var week: [Double] = []
    var goalH: Double = 8; var debt = ""
    var windDown = ""; var bedtime = ""
    var tip = ""
    init() {}
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        score = c.lifeInt(.score); label = c.lifeGet(.label, ""); hours = c.lifeGet(.hours, ""); bed = c.lifeGet(.bed, ""); wake = c.lifeGet(.wake, "")
        week = c.lifeNums(.week); goalH = (try? c.decodeIfPresent(Double.self, forKey: .goalH)) ?? 8; debt = c.lifeGet(.debt, "")
        windDown = c.lifeGet(.windDown, ""); bedtime = c.lifeGet(.bedtime, ""); tip = c.lifeGet(.tip, "")
    }
}

struct LifeWidgetData: Codable {
    var date = ""
    var acct: LifeAcct? = nil
    var chores: LifeChores? = nil
    var sleep: LifeSleep? = nil
    init() {}
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        date = c.lifeGet(.date, "")
        acct = try? c.decodeIfPresent(LifeAcct.self, forKey: .acct)
        chores = try? c.decodeIfPresent(LifeChores.self, forKey: .chores)
        sleep = try? c.decodeIfPresent(LifeSleep.self, forKey: .sleep)
    }

    /// What the widget gallery shows before the app has sent anything.
    static var sample: LifeWidgetData {
        var s = LifeWidgetData()
        s.date = "Mon, Dec 14"
        var a = LifeAcct()
        a.space = "Gym buddies"; a.done = 2; a.due = 3; a.rate = 82
        a.week = [100, 67, -1, 100, 50, 100, 67]
        a.next = [LifeAcctNext(title: "Log lunch", by: "1 PM", late: true), LifeAcctNext(title: "30 min walk", by: "6 PM"), LifeAcctNext(title: "Read 20 pages", by: "9 PM")]
        a.partner = LifeAcctPartner(name: "Marcus", done: 3, due: 4, rate: 76)
        a.goals = [LifeAcctGoal(title: "4 workouts a week", who: "You", pct: 75, text: "3 of 4 · 1 to go", onTrack: true)]
        a.review = 1
        s.acct = a
        var c = LifeChores()
        c.done = 3; c.due = 5
        c.board = [LifeChoreBoard(name: "Ava", points: 42), LifeChoreBoard(name: "Leo", points: 35), LifeChoreBoard(name: "Mom", points: 20), LifeChoreBoard(name: "Dad", points: 12)]
        c.next = [LifeChoreNext(title: "Feed the dog", who: "Leo", points: 5), LifeChoreNext(title: "Unload dishwasher", who: "Ava", points: 10)]
        c.reward = LifeChoreReward(name: "Movie night pick", have: 34, cost: 50)
        s.chores = c
        var z = LifeSleep()
        z.score = 84; z.label = "Good"; z.hours = "7h 32m"; z.bed = "10:48 PM"; z.wake = "6:20 AM"
        z.week = [6.8, 7.4, 0, 8.1, 6.2, 7.9, 7.5]; z.goalH = 8; z.debt = "3h short"
        z.windDown = "10:00 PM"; z.bedtime = "10:30 PM"; z.tip = "Keep the same bedtime, weekends too."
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

// MARK: Look (the quiet look: client/src/components/quiet-plugin/qp.css)

enum LifeLook {
    private static func ui(_ hex: UInt32) -> UIColor {
        UIColor(red: CGFloat((hex >> 16) & 0xFF) / 255, green: CGFloat((hex >> 8) & 0xFF) / 255, blue: CGFloat(hex & 0xFF) / 255, alpha: 1)
    }
    /// A colour for the light look and one for the night (charcoal) look.
    static func pair(_ light: UInt32, _ dark: UInt32) -> Color { Color(UIColor { $0.userInterfaceStyle == .dark ? ui(dark) : ui(light) }) }
    static let background = pair(0xFFFFFF, 0x191919)
    static let text = pair(0x37352F, 0xE3E3E1)
    static let strong = pair(0x191919, 0xFFFFFF)
    static let muted = pair(0x787774, 0x9B9A97)
    static let faint = pair(0x9B9A97, 0x7F7E7B)
    static let line = pair(0xEBEBEA, 0x2F2F2F)
    static let sunk = pair(0xF1F1EF, 0x2C2C2C)
    /// Black in the light look, near-white at night: the main buttons' colour, for what matters.
    static let ink = pair(0x191919, 0xE3E3E1)
    /// The other days' bars.
    static let soft = pair(0xD3D2CF, 0x4A4A48)
    static let ok = pair(0x448361, 0x6AAE8A)
    static let warn = pair(0xCB912F, 0xE0A84A)
    static let bad = pair(0xD44C47, 0xE5736E)
}

private func lifeFont(_ size: CGFloat, _ weight: Font.Weight = .regular) -> Font { .system(size: size, weight: weight) }
private func lifeShare(_ a: Int, _ b: Int) -> Double { b > 0 ? min(1, max(0, Double(a) / Double(b))) : 0 }
private let lifeAcctOpen = URL(string: "arisetodo://open?s=accountability")
private let lifeChoresOpen = URL(string: "arisetodo://open?s=chores")
private let lifeSleepOpen = URL(string: "arisetodo://open?s=cooked&page=sleep")

/// The day letters under seven bars that end today ("T W T F S S M").
private func lifeDayLetters(_ now: Date = Date()) -> [String] {
    let cal = Calendar.current, letters = cal.veryShortWeekdaySymbols
    return (0..<7).map { i in
        let d = cal.date(byAdding: .day, value: i - 6, to: now) ?? now
        let w = cal.component(.weekday, from: d) - 1
        return w >= 0 && w < letters.count ? letters[w] : ""
    }
}

/// The plugin's name in small muted type, with a quiet symbol and something on the right.
struct LifeHeader: View {
    let symbol: String
    let title: String
    var trailing: String = ""
    var trailingColor: Color = LifeLook.muted
    var body: some View {
        HStack(spacing: 5) {
            Image(systemName: symbol).font(lifeFont(11, .semibold)).foregroundStyle(LifeLook.muted)
            Text(title).font(lifeFont(12, .semibold)).foregroundStyle(LifeLook.muted).lineLimit(1)
            Spacer(minLength: 2)
            if !trailing.isEmpty { Text(trailing).font(lifeFont(11, .semibold)).foregroundStyle(trailingColor).lineLimit(1).minimumScaleFactor(0.8) }
        }
    }
}

/// "2/3" big, with a word under it.
struct LifeCount: View {
    let done: Int
    let due: Int
    let caption: String
    var size: CGFloat = 32
    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            HStack(alignment: .firstTextBaseline, spacing: 1) {
                Text("\(done)").font(lifeFont(size, .bold)).foregroundStyle(LifeLook.strong)
                Text("/\(due)").font(lifeFont(size * 0.5, .semibold)).foregroundStyle(LifeLook.faint)
            }
            .lineLimit(1).minimumScaleFactor(0.6)
            Text(caption).font(lifeFont(11, .medium)).foregroundStyle(LifeLook.muted).lineLimit(1).minimumScaleFactor(0.8)
        }
    }
}

struct LifeBar: View {
    let value: Double
    var color: Color = LifeLook.ink
    var height: CGFloat = 4
    var body: some View {
        GeometryReader { g in
            ZStack(alignment: .leading) {
                Capsule().fill(LifeLook.line)
                if value > 0 { Capsule().fill(color).frame(width: max(height, g.size.width * min(1, value))) }
            }
        }
        .frame(height: height)
    }
}

struct LifeRing<Center: View>: View {
    let value: Double
    var line: CGFloat = 6
    @ViewBuilder var center: () -> Center
    var body: some View {
        ZStack {
            Circle().stroke(LifeLook.line, lineWidth: line)
            if value > 0 {
                Circle().trim(from: 0, to: min(1, value)).stroke(LifeLook.ink, style: StrokeStyle(lineWidth: line, lineCap: .round)).rotationEffect(.degrees(-90))
            }
            center()
        }
        .padding(line / 2)
    }
}

/// Seven bars, oldest first and today last (today in black, the rest soft). A value below 0 is a day with nothing to
/// count (a short faint stub); `goal` draws a faint dashed line.
struct LifeWeekBars: View {
    let values: [Double]
    var top: Double = 100
    var goal: Double = 0
    var height: CGFloat = 30
    var letters: Bool = true
    var body: some View {
        let vals = Array((Array(repeating: -1.0, count: max(0, 7 - values.count)) + values).suffix(7))
        let high = max(top, goal, vals.max() ?? 0, 0.1)
        let days = lifeDayLetters()
        VStack(spacing: 3) {
            HStack(alignment: .bottom, spacing: 5) {
                ForEach(0..<7, id: \.self) { i in
                    let v = vals[i]
                    ZStack(alignment: .bottom) {
                        RoundedRectangle(cornerRadius: 2.5).fill(LifeLook.sunk)
                        if v > 0 {
                            RoundedRectangle(cornerRadius: 2.5).fill(i == 6 ? LifeLook.ink : LifeLook.soft)
                                .frame(height: max(3, height * CGFloat(v / high)))
                        }
                    }
                    .frame(maxWidth: .infinity).frame(height: height)
                }
            }
            .overlay(alignment: .top) {
                if goal > 0 {
                    GeometryReader { g in
                        Path { p in
                            let y = height - height * CGFloat(goal / high)
                            p.move(to: CGPoint(x: 0, y: y)); p.addLine(to: CGPoint(x: g.size.width, y: y))
                        }
                        .stroke(LifeLook.faint, style: StrokeStyle(lineWidth: 1, dash: [3, 3]))
                    }
                    .frame(height: height)
                }
            }
            if letters {
                HStack(spacing: 5) {
                    ForEach(0..<7, id: \.self) { i in
                        Text(days[i]).font(lifeFont(9, i == 6 ? .bold : .medium)).foregroundStyle(i == 6 ? LifeLook.text : LifeLook.faint).frame(maxWidth: .infinity)
                    }
                }
            }
        }
    }
}

/// A round initial for a person (the app's QpAvatar).
struct LifeInitial: View {
    let name: String
    var size: CGFloat = 18
    var body: some View {
        Text(String(name.trimmingCharacters(in: .whitespaces).prefix(1)).uppercased())
            .font(lifeFont(size * 0.5, .semibold)).foregroundStyle(LifeLook.text)
            .frame(width: size, height: size).background(Circle().fill(LifeLook.sunk))
    }
}

/// A small muted capital label over a group ("NEXT").
private func lifeLabel(_ s: String) -> some View {
    Text(s.uppercased()).font(lifeFont(9.5, .semibold)).tracking(0.6).foregroundStyle(LifeLook.faint).lineLimit(1)
}

/// What a widget shows before its plugin has sent anything.
struct LifeEmpty: View {
    let symbol: String
    let title: String
    let text: String
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            LifeHeader(symbol: symbol, title: title)
            Spacer(minLength: 0)
            Text(text).font(lifeFont(13, .medium)).foregroundStyle(LifeLook.text).lineLimit(3).minimumScaleFactor(0.85)
            Text("Open Arise To Do").font(lifeFont(11, .semibold)).foregroundStyle(LifeLook.muted)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }
}

// MARK: Accountability

struct LifeAcctView: View {
    let d: LifeWidgetData
    /// A size to draw at (the preview sheet); left out, the widget's own.
    var forced: WidgetFamily? = nil
    @Environment(\.widgetFamily) private var widgetFamily
    private var family: WidgetFamily { forced ?? widgetFamily }
    var body: some View {
        if let a = d.acct {
            if family == .systemMedium { medium(a) } else { small(a) }
        } else {
            LifeEmpty(symbol: "checkmark.circle", title: "Accountability", text: "Add Accountability to see what's due and how your partner is doing.")
        }
    }
    private func caption(_ a: LifeAcct) -> String { a.due > 0 ? (a.done >= a.due ? "all done today" : "done today") : "nothing due today" }
    private func small(_ a: LifeAcct) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            LifeHeader(symbol: "checkmark.circle", title: "Accountability")
            Spacer(minLength: 4)
            LifeCount(done: a.done, due: a.due, caption: caption(a))
            Spacer(minLength: 6)
            LifeWeekBars(values: a.week, height: 24)
            Text("\(a.rate)% this week").font(lifeFont(10.5, .medium)).foregroundStyle(LifeLook.muted).lineLimit(1).padding(.top, 3)
        }
    }
    private func medium(_ a: LifeAcct) -> some View {
        HStack(alignment: .top, spacing: 14) {
            VStack(alignment: .leading, spacing: 0) {
                LifeHeader(symbol: "checkmark.circle", title: "Accountability")
                Spacer(minLength: 4)
                LifeCount(done: a.done, due: a.due, caption: caption(a))
                Spacer(minLength: 6)
                LifeWeekBars(values: a.week, height: 22)
                Text("\(a.rate)% this week").font(lifeFont(10.5, .medium)).foregroundStyle(LifeLook.muted).lineLimit(1).padding(.top, 3)
            }
            .frame(width: 128)
            Rectangle().fill(LifeLook.line).frame(width: 1)
            VStack(alignment: .leading, spacing: 5) {
                HStack {
                    lifeLabel("Next")
                    Spacer(minLength: 2)
                    if a.review > 0 { Text("\(a.review) to check").font(lifeFont(10, .semibold)).foregroundStyle(LifeLook.ink).lineLimit(1) }
                }
                let room = (a.partner != nil ? 1 : 0) + (a.goals.isEmpty ? 0 : 1)
                if a.next.isEmpty {
                    Text(a.due > 0 ? "All done for today" : "Nothing due today").font(lifeFont(12.5, .medium)).foregroundStyle(LifeLook.text).lineLimit(1)
                } else {
                    ForEach(Array(a.next.prefix(room >= 2 ? 2 : 3).enumerated()), id: \.offset) { _, t in
                        HStack(spacing: 6) {
                            Circle().stroke(t.late ? LifeLook.bad : LifeLook.faint, lineWidth: 1.2).frame(width: 9, height: 9)
                            Text(t.title).font(lifeFont(12.5, .medium)).foregroundStyle(LifeLook.text).lineLimit(1)
                            Spacer(minLength: 2)
                            Text(t.late ? "Late" : t.by).font(lifeFont(10.5, .medium)).foregroundStyle(t.late ? LifeLook.bad : LifeLook.muted).lineLimit(1)
                        }
                    }
                }
                Spacer(minLength: 0)
                if let p = a.partner {
                    HStack(spacing: 6) {
                        LifeInitial(name: p.name, size: 16)
                        Text(p.name).font(lifeFont(11.5, .medium)).foregroundStyle(LifeLook.text).lineLimit(1)
                        Spacer(minLength: 2)
                        Text(p.due > 0 ? "\(p.done)/\(p.due) today" : "\(p.rate)% week").font(lifeFont(10.5, .medium)).foregroundStyle(LifeLook.muted).lineLimit(1)
                    }
                }
                if let g = a.goals.first {
                    VStack(alignment: .leading, spacing: 3) {
                        HStack(spacing: 4) {
                            Text(g.title).font(lifeFont(11.5, .medium)).foregroundStyle(LifeLook.text).lineLimit(1)
                            Spacer(minLength: 2)
                            Text("\(g.pct)%").font(lifeFont(10.5, .semibold)).foregroundStyle(g.onTrack ? LifeLook.muted : LifeLook.warn)
                        }
                        LifeBar(value: Double(g.pct) / 100, color: g.onTrack ? LifeLook.ink : LifeLook.warn, height: 3)
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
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
            LifeEmpty(symbol: "checklist", title: "Chores", text: "Add Chores to see today's chores, points and rewards.")
        }
    }
    private func caption(_ c: LifeChores) -> String { c.due > 0 ? (c.done >= c.due ? "all done today" : "chores done today") : "no chores today" }
    @ViewBuilder private func reward(_ c: LifeChores) -> some View {
        if let r = c.reward, r.cost > 0 {
            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 4) {
                    Text(r.name).font(lifeFont(11, .medium)).foregroundStyle(LifeLook.text).lineLimit(1)
                    Spacer(minLength: 2)
                    Text(r.have >= r.cost ? "Ready" : "\(r.have)/\(r.cost)").font(lifeFont(10.5, .semibold)).foregroundStyle(r.have >= r.cost ? LifeLook.ok : LifeLook.muted).lineLimit(1)
                }
                LifeBar(value: lifeShare(r.have, r.cost), color: r.have >= r.cost ? LifeLook.ok : LifeLook.ink, height: 4)
            }
        } else if let n = c.next.first {
            VStack(alignment: .leading, spacing: 1) {
                lifeLabel("Next")
                Text(n.title).font(lifeFont(11.5, .medium)).foregroundStyle(LifeLook.text).lineLimit(1)
                Text(n.who).font(lifeFont(10.5, .medium)).foregroundStyle(LifeLook.muted).lineLimit(1)
            }
        }
    }
    private func small(_ c: LifeChores) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            LifeHeader(symbol: "checklist", title: "Chores", trailing: c.board.first.map { "\($0.name) leads" } ?? "")
            Spacer(minLength: 4)
            LifeCount(done: c.done, due: c.due, caption: caption(c))
            Spacer(minLength: 6)
            reward(c)
        }
    }
    private func medium(_ c: LifeChores) -> some View {
        HStack(alignment: .top, spacing: 14) {
            VStack(alignment: .leading, spacing: 0) {
                LifeHeader(symbol: "checklist", title: "Chores")
                Spacer(minLength: 4)
                LifeCount(done: c.done, due: c.due, caption: caption(c))
                LifeBar(value: lifeShare(c.done, c.due), height: 4).padding(.top, 6)
                Spacer(minLength: 6)
                reward(c)
            }
            .frame(width: 128)
            Rectangle().fill(LifeLook.line).frame(width: 1)
            VStack(alignment: .leading, spacing: 6) {
                lifeLabel("Points this week")
                if c.board.isEmpty {
                    Text("No points yet this week").font(lifeFont(12.5, .medium)).foregroundStyle(LifeLook.text)
                } else {
                    let top = max(1, c.board.map(\.points).max() ?? 1)
                    ForEach(Array(c.board.prefix(4).enumerated()), id: \.offset) { i, b in
                        HStack(spacing: 7) {
                            Text("\(i + 1)").font(lifeFont(10, .medium)).foregroundStyle(LifeLook.faint).frame(width: 8)
                            LifeInitial(name: b.name, size: 18)
                            VStack(alignment: .leading, spacing: 2) {
                                HStack(spacing: 4) {
                                    Text(b.name).font(lifeFont(11.5, .medium)).foregroundStyle(LifeLook.text).lineLimit(1)
                                    Spacer(minLength: 2)
                                    Text("\(b.points)").font(lifeFont(11, .semibold)).foregroundStyle(i == 0 ? LifeLook.strong : LifeLook.muted)
                                }
                                LifeBar(value: Double(b.points) / Double(top), color: i == 0 ? LifeLook.ink : LifeLook.soft, height: 3)
                            }
                        }
                    }
                }
                Spacer(minLength: 0)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

// MARK: Sleep

struct LifeSleepView: View {
    let d: LifeWidgetData
    var forced: WidgetFamily? = nil
    @Environment(\.widgetFamily) private var widgetFamily
    private var family: WidgetFamily { forced ?? widgetFamily }
    var body: some View {
        if let s = d.sleep {
            if family == .systemMedium { medium(s) } else { small(s) }
        } else {
            LifeEmpty(symbol: "moon", title: "Sleep", text: "Open Sleep Score to see last night's score and tonight's bedtime.")
        }
    }
    private func wordColor(_ s: LifeSleep) -> Color { s.score >= 70 ? LifeLook.ok : s.score >= 55 ? LifeLook.warn : s.score > 0 ? LifeLook.bad : LifeLook.muted }
    private func ring(_ s: LifeSleep, size: CGFloat) -> some View {
        LifeRing(value: Double(s.score) / 100, line: 5) {
            Text(s.score > 0 ? "\(s.score)" : "–").font(lifeFont(size * 0.34, .bold)).foregroundStyle(LifeLook.strong).minimumScaleFactor(0.6)
        }
        .frame(width: size, height: size)
    }
    private func night(_ s: LifeSleep) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(s.score > 0 ? s.label : "Not logged").font(lifeFont(12, .semibold)).foregroundStyle(wordColor(s)).lineLimit(1)
            if !s.hours.isEmpty { Text(s.hours).font(lifeFont(15, .bold)).foregroundStyle(LifeLook.strong).lineLimit(1).minimumScaleFactor(0.7) }
            if !s.bed.isEmpty { Text("\(s.bed) → \(s.wake)").font(lifeFont(10.5, .medium)).foregroundStyle(LifeLook.muted).lineLimit(1).minimumScaleFactor(0.7) }
        }
    }
    private func tonightLine(_ s: LifeSleep) -> String {
        if !s.bedtime.isEmpty && !s.windDown.isEmpty { return "Wind down \(s.windDown) · bed \(s.bedtime)" }
        if !s.bedtime.isEmpty { return "Bed at \(s.bedtime)" }
        return "Set a bedtime"
    }
    private func small(_ s: LifeSleep) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            LifeHeader(symbol: "moon", title: "Sleep", trailing: s.bedtime.isEmpty ? "" : "Bed \(s.bedtime)")
            Spacer(minLength: 4)
            HStack(spacing: 10) {
                ring(s, size: 52)
                night(s)
            }
            Spacer(minLength: 6)
            LifeWeekBars(values: s.week, top: max(s.goalH, 1), goal: s.goalH, height: 22)
        }
    }
    private func medium(_ s: LifeSleep) -> some View {
        HStack(alignment: .top, spacing: 14) {
            VStack(alignment: .leading, spacing: 0) {
                LifeHeader(symbol: "moon", title: "Sleep")
                Spacer(minLength: 4)
                ring(s, size: 56)
                Spacer(minLength: 6)
                night(s)
            }
            .frame(width: 112)
            Rectangle().fill(LifeLook.line).frame(width: 1)
            VStack(alignment: .leading, spacing: 5) {
                HStack {
                    lifeLabel("Last 7 nights")
                    Spacer(minLength: 2)
                    if !s.debt.isEmpty { Text(s.debt).font(lifeFont(10, .semibold)).foregroundStyle(s.debt == "On track" ? LifeLook.muted : LifeLook.warn).lineLimit(1) }
                }
                LifeWeekBars(values: s.week, top: max(s.goalH, 1), goal: s.goalH, height: 30)
                Spacer(minLength: 0)
                lifeLabel("Tonight")
                Text(tonightLine(s)).font(lifeFont(12, .semibold)).foregroundStyle(LifeLook.text).lineLimit(1).minimumScaleFactor(0.75)
                if !s.tip.isEmpty { Text(s.tip).font(lifeFont(10.5, .medium)).foregroundStyle(LifeLook.muted).lineLimit(2).minimumScaleFactor(0.85) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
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
            LifeAcctView(d: e.data).containerBackground(for: .widget) { LifeLook.background }.widgetURL(lifeAcctOpen)
        }
        .configurationDisplayName("Accountability").description("What's done and due today, your week, your partner and your goals.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

struct LifeChoresWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "Arise.duo.life.chores", provider: LifeWidgetProvider()) { e in
            LifeChoresView(d: e.data).containerBackground(for: .widget) { LifeLook.background }.widgetURL(lifeChoresOpen)
        }
        .configurationDisplayName("Chores").description("Today's chores, this week's points and the next reward.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

struct LifeSleepWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "Arise.duo.life.sleep", provider: LifeWidgetProvider()) { e in
            LifeSleepView(d: e.data).containerBackground(for: .widget) { LifeLook.background }.widgetURL(lifeSleepOpen)
        }
        .configurationDisplayName("Sleep Score").description("Last night's score and hours, your week, and tonight's wind-down and bedtime.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

/// Every Accountability, Chores and Sleep widget at its real size, light and dark, with and without data
/// (native/widget-extension/preview/RenderPreviews.swift "duolife").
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
        }
    }
    func both(_ d: LifeWidgetData) -> some View {
        HStack(alignment: .top, spacing: 30) {
            set(d).padding(24).background(Color(white: 0.93)).environment(\.colorScheme, .light)
            set(d).padding(24).background(Color(white: 0.02)).environment(\.colorScheme, .dark)
        }
    }
    var body: some View {
        VStack(alignment: .leading, spacing: 30) {
            both(.sample)
            both(.empty)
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
