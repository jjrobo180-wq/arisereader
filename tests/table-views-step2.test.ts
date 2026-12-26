// Step 2 of Notion-style templates (the owner, Dec 22, 2026: "merge it tf and continue"): more kinds of column
// (tags, stars, links, email, phone), list, timeline and chart views, and filters and search on every view.
// The same tables are the hub's Tables and the databases on Plugin Maker pages.
import { test } from "node:test";
import assert from "node:assert/strict";
import { COL_TYPES, chartBarsOf, cleanTable, computeTable, filterOps, rowMatches, showCell, tagsOf, timelineOf, visibleRows, type TView } from "../shared/hubTemplates";

const doc = cleanTable({
  id: "t1", name: "Trips",
  columns: [
    { id: "name", name: "Name", type: "text" }, { id: "kind", name: "Kind", type: "select", options: [{ name: "Work" }, { name: "Fun" }] },
    { id: "tags", name: "Tags", type: "tags", options: [{ name: "beach" }, { name: "city" }] }, { id: "cost", name: "Cost", type: "money" },
    { id: "stars", name: "Stars", type: "rating" }, { id: "from", name: "From", type: "date" }, { id: "to", name: "To", type: "date" },
    { id: "site", name: "Site", type: "url" }, { id: "mail", name: "Mail", type: "email" }, { id: "tel", name: "Phone", type: "phone" },
    { id: "done", name: "Booked", type: "checkbox" }, { id: "dbl", name: "Double", type: "formula", formula: "=[Cost]*2", format: "money" },
  ],
  rows: [
    { id: "r1", cells: { name: "Lisbon", kind: "Fun", tags: "beach, city, beach", cost: 900, stars: 9, from: "2027-03-01", to: "2027-03-05", site: "visitlisboa.com", mail: "a@b.co", tel: "+1 (555) 010", done: true } },
    { id: "r2", cells: { name: "Chicago", kind: "Work", tags: ["city"], cost: 400, stars: 3, from: "2027-02-10", site: "javascript:alert(1)", mail: "nope", tel: "x" } },
    { id: "r3", cells: { name: "Cabin", tags: "", cost: 150, from: "2027-01-20", to: "2027-01-18" } },
  ],
  views: [{ id: "v1", kind: "timeline", name: "Timeline", dateCol: "from", endCol: "to", filters: [{ col: "cost", op: "gt", value: "100" }, { col: "gone", op: "is" }, { col: "kind", op: "weird" }] },
    { id: "v2", kind: "chart", name: "Chart", chartBy: "kind", chartOf: "cost" }, { id: "v3", kind: "list", name: "List" }],
})!;
const k = computeTable(doc);
const v = (extra: Partial<TView>): TView => ({ id: "x", name: "x", kind: "table", ...extra });

test("new kinds of column are offered and cleaned", () => {
  for (const t of ["tags", "rating", "url", "email", "phone"]) assert.ok(COL_TYPES.some((c) => c.type === t), t);
  const [a, b, c] = doc.rows.map((r) => r.cells);
  assert.equal(a.tags, "beach, city"); assert.deepEqual(tagsOf(a.tags), ["beach", "city"]);
  assert.equal(b.tags, "city", "a list of tags is kept too"); assert.equal(c.tags, undefined);
  assert.equal(a.stars, 5, "stars go up to 5"); assert.equal(b.stars, 3);
  assert.equal(a.site, "https://visitlisboa.com/"); assert.equal(b.site, undefined, "only web links");
  assert.equal(a.mail, "a@b.co"); assert.equal(b.mail, undefined);
  assert.equal(a.tel, "+1 (555) 010"); assert.equal(b.tel, undefined);
  assert.equal(showCell(doc.columns.find((x) => x.id === "stars")!, 3), "★★★☆☆");
  assert.equal(showCell(doc.columns.find((x) => x.id === "site")!, "https://visitlisboa.com/"), "visitlisboa.com");
  assert.equal(doc.columns.find((x) => x.id === "tags")!.options!.length, 2);
});

