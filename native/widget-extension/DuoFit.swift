// MARK: - Todo Super App: food and fitness widgets (Dec 13, 2026)
// Added to AriseWidgets.swift by .github/scripts/add_widget.rb next to DuoDesigns.swift and DuoScores.swift (the
// app's widget list has an id ending in ".designs"). They replace the old Health & Fitness widgets with calm,
// minimal ones that follow the phone's light or dark look:
//   Food (small, medium, Lock Screen) · Workouts (small, medium, Lock Screen) · Water (small)
//   Food Stats (medium, large) · Fitness Stats (medium, large)
// All read one slot the app sends, "duo.fit" (client/src/lib/fitWidgets.ts fitWidgetData, lib/duoBoard.ts
// publishFitWidgets); everything is worked out there, so these only draw. A tap opens Health & Fitness.

struct FitFood: Codable {
    var eaten: Int = 0
    var goal: Int = 0
    var left: Int = 0
    var protein: [Int] = [0, 0]
    var carbs: [Int] = [0, 0]
    var fat: [Int] = [0, 0]
    var logged: Int = 0
    var meals: [FitMeal] = []
    var last: String = ""
    init() {}
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        eaten = (try? c.decodeIfPresent(Int.self, forKey: .eaten)) ?? 0
        goal = (try? c.decodeIfPresent(Int.self, forKey: .goal)) ?? 0
        left = (try? c.decodeIfPresent(Int.self, forKey: .left)) ?? 0
        protein = (try? c.decodeIfPresent([Int].self, forKey: .protein)) ?? [0, 0]
        carbs = (try? c.decodeIfPresent([Int].self, forKey: .carbs)) ?? [0, 0]
        fat = (try? c.decodeIfPresent([Int].self, forKey: .fat)) ?? [0, 0]
        logged = (try? c.decodeIfPresent(Int.self, forKey: .logged)) ?? 0
        meals = (try? c.decodeIfPresent([FitMeal].self, forKey: .meals)) ?? []
        last = (try? c.decodeIfPresent(String.self, forKey: .last)) ?? ""
    }
}
struct FitMeal: Codable, Hashable { var name: String = ""; var kcal: Int = 0 }
struct FitWater: Codable {
    var now: Int = 0; var goal: Int = 0; var unit: String = "oz"
    /// The main bottle picked in Water (shared/waterBottles.ts), when there is one: name, size, how many today, how many to go.
    var bottle: String = ""; var size: Int = 0; var bottles: Double = 0; var toGo: Double = 0
    init(now: Int = 0, goal: Int = 0, unit: String = "oz", bottle: String = "", size: Int = 0, bottles: Double = 0, toGo: Double = 0) {
        self.now = now; self.goal = goal; self.unit = unit; self.bottle = bottle; self.size = size; self.bottles = bottles; self.toGo = toGo
    }
    enum CodingKeys: String, CodingKey { case now, goal, unit, bottle, size, bottles, toGo }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        now = (try? c.decodeIfPresent(Int.self, forKey: .now)) ?? 0
        goal = (try? c.decodeIfPresent(Int.self, forKey: .goal)) ?? 0
        unit = (try? c.decodeIfPresent(String.self, forKey: .unit)) ?? "oz"
        bottle = (try? c.decodeIfPresent(String.self, forKey: .bottle)) ?? ""
        size = (try? c.decodeIfPresent(Int.self, forKey: .size)) ?? 0
        bottles = (try? c.decodeIfPresent(Double.self, forKey: .bottles)) ?? 0
        toGo = (try? c.decodeIfPresent(Double.self, forKey: .toGo)) ?? 0
    }
}
/// 1.5 → "1.5", 2.0 → "2".
func fitCount(_ x: Double) -> String { x == x.rounded() ? String(Int(x)) : String(format: "%.1f", x) }
struct FitFoodWeek: Codable {
    var days: [Int] = []
    var labels: [String] = ["M", "T", "W", "T", "F", "S", "S"]
    var today: Int = 0
    var goal: Int = 0
    var average: Int = 0
    var onTarget: Int = 0
    var proteinAverage: Int = 0
    var logged: Int = 0
}
struct FitWorkoutLine: Codable { var name: String = ""; var mins: Int = 0; var when: String = "" }
struct FitNextLine: Codable { var name: String = ""; var plan: String = "" }
struct FitMove: Codable {
    var week: Int = 0
    var goal: Int = 3
    var minutes: Int = 0
    var streak: Int = 0
    var days: [Int] = []
    var today: Int = 0
    var last: FitWorkoutLine?
    var next: FitNextLine?
    var total: Int = 0
    var best: Int = 0
}
struct FitWeight: Codable { var now: Double = 0; var change: Double = 0; var unit: String = "lb"; var points: [Double] = [] }

