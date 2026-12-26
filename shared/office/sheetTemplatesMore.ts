// More ready-made spreadsheets (Nov 29, 2026), each with working formulas. Joined onto SHEET_TEMPLATES.
import { blankSheet, key, type CellStyle, type Sheet, type Workbook } from "./workbook";

type T = { id: string; name: string; blurb: string; emoji: string; color: string; make: () => Workbook };
type Cell = string | [string, CellStyle];
const H = (bg: string): CellStyle => ({ b: true, bg, c: "#ffffff", v: "middle" });
const money: CellStyle = { nf: "$#,##0.00" };
const big = (v: string, c: string): [string, CellStyle] => [v, { b: true, z: 18, c }];
const bold = (v: string): [string, CellStyle] => [v, { b: true }];
/** A sheet: a title row, a header row (coloured), the rows, and column widths and formats. */
function sheet(name: string, title: string, color: string, head: string[], rows: Cell[][], o: { colW?: number[]; col?: Record<number, CellStyle> } = {}): Sheet {
  const s = blankSheet(name);
  const all: Cell[][] = [[big(title, color)], [], head.map((h) => [h, H(color)] as [string, CellStyle]), ...rows];
  all.forEach((row, r) => row.forEach((item, c) => {
    const [v, st] = Array.isArray(item) ? item : [item, undefined];
    const style = { ...(r > 2 ? o.col?.[c] || {} : {}), ...(st || {}) };
    if (v !== "" || Object.keys(style).length) s.cells[key(r, c)] = { v, ...(Object.keys(style).length ? { s: style } : {}) };
  }));
  (o.colW || []).forEach((w, c) => { if (w) s.colW[c] = w; });
  s.freezeR = 3;
  return s;
}
const wb = (s: Sheet): Workbook => ({ v: 1, sheets: [s], active: 0 });
/** Rows 4..(3+n) of a column, for SUM ranges (rows are 1-based in formulas; data starts on row 4). */
const range = (col: string, n: number) => `${col}4:${col}${3 + n}`;
const t = (id: string, name: string, emoji: string, color: string, blurb: string, make: () => Workbook): T => ({ id, name, emoji, color, blurb, make });

