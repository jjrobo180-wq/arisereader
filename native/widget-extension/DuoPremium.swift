// MARK: - Todo Super App: a widget for every premium plugin (Dec 30, 2026)
// Added to AriseWidgets.swift by .github/scripts/add_widget.rb, which makes one widget for each line of
// shared/premiumWidgets.json (that's the only place to add one: see shared/premiumWidgets.ts). Each reads its own slot
// from the app, "duo.p.<key>", key "premium" (made by shared/premiumWidgets.ts premiumSlot, sent by
// client/src/lib/premiumWidgets.ts). Everything is worked out there, so this only draws. A tap opens that plugin.
// Five looks, picked by what the card holds: a number (with a ring), a list, words to read, a week, or one button.
// Quiet like the app (LifeLook): white or charcoal, with the plugin's own colour as the one accent.

struct PremiumDef {
    let key: String; let name: String; let symbol: String; let tint: UInt32; let blurb: String
    let empty: String; let action: String; let hidden: Bool; let families: [WidgetFamily]
}

private extension KeyedDecodingContainer {
    func pv<T: Decodable>(_ key: Key, _ fallback: T) -> T { (try? decodeIfPresent(T.self, forKey: key)) ?? fallback }
}
struct PremiumRow: Codable {
    var t: String = ""; var d: String = ""; var c: String = ""; var done: Bool? = nil
    enum CodingKeys: String, CodingKey { case t, d, c, done }
    init(from decoder: Decoder) throws {
        let k = try decoder.container(keyedBy: CodingKeys.self)
        t = k.pv(.t, ""); d = k.pv(.d, ""); c = k.pv(.c, ""); done = (try? k.decodeIfPresent(Bool.self, forKey: .done)) ?? nil
    }
    init(_ t: String, _ d: String = "", done: Bool? = nil) { self.t = t; self.d = d; self.done = done }
}
struct PremiumBar: Codable {
    var l: String = ""; var v: Double = 0; var on: Bool = false
    enum CodingKeys: String, CodingKey { case l, v, on }
    init(from decoder: Decoder) throws {
        let k = try decoder.container(keyedBy: CodingKeys.self)
        l = k.pv(.l, ""); v = k.pv(.v, 0.0); on = k.pv(.on, false)
    }
    init(_ l: String, _ v: Double, _ on: Bool) { self.l = l; self.v = v; self.on = on }
}
struct PremiumCard: Codable {
    var style: String = "launch"
    var value: String = ""; var unit: String = ""; var title: String = ""; var detail: String = ""
    var progress: Double = -1
    var rows: [PremiumRow] = []; var bars: [PremiumBar] = []
    var action: String = ""
    var days: [String: PremiumCard] = [:]
    enum CodingKeys: String, CodingKey { case style, value, unit, title, detail, progress, rows, bars, action, days }
    init() {}
    init(from decoder: Decoder) throws {
        let k = try decoder.container(keyedBy: CodingKeys.self)
        style = k.pv(.style, "launch"); value = k.pv(.value, ""); unit = k.pv(.unit, ""); title = k.pv(.title, ""); detail = k.pv(.detail, "")
        progress = k.pv(.progress, -1.0); rows = k.pv(.rows, [PremiumRow]()); bars = k.pv(.bars, [PremiumBar]()); action = k.pv(.action, "")
        days = k.pv(.days, [String: PremiumCard]())
    }
    static func start(_ d: PremiumDef) -> PremiumCard { var c = PremiumCard(); c.title = d.empty; c.action = d.action; return c }
}

func loadPremiumCard(_ def: PremiumDef) -> PremiumCard {
    guard let data = UserDefaults(suiteName: group())?.data(forKey: "slots"),
          let all = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
          let slot = all["duo.p." + def.key] as? [String: Any], let raw = slot["premium"],
          let d = try? JSONSerialization.data(withJSONObject: raw),
          let card = try? JSONDecoder().decode(PremiumCard.self, from: d) else { return .start(def) }
    return card
}

