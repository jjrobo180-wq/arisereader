// MARK: - Todo Super App: the full-screen quick launch widgets (Dec 20, 2026)
// The owner's ten designs ("Arise quick launch widget prototypes", page "Full screen (4×6)"), each its own widget in
// the gallery, in the extra-large portrait size iOS 27 brought to iPhone (a whole Home Screen page). Added to
// AriseWidgets.swift by .github/scripts/add_widget.rb with the task designs.
//   1 Launcher grid · 2 Today + shortcuts · 3 Command center · 4 Lilac list · 5 Bento
//   6 Agenda + launcher · 7 Greeting + dock · 8 Minimal type · 9 Hub switcher · 10 Focus
// Every button opens its place in the app (arisetodo://focus/go?hub=…&to=…, client/src/lib/duoFocus.ts, then the
// hub's "?go=" handler). Long-press, then Edit Widget: every design picks its hub (Life, Family or Work), and the
// launchers (1, 3, 4, 6 and 9) also pick their own buttons, in order.
// What they show: the hub's task board (loadDuoBoard), the day's events (the Life slot's family calendar), and
// Mail and Messenger's unread counts and latest emails (slot "duo.launch", client/src/lib/duoLaunch.ts).

// MARK: Where each button goes

enum LaunchHub: String, AppEnum {
    case life, family, work
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Hub"
    static var caseDisplayRepresentations: [LaunchHub: DisplayRepresentation] = [.life: "LifeHub", .family: "FamilyHub", .work: "WorkHub"]
    var name: String { self == .work ? "WorkHub" : self == .family ? "FamilyHub" : "LifeHub" }
}

/// A place in the app a widget button opens.
func launchGo(_ hub: LaunchHub, _ to: String, app: String = "", view: String = "", task: String = "") -> URL {
    var c = URLComponents(); c.scheme = "arisetodo"; c.host = "focus"; c.path = "/go"
    var q = [URLQueryItem(name: "hub", value: hub.rawValue), URLQueryItem(name: "to", value: to)]
    if !app.isEmpty { q.append(URLQueryItem(name: "app", value: app)) }
    if !view.isEmpty { q.append(URLQueryItem(name: "view", value: view)) }
    if !task.isEmpty { q.append(URLQueryItem(name: "task", value: task)) }
    c.queryItems = q
    return c.url ?? duoOpenLink
}

enum LaunchItem: String, AppEnum, CaseIterable {
    case tasks, mail, messages, calendar, notes, notetaker, classroom, boards, templates, store, plugins, ai, search, home, you, settings, add
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Button"
    static var caseDisplayRepresentations: [LaunchItem: DisplayRepresentation] = [
        .tasks: "Tasks", .mail: "Mail", .messages: "Messages", .calendar: "Calendar", .notes: "Notes", .notetaker: "Notetaker",
        .classroom: "Classroom", .boards: "Boards", .templates: "Templates", .store: "Store", .plugins: "Plugins", .ai: "AI",
        .search: "Search", .home: "Home", .you: "You", .settings: "Settings", .add: "New task",
    ]
    var title: String {
        switch self {
        case .tasks: return "Tasks"; case .mail: return "Mail"; case .messages: return "Messages"; case .calendar: return "Calendar"
        case .notes: return "Notes"; case .notetaker: return "Notetaker"; case .classroom: return "Classroom"; case .boards: return "Boards"
        case .templates: return "Templates"; case .store: return "Store"; case .plugins: return "Plugins"; case .ai: return "AI"
        case .search: return "Search"; case .home: return "Home"; case .you: return "You"; case .settings: return "Settings"; case .add: return "New task"
        }
    }
    var symbol: String {
        switch self {
        case .tasks: return "checkmark.square"; case .mail: return "envelope"; case .messages: return "bubble.left"; case .calendar: return "calendar"
        case .notes: return "doc.text"; case .notetaker: return "mic"; case .classroom: return "graduationcap"; case .boards: return "rectangle.split.3x1"
        case .templates: return "square.stack.3d.up"; case .store: return "bag"; case .plugins: return "square.grid.2x2"; case .ai: return "sparkles"
        case .search: return "magnifyingglass"; case .home: return "house"; case .you: return "person"; case .settings: return "slider.horizontal.3"; case .add: return "plus"
        }
    }
    /// The tile colour (the prototypes' colours).
    var color: String {
        switch self {
        case .tasks: return "#6D5DF6"; case .mail: return "#2563EB"; case .messages: return "#0EA5E9"; case .calendar: return "#E5484D"
        case .notes: return "#D97706"; case .notetaker: return "#0F766E"; case .classroom: return "#4F46E5"; case .boards: return "#DB2777"
        case .templates: return "#7C3AED"; case .store: return "#EA580C"; case .plugins: return "#475569"; case .ai: return "#8B5CF6"
        case .search: return "#334155"; case .home: return "#0F7A55"; case .you: return "#1F2937"; case .settings: return "#64748B"; case .add: return "#6D5DF6"
        }
    }
    func url(_ hub: LaunchHub) -> URL {
        switch self {
        case .tasks: return launchGo(hub, "tasks"); case .add: return launchGo(hub, "add")
        case .mail: return launchGo(hub, "pro", app: "mail"); case .messages: return launchGo(hub, "teamchat")
        case .calendar: return launchGo(hub, "calendar"); case .notes: return launchGo(hub, "notes")
        case .notetaker: return launchGo(hub, "pro", app: "notetaker"); case .classroom: return launchGo(hub, "pro", app: "classroom")
        case .boards: return launchGo(hub, "pro", app: "kanban"); case .templates: return launchGo(hub, "templates")
        case .store: return launchGo(hub, "market"); case .plugins: return launchGo(hub, "store")
        case .ai: return askAiLink(); case .search: return launchGo(hub, "search"); case .home: return launchGo(hub, "home")
        case .you: return launchGo(hub, "you"); case .settings: return launchGo(hub, "settings")
        }
    }
    /// The launcher's sixteen, in the prototype's order.
    static let launcher: [LaunchItem] = [.tasks, .mail, .messages, .calendar, .notes, .notetaker, .classroom, .boards, .templates, .store, .plugins, .ai, .search, .home, .you, .settings]
    /// Hub switcher's prototype puts Home first in the last row.
    static let hubsLauncher: [LaunchItem] = [.tasks, .mail, .messages, .calendar, .notes, .notetaker, .classroom, .boards, .templates, .store, .plugins, .ai, .home, .search, .you, .settings]
}

// MARK: What they show

struct LaunchMail: Codable, Hashable {
    var from: String = ""; var subject: String = ""; var time: String = ""
    init() {}
    init(from: String, subject: String, time: String) { self.from = from; self.subject = subject; self.time = time }
    enum CodingKeys: String, CodingKey { case from, subject, time }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        from = (try? c.decodeIfPresent(String.self, forKey: .from)) ?? ""
        subject = (try? c.decodeIfPresent(String.self, forKey: .subject)) ?? ""
        time = (try? c.decodeIfPresent(String.self, forKey: .time)) ?? ""
    }
}