export const MORE_SHEET_TEMPLATES: T[] = [
  t("savings-goals", "Savings goals", "🐷", "#16a34a", "Each goal, what's saved, what's left and % done.", () => {
    const g = [["Emergency fund", "5000", "2100"], ["Vacation", "2500", "900"], ["New car", "8000", "1500"], ["Holiday gifts", "800", "350"]];
    return wb(sheet("Savings", "Savings goals", "#15803d", ["Goal", "Target", "Saved", "Left", "% done"], [...g.map(([a, b, c], i) => [a, b, c, `=B${4 + i}-C${4 + i}`, `=C${4 + i}/B${4 + i}`]), [bold("Total"), `=SUM(${range("B", 4)})`, `=SUM(${range("C", 4)})`, `=SUM(${range("D", 4)})`, `=C8/B8`]], { colW: [170, 100, 100, 100, 90], col: { 1: money, 2: money, 3: money, 4: { nf: "0%" } } }));
  }),
  t("debt-payoff", "Debt payoff", "💳", "#dc2626", "Balances, rates, payments and months to pay off.", () => {
    const d = [["Credit card", "3200", "0.24", "150"], ["Car loan", "9800", "0.06", "320"], ["Student loan", "14500", "0.045", "210"]];
    return wb(sheet("Debts", "Debt payoff", "#b91c1c", ["Debt", "Balance", "Interest rate", "Monthly payment", "Months left"], [...d.map(([a, b, c, e], i) => [a, b, c, e, `=ROUND(NPER(C${4 + i}/12,-D${4 + i},B${4 + i}),0)`]), [bold("Total"), `=SUM(${range("B", 3)})`, "", `=SUM(${range("D", 3)})`, ""]], { colW: [160, 110, 110, 140, 110], col: { 1: money, 2: { nf: "0.0%" }, 3: money } }));
  }),
  t("expense-tracker", "Expense tracker", "🧾", "#0284c7", "Date, what, category and amount, with a running total.", () =>
    wb(sheet("Expenses", "Expense tracker", "#0369a1", ["Date", "What", "Category", "Amount", "Running total"], [["2026-11-01", "Groceries", "Food", "86.40", "=D4"], ["2026-11-02", "Gas", "Car", "42.10", "=E4+D5"], ["2026-11-03", "Dinner out", "Fun", "38.00", "=E5+D6"], ["2026-11-05", "Electric bill", "Bills", "112.00", "=E6+D7"]], { colW: [100, 180, 110, 100, 120], col: { 3: money, 4: money } }))),
  t("meal-planner-sheet", "Meal planner", "🥗", "#65a30d", "Meals for the week with calories and a daily total.", () =>
    wb(sheet("Meals", "Meal planner", "#4d7c0f", ["Day", "Breakfast", "kcal", "Lunch", "kcal", "Dinner", "kcal", "Total"], ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((d, i) => [d, "", "", "", "", "", "", `=C${4 + i}+E${4 + i}+G${4 + i}`]), { colW: [100, 150, 60, 150, 60, 150, 60, 70] }))),
  t("workout-log", "Workout log", "🏋️", "#dc2626", "Exercise, sets, reps and weight, with total volume.", () =>
    wb(sheet("Workouts", "Workout log", "#b91c1c", ["Date", "Exercise", "Sets", "Reps", "Weight", "Volume"], [["2026-11-01", "Squat", "3", "8", "135", "=C4*D4*E4"], ["2026-11-01", "Bench press", "3", "8", "115", "=C5*D5*E5"], ["2026-11-03", "Deadlift", "3", "5", "185", "=C6*D6*E6"], [bold("Total volume"), "", "", "", "", "=SUM(F4:F6)"]], { colW: [100, 160, 60, 60, 80, 90] }))),
  t("weight-tracker", "Weight tracker", "⚖️", "#7c3aed", "Weekly weigh-ins and change from the start.", () =>
    wb(sheet("Weight", "Weight tracker", "#6d28d9", ["Week", "Date", "Weight", "Change", "From start"], Array.from({ length: 8 }, (_, i) => [String(i + 1), "", i === 0 ? "180" : "", i === 0 ? "" : `=IF(C${4 + i}="","",C${4 + i}-C${3 + i})`, i === 0 ? "" : `=IF(C${4 + i}="","",C${4 + i}-$C$4)`]), { colW: [60, 100, 80, 80, 100] }))),
  t("reading-log", "Reading log", "📖", "#a16207", "Books, pages, dates and ratings, with totals.", () =>
    wb(sheet("Books", "Reading log", "#92400e", ["Title", "Author", "Pages", "Finished", "Rating (1-5)"], [["", "", "", "", ""], ["", "", "", "", ""], ["", "", "", "", ""], [bold("Total pages"), "", "=SUM(C4:C6)", "", "=IFERROR(AVERAGE(E4:E6),\"\")"]], { colW: [200, 150, 70, 100, 100] }))),
  t("chore-chart-sheet", "Chore chart", "🧹", "#0d9488", "Who does what each day, with points.", () =>
    wb(sheet("Chores", "Chore chart", "#0f766e", ["Chore", "Who", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun", "Points"], [["Make bed", "", "", "", "", "", "", "", "", "=COUNTIF(C4:I4,\"x\")"], ["Dishes", "", "", "", "", "", "", "", "", "=COUNTIF(C5:I5,\"x\")"], ["Trash", "", "", "", "", "", "", "", "", "=COUNTIF(C6:I6,\"x\")"], ["Feed pet", "", "", "", "", "", "", "", "", "=COUNTIF(C7:I7,\"x\")"]], { colW: [120, 90, 45, 45, 45, 45, 45, 45, 45, 70] }))),
  t("party-budget", "Party budget", "🎈", "#db2777", "Planned vs. spent for food, decor, venue and more.", () => {
    const r = ["Venue", "Food", "Drinks", "Cake", "Decorations", "Favors", "Other"];
    return wb(sheet("Party", "Party budget", "#be185d", ["Item", "Planned", "Spent", "Difference"], [...r.map((x, i) => [x, "", "", `=B${4 + i}-C${4 + i}`]), [bold("Total"), `=SUM(${range("B", 7)})`, `=SUM(${range("C", 7)})`, `=SUM(${range("D", 7)})`]], { colW: [150, 100, 100, 110], col: { 1: money, 2: money, 3: money } }));
  }),
  t("guest-list", "Guest list & RSVPs", "💌", "#9333ea", "Names, how many, RSVP and a headcount.", () =>
    wb(sheet("Guests", "Guest list", "#7e22ce", ["Name", "Adults", "Kids", "RSVP (yes/no)", "Notes"], [["", "", "", "", ""], ["", "", "", "", ""], ["", "", "", "", ""], [bold("Coming"), "=SUMIF(D4:D6,\"yes\",B4:B6)", "=SUMIF(D4:D6,\"yes\",C4:C6)", "=COUNTIF(D4:D6,\"yes\")", ""]], { colW: [180, 70, 60, 110, 180] }))),
  t("time-sheet", "Time sheet", "⏱️", "#334155", "Hours each day, pay rate and total pay.", () =>
    wb(sheet("Hours", "Time sheet", "#1e293b", ["Day", "Start", "End", "Break (min)", "Hours"], [...["Mon", "Tue", "Wed", "Thu", "Fri"].map((d, i) => [d, "9:00", "17:00", "30", `=ROUND((C${4 + i}-B${4 + i})*24-D${4 + i}/60,2)`]), [bold("Total hours"), "", "", "", "=SUM(E4:E8)"], [bold("Pay rate"), "", "", "", ["20", money]], [bold("Total pay"), "", "", "", ["=E9*E10", { ...money, b: true }]]], { colW: [80, 80, 80, 100, 80] }))),
  t("mileage-log", "Mileage log", "🚗", "#0369a1", "Trips, miles and what they're worth at the IRS rate.", () =>
    wb(sheet("Mileage", "Mileage log", "#075985", ["Date", "From → to", "Purpose", "Miles", "Value"], [["", "", "", "", "=D4*$G$2"], ["", "", "", "", "=D5*$G$2"], ["", "", "", "", "=D6*$G$2"], [bold("Total"), "", "", "=SUM(D4:D6)", "=SUM(E4:E6)"]], { colW: [100, 200, 140, 70, 90], col: { 4: money } }))),
  t("grade-calc", "Grade calculator", "🧮", "#7c3aed", "Category weights and scores, with your final grade.", () =>
    wb(sheet("Grade", "Grade calculator", "#6d28d9", ["Category", "Weight", "Your score (%)", "Points"], [["Homework", "0.2", "92", "=B4*C4"], ["Quizzes", "0.2", "85", "=B5*C5"], ["Tests", "0.4", "88", "=B6*C6"], ["Final", "0.2", "", "=B7*C7"], [bold("Grade so far"), "=SUM(B4:B7)", "", "=SUM(D4:D7)/SUMIF(C4:C7,\"<>\",B4:B7)"]], { colW: [140, 80, 120, 90], col: { 1: { nf: "0%" } } }))),
  t("inventory", "Inventory", "📦", "#ea580c", "Items, quantity, cost and value, with low-stock alerts.", () =>
    wb(sheet("Inventory", "Inventory", "#c2410c", ["Item", "Qty", "Reorder at", "Unit cost", "Value", "Status"], [["Widget", "24", "10", "4.5", "=B4*D4", "=IF(B4<=C4,\"Reorder\",\"OK\")"], ["Gadget", "6", "8", "12", "=B5*D5", "=IF(B5<=C5,\"Reorder\",\"OK\")"], ["Gizmo", "40", "15", "2.25", "=B6*D6", "=IF(B6<=C6,\"Reorder\",\"OK\")"], [bold("Total value"), "", "", "", "=SUM(E4:E6)", ""]], { colW: [150, 60, 90, 90, 90, 90], col: { 3: money, 4: money } }))),
  t("bill-calendar", "Bill calendar", "📅", "#0f766e", "Each bill, due day, amount and paid.", () => {
    const b = [["Rent", "1"], ["Phone", "5"], ["Internet", "12"], ["Car insurance", "15"], ["Electric", "20"], ["Streaming", "24"]];
    return wb(sheet("Bills", "Bill calendar", "#115e59", ["Bill", "Due day", "Amount", "Paid (x)"], [...b.map(([a, d]) => [a, d, "", ""]), [bold("Total"), "", `=SUM(${range("C", 6)})`, `=COUNTIF(${range("D", 6)},"x")&" of ${b.length} paid"`]], { colW: [160, 80, 100, 100], col: { 2: money } }));
  }),
];