struct FitWidgetData: Codable {
    var date: String = ""
    var food = FitFood()
    var water = FitWater()
    var foodWeek = FitFoodWeek()
    var move = FitMove()
    var weight: FitWeight?

    enum CodingKeys: String, CodingKey { case date, food, water, foodWeek, move, weight }
    init() {}
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        date = (try? c.decodeIfPresent(String.self, forKey: .date)) ?? ""
        food = (try? c.decodeIfPresent(FitFood.self, forKey: .food)) ?? FitFood()
        water = (try? c.decodeIfPresent(FitWater.self, forKey: .water)) ?? FitWater()
        foodWeek = (try? c.decodeIfPresent(FitFoodWeek.self, forKey: .foodWeek)) ?? FitFoodWeek()
        move = (try? c.decodeIfPresent(FitMove.self, forKey: .move)) ?? FitMove()
        weight = try? c.decodeIfPresent(FitWeight.self, forKey: .weight)
    }

    /// What the widget gallery shows before the app has sent anything.
    static var sample: FitWidgetData {
        var s = FitWidgetData()
        s.date = "Sun, Dec 13"
        s.food.eaten = 1240; s.food.goal = 1960; s.food.left = 720
        s.food.protein = [96, 150]; s.food.carbs = [128, 210]; s.food.fat = [41, 65]; s.food.logged = 6
        s.food.meals = [FitMeal(name: "Breakfast", kcal: 420), FitMeal(name: "Lunch", kcal: 610), FitMeal(name: "Dinner", kcal: 0), FitMeal(name: "Snacks", kcal: 210)]
        s.food.last = "Greek yogurt"
        s.water = FitWater(now: 48, goal: 85, unit: "oz", bottle: "Stanley Quencher 40 oz", size: 40, bottles: 1.2, toGo: 1)
        s.foodWeek = FitFoodWeek(days: [1880, 2010, 1720, 1950, 2240, 1610, 1240], today: 6, goal: 1960, average: 1807, onTarget: 4, proteinAverage: 132, logged: 7)
        s.move = FitMove(week: 3, goal: 4, minutes: 142, streak: 6, days: [45, 0, 52, 0, 45, 0, 0], today: 6,
                         last: FitWorkoutLine(name: "Upper body", mins: 45, when: "2 days ago"), next: FitNextLine(name: "Lower body", plan: "Push Pull Legs · week 3"), total: 48, best: 5)
        s.weight = FitWeight(now: 182.4, change: -3.2, unit: "lb", points: [186.1, 185.6, 185.2, 184.8, 184.9, 184.1, 183.6, 183.3, 182.9, 182.4])
        return s
    }
    static var empty: FitWidgetData { FitWidgetData() }
}

func loadFitWidgetData() -> FitWidgetData? {
    guard let data = UserDefaults(suiteName: group())?.data(forKey: "slots"),
          let all = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
          let slot = all["duo.fit"] as? [String: Any], let raw = slot["fit"],
          let d = try? JSONSerialization.data(withJSONObject: raw) else { return nil }
    return try? JSONDecoder().decode(FitWidgetData.self, from: d)
}

// MARK: Look

enum FitLook {
    static func rgb(_ hex: UInt32) -> Color {
        Color(red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255, blue: Double(hex & 0xFF) / 255)
    }
    /// White in light mode, a soft black in dark mode.
    static let background = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(red: 0.07, green: 0.07, blue: 0.08, alpha: 1) : .white })
    static let track = Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(white: 1, alpha: 0.10) : UIColor(white: 0, alpha: 0.07) })
    static let calories = rgb(0xFF6B3D)
    static let protein = rgb(0x7B6CF6)
    static let carbs = rgb(0xF5A524)
    static let fat = rgb(0x2EB8C9)
    static let water = rgb(0x3A8DFF)
    static let move = rgb(0x2FC26B)
    static let streak = rgb(0xFF9F0A)
}