struct LaunchData: Codable {
    var hasMail = false; var mailUnread = 0; var mail: [LaunchMail] = []; var chatUnread = 0
    init() {}
    enum CodingKeys: String, CodingKey { case hasMail, mailUnread, mail, chatUnread }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        hasMail = (try? c.decodeIfPresent(Bool.self, forKey: .hasMail)) ?? false
        mailUnread = (try? c.decodeIfPresent(Int.self, forKey: .mailUnread)) ?? 0
        mail = (try? c.decodeIfPresent([LaunchMail].self, forKey: .mail)) ?? []
        chatUnread = (try? c.decodeIfPresent(Int.self, forKey: .chatUnread)) ?? 0
    }
}

func loadLaunchData(_ hub: LaunchHub) -> LaunchData {
    guard let data = UserDefaults(suiteName: group())?.data(forKey: "slots"),
          let all = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return LaunchData() }
    let ids = hub == .work ? ["duo.launch.work"] : hub == .family ? ["duo.launch.family", "duo.launch"] : ["duo.launch", "duo.launch.family"]
    for id in ids {
        if let slot = all[id] as? [String: Any], let raw = slot["launch"], let d = try? JSONSerialization.data(withJSONObject: raw),
           let l = try? JSONDecoder().decode(LaunchData.self, from: d) { return l }
    }
    return LaunchData()
}

/// One row of the day: a time, a title and its colour.
struct LaunchEvent: Hashable { var time: String; var title: String; var color: String }

struct LaunchEntry: TimelineEntry {
    let date: Date
    let hub: LaunchHub
    let board: DuoBoard
    let launch: LaunchData
    /// The rest of today: the family calendar's events (LifeHub and FamilyHub), else today's timed tasks.
    let day: [LaunchEvent]
    let items: [LaunchItem]

    var leftToday: Int { max(0, board.today - board.todayDone) }
    var next: LaunchEvent? { day.first }
    func go(_ to: String, app: String = "", view: String = "") -> URL { launchGo(hub, to, app: app, view: view) }
    func taskURL(_ t: DuoTaskItem) -> URL { launchGo(hub, "tasks", task: t.id) }
    /// Today's tasks first (open, then done), then what's late and coming up.
    var dayTasks: [DuoTaskItem] {
        let today = board.tasks.filter { $0.today }
        let rest = board.tasks.filter { !$0.today && !$0.done }
        return today.filter { !$0.done } + today.filter { $0.done } + rest
    }
    var greeting: String {
        let h = Calendar.current.component(.hour, from: date)
        return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"
    }
    var dateLine: String { board.date.isEmpty ? date.formatted(.dateTime.weekday(.wide).month(.wide).day()) : board.date }
    var weekday: String { board.weekday.isEmpty ? date.formatted(.dateTime.weekday(.wide)) : board.weekday }
    var monthDay: String { date.formatted(.dateTime.month(.wide).day()) }

    static func make(_ hub: LaunchHub, items: [LaunchItem]?, date: Date = Date(), sample: Bool = false) -> LaunchEntry {
        if sample { return .sample(hub, items: items) }
        let board = loadDuoBoard(hub == .work ? .work : .life)
        var day: [LaunchEvent] = []
        if hub != .work, let home = loadLifeWidgetData()?.home {
            day = home.events.filter { !$0.past }.prefix(6).map { LaunchEvent(time: $0.time, title: $0.title, color: $0.color.isEmpty ? "#6D5DF6" : $0.color) }
        }
        if day.isEmpty {
            day = board.tasks.filter { $0.today && !$0.done }.prefix(6).map { LaunchEvent(time: $0.label, title: $0.title, color: "#6D5DF6") }
        }
        let list = (items?.isEmpty == false ? items! : LaunchItem.launcher)
        return LaunchEntry(date: date, hub: hub, board: board, launch: loadLaunchData(hub), day: day, items: list)
    }

    /// What the gallery shows before the app has sent anything (the prototypes' sample day).
    static func sample(_ hub: LaunchHub = .life, items: [LaunchItem]? = nil) -> LaunchEntry {
        var b = DuoBoard()
        b.date = "Sunday, December 20"; b.weekday = "Sunday"; b.month = "December"
        b.today = 8; b.todayDone = 3; b.open = 12
        func t(_ id: String, _ title: String, _ label: String, done: Bool = false, today: Bool = true) -> DuoTaskItem {
            var x = DuoTaskItem(); x.id = id; x.title = title; x.label = label; x.done = done; x.today = today; x.hub = hub == .work ? "work" : "life"; return x
        }
        b.tasks = [t("1", "Grade quiz 4", "10:00 AM"), t("2", "Plan next week", "Today"), t("3", "Copy worksheets", "Today"),
                   t("4", "Order class supplies", "Tomorrow", today: false), t("5", "Call the dentist", "Tomorrow", today: false), t("6", "Book flights", "Friday", today: false),
                   t("7", "Grade quiz 3", "Done", done: true)]
        var l = LaunchData()
        l.hasMail = true; l.mailUnread = 12; l.chatUnread = 2
        l.mail = [LaunchMail(from: "PayPal", subject: "Your receipt from Target", time: "9:12 AM"), LaunchMail(from: "Ms. Lopez", subject: "Field trip forms", time: "8:40 AM"),
                  LaunchMail(from: "Amazon", subject: "Your package is out for delivery", time: "7:05 AM"), LaunchMail(from: "SoFi", subject: "Your statement is ready", time: "6:30 AM")]
        let day = [LaunchEvent(time: "9:00", title: "Homeroom", color: "#6D5DF6"), LaunchEvent(time: "11:30", title: "Lunch duty", color: "#0EA5E9"),
                   LaunchEvent(time: "1:15", title: "Parent call", color: "#0F766E"), LaunchEvent(time: "3:30", title: "Staff meeting", color: "#E5484D"),
                   LaunchEvent(time: "6:00", title: "Gym", color: "#D97706")]
        return LaunchEntry(date: Date(), hub: hub, board: b, launch: l, day: day, items: items?.isEmpty == false ? items! : LaunchItem.launcher)
    }
}

// MARK: Edit Widget

/// The fixed designs: only which hub.
struct LaunchHubIntent: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "Arise"
    static var description = IntentDescription("Choose which hub this widget shows and opens.")
    @Parameter(title: "Hub", default: .life) var hub: LaunchHub
    init() {}
}

/// The launchers: the hub and the buttons, in order (none picked: the sixteen of the prototype).
struct LaunchButtonsIntent: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "Arise launcher"
    static var description = IntentDescription("Choose the hub, and the buttons in the order you want them.")
    @Parameter(title: "Hub", default: .life) var hub: LaunchHub
    @Parameter(title: "Buttons") var buttons: [LaunchItem]?
    init() {}
}

struct LaunchHubProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> LaunchEntry { .sample() }
    func snapshot(for c: LaunchHubIntent, in context: Context) async -> LaunchEntry { LaunchEntry.make(c.hub, items: nil, sample: context.isPreview) }
    func timeline(for c: LaunchHubIntent, in context: Context) async -> Timeline<LaunchEntry> {
        Timeline(entries: [LaunchEntry.make(c.hub, items: nil)], policy: .after(Date().addingTimeInterval(15 * 60)))
    }
}