struct PremiumEntry: TimelineEntry { let date: Date; let card: PremiumCard }
struct PremiumProvider: TimelineProvider {
    let def: PremiumDef
    func placeholder(in context: Context) -> PremiumEntry { PremiumEntry(date: Date(), card: .start(def)) }
    func getSnapshot(in context: Context, completion: @escaping (PremiumEntry) -> Void) { completion(PremiumEntry(date: Date(), card: Self.on(Date(), loadPremiumCard(def)))) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<PremiumEntry>) -> Void) {
        let now = Date(), card = loadPremiumCard(def), start = Calendar.current.startOfDay(for: now)
        var entries = [PremiumEntry(date: now, card: Self.on(now, card))]
        // A verse, a word or a tip for each of the next days, so it's right each morning.
        if !card.days.isEmpty {
            for i in 1..<7 {
                guard let day = Calendar.current.date(byAdding: .day, value: i, to: start), card.days[Self.key(day)] != nil else { continue }
                entries.append(PremiumEntry(date: day, card: Self.on(day, card)))
            }
        }
        let midnight = start.addingTimeInterval(86_400 + 60)
        completion(Timeline(entries: entries, policy: entries.count > 1 ? .atEnd : .after(min(midnight, now.addingTimeInterval(30 * 60)))))
    }
    static func key(_ d: Date) -> String {
        let c = Calendar(identifier: .gregorian).dateComponents([.year, .month, .day], from: d)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }
    static func on(_ d: Date, _ card: PremiumCard) -> PremiumCard { card.days[key(d)] ?? card }
}

// MARK: Look

/// The plugin's colour, lighter at night (near black becomes white, so it always shows).
func premiumTint(_ hex: UInt32) -> Color {
    let r = (hex >> 16) & 0xFF, g = (hex >> 8) & 0xFF, b = hex & 0xFF
    if r + g + b < 200 { return LifeLook.dyn(hex, 0xF2F2F0) }
    func up(_ v: UInt32) -> UInt32 { v + (255 - v) * 38 / 100 }
    return LifeLook.dyn(hex, (up(r) << 16) | (up(g) << 8) | up(b))
}
private func premiumHex(_ s: String) -> UInt32? { s.count == 7 && s.hasPrefix("#") ? UInt32(s.dropFirst(), radix: 16) : nil }
private func pf(_ size: CGFloat, _ weight: Font.Weight = .semibold) -> Font { .system(size: size, weight: weight) }