private func fitFont(_ size: CGFloat, _ weight: Font.Weight = .bold) -> Font { .system(size: size, weight: weight, design: .rounded) }
private let fitOpen = URL(string: "arisetodo://open?s=cooked")
private func ratio(_ a: Int, _ b: Int) -> Double { b > 0 ? min(1, max(0, Double(a) / Double(b))) : 0 }

/// "FOOD" with a small coloured symbol: the label at the top of each widget.
struct FitHeader: View {
    let symbol: String
    let title: String
    let color: Color
    var trailing: String = ""
    var body: some View {
        HStack(spacing: 5) {
            Image(systemName: symbol).font(fitFont(11, .bold)).foregroundStyle(color)
            Text(title.uppercased()).font(fitFont(11, .bold)).tracking(0.8).foregroundStyle(.secondary).lineLimit(1)
            Spacer(minLength: 2)
            if !trailing.isEmpty { Text(trailing).font(fitFont(11, .semibold)).foregroundStyle(.secondary).lineLimit(1) }
        }
    }
}

struct FitRing<Center: View>: View {
    let value: Double
    let color: Color
    var line: CGFloat = 10
    @ViewBuilder var center: () -> Center
    var body: some View {
        ZStack {
            Circle().stroke(FitLook.track, lineWidth: line)
            Circle().trim(from: 0, to: max(0.001, value)).stroke(color, style: StrokeStyle(lineWidth: line, lineCap: .round)).rotationEffect(.degrees(-90))
            center()
        }
        .padding(line / 2)
    }
}

struct FitBar: View {
    let value: Double
    let color: Color
    var height: CGFloat = 6
    var body: some View {
        GeometryReader { g in
            ZStack(alignment: .leading) {
                Capsule().fill(FitLook.track)
                Capsule().fill(color).frame(width: max(height, g.size.width * value))
            }
        }
        .frame(height: height)
    }
}

/// "Protein  96 / 150 g" with a thin bar under it.
struct FitMacroRow: View {
    let name: String
    let pair: [Int]
    let color: Color
    var unit: String = "g"
    var body: some View {
        let now = pair.first ?? 0, goal = pair.count > 1 ? pair[1] : 0
        VStack(alignment: .leading, spacing: 3) {
            HStack(spacing: 4) {
                Text(name).font(fitFont(12, .semibold)).foregroundStyle(.secondary)
                Spacer(minLength: 2)
                Text("\(now)").font(fitFont(12, .bold)).foregroundStyle(.primary)
                + Text(goal > 0 ? " / \(goal) \(unit)" : " \(unit)").font(fitFont(11, .medium)).foregroundStyle(.secondary)
            }
            .lineLimit(1).minimumScaleFactor(0.8)
            FitBar(value: ratio(now, goal), color: color, height: 5)
        }
    }
}

/// A week of bars, Monday to Sunday: -1 is a day still to come; today's bar is full colour, others softer.
struct FitWeekBars: View {
    let values: [Int]
    let labels: [String]
    let today: Int
    let color: Color
    var goal: Int = 0
    var height: CGFloat = 56
    var body: some View {
        let top = max(goal, values.max() ?? 0, 1)
        HStack(alignment: .bottom, spacing: 6) {
            ForEach(0..<7, id: \.self) { i in
                let v = i < values.count ? values[i] : -1
                VStack(spacing: 4) {
                    ZStack(alignment: .bottom) {
                        RoundedRectangle(cornerRadius: 4).fill(FitLook.track)
                        if v > 0 {
                            RoundedRectangle(cornerRadius: 4).fill(i == today ? color : color.opacity(0.55))
                                .frame(height: max(4, height * CGFloat(v) / CGFloat(top)))
                        }
                    }
                    .frame(height: height)
                    Text(i < labels.count ? labels[i] : "").font(fitFont(10, i == today ? .heavy : .semibold))
                        .foregroundStyle(i == today ? Color.primary : Color.secondary)
                }
                .frame(maxWidth: .infinity)
            }
        }
        .overlay(alignment: .top) {
            // The daily goal as a faint dashed line.
            if goal > 0 {
                GeometryReader { g in
                    Path { p in
                        let y = height - height * CGFloat(goal) / CGFloat(top)
                        p.move(to: CGPoint(x: 0, y: y)); p.addLine(to: CGPoint(x: g.size.width, y: y))
                    }
                    .stroke(Color.secondary.opacity(0.6), style: StrokeStyle(lineWidth: 1, dash: [3, 3]))
                }
                .frame(height: height)
            }
        }
    }
}