struct LaunchButtonsProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> LaunchEntry { .sample() }
    func snapshot(for c: LaunchButtonsIntent, in context: Context) async -> LaunchEntry { LaunchEntry.make(c.hub, items: c.buttons, sample: context.isPreview) }
    func timeline(for c: LaunchButtonsIntent, in context: Context) async -> Timeline<LaunchEntry> {
        Timeline(entries: [LaunchEntry.make(c.hub, items: c.buttons)], policy: .after(Date().addingTimeInterval(15 * 60)))
    }
}

// MARK: Pieces

func lnFont(_ size: CGFloat, _ weight: Font.Weight = .semibold) -> Font { .system(size: size, weight: weight) }
let lnInk = "#16141F", lnSub = "#6B6780", lnSoft = "#F3F2F8", lnLine = "#EEEDF2", lnViolet = "#6D5DF6"

/// A coloured rounded tile with an icon and its name under it.
struct LaunchTile: View {
    let item: LaunchItem
    let hub: LaunchHub
    var size: CGFloat = 54
    var label = lnInk
    var body: some View {
        Link(destination: item.url(hub)) {
            VStack(spacing: 6) {
                Image(systemName: item.symbol).font(.system(size: size * 0.42, weight: .semibold)).foregroundStyle(.white)
                    .frame(width: size, height: size)
                    .background(RoundedRectangle(cornerRadius: size * 0.28, style: .continuous).fill(dc(item.color)))
                Text(verbatim: item.title).font(lnFont(11.5)).foregroundStyle(dc(label)).lineLimit(1).minimumScaleFactor(0.8)
            }
            .frame(maxWidth: .infinity)
        }
    }
}

/// Rows of four tiles.
struct LaunchGrid: View {
    let items: [LaunchItem]
    let hub: LaunchHub
    var size: CGFloat = 54
    var gap: CGFloat = 16
    var body: some View {
        let rows = stride(from: 0, to: items.count, by: 4).map { Array(items[$0..<min($0 + 4, items.count)]) }
        VStack(spacing: gap) {
            ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
                HStack(spacing: 0) {
                    ForEach(row, id: \.self) { LaunchTile(item: $0, hub: hub, size: size) }
                    ForEach(0..<(4 - row.count), id: \.self) { _ in Color.clear.frame(maxWidth: .infinity, maxHeight: 1) }
                }
            }
        }
    }
}

/// "Add a task…" with a mic: both open a new task (a widget can't be typed into).
struct LaunchAddBar: View {
    let hub: LaunchHub
    var label = "Add a task…"
    var symbol = "plus"
    var bg = lnSoft, fg = lnSub, accent = lnViolet
    var url: URL? = nil
    var body: some View {
        Link(destination: url ?? launchGo(hub, "add")) {
            HStack(spacing: 10) {
                Image(systemName: symbol).font(.system(size: 17, weight: .bold)).foregroundStyle(dc(accent))
                Text(verbatim: label).font(lnFont(15, .medium)).foregroundStyle(dc(fg)).lineLimit(1)
                Spacer(minLength: 0)
                Image(systemName: "mic.fill").font(.system(size: 15, weight: .semibold)).foregroundStyle(.white)
                    .frame(width: 36, height: 36).background(RoundedRectangle(cornerRadius: 11, style: .continuous).fill(dc(accent)))
            }
            .padding(.leading, 14).padding(.trailing, 7).frame(height: 50)
            .background(RoundedRectangle(cornerRadius: 15, style: .continuous).fill(dc(bg)))
        }
    }
}