test("views keep their filters, timeline end and chart settings, and drop broken ones", () => {
  assert.deepEqual(doc.views.map((x) => x.kind), ["timeline", "chart", "list"]);
  assert.deepEqual(doc.views[0].filters, [{ col: "cost", op: "gt", value: "100" }]);
  assert.equal(doc.views[0].endCol, "to"); assert.equal(doc.views[1].chartBy, "kind"); assert.equal(doc.views[1].chartOf, "cost");
});

test("filters for each kind of column", () => {
  const names = (f: TView["filters"], search = "") => visibleRows(doc, v({ filters: f }), k, search).map((r) => doc.rows[r].cells.name);
  assert.deepEqual(names([{ col: "kind", op: "is", value: "Fun" }]), ["Lisbon"]);
  assert.deepEqual(names([{ col: "kind", op: "empty" }]), ["Cabin"]);
  assert.deepEqual(names([{ col: "tags", op: "has", value: "CITY" }]), ["Lisbon", "Chicago"]);
  assert.deepEqual(names([{ col: "tags", op: "lacks", value: "beach" }]), ["Chicago", "Cabin"]);
  assert.deepEqual(names([{ col: "cost", op: "lt", value: "500" }]), ["Chicago", "Cabin"]);
  assert.deepEqual(names([{ col: "cost", op: "gt", value: "" }]), [], "a number filter with no number shows nothing");
  assert.deepEqual(names([{ col: "from", op: "lt", value: "2027-02-15" }]), ["Chicago", "Cabin"]);
  assert.deepEqual(names([{ col: "done", op: "checked" }]), ["Lisbon"]);
  assert.deepEqual(names([{ col: "done", op: "unchecked" }]), ["Chicago", "Cabin"]);
  assert.deepEqual(names([{ col: "dbl", op: "gt", value: "1000" }]), ["Lisbon"], "formulas can be filtered");
  assert.deepEqual(names([{ col: "name", op: "has", value: "ca" }, { col: "cost", op: "lt", value: "200" }]), ["Cabin"], "every filter must pass");
  assert.deepEqual(names(undefined, "chic"), ["Chicago"], "search looks in every column");
  assert.deepEqual(names(undefined, "$900"), ["Lisbon"]);
  const today = new Date(2027, 1, 1);
  assert.equal(rowMatches(doc, 2, { col: "from", op: "lt", value: "today" }, k, today), true);
  assert.equal(rowMatches(doc, 0, { col: "from", op: "lt", value: "today" }, k, today), false);
  assert.ok(filterOps(doc.columns[0]).some((o) => o.op === "has"));
  assert.ok(filterOps(doc.columns.find((x) => x.id === "done")!).every((o) => !o.needs));
});

test("timeline bars and chart bars", () => {
  const all = visibleRows(doc, v({}), k);
  const bars = timelineOf(doc, doc.views[0], all, k);
  assert.deepEqual(bars.map((b) => [doc.rows[b.r].cells.name, b.start, b.end]), [["Cabin", "2027-01-20", "2027-01-20"], ["Chicago", "2027-02-10", "2027-02-10"], ["Lisbon", "2027-03-01", "2027-03-05"]],
    "sorted by start; an end before the start is a one-day bar");
  assert.deepEqual(chartBarsOf(doc, doc.views[1], all, k).map((b) => [b.label, b.value]), [["Work", 400], ["Fun", 900], ["None", 150]]);
  assert.deepEqual(chartBarsOf(doc, v({ chartBy: "tags" }), all, k).map((b) => [b.label, b.value]), [["beach", 1], ["city", 2], ["None", 1]], "each tag counts once");
  assert.deepEqual(chartBarsOf(doc, v({ chartBy: "from" }), all, k).map((b) => b.label), ["2027-01", "2027-02", "2027-03"], "dates by month");
  assert.deepEqual(chartBarsOf(doc, v({}), all, k), []);
});