/// Seven dots, Monday to Sunday: filled on a day you moved, a ring around today.
struct FitWeekDots: View {
    let days: [Int]
    let today: Int
    var size: CGFloat = 14
    var body: some View {
        HStack(spacing: 0) {
            ForEach(0..<7, id: \.self) { i in
                let v = i < days.count ? days[i] : -1
                VStack(spacing: 3) {
                    Circle().fill(v > 0 ? FitLook.move : FitLook.track).frame(width: size, height: size)
                        .overlay(Circle().stroke(i == today ? Color.primary.opacity(0.7) : .clear, lineWidth: 1.5).padding(-2.5))
                    Text(["M", "T", "W", "T", "F", "S", "S"][i]).font(fitFont(9, i == today ? .heavy : .semibold)).foregroundStyle(i == today ? Color.primary : Color.secondary)
                }
                .frame(maxWidth: .infinity)
            }
        }
    }
}

/// A small line of the last weigh-ins.
struct FitSparkline: View {
    let points: [Double]
    let color: Color
    var body: some View {
        GeometryReader { g in
            let lo = points.min() ?? 0, hi = points.max() ?? 1, span = max(hi - lo, 0.1)
            let step = points.count > 1 ? g.size.width / CGFloat(points.count - 1) : 0
            let at = { (i: Int) in CGPoint(x: CGFloat(i) * step, y: g.size.height - g.size.height * CGFloat((points[i] - lo) / span)) }
            if points.count > 1 {
                Path { p in p.move(to: at(0)); for i in 1..<points.count { p.addLine(to: at(i)) } }
                    .stroke(color, style: StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round))
                Circle().fill(color).frame(width: 7, height: 7).position(at(points.count - 1))
            }
        }
    }
}

// MARK: Food

struct FitFoodView: View {
    let d: FitWidgetData
    /** A size to draw at (the preview sheet); left out, the widget's own. */
    var forced: WidgetFamily? = nil
    @Environment(\.widgetFamily) private var widgetFamily
    private var family: WidgetFamily { forced ?? widgetFamily }
    var body: some View {
        let f = d.food, over = f.left < 0
        switch family {
        case .accessoryCircular:
            Gauge(value: ratio(f.eaten, f.goal)) { Image(systemName: "fork.knife") } currentValueLabel: { Text("\(abs(f.left))").font(fitFont(14, .bold)) }
                .gaugeStyle(.accessoryCircular)
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 1) {
                Label("Food", systemImage: "fork.knife").font(fitFont(12, .bold))
                Text(over ? "\(-f.left) cal over" : "\(f.left) cal left").font(fitFont(15, .heavy)).lineLimit(1)
                Text("Protein \(f.protein.first ?? 0)/\(f.protein.count > 1 ? f.protein[1] : 0) g").font(fitFont(12, .medium)).lineLimit(1)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        case .accessoryInline:
            Text(over ? "\(-f.left) cal over" : "\(f.left) cal left")
        case .systemMedium:
            HStack(spacing: 16) {
                ring(line: 11)
                VStack(alignment: .leading, spacing: 8) {
                    FitHeader(symbol: "fork.knife", title: "Food", color: FitLook.calories, trailing: "\(f.eaten) of \(f.goal)")
                    FitMacroRow(name: "Protein", pair: f.protein, color: FitLook.protein)
                    FitMacroRow(name: "Carbs", pair: f.carbs, color: FitLook.carbs)
                    FitMacroRow(name: "Fat", pair: f.fat, color: FitLook.fat)
                }
            }
        default:
            VStack(alignment: .leading, spacing: 6) {
                FitHeader(symbol: "fork.knife", title: "Food", color: FitLook.calories)
                ring(line: 10).frame(maxWidth: .infinity)
                Text("\(f.eaten) of \(f.goal) cal").font(fitFont(11, .semibold)).foregroundStyle(.secondary).frame(maxWidth: .infinity).lineLimit(1).minimumScaleFactor(0.8)
            }
        }
    }
    private func ring(line: CGFloat) -> some View {
        let f = d.food, over = f.left < 0
        return FitRing(value: ratio(f.eaten, f.goal), color: over ? .red : FitLook.calories, line: line) {
            VStack(spacing: 0) {
                Text("\(abs(f.left))").font(fitFont(26, .heavy)).foregroundStyle(.primary).minimumScaleFactor(0.6).lineLimit(1)
                Text(over ? "over" : "left").font(fitFont(11, .semibold)).foregroundStyle(.secondary)
            }
            .padding(.horizontal, 6)
        }
    }
}