/// A task row: a circle that checks it off right on the widget, then the task (opens it).
struct LaunchTaskRow: View {
    let task: DuoTaskItem
    let url: URL
    var body: some View {
        HStack(spacing: 12) {
            Button(intent: CheckOffIntent(slot: duoTapSlot(task), item: task.id)) {
                ZStack {
                    if task.done {
                        Circle().fill(dc(lnViolet))
                        Image(systemName: "checkmark").font(.system(size: 11, weight: .heavy)).foregroundStyle(.white)
                    } else {
                        Circle().strokeBorder(dc("#C9C6D6"), lineWidth: 2)
                    }
                }
                .frame(width: 22, height: 22)
            }
            .buttonStyle(.plain).disabled(task.done)
            Link(destination: url) {
                VStack(alignment: .leading, spacing: 1) {
                    Text(verbatim: task.title).font(lnFont(15)).foregroundStyle(dc(lnInk)).strikethrough(task.done).opacity(task.done ? 0.55 : 1).lineLimit(1)
                    Text(verbatim: task.label).font(lnFont(12, .regular)).foregroundStyle(dc(task.late ? "#D14343" : lnSub)).lineLimit(1)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .padding(.vertical, 8)
        .overlay(alignment: .bottom) { Rectangle().fill(dc(lnLine)).frame(height: 1) }
    }
}

/// When there's nothing to list: a short line that opens the place it's about.
struct LaunchEmpty: View {
    let text: String
    let url: URL
    var color = lnSub
    var body: some View {
        Link(destination: url) { Text(verbatim: text).font(lnFont(14, .medium)).foregroundStyle(dc(color)).frame(maxWidth: .infinity, alignment: .leading).padding(.vertical, 10) }
    }
}

/// A round shortcut with its name.
struct LaunchRound: View {
    let symbol: String; let label: String; let bg: String; let fg: String; let url: URL
    var body: some View {
        Link(destination: url) {
            VStack(spacing: 6) {
                Image(systemName: symbol).font(.system(size: 22, weight: .semibold)).foregroundStyle(dc(fg))
                    .frame(width: 58, height: 58).background(Circle().fill(dc(bg)))
                Text(verbatim: label).font(lnFont(12)).foregroundStyle(dc("#2A2838")).lineLimit(1)
            }
            .frame(maxWidth: .infinity)
        }
    }
}

// MARK: 1 · Launcher grid

struct Launch1View: View {
    let e: LaunchEntry
    var body: some View {
        VStack(spacing: 16) {
            HStack {
                Text(verbatim: "Arise").font(lnFont(20, .heavy)).foregroundStyle(dc(lnInk))
                Spacer()
                Text(verbatim: e.date.formatted(.dateTime.weekday(.abbreviated).month(.abbreviated).day())).font(lnFont(12.5)).foregroundStyle(dc(lnSub))
            }
            LaunchAddBar(hub: e.hub)
            LaunchGrid(items: Array(e.items.prefix(16)), hub: e.hub, gap: 16)
            Spacer(minLength: 0)
            Link(destination: e.next == nil ? e.go("tasks", view: "today") : e.go("calendar")) {
                HStack(spacing: 10) {
                    Circle().fill(dc("#E5484D")).frame(width: 8, height: 8)
                    Text(verbatim: e.next.map { "Next: \($0.title), \($0.time)" } ?? "Nothing else on today").font(lnFont(13.5)).foregroundStyle(dc("#2A2838")).lineLimit(1)
                    Spacer(minLength: 4)
                    Text(verbatim: "\(e.leftToday) task\(e.leftToday == 1 ? "" : "s")").font(lnFont(12.5)).foregroundStyle(dc(lnViolet))
                }
                .padding(.horizontal, 14).frame(height: 44)
                .background(RoundedRectangle(cornerRadius: 15, style: .continuous).fill(dc("#F7F6FA")))
            }
        }
        .padding(.horizontal, 16).padding(.vertical, 20)
    }
}

// MARK: 2 · Today + shortcuts

struct Launch2View: View {
    let e: LaunchEntry
    var body: some View {
        let total = max(e.board.today, 1)
        let frac = min(1, Double(e.board.todayDone) / Double(total))
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .firstTextBaseline) {
                Text(verbatim: "Today").font(lnFont(26, .heavy)).foregroundStyle(dc(lnInk))
                Spacer()
                Text(verbatim: "\(e.board.todayDone) of \(e.board.today) done").font(lnFont(13)).foregroundStyle(dc(lnViolet))
            }
            GeometryReader { g in
                ZStack(alignment: .leading) {
                    Capsule().fill(dc(lnLine))
                    Capsule().fill(dc(lnViolet)).frame(width: max(6, g.size.width * frac))
                }
            }
            .frame(height: 6).padding(.top, 8)
            VStack(spacing: 0) {
                if e.dayTasks.isEmpty { LaunchEmpty(text: "Nothing due today. Tap to add a task.", url: e.go("add")) }
                ForEach(Array(e.dayTasks.prefix(6)), id: \.self) { LaunchTaskRow(task: $0, url: e.taskURL($0)) }
            }
            .padding(.top, 8)
            Spacer(minLength: 8)
            HStack(spacing: 0) {
                LaunchRound(symbol: "plus", label: "Task", bg: lnViolet, fg: "#FFFFFF", url: e.go("add"))
                LaunchRound(symbol: "envelope", label: "Mail", bg: "#EEF3FF", fg: "#2563EB", url: LaunchItem.mail.url(e.hub))
                LaunchRound(symbol: "bubble.left", label: "Messages", bg: "#E9F7FE", fg: "#0284C7", url: LaunchItem.messages.url(e.hub))
                LaunchRound(symbol: "sparkles", label: "Ask AI", bg: "#F3EEFF", fg: "#7C3AED", url: askAiLink())
            }
        }
        .padding(.horizontal, 18).padding(.top, 20).padding(.bottom, 18)
    }
}

// MARK: 3 · Command center

struct Launch3View: View {
    let e: LaunchEntry
    func subtitle(_ i: LaunchItem) -> String {
        switch i {
        case .mail: return !e.launch.hasMail ? "Set up Mail" : e.launch.mailUnread > 0 ? "\(e.launch.mailUnread) new" : "All read"
        case .messages: return e.launch.chatUnread > 0 ? "\(e.launch.chatUnread) unread" : "All caught up"
        case .tasks: return "\(e.leftToday) today"
        case .calendar: return e.next.map { "Next \($0.time)" } ?? "Nothing else today"
        case .notes: return "Quick note"; case .notetaker: return "Record"; case .classroom: return "Assignments"
        case .plugins: return "All apps"; case .store: return "Marketplace"; case .templates: return "Get started"
        case .boards: return "Kanban"; case .ai: return "Ask anything"; case .search: return "Find anything"
        case .home: return e.hub.name; case .you: return "Profile"; case .settings: return "Your hub"; case .add: return "Add one"
        }
    }
    func colorOf(_ i: LaunchItem) -> String {
        switch i {
        case .mail: return "#60A5FA"; case .messages: return "#38BDF8"; case .tasks: return "#A78BFA"; case .calendar: return "#F87171"
        case .notes: return "#FBBF24"; case .notetaker: return "#2DD4BF"; case .classroom: return "#818CF8"; case .plugins: return "#94A3B8"
        default: return "#C4B5FD"
        }
    }
    var body: some View {
        let picked = e.items == LaunchItem.launcher ? [LaunchItem.mail, .messages, .tasks, .calendar, .notes, .notetaker, .classroom, .plugins] : Array(e.items.prefix(8))
        let rows = stride(from: 0, to: picked.count, by: 2).map { Array(picked[$0..<min($0 + 2, picked.count)]) }
        VStack(spacing: 8) {
            LaunchAddBar(hub: e.hub, label: "Ask Arise anything", symbol: "sparkles", bg: "#24232B", fg: "#C9C6D6", accent: lnViolet, url: askAiLink())
                .padding(.bottom, 2)
            ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
                HStack(spacing: 8) {
                    ForEach(row, id: \.self) { i in
                        Link(destination: i.url(e.hub)) {
                            HStack(spacing: 10) {
                                Image(systemName: i.symbol).font(.system(size: 17, weight: .semibold)).foregroundStyle(dc(colorOf(i)))
                                    .frame(width: 38, height: 38).background(RoundedRectangle(cornerRadius: 11, style: .continuous).fill(dc("#2F2E38")))
                                VStack(alignment: .leading, spacing: 1) {
                                    Text(verbatim: i.title).font(lnFont(14, .bold)).foregroundStyle(dc("#F4F3F7")).lineLimit(1)
                                    Text(verbatim: subtitle(i)).font(lnFont(11.5, .regular)).foregroundStyle(dc("#A9A6B5")).lineLimit(1)
                                }
                                Spacer(minLength: 0)
                            }
                            .padding(.horizontal, 10).frame(maxWidth: .infinity, maxHeight: .infinity)
                            .background(RoundedRectangle(cornerRadius: 15, style: .continuous).fill(dc("#24232B")))
                        }
                    }
                    if row.count == 1 { Color.clear.frame(maxWidth: .infinity) }
                }
                .frame(maxHeight: .infinity)
            }
            Link(destination: e.go("add")) {
                HStack(spacing: 8) {
                    Image(systemName: "plus").font(.system(size: 16, weight: .heavy))
                    Text(verbatim: "New task").font(lnFont(15, .bold))
                }
                .foregroundStyle(dc("#16151B")).frame(maxWidth: .infinity).frame(height: 48)
                .background(RoundedRectangle(cornerRadius: 15, style: .continuous).fill(Color.white))
            }
            .padding(.top, 2)
        }
        .padding(16)
    }
}

// MARK: 4 · Lilac list