private struct PremiumRing: View {
    let v: Double; let tint: Color; let line: CGFloat
    var body: some View {
        ZStack {
            Circle().stroke(tint.opacity(0.16), lineWidth: line)
            Circle().trim(from: 0, to: min(1, max(0.001, v))).stroke(tint, style: StrokeStyle(lineWidth: line, lineCap: .round)).rotationEffect(.degrees(-90))
        }
        .widgetAccentable()
    }
}
private struct PremiumHeader: View {
    let def: PremiumDef
    var body: some View {
        HStack(spacing: 6) {
            Image(systemName: def.symbol).font(.system(size: 12, weight: .semibold)).foregroundStyle(premiumTint(def.tint)).widgetAccentable()
            Text(verbatim: def.name).font(pf(12, .semibold)).foregroundStyle(LifeLook.muted).lineLimit(1).minimumScaleFactor(0.8)
        }
    }
}
private struct PremiumValue: View {
    let card: PremiumCard; let size: CGFloat
    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 4) {
            Text(verbatim: card.value).font(.system(size: size, weight: .bold, design: .rounded)).foregroundStyle(LifeLook.text).lineLimit(1).minimumScaleFactor(0.5).widgetAccentable()
            if !card.unit.isEmpty { Text(verbatim: card.unit).font(pf(12, .medium)).foregroundStyle(LifeLook.muted).lineLimit(1).minimumScaleFactor(0.7) }
        }
    }
}
private struct PremiumRows: View {
    let rows: [PremiumRow]; let max: Int; let tint: Color; let size: CGFloat; let gap: CGFloat
    var body: some View {
        VStack(alignment: .leading, spacing: gap) {
            ForEach(Array(rows.prefix(max).enumerated()), id: \.offset) { _, r in
                HStack(spacing: 7) {
                    if let done = r.done {
                        Image(systemName: done ? "checkmark.circle.fill" : "circle").font(.system(size: size, weight: .medium)).foregroundStyle(done ? tint : LifeLook.muted)
                    } else {
                        Circle().fill(premiumHex(r.c).map { premiumTint($0) } ?? tint.opacity(0.45)).frame(width: 6, height: 6)
                    }
                    Text(verbatim: r.t).font(pf(size, .medium)).foregroundStyle(r.done == true ? LifeLook.muted : LifeLook.text).lineLimit(1)
                    Spacer(minLength: 4)
                    if !r.d.isEmpty { Text(verbatim: r.d).font(pf(size - 2, .medium)).foregroundStyle(LifeLook.muted).lineLimit(1).fixedSize() }
                }
            }
        }
    }
}
private struct PremiumBars: View {
    let bars: [PremiumBar]; let tint: Color
    var body: some View {
        HStack(alignment: .bottom, spacing: 5) {
            ForEach(Array(bars.enumerated()), id: \.offset) { _, b in
                VStack(spacing: 3) {
                    GeometryReader { g in
                        VStack { Spacer(minLength: 0); RoundedRectangle(cornerRadius: 3, style: .continuous).fill(tint.opacity(b.on ? 1 : 0.32)).frame(height: Swift.max(3, g.size.height * min(1, Swift.max(0, b.v)))) }
                    }
                    Text(verbatim: b.l).font(pf(9, .medium)).foregroundStyle(LifeLook.muted).lineLimit(1).minimumScaleFactor(0.6)
                }
            }
        }
        .widgetAccentable()
    }
}
private struct PremiumButtonLabel: View {
    let text: String; let tint: Color
    var body: some View {
        Text(verbatim: text).font(pf(13, .semibold)).foregroundStyle(tint).lineLimit(1).minimumScaleFactor(0.8)
            .padding(.horizontal, 12).padding(.vertical, 6).background(Capsule().fill(tint.opacity(0.14)))
    }
}

// MARK: The widget at each size

struct PremiumView: View {
    @Environment(\.widgetFamily) private var envFamily
    let def: PremiumDef; let card: PremiumCard
    var forced: WidgetFamily? = nil
    private var tint: Color { premiumTint(def.tint) }
    var body: some View {
        Group {
            switch forced ?? envFamily {
            case .accessoryInline: inline
            case .accessoryCircular: circle
            case .accessoryRectangular: rectangle
            case .systemMedium: medium
            case .systemLarge: large
            default: small
            }
        }
        .privacySensitive(def.hidden)
    }

    @ViewBuilder private var words: some View {
        if !card.title.isEmpty { Text(verbatim: card.title).font(pf(13, .semibold)).foregroundStyle(LifeLook.text).lineLimit(2) }
        if !card.detail.isEmpty { Text(verbatim: card.detail).font(pf(11, .medium)).foregroundStyle(LifeLook.muted).lineLimit(1) }
    }