// MARK: Workouts

struct FitWorkoutsView: View {
    let d: FitWidgetData
    /** A size to draw at (the preview sheet); left out, the widget's own. */
    var forced: WidgetFamily? = nil
    @Environment(\.widgetFamily) private var widgetFamily
    private var family: WidgetFamily { forced ?? widgetFamily }
    var body: some View {
        let m = d.move
        switch family {
        case .accessoryCircular:
            Gauge(value: ratio(m.week, max(m.goal, 1))) { Image(systemName: "figure.run") } currentValueLabel: { Text("\(m.week)").font(fitFont(16, .bold)) }
                .gaugeStyle(.accessoryCircular)
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 1) {
                Label("Workouts", systemImage: "figure.run").font(fitFont(12, .bold))
                Text("\(m.week) of \(m.goal) this week").font(fitFont(15, .heavy)).lineLimit(1).minimumScaleFactor(0.8)
                Text(m.streak > 0 ? "\(m.streak) day streak" : "\(m.minutes) min this week").font(fitFont(12, .medium)).lineLimit(1)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        case .accessoryInline:
            Text("\(m.week) of \(m.goal) workouts this week")
        case .systemMedium:
            HStack(alignment: .top, spacing: 14) {
                VStack(alignment: .leading, spacing: 8) {
                    FitHeader(symbol: "figure.run", title: "Workouts", color: FitLook.move)
                    count
                    Spacer(minLength: 0)
                    FitWeekDots(days: m.days, today: m.today, size: 12)
                }
                Rectangle().fill(FitLook.track).frame(width: 1)
                VStack(alignment: .leading, spacing: 10) {
                    line(title: "Last", text: m.last.map { $0.name } ?? "None yet", sub: m.last.map { "\($0.mins) min · \($0.when)" } ?? "Start one in the app")
                    line(title: "Next", text: m.next?.name ?? (m.streak > 0 ? "Keep the streak going" : "Pick a program"), sub: m.next?.plan ?? "")
                    Spacer(minLength: 0)
                    streakLine
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        default:
            VStack(alignment: .leading, spacing: 6) {
                FitHeader(symbol: "figure.run", title: "Workouts", color: FitLook.move)
                count
                Spacer(minLength: 0)
                FitWeekDots(days: m.days, today: m.today, size: 11)
                streakLine
            }
        }
    }
    private var count: some View {
        let m = d.move
        return VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .firstTextBaseline, spacing: 2) {
                Text("\(m.week)").font(fitFont(38, .heavy))
                Text("/\(m.goal)").font(fitFont(18, .bold)).foregroundStyle(.secondary)
            }
            Text("this week · \(m.minutes) min").font(fitFont(11, .semibold)).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.8)
        }
    }
    private var streakLine: some View {
        HStack(spacing: 4) {
            Image(systemName: "flame.fill").foregroundStyle(d.move.streak > 0 ? FitLook.streak : Color.secondary)
            Text(d.move.streak > 0 ? "\(d.move.streak) day streak" : "Start a streak").foregroundStyle(.secondary)
        }
        .font(fitFont(11, .bold)).lineLimit(1)
    }
    private func line(title: String, text: String, sub: String) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(title.uppercased()).font(fitFont(10, .bold)).tracking(0.7).foregroundStyle(.secondary)
            Text(text).font(fitFont(14, .bold)).lineLimit(1).minimumScaleFactor(0.8)
            if !sub.isEmpty { Text(sub).font(fitFont(11, .medium)).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.8) }
        }
    }
}