struct Launch4View: View {
    let e: LaunchEntry
    func count(_ i: LaunchItem) -> String {
        switch i {
        case .mail: return e.launch.mailUnread > 0 ? "\(e.launch.mailUnread)" : ""
        case .tasks: return e.leftToday > 0 ? "\(e.leftToday)" : ""
        case .messages: return e.launch.chatUnread > 0 ? "\(e.launch.chatUnread)" : ""
        case .calendar: return e.next?.time ?? ""
        default: return ""
        }
    }
    func name(_ i: LaunchItem) -> String { i == .mail ? "Inbox" : i == .tasks ? "Today's tasks" : i == .plugins ? "All plugins" : i.title }
    var body: some View {
        let picked = e.items == LaunchItem.launcher ? [LaunchItem.mail, .tasks, .messages, .calendar, .notes, .notetaker, .classroom, .boards, .plugins] : Array(e.items.prefix(9))
        VStack(spacing: 10) {
            HStack {
                Text(verbatim: "Arise").font(lnFont(18, .heavy)).foregroundStyle(dc("#2B2160"))
                Spacer()
                Link(destination: LaunchItem.search.url(e.hub)) {
                    HStack(spacing: 4) { Image(systemName: "magnifyingglass").font(.system(size: 12, weight: .bold)); Text(verbatim: "Search").font(lnFont(13, .bold)) }
                        .foregroundStyle(dc("#5B4BE0"))
                }
            }
            .padding(.horizontal, 4).padding(.top, 2)
            VStack(spacing: 0) {
                ForEach(picked, id: \.self) { i in
                    Link(destination: i.url(e.hub)) {
                        HStack(spacing: 12) {
                            Image(systemName: i.symbol).font(.system(size: 14, weight: .semibold)).foregroundStyle(.white)
                                .frame(width: 30, height: 30).background(RoundedRectangle(cornerRadius: 9, style: .continuous).fill(dc(i.color)))
                            Text(verbatim: name(i)).font(lnFont(15)).foregroundStyle(dc(lnInk)).lineLimit(1)
                            Spacer(minLength: 4)
                            Text(verbatim: count(i)).font(lnFont(13)).foregroundStyle(dc(lnSub))
                            Image(systemName: "chevron.right").font(.system(size: 12, weight: .semibold)).foregroundStyle(dc("#A9A5BA"))
                        }
                        .padding(.horizontal, 12).frame(maxHeight: .infinity)
                        .overlay(alignment: .bottom) { Rectangle().fill(dc("#F0EEF7")).frame(height: 1) }
                    }
                }
            }
            .frame(maxHeight: .infinity)
            .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Color.white))
            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
            HStack(spacing: 8) {
                lilacButton("plus", "Task", e.go("add"), filled: true, tint: "#FFFFFF")
                lilacButton("sparkles", "AI", askAiLink(), filled: false, tint: "#7C3AED")
                lilacButton("mic", "Record", LaunchItem.notetaker.url(e.hub), filled: false, tint: "#0F766E")
            }
        }
        .padding(14)
    }
    func lilacButton(_ symbol: String, _ label: String, _ url: URL, filled: Bool, tint: String) -> some View {
        Link(destination: url) {
            HStack(spacing: 6) {
                Image(systemName: symbol).font(.system(size: 14, weight: .bold)).foregroundStyle(dc(tint))
                Text(verbatim: label).font(lnFont(13.5, .bold)).foregroundStyle(filled ? Color.white : dc("#2B2160"))
            }
            .frame(maxWidth: .infinity).frame(height: 46)
            .background(RoundedRectangle(cornerRadius: 13, style: .continuous).fill(filled ? dc("#5B4BE0") : Color.white))
        }
    }
}

// MARK: 5 · Bento

struct Launch5View: View {
    let e: LaunchEntry
    func small(_ i: LaunchItem, _ label: String, tint: String? = nil, bg: String = "#FFFFFF", fg: String = lnInk) -> some View {
        Link(destination: i.url(e.hub)) {
            VStack(spacing: 4) {
                Image(systemName: i.symbol).font(.system(size: 19, weight: .semibold)).foregroundStyle(dc(tint ?? i.color))
                Text(verbatim: label).font(lnFont(12, .bold)).foregroundStyle(dc(fg)).lineLimit(1).minimumScaleFactor(0.8)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(dc(bg)))
        }
    }
    var body: some View {
        // The prototype's grid: three columns, six rows (Tasks two rows tall, the next event, Record two rows tall,
        // then Add, AI and Plugins).
        GeometryReader { g in
            let gap: CGFloat = 8
            let col = (g.size.width - gap * 2) / 3
            let row = (g.size.height - gap * 5) / 6
            VStack(spacing: gap) {
                HStack(spacing: gap) {
                    Link(destination: e.go("tasks", view: "today")) {
                        VStack(alignment: .leading) {
                            HStack(spacing: 6) { Image(systemName: "checkmark.square").font(.system(size: 14, weight: .bold)); Text(verbatim: "Tasks").font(lnFont(13, .bold)) }
                            Spacer(minLength: 0)
                            Text(verbatim: "\(e.leftToday)").font(.system(size: 46, weight: .heavy)).minimumScaleFactor(0.6)
                            Text(verbatim: "due today").font(lnFont(13, .regular)).foregroundStyle(dc("#E4E0FF"))
                        }
                        .foregroundStyle(.white).padding(14).frame(width: col * 2 + gap, height: row * 2 + gap, alignment: .leading)
                        .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(dc(lnViolet)))
                    }
                    VStack(spacing: gap) {
                        small(.mail, e.launch.mailUnread > 0 ? "Mail · \(e.launch.mailUnread)" : "Mail").frame(width: col, height: row)
                        small(.messages, e.launch.chatUnread > 0 ? "Chat · \(e.launch.chatUnread)" : "Chat", tint: "#0284C7").frame(width: col, height: row)
                    }
                }
                Link(destination: e.go("calendar")) {
                    HStack(spacing: 12) {
                        Image(systemName: "calendar").font(.system(size: 18, weight: .semibold)).foregroundStyle(dc("#E5484D"))
                            .frame(width: 42, height: 42).background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(dc("#FDECEC")))
                        VStack(alignment: .leading, spacing: 1) {
                            Text(verbatim: e.next.map { "Next · \($0.time)" } ?? "Today").font(lnFont(12)).foregroundStyle(dc(lnSub))
                            Text(verbatim: e.next?.title ?? "Nothing else on").font(lnFont(15, .bold)).foregroundStyle(dc(lnInk)).lineLimit(1)
                        }
                        Spacer(minLength: 0)
                    }
                    .padding(.horizontal, 14).frame(width: g.size.width, height: row)
                    .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Color.white))
                }
                HStack(spacing: gap) {
                    Link(destination: LaunchItem.notetaker.url(e.hub)) {
                        VStack(alignment: .leading) {
                            Image(systemName: "mic").font(.system(size: 22, weight: .semibold))
                            Spacer(minLength: 0)
                            Text(verbatim: "Record a meeting").font(lnFont(14, .bold)).lineLimit(2)
                        }
                        .foregroundStyle(.white).padding(14).frame(width: col, height: row * 2 + gap, alignment: .leading)
                        .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(dc("#0F766E")))
                    }
                    VStack(spacing: gap) {
                        HStack(spacing: gap) { small(.notes, "Notes").frame(width: col, height: row); small(.classroom, "Classroom").frame(width: col, height: row) }
                        HStack(spacing: gap) { small(.boards, "Boards").frame(width: col, height: row); small(.templates, "Templates").frame(width: col, height: row) }
                    }
                }
                HStack(spacing: gap) {
                    small(.add, "Add", tint: "#FFFFFF", bg: "#16141F", fg: "#FFFFFF").frame(width: col, height: row)
                    small(.ai, "AI", tint: "#7C3AED").frame(width: col, height: row)
                    small(.plugins, "Plugins").frame(width: col, height: row)
                }
            }
        }
        .padding(12)
    }
}