    private var small: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .top) {
                PremiumHeader(def: def)
                Spacer(minLength: 4)
                if card.progress >= 0 { PremiumRing(v: card.progress, tint: tint, line: 4.5).frame(width: 26, height: 26) }
            }
            Spacer(minLength: 2)
            switch card.style {
            case "quote":
                if !card.value.isEmpty && card.unit != "of your plan" { PremiumValue(card: card, size: 21) }
                Text(verbatim: card.title).font(.system(size: 14, weight: .medium, design: .serif)).foregroundStyle(LifeLook.text).lineLimit(card.value.isEmpty ? 5 : 4).minimumScaleFactor(0.85)
                Text(verbatim: card.detail).font(pf(11, .medium)).foregroundStyle(LifeLook.muted).lineLimit(1)
            case "week":
                PremiumValue(card: card, size: 30)
                PremiumBars(bars: card.bars, tint: tint).frame(height: 44)
            case "launch":
                Image(systemName: def.symbol).font(.system(size: 28, weight: .semibold)).foregroundStyle(tint).widgetAccentable()
                Text(verbatim: card.title).font(pf(14, .semibold)).foregroundStyle(LifeLook.text).lineLimit(2).minimumScaleFactor(0.85)
                PremiumButtonLabel(text: card.action.isEmpty ? def.action : card.action, tint: tint)
            default:
                if card.value.isEmpty {
                    if card.title.isEmpty { PremiumRows(rows: card.rows, max: 4, tint: tint, size: 13, gap: 6) }
                    else {
                        Text(verbatim: card.title).font(pf(16, .semibold)).foregroundStyle(LifeLook.text).lineLimit(4).minimumScaleFactor(0.85)
                        if !card.detail.isEmpty { Text(verbatim: card.detail).font(pf(11, .medium)).foregroundStyle(LifeLook.muted).lineLimit(1) }
                    }
                } else {
                    PremiumValue(card: card, size: 34)
                    if card.title.isEmpty, let first = card.rows.first { Text(verbatim: first.t).font(pf(13, .semibold)).foregroundStyle(LifeLook.text).lineLimit(2) } else { words }
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }

    private var medium: some View {
        VStack(alignment: .leading, spacing: 6) {
            PremiumHeader(def: def)
            Spacer(minLength: 0)
            if card.style == "quote" {
                if !card.value.isEmpty && card.unit != "of your plan" { PremiumValue(card: card, size: 22) }
                Text(verbatim: card.title).font(.system(size: 16, weight: .medium, design: .serif)).foregroundStyle(LifeLook.text).lineLimit(card.value.isEmpty ? 4 : 3).minimumScaleFactor(0.8)
                HStack {
                    Text(verbatim: card.detail).font(pf(12, .medium)).foregroundStyle(LifeLook.muted).lineLimit(1)
                    Spacer(minLength: 6)
                    if card.unit == "of your plan" { Text(verbatim: card.value + " " + card.unit).font(pf(11, .semibold)).foregroundStyle(tint).lineLimit(1) }
                }
            } else if card.style == "launch" {
                HStack(spacing: 14) {
                    Image(systemName: def.symbol).font(.system(size: 30, weight: .semibold)).foregroundStyle(tint).widgetAccentable().frame(width: 60, height: 60).background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(tint.opacity(0.12)))
                    VStack(alignment: .leading, spacing: 6) {
                        Text(verbatim: card.title).font(pf(16, .semibold)).foregroundStyle(LifeLook.text).lineLimit(2).minimumScaleFactor(0.85)
                        if !card.detail.isEmpty { Text(verbatim: card.detail).font(pf(12, .medium)).foregroundStyle(LifeLook.muted).lineLimit(1) }
                        PremiumButtonLabel(text: card.action.isEmpty ? def.action : card.action, tint: tint)
                    }
                    Spacer(minLength: 0)
                }
            } else {
                let side = !card.rows.isEmpty || !card.bars.isEmpty
                HStack(alignment: .center, spacing: 14) {
                    if !(card.value.isEmpty && card.title.isEmpty) {
                        VStack(alignment: .leading, spacing: 3) {
                            HStack(spacing: 10) {
                                if card.progress >= 0 && !side { PremiumRing(v: card.progress, tint: tint, line: 7).frame(width: 52, height: 52) }
                                if !card.value.isEmpty { PremiumValue(card: card, size: 32) }
                            }
                            words
                        }
                        .frame(maxWidth: side ? 136 : .infinity, alignment: .leading)
                    }
                    if !card.bars.isEmpty { PremiumBars(bars: card.bars, tint: tint).frame(height: 78) }
                    else if !card.rows.isEmpty { PremiumRows(rows: card.rows, max: 4, tint: tint, size: 13, gap: 8) }
                }
            }
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }

    private var large: some View {
        VStack(alignment: .leading, spacing: 10) {
            PremiumHeader(def: def)
            if card.style == "launch" {
                Spacer(minLength: 0)
                Image(systemName: def.symbol).font(.system(size: 46, weight: .semibold)).foregroundStyle(tint).widgetAccentable()
                Text(verbatim: card.title).font(pf(22, .bold)).foregroundStyle(LifeLook.text).lineLimit(3)
                PremiumButtonLabel(text: card.action.isEmpty ? def.action : card.action, tint: tint)
                Spacer(minLength: 0)
            } else {
                HStack(alignment: .center) {
                    VStack(alignment: .leading, spacing: 4) {
                        if !card.value.isEmpty { PremiumValue(card: card, size: 42) }
                        if !card.title.isEmpty { Text(verbatim: card.title).font(pf(16, .semibold)).foregroundStyle(LifeLook.text).lineLimit(3) }
                        if !card.detail.isEmpty { Text(verbatim: card.detail).font(pf(12, .medium)).foregroundStyle(LifeLook.muted).lineLimit(2) }
                    }
                    Spacer(minLength: 8)
                    if card.progress >= 0 { PremiumRing(v: card.progress, tint: tint, line: 9).frame(width: 68, height: 68) }
                }
                if !card.bars.isEmpty { PremiumBars(bars: card.bars, tint: tint).frame(height: 84) }
                if !card.rows.isEmpty {
                    Rectangle().fill(LifeLook.muted.opacity(0.18)).frame(height: 1)
                    PremiumRows(rows: card.rows, max: card.bars.isEmpty ? 7 : 4, tint: tint, size: 14, gap: 10)
                }
                Spacer(minLength: 0)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }

    private var inline: some View {
        Label { Text(verbatim: card.value.isEmpty ? card.title : [card.value, card.unit].filter { !$0.isEmpty }.joined(separator: " ")) } icon: { Image(systemName: def.symbol) }
    }
    private var circle: some View {
        ZStack {
            AccessoryWidgetBackground()
            if card.progress >= 0 { PremiumRing(v: card.progress, tint: .primary, line: 5).padding(3) }
            VStack(spacing: 0) {
                Image(systemName: def.symbol).font(.system(size: card.value.isEmpty ? 22 : 11, weight: .semibold))
                if !card.value.isEmpty { Text(verbatim: card.value).font(.system(size: 15, weight: .bold, design: .rounded)).lineLimit(1).minimumScaleFactor(0.5).padding(.horizontal, 7) }
            }
        }
    }
    private var rectangle: some View {
        VStack(alignment: .leading, spacing: 1) {
            Label { Text(verbatim: def.name) } icon: { Image(systemName: def.symbol) }.font(.system(size: 12, weight: .semibold)).lineLimit(1).widgetAccentable()
            if !card.value.isEmpty { Text(verbatim: [card.value, card.unit].filter { !$0.isEmpty }.joined(separator: " ")).font(.system(size: 15, weight: .bold, design: .rounded)).lineLimit(1) }
            Text(verbatim: card.title.isEmpty ? (card.rows.first?.t ?? "") : card.title).font(.system(size: 12)).foregroundStyle(.secondary).lineLimit(card.value.isEmpty ? 2 : 1)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// A plugin's own Swift widget (Accountability, Chores, Sleep, Water) at the sizes it was drawn for, and the premium
/// design at the ones it wasn't (Large and the Lock Screen).
struct PremiumFill<Base: View>: View {
    @Environment(\.widgetFamily) private var family
    let key: String; let drawn: [WidgetFamily]; let base: Base
    init(_ key: String, drawn: [WidgetFamily], @ViewBuilder base: () -> Base) { self.key = key; self.drawn = drawn; self.base = base() }
    var body: some View {
        if !drawn.contains(family), let def = premiumDefs.first(where: { $0.key == key }) { PremiumView(def: def, card: loadPremiumCard(def)) } else { base }
    }
}

func premiumOpen(_ key: String) -> URL? { URL(string: "arisetodo://open?s=p-" + key) }

func premiumConfig(_ i: Int) -> some WidgetConfiguration {
    let def = premiumDefs[i]
    return StaticConfiguration(kind: "Arise.duo.p." + def.key, provider: PremiumProvider(def: def)) { e in
        PremiumView(def: def, card: e.card).containerBackground(for: .widget) { LifeLook.background }.widgetURL(premiumOpen(def.key))
    }
    .configurationDisplayName(def.name).description(def.blurb).supportedFamilies(def.families)
}

/// Every look at its real size, light and dark (preview/RenderPreviews.swift "duopremium").
struct DuoPremiumSheet: View {
    static func sample(_ style: String) -> PremiumCard {
        var c = PremiumCard(); c.style = style
        switch style {
        case "number": c.value = "$482"; c.unit = "left this month"; c.progress = 0.62; c.title = "Rent $1,200, due Friday"; c.rows = [PremiumRow("Rent", "$1,200"), PremiumRow("Phone", "$65"), PremiumRow("Internet", "$70"), PremiumRow("Water", "$38")]
        case "list": c.value = "3"; c.unit = "unread"; c.title = "Ms. Alvarez"; c.detail = "Field trip forms are due Thursday"; c.rows = [PremiumRow("Ms. Alvarez: Field trip forms", "Today"), PremiumRow("Coach Dan: Practice moved", "Today"), PremiumRow("Library: Book ready", "Mon"), PremiumRow("Sam: Dinner Friday?", "Sun")]
        case "quote": c.title = "The LORD is my shepherd; I shall not want."; c.detail = "Psalm 23:1"
        case "week": c.value = "84"; c.unit = "Good"; c.title = "7h 42m asleep"; c.detail = "Bed at 10:30 PM tonight"; c.bars = zip(["T", "F", "S", "S", "M", "T", "W"], [0.7, 0.62, 0.85, 0.9, 0.66, 0.74, 0.77]).enumerated().map { PremiumBar($1.0, $1.1, $0 == 6) }
        default: c.title = "Scan any page into a clean PDF"; c.action = "Scan now"
        }
        return c
    }
    func tile<V: View>(_ w: CGFloat, _ h: CGFloat, _ v: V) -> some View {
        v.padding(16).frame(width: w, height: h).background(LifeLook.background).clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
    }
    func def(_ key: String) -> PremiumDef { premiumDefs.first { $0.key == key } ?? premiumDefs[0] }
    func set() -> some View {
        let looks: [(String, String)] = [("moneyhub", "number"), ("mail", "list"), ("bible", "quote"), ("fit-sleep", "week"), ("scan", "launch")]
        return VStack(alignment: .leading, spacing: 16) {
            ForEach(Array(looks.enumerated()), id: \.offset) { _, l in
                HStack(alignment: .top, spacing: 16) {
                    tile(170, 170, PremiumView(def: def(l.0), card: Self.sample(l.1), forced: .systemSmall))
                    tile(364, 170, PremiumView(def: def(l.0), card: Self.sample(l.1), forced: .systemMedium))
                }
            }
            HStack(alignment: .top, spacing: 16) {
                tile(364, 382, PremiumView(def: def("mail"), card: Self.sample("list"), forced: .systemLarge))
                tile(170, 170, PremiumView(def: def("goals-habits"), card: .start(def("goals-habits")), forced: .systemSmall))
            }
        }
    }
    var body: some View {
        HStack(alignment: .top, spacing: 30) {
            set().environment(\.colorScheme, .light)
            set().environment(\.colorScheme, .dark)
        }
        .padding(24).background(Color(red: 0.55, green: 0.58, blue: 0.64))
    }
}

/// Every premium plugin, in shared/premiumWidgets.json's order (written by add_widget.rb).
let premiumDefs: [PremiumDef] = [
__PREMIUM_DEFS__
]
__PREMIUM_WIDGETS__