// MARK: Water

struct FitWaterView: View {
    let d: FitWidgetData
    var body: some View {
        let w = d.water, v = ratio(w.now, w.goal)
        VStack(alignment: .leading, spacing: 6) {
            FitHeader(symbol: "drop.fill", title: "Water", color: FitLook.water)
            Spacer(minLength: 0)
            HStack(alignment: .firstTextBaseline, spacing: 3) {
                Text("\(w.now)").font(fitFont(36, .heavy)).lineLimit(1).minimumScaleFactor(0.6)
                Text(w.unit).font(fitFont(15, .bold)).foregroundStyle(.secondary)
            }
            Text(w.goal > 0 ? "of \(w.goal) \(w.unit)" : "today").font(fitFont(11, .semibold)).foregroundStyle(.secondary)
            if !w.bottle.isEmpty {
                Text("\(fitCount(w.bottles)) × \(w.bottle)").font(fitFont(11, .bold)).foregroundStyle(FitLook.water).lineLimit(1).minimumScaleFactor(0.7)
            }
            FitBar(value: v, color: FitLook.water, height: 8)
        }
    }
}

// MARK: Food Stats

struct FitFoodStatsView: View {
    let d: FitWidgetData
    /** A size to draw at (the preview sheet); left out, the widget's own. */
    var forced: WidgetFamily? = nil
    @Environment(\.widgetFamily) private var widgetFamily
    private var family: WidgetFamily { forced ?? widgetFamily }
    var body: some View {
        let w = d.foodWeek
        VStack(alignment: .leading, spacing: family == .systemLarge ? 12 : 8) {
            FitHeader(symbol: "chart.bar.fill", title: "Food this week", color: FitLook.calories, trailing: d.date)
            HStack(spacing: 18) {
                stat("\(w.average)", "avg cal a day")
                stat("\(w.onTarget)/\(max(w.logged, w.onTarget))", "days on target")
                if family == .systemLarge { stat("\(w.proteinAverage) g", "avg protein") }
            }
            FitWeekBars(values: w.days, labels: w.labels, today: w.today, color: FitLook.calories, goal: w.goal, height: family == .systemLarge ? 84 : 46)
            if family == .systemLarge {
                Rectangle().fill(FitLook.track).frame(height: 1)
                FitHeader(symbol: "fork.knife", title: "Today", color: FitLook.calories, trailing: "\(d.food.eaten) of \(d.food.goal) cal")
                HStack(spacing: 14) {
                    FitMacroRow(name: "Protein", pair: d.food.protein, color: FitLook.protein)
                    FitMacroRow(name: "Carbs", pair: d.food.carbs, color: FitLook.carbs)
                    FitMacroRow(name: "Fat", pair: d.food.fat, color: FitLook.fat)
                }
                HStack(spacing: 6) {
                    ForEach(d.food.meals, id: \.self) { meal in
                        VStack(spacing: 2) {
                            Text(meal.kcal > 0 ? "\(meal.kcal)" : "–").font(fitFont(14, .heavy)).foregroundStyle(meal.kcal > 0 ? Color.primary : Color.secondary)
                            Text(meal.name).font(fitFont(10, .semibold)).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.8)
                        }
                        .frame(maxWidth: .infinity).padding(.vertical, 6)
                        .background(RoundedRectangle(cornerRadius: 10).fill(FitLook.track))
                    }
                }
                FitMacroRow(name: "Water", pair: [d.water.now, d.water.goal], color: FitLook.water, unit: d.water.unit)
            }
        }
    }
    private func stat(_ value: String, _ label: String) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(value).font(fitFont(20, .heavy)).lineLimit(1).minimumScaleFactor(0.7)
            Text(label).font(fitFont(10, .semibold)).foregroundStyle(.secondary).lineLimit(1)
        }
    }
}