// MARK: 6 · Agenda + launcher

struct Launch6View: View {
    let e: LaunchEntry
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            VStack(alignment: .leading, spacing: 0) {
                Text(verbatim: e.weekday.uppercased()).font(lnFont(12.5, .bold)).tracking(1).foregroundStyle(dc("#E5484D"))
                Text(verbatim: e.monthDay).font(.system(size: 30, weight: .heavy)).foregroundStyle(dc(lnInk)).lineLimit(1).minimumScaleFactor(0.7)
            }
            Link(destination: e.go("calendar")) {
                VStack(spacing: 0) {
                    if e.day.isEmpty { Text(verbatim: "Nothing else on today").font(lnFont(15, .medium)).foregroundStyle(dc(lnSub)).frame(maxWidth: .infinity, alignment: .leading).padding(.vertical, 10) }
                    ForEach(Array(e.day.prefix(5)), id: \.self) { ev in
                        // The prototype's times: "9:00" in bold, with AM or PM (when the event has one) small beside it.
                        let parts = ev.time.split(separator: " ", maxSplits: 1).map(String.init)
                        HStack(spacing: 12) {
                            HStack(alignment: .firstTextBaseline, spacing: 2) {
                                Text(verbatim: parts.first ?? ev.time).font(lnFont(14, .bold)).foregroundStyle(dc(lnInk))
                                if parts.count > 1 { Text(verbatim: parts[1]).font(lnFont(9.5, .bold)).foregroundStyle(dc(lnSub)) }
                            }
                            .fixedSize().frame(width: 64, alignment: .leading)
                            RoundedRectangle(cornerRadius: 2).fill(dc(ev.color)).frame(width: 4, height: 28)
                            Text(verbatim: ev.title).font(lnFont(15)).foregroundStyle(dc("#2A2838")).lineLimit(1)
                            Spacer(minLength: 0)
                        }
                        // Rows share the room the prototype gives the day, so nothing is left empty above Add a task.
                        .frame(minHeight: 40, maxHeight: 58)
                    }
                }
                .padding(.horizontal, 14).padding(.vertical, 8)
                .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(dc("#F7F6FA")))
            }
            Rectangle().fill(dc(lnLine)).frame(height: 1)
            LaunchGrid(items: Array(e.items.prefix(8)), hub: e.hub, size: 52, gap: 14)
            Spacer(minLength: 0)
            LaunchAddBar(hub: e.hub)
        }
        .padding(.horizontal, 16).padding(.vertical, 18)
    }
}

// MARK: 7 · Greeting + dock

struct Launch7View: View {
    let e: LaunchEntry
    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 8) {
                Image(systemName: "sun.max").font(.system(size: 18, weight: .semibold)).foregroundStyle(dc("#FDE68A"))
                Text(verbatim: e.dateLine).font(lnFont(13)).foregroundStyle(dc("#DCE3FF"))
            }
            Text(verbatim: e.greeting).font(.system(size: 30, weight: .heavy)).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.7)
            HStack(spacing: 10) {
                stat("\(e.leftToday)", "tasks today", e.go("tasks", view: "today"))
                stat(e.launch.hasMail ? "\(e.launch.mailUnread)" : "—", e.launch.hasMail ? "new emails" : "set up Mail", LaunchItem.mail.url(e.hub))
            }
            Text(verbatim: "LATEST MAIL").font(lnFont(12, .bold)).tracking(1).foregroundStyle(dc("#C8D3FF")).padding(.top, 2)
            Link(destination: LaunchItem.mail.url(e.hub)) {
                VStack(spacing: 0) {
                    if e.launch.mail.isEmpty {
                        Text(verbatim: e.launch.hasMail ? "No email yet" : "Get your own Arise address in Mail").font(lnFont(14, .medium)).foregroundStyle(dc("#DCE3FF")).frame(maxWidth: .infinity, alignment: .leading).padding(.vertical, 8)
                    }
                    ForEach(Array(e.launch.mail.prefix(4)), id: \.self) { m in
                        VStack(alignment: .leading, spacing: 1) {
                            HStack {
                                Text(verbatim: m.from).font(lnFont(14, .bold)).foregroundStyle(.white).lineLimit(1)
                                Spacer(minLength: 6)
                                Text(verbatim: m.time).font(lnFont(12, .regular)).foregroundStyle(dc("#C8D3FF"))
                            }
                            Text(verbatim: m.subject).font(lnFont(13, .regular)).foregroundStyle(dc("#DCE3FF")).lineLimit(1)
                        }
                        .padding(.vertical, 8)
                        .overlay(alignment: .bottom) { Rectangle().fill(Color.white.opacity(0.12)).frame(height: 1) }
                    }
                }
            }
            Spacer(minLength: 0)
            HStack(spacing: 0) {
                dock("checkmark.square", "Tasks", LaunchItem.tasks.url(e.hub)); Spacer(minLength: 0)
                dock("envelope", "Mail", LaunchItem.mail.url(e.hub)); Spacer(minLength: 0)
                dock("bubble.left", "Messages", LaunchItem.messages.url(e.hub)); Spacer(minLength: 0)
                dock("calendar", "Calendar", LaunchItem.calendar.url(e.hub)); Spacer(minLength: 0)
                dock("plus", "New task", e.go("add"))
            }
        }
        .padding(.horizontal, 18).padding(.top, 22).padding(.bottom, 18)
    }
    func stat(_ n: String, _ label: String, _ url: URL) -> some View {
        Link(destination: url) {
            VStack(alignment: .leading, spacing: 0) {
                Text(verbatim: n).font(.system(size: 28, weight: .heavy)).foregroundStyle(.white)
                Text(verbatim: label).font(lnFont(12.5, .regular)).foregroundStyle(dc("#DCE3FF"))
            }
            .padding(12).frame(maxWidth: .infinity, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Color.white.opacity(0.12)))
        }
    }
    func dock(_ symbol: String, _ label: String, _ url: URL) -> some View {
        Link(destination: url) {
            Image(systemName: symbol).font(.system(size: 21, weight: .semibold)).foregroundStyle(.white)
                .frame(width: 54, height: 54).background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Color.white.opacity(0.16)))
                .accessibilityLabel(Text(verbatim: label))
        }
    }
}

// MARK: 8 · Minimal type

struct Launch8View: View {
    let e: LaunchEntry
    func value(_ i: LaunchItem) -> String {
        switch i {
        case .tasks: return e.leftToday > 0 ? "\(e.leftToday)" : ""
        case .mail: return e.launch.mailUnread > 0 ? "\(e.launch.mailUnread)" : ""
        case .messages: return e.launch.chatUnread > 0 ? "\(e.launch.chatUnread)" : ""
        case .calendar: return e.next?.time ?? ""
        default: return ""
        }
    }
    var body: some View {
        let rows: [LaunchItem] = [.tasks, .mail, .messages, .calendar, .notes, .notetaker, .classroom, .boards, .templates, .plugins]
        VStack(alignment: .leading, spacing: 10) {
            Text(verbatim: "ARISE · \(e.weekday.uppercased())").font(lnFont(12, .bold)).tracking(1.6).foregroundStyle(dc("#6B6760"))
            VStack(spacing: 0) {
                ForEach(rows, id: \.self) { i in
                    Link(destination: i.url(e.hub)) {
                        HStack(alignment: .firstTextBaseline) {
                            Text(verbatim: i.title).font(.system(size: 26, weight: .bold)).foregroundStyle(dc("#141413")).lineLimit(1).minimumScaleFactor(0.7)
                            Spacer(minLength: 6)
                            Text(verbatim: value(i)).font(lnFont(15)).foregroundStyle(dc("#6B6760"))
                        }
                        .frame(maxHeight: .infinity)
                        .overlay(alignment: .bottom) { Rectangle().fill(dc("#E7E5E0")).frame(height: 1) }
                    }
                }
            }
            .frame(maxHeight: .infinity)
            Link(destination: e.go("add")) {
                HStack {
                    Text(verbatim: "New task").font(lnFont(15, .bold))
                    Spacer()
                    Image(systemName: "plus").font(.system(size: 17, weight: .bold))
                }
                .foregroundStyle(dc("#FAF9F6")).padding(.horizontal, 16).frame(height: 50)
                .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(dc("#141413")))
            }
        }
        .padding(.horizontal, 20).padding(.top, 20).padding(.bottom, 18)
    }
}

// MARK: 9 · Hub switcher

struct Launch9View: View {
    let e: LaunchEntry
    func hubTab(_ h: LaunchHub, _ letter: String, _ color: String, _ label: String) -> some View {
        let on = h == e.hub
        return Link(destination: launchGo(h, "home")) {
            HStack(spacing: 6) {
                Text(verbatim: letter).font(.system(size: 10, weight: .heavy)).foregroundStyle(.white)
                    .frame(width: 18, height: 18).background(RoundedRectangle(cornerRadius: 5, style: .continuous).fill(dc(color)))
                Text(verbatim: label).font(lnFont(13.5, .bold)).foregroundStyle(dc(on ? lnInk : "#4B4763"))
            }
            .frame(maxWidth: .infinity).frame(height: 38)
            .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(on ? Color.white : Color.clear))
        }
    }
    var body: some View {
        VStack(spacing: 14) {
            HStack(spacing: 4) {
                hubTab(.life, "L", "#0F7A55", "Life")
                hubTab(.family, "F", "#DB2777", "Family")
                hubTab(.work, "W", "#2563EB", "Work")
            }
            .padding(4).background(RoundedRectangle(cornerRadius: 15, style: .continuous).fill(dc("#E6E4EE")))
            HStack {
                Text(verbatim: e.hub.name).font(lnFont(20, .heavy)).foregroundStyle(dc(lnInk))
                Spacer()
                Text(verbatim: "\(e.leftToday) task\(e.leftToday == 1 ? "" : "s")\(e.launch.hasMail ? " · \(e.launch.mailUnread) email\(e.launch.mailUnread == 1 ? "" : "s")" : "")").font(lnFont(12.5)).foregroundStyle(dc(lnSub))
            }
            .padding(.horizontal, 4)
            VStack {
                Spacer(minLength: 0)
                LaunchGrid(items: Array((e.items == LaunchItem.launcher ? LaunchItem.hubsLauncher : e.items).prefix(16)), hub: e.hub, size: 50, gap: 14)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 8).padding(.vertical, 16)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Color.white))
        }
        .padding(14)
    }
}

// MARK: 10 · Focus

struct Launch10View: View {
    let e: LaunchEntry
    var body: some View {
        let total = max(e.board.today, 1)
        let frac = min(1, Double(e.board.todayDone) / Double(total))
        let next = e.board.next
        let rest = e.dayTasks.filter { !$0.done && $0.id != next?.id }
        VStack(alignment: .leading, spacing: 14) {
            Link(destination: e.go("tasks", view: "today")) {
                HStack(spacing: 14) {
                    ZStack {
                        Circle().stroke(dc("#ECEAF6"), lineWidth: 8)
                        Circle().trim(from: 0, to: frac).stroke(dc(lnViolet), style: StrokeStyle(lineWidth: 8, lineCap: .round)).rotationEffect(.degrees(-90))
                        VStack(spacing: 0) {
                            Text(verbatim: "\(e.board.todayDone)/\(e.board.today)").font(.system(size: 18, weight: .heavy)).foregroundStyle(dc(lnInk)).minimumScaleFactor(0.6)
                            Text(verbatim: "done").font(lnFont(10, .regular)).foregroundStyle(dc(lnSub))
                        }
                    }
                    .frame(width: 72, height: 72)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(verbatim: e.leftToday == 0 ? "All done" : "Keep going").font(lnFont(22, .heavy)).foregroundStyle(dc(lnInk))
                        Text(verbatim: e.leftToday == 0 ? "Nothing left for today" : "\(e.leftToday) task\(e.leftToday == 1 ? "" : "s") left today").font(lnFont(13, .regular)).foregroundStyle(dc(lnSub))
                    }
                    Spacer(minLength: 0)
                }
            }
            if let n = next {
                VStack(alignment: .leading, spacing: 12) {
                    Link(destination: e.taskURL(n)) {
                        VStack(alignment: .leading, spacing: 6) {
                            Text(verbatim: "UP NEXT · \(n.label.uppercased())").font(lnFont(12, .bold)).tracking(1).foregroundStyle(dc("#DDD8FF")).lineLimit(1)
                            Text(verbatim: n.title).font(.system(size: 24, weight: .heavy)).foregroundStyle(.white).lineLimit(2).minimumScaleFactor(0.75)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    HStack(spacing: 8) {
                        Button(intent: CheckOffIntent(slot: duoTapSlot(n), item: n.id)) {
                            HStack(spacing: 6) { Image(systemName: "checkmark").font(.system(size: 14, weight: .heavy)); Text(verbatim: "Done").font(lnFont(14.5, .bold)) }
                                .foregroundStyle(dc("#4B3CD6")).frame(maxWidth: .infinity).frame(height: 44)
                                .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Color.white))
                        }
                        .buttonStyle(.plain)
                        Button(intent: DuoLaterIntent(item: n.id, slot: duoTapSlot(n))) {
                            Text(verbatim: "Later").font(lnFont(14.5, .bold)).foregroundStyle(.white).frame(maxWidth: .infinity).frame(height: 44)
                                .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Color.white.opacity(0.18)))
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(18)
                .background(RoundedRectangle(cornerRadius: 20, style: .continuous).fill(dc(lnViolet)))
            } else {
                Link(destination: e.go("add")) {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(verbatim: "UP NEXT").font(lnFont(12, .bold)).tracking(1).foregroundStyle(dc("#DDD8FF"))
                        Text(verbatim: "Nothing left. Add a task?").font(.system(size: 22, weight: .heavy)).foregroundStyle(.white)
                    }
                    .padding(18).frame(maxWidth: .infinity, alignment: .leading)
                    .background(RoundedRectangle(cornerRadius: 20, style: .continuous).fill(dc(lnViolet)))
                }
            }
            VStack(spacing: 0) {
                ForEach(Array(rest.prefix(3)), id: \.self) { LaunchTaskRow(task: $0, url: e.taskURL($0)) }
            }
            Spacer(minLength: 0)
            LaunchGrid(items: [.tasks, .mail, .messages, .calendar], hub: e.hub, size: 50, gap: 0)
            LaunchAddBar(hub: e.hub)
        }
        .padding(.horizontal, 16).padding(.vertical, 18)
    }
}