// MARK: Fitness Stats

struct FitFitnessStatsView: View {
    let d: FitWidgetData
    /** A size to draw at (the preview sheet); left out, the widget's own. */
    var forced: WidgetFamily? = nil
    @Environment(\.widgetFamily) private var widgetFamily
    private var family: WidgetFamily { forced ?? widgetFamily }
    var body: some View {
        let m = d.move
        VStack(alignment: .leading, spacing: family == .systemLarge ? 12 : 8) {
            FitHeader(symbol: "chart.line.uptrend.xyaxis", title: "Fitness this week", color: FitLook.move, trailing: d.date)
            HStack(spacing: 18) {
                stat("\(m.week)", "workouts")
                stat("\(m.minutes)", "minutes")
                stat("\(m.streak)", "day streak", color: m.streak > 0 ? FitLook.streak : .primary)
                if family == .systemMedium, let w = d.weight { stat(trim(w.now), w.unit) }
            }
            FitWeekBars(values: m.days, labels: ["M", "T", "W", "T", "F", "S", "S"], today: m.today, color: FitLook.move, height: family == .systemLarge ? 70 : 44)
            if family == .systemLarge {
                Rectangle().fill(FitLook.track).frame(height: 1)
                if let w = d.weight {
                    HStack(alignment: .center, spacing: 12) {
                        VStack(alignment: .leading, spacing: 1) {
                            Text("WEIGHT").font(fitFont(10, .bold)).tracking(0.7).foregroundStyle(.secondary)
                            HStack(alignment: .firstTextBaseline, spacing: 2) {
                                Text(trim(w.now)).font(fitFont(22, .heavy))
                                Text(w.unit).font(fitFont(12, .bold)).foregroundStyle(.secondary)
                            }
                            if w.change != 0 { Text("\(w.change > 0 ? "+" : "")\(trim(w.change)) \(w.unit) in 30 days").font(fitFont(11, .semibold)).foregroundStyle(.secondary).lineLimit(1) }
                        }
                        FitSparkline(points: w.points, color: FitLook.protein).frame(height: 40)
                    }
                }
                HStack(alignment: .top, spacing: 12) {
                    line("Last", m.last?.name ?? "None yet", m.last.map { "\($0.mins) min · \($0.when)" } ?? "")
                    line("Next", m.next?.name ?? "Your pick", m.next?.plan ?? "")
                }
                HStack(spacing: 18) {
                    stat("\(m.total)", "all-time sessions")
                    stat("\(m.best)", "best week")
                }
            }
        }
    }
    private func trim(_ x: Double) -> String { x == x.rounded() ? String(Int(x)) : String(format: "%.1f", x) }
    private func stat(_ value: String, _ label: String, color: Color = .primary) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(value).font(fitFont(20, .heavy)).foregroundStyle(color).lineLimit(1).minimumScaleFactor(0.7)
            Text(label).font(fitFont(10, .semibold)).foregroundStyle(.secondary).lineLimit(1)
        }
    }
    private func line(_ title: String, _ text: String, _ sub: String) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(title.uppercased()).font(fitFont(10, .bold)).tracking(0.7).foregroundStyle(.secondary)
            Text(text).font(fitFont(14, .bold)).lineLimit(1).minimumScaleFactor(0.8)
            if !sub.isEmpty { Text(sub).font(fitFont(11, .medium)).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.8) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: Widgets

struct FitWidgetEntry: TimelineEntry {
    let date: Date
    let data: FitWidgetData
}

struct FitWidgetProvider: TimelineProvider {
    func placeholder(in context: Context) -> FitWidgetEntry { FitWidgetEntry(date: Date(), data: .sample) }
    func getSnapshot(in context: Context, completion: @escaping (FitWidgetEntry) -> Void) {
        completion(FitWidgetEntry(date: Date(), data: loadFitWidgetData() ?? .sample))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<FitWidgetEntry>) -> Void) {
        let now = Date()
        let midnight = Calendar.current.startOfDay(for: now).addingTimeInterval(86_400 + 60)
        completion(Timeline(entries: [FitWidgetEntry(date: now, data: loadFitWidgetData() ?? .empty)], policy: .after(min(midnight, now.addingTimeInterval(30 * 60)))))
    }
}