// MARK: The ten widgets

enum LaunchStyle: String, CaseIterable {
    case grid, today, command, lilac, bento, agenda, greeting, type, hubs, focus
    var name: String {
        switch self {
        case .grid: return "Launcher"; case .today: return "Today + shortcuts"; case .command: return "Command center"
        case .lilac: return "Lilac list"; case .bento: return "Bento"; case .agenda: return "Agenda + launcher"
        case .greeting: return "Greeting + dock"; case .type: return "Minimal"; case .hubs: return "Hub switcher"; case .focus: return "Focus"
        }
    }
    var background: Color {
        switch self {
        case .command: return dc("#16151B"); case .lilac: return dc("#EFEBFF"); case .bento: return dc("#F2F2F5")
        case .greeting: return dc("#1E3A8A"); case .type: return dc("#FAF9F6"); case .hubs: return dc("#F4F3F8"); default: return Color.white
        }
    }
    /// The launchers pick their own buttons in Edit Widget.
    var picksButtons: Bool { self == .grid || self == .command || self == .lilac || self == .agenda || self == .hubs }
}

struct LaunchView: View {
    let style: LaunchStyle
    let e: LaunchEntry
    var body: some View {
        Group {
            switch style {
            case .grid: Launch1View(e: e)
            case .today: Launch2View(e: e)
            case .command: Launch3View(e: e)
            case .lilac: Launch4View(e: e)
            case .bento: Launch5View(e: e)
            case .agenda: Launch6View(e: e)
            case .greeting: Launch7View(e: e)
            case .type: Launch8View(e: e)
            case .hubs: Launch9View(e: e)
            case .focus: Launch10View(e: e)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .environment(\.colorScheme, style == .command || style == .greeting ? .dark : .light)
    }
}

extension WidgetConfiguration {
    /// The whole-page size iOS 27 brought to iPhone. Before iOS 27 these designs aren't offered.
    func launchFamilies() -> some WidgetConfiguration {
        #if ARISE_PRE_IOS27_SDK
        // Built with an older Xcode (when GitHub's Xcode 27 Macs aren't free): the size doesn't exist there.
        return self.supportedFamilies([])
        #else
        if #available(iOS 27.0, *) { return self.supportedFamilies([.systemExtraLargePortrait]) }
        return self.supportedFamilies([])
        #endif
    }
}

private func launchDescription(_ s: LaunchStyle) -> String {
    s.picksButtons ? "Full screen. Long-press, then Edit Widget to pick the hub and your buttons." : "Full screen. Long-press, then Edit Widget to pick the hub."
}

func launchButtonsWidget(_ s: LaunchStyle) -> some WidgetConfiguration {
    AppIntentConfiguration(kind: "Arise.launch." + s.rawValue, intent: LaunchButtonsIntent.self, provider: LaunchButtonsProvider()) { e in
        LaunchView(style: s, e: e).containerBackground(for: .widget) { s.background }
    }
    .configurationDisplayName(s.name).description(launchDescription(s)).contentMarginsDisabled().launchFamilies()
}

func launchHubWidget(_ s: LaunchStyle) -> some WidgetConfiguration {
    AppIntentConfiguration(kind: "Arise.launch." + s.rawValue, intent: LaunchHubIntent.self, provider: LaunchHubProvider()) { e in
        LaunchView(style: s, e: e).containerBackground(for: .widget) { s.background }
    }
    .configurationDisplayName(s.name).description(launchDescription(s)).contentMarginsDisabled().launchFamilies()
}

struct LaunchGridWidget: Widget { var body: some WidgetConfiguration { launchButtonsWidget(.grid) } }
struct LaunchTodayWidget: Widget { var body: some WidgetConfiguration { launchHubWidget(.today) } }
struct LaunchCommandWidget: Widget { var body: some WidgetConfiguration { launchButtonsWidget(.command) } }
struct LaunchLilacWidget: Widget { var body: some WidgetConfiguration { launchButtonsWidget(.lilac) } }
struct LaunchBentoWidget: Widget { var body: some WidgetConfiguration { launchHubWidget(.bento) } }
struct LaunchAgendaWidget: Widget { var body: some WidgetConfiguration { launchButtonsWidget(.agenda) } }
struct LaunchGreetingWidget: Widget { var body: some WidgetConfiguration { launchHubWidget(.greeting) } }
struct LaunchTypeWidget: Widget { var body: some WidgetConfiguration { launchHubWidget(.type) } }
struct LaunchHubsWidget: Widget { var body: some WidgetConfiguration { launchButtonsWidget(.hubs) } }
struct LaunchFocusWidget: Widget { var body: some WidgetConfiguration { launchHubWidget(.focus) } }

/// The ten full-screen designs (a widget bundle takes ten at a time).
struct DuoLaunchWidgets: WidgetBundle {
    var body: some Widget {
        LaunchGridWidget()
        LaunchTodayWidget()
        LaunchCommandWidget()
        LaunchLilacWidget()
        LaunchBentoWidget()
        LaunchAgendaWidget()
        LaunchGreetingWidget()
        LaunchTypeWidget()
        LaunchHubsWidget()
        LaunchFocusWidget()
    }
}

/// For the preview renderer (preview/RenderPreviews.swift, "duolaunch"): all ten with the sample day, at the
/// extra-large portrait size of a 6.9-inch iPhone (364 × 594).
struct DuoLaunchSheet: View {
    var body: some View {
        let e = LaunchEntry.sample()
        VStack(alignment: .leading, spacing: 24) {
            HStack(alignment: .top, spacing: 24) {
                ForEach(Array(LaunchStyle.allCases.prefix(5)), id: \.self) { s in
                    LaunchView(style: s, e: e).frame(width: 364, height: 594).background(s.background).clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
                }
            }
            HStack(alignment: .top, spacing: 24) {
                ForEach(Array(LaunchStyle.allCases.suffix(5)), id: \.self) { s in
                    LaunchView(style: s, e: e).frame(width: 364, height: 594).background(s.background).clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
                }
            }
        }
        .padding(24)
        .background(Color(red: 0.16, green: 0.18, blue: 0.24))
    }
}