struct FitFoodWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "Arise.duo.fit.food", provider: FitWidgetProvider()) { e in
            FitFoodView(d: e.data).containerBackground(for: .widget) { FitLook.background }.widgetURL(fitOpen)
        }
        .configurationDisplayName("Food").description("Calories left today, with protein, carbs and fat.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

struct FitWorkoutsWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "Arise.duo.fit.workouts", provider: FitWidgetProvider()) { e in
            FitWorkoutsView(d: e.data).containerBackground(for: .widget) { FitLook.background }.widgetURL(fitOpen)
        }
        .configurationDisplayName("Workouts").description("Workouts this week, your streak, and your last and next workout.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

struct FitWaterWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "Arise.duo.fit.water", provider: FitWidgetProvider()) { e in
            PremiumFill("fit-water", drawn: [.systemSmall]) { FitWaterView(d: e.data) }.containerBackground(for: .widget) { FitLook.background }.widgetURL(fitOpen)
        }
        .configurationDisplayName("Water").description("How much water you've had today, what's left and your week.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryCircular, .accessoryInline])
    }
}

struct FitFoodStatsWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "Arise.duo.fit.foodstats", provider: FitWidgetProvider()) { e in
            FitFoodStatsView(d: e.data).containerBackground(for: .widget) { FitLook.background }.widgetURL(fitOpen)
        }
        .configurationDisplayName("Food Stats").description("Calories each day this week against your goal, averages and today's meals.")
        .supportedFamilies([.systemMedium, .systemLarge])
    }
}

struct FitFitnessStatsWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "Arise.duo.fit.fitnessstats", provider: FitWidgetProvider()) { e in
            FitFitnessStatsView(d: e.data).containerBackground(for: .widget) { FitLook.background }.widgetURL(fitOpen)
        }
        .configurationDisplayName("Fitness Stats").description("Workouts and minutes each day this week, your streak, weight and what's next.")
        .supportedFamilies([.systemMedium, .systemLarge])
    }
}

/// Every food and fitness widget at its real size, light and dark (native/widget-extension/preview/RenderPreviews.swift "duofit").
struct DuoFitSheet: View {
    func tile<V: View>(_ w: CGFloat, _ h: CGFloat, _ v: V) -> some View {
        v.padding(16).frame(width: w, height: h).background(FitLook.background).clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
    }
    func set(_ d: FitWidgetData) -> some View {
        VStack(alignment: .leading, spacing: 18) {
            HStack(alignment: .top, spacing: 18) {
                tile(170, 170, FitFoodView(d: d, forced: .systemSmall))
                tile(170, 170, FitWorkoutsView(d: d, forced: .systemSmall))
                tile(170, 170, FitWaterView(d: d))
            }
            HStack(alignment: .top, spacing: 18) {
                tile(364, 170, FitFoodView(d: d, forced: .systemMedium))
                tile(364, 170, FitWorkoutsView(d: d, forced: .systemMedium))
            }
            HStack(alignment: .top, spacing: 18) {
                tile(364, 170, FitFoodStatsView(d: d, forced: .systemMedium))
                tile(364, 170, FitFitnessStatsView(d: d, forced: .systemMedium))
            }
            HStack(alignment: .top, spacing: 18) {
                tile(364, 382, FitFoodStatsView(d: d, forced: .systemLarge))
                tile(364, 382, FitFitnessStatsView(d: d, forced: .systemLarge))
            }
        }
    }
    var body: some View {
        HStack(alignment: .top, spacing: 30) {
            set(.sample).padding(24).background(Color(white: 0.93)).environment(\.colorScheme, .light)
            set(.sample).padding(24).background(Color(white: 0.02)).environment(\.colorScheme, .dark)
        }
    }
}

/// The food and fitness widgets (added to the bundle by add_widget.rb).
struct DuoFitWidgets: WidgetBundle {
    var body: some Widget {
        FitFoodWidget()
        FitWorkoutsWidget()
        FitWaterWidget()
        FitFoodStatsWidget()
        FitFitnessStatsWidget()
    }
}
