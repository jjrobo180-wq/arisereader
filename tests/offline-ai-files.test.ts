// Arise Offline AI reads uploads on the device (Dec 24, 2026): Word, Excel, PowerPoint, CSV, web pages and PDFs, then
// summarizes them, answers questions, does spreadsheet math and makes to-dos, events, groceries and notes from them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync, deflateSync } from "node:zlib";
import { readFileBytes, type FileDoc } from "../shared/offlineAi/fileRead";
import { describeDocs, docAnswer } from "../shared/offlineAi/docs";
import { onlyAsked } from "../shared/lifeAssistant";

const now = new Date("2026-12-24T10:00:00");
const enc = (s: string) => new TextEncoder().encode(s);

/** A real zip file (deflated), like Word, Excel and PowerPoint save. */
function zip(files: Record<string, string>): Uint8Array {
  const parts: Buffer[] = [], central: Buffer[] = [];
  let off = 0;
  for (const [name, text] of Object.entries(files)) {
    const raw = Buffer.from(text), data = deflateRawSync(raw), n = Buffer.from(name);
    const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(8, 8);
    local.writeUInt32LE(data.length, 18); local.writeUInt32LE(raw.length, 22); local.writeUInt16LE(n.length, 26);
    const cd = Buffer.alloc(46); cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(20, 4); cd.writeUInt16LE(20, 6); cd.writeUInt16LE(8, 10);
    cd.writeUInt32LE(data.length, 20); cd.writeUInt32LE(raw.length, 24); cd.writeUInt16LE(n.length, 28); cd.writeUInt32LE(off, 42);
    parts.push(local, n, data); central.push(cd, n); off += 30 + n.length + data.length;
  }
  const cdBuf = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(central.length / 2, 8); end.writeUInt16LE(central.length / 2, 10); end.writeUInt32LE(cdBuf.length, 12); end.writeUInt32LE(off, 16);
  return new Uint8Array(Buffer.concat([...parts, cdBuf, end]));
}
const read = async (name: string, b: Uint8Array, type = "") => { const r = await readFileBytes(name, type, b); assert.ok(!("error" in r), "error" in r ? r.error : ""); return r as FileDoc; };

const LETTER = `Riverside Elementary Field Trip
Dear Families,
Our class is going to the Science Museum on January 15, 2027. The bus leaves at 8:30 am and returns by 2:30 pm.
The cost is $12 per student, which covers admission and the planetarium show.
Please sign the permission slip and return it by January 9.
Pack a lunch, a water bottle and comfortable shoes.
Students who need a chaperone seat should email Ms. Lopez at lopez@riverside.edu or call 555-201-3344.
We are excited to learn about space, dinosaurs and electricity together.
Sincerely, Ms. Lopez`;
const docx = () => zip({ "[Content_Types].xml": "<Types/>", "word/document.xml": `<w:document><w:body>${LETTER.split("\n").map((l) => `<w:p><w:r><w:t xml:space="preserve">${l.replace(/&/g, "&amp;")}</w:t></w:r></w:p>`).join("")}</w:body></w:document>` });

test("reads a Word document and summarizes what matters", async () => {
  const d = await read("Field trip.docx", docx());
  assert.equal(d.kind, "doc");
  assert.match(d.text, /Science Museum on January 15, 2027/);
  const s = describeDocs([d]);
  assert.match(s, /\*\*Field trip\.docx\*\*: a document/);
  assert.match(s, /Worth knowing/);
  assert.match(s, /return it by January 9/);
  assert.match(s, /\$12 per student/);
  assert.match(s, /lopez@riverside\.edu/);
});

test("answers questions about it, finds words, and stays out of ordinary questions", async () => {
  const d = [await read("Field trip.docx", docx())];
  assert.match(docAnswer(d, "how much does the trip cost?", now, true)!.reply, /\$12 per student/);
  assert.match(docAnswer(d, "when is the permission slip due in this letter?", now)!.reply, /January 9/);
  assert.match(docAnswer(d, "who do I contact about this?", now)!.reply, /lopez@riverside\.edu/);
  assert.match(docAnswer(d, "does it mention dinosaurs", now)!.reply, /Yes, it mentions dinosaurs/);
  assert.match(docAnswer(d, "does it mention lunch money", now)!.reply, /didn't find lunch money/);
  assert.match(docAnswer(d, "what should they pack according to the letter?", now)!.reply, /water bottle/);
  assert.match(docAnswer(d, "how many words is it", now)!.reply, /words \(about a 1 minute read\)/);
  assert.match(docAnswer(d, "summarize this", now)!.reply, /What it says/);
  for (const q of ["what time is it", "what's the capital of peru", "tell me a joke", "what's on my calendar this weekend", "add milk to my grocery list", "remind me to call mom tomorrow"]) assert.equal(docAnswer(d, q, now), null, q);
});

test("makes to-dos, calendar events, a note and a grocery list from a file (and they pass the only-what-was-asked check)", async () => {
  const d = [await read("Field trip.docx", docx())];
  const todo = docAnswer(d, "make to-dos from this", now)!;
  assert.ok(todo.actions.length >= 2);
  assert.ok(todo.actions.some((a: any) => a.type === "add_task" && /permission slip/i.test(a.title) && a.due === "2027-01-09"), JSON.stringify(todo.actions));
  assert.equal(onlyAsked(todo.actions, "make to-dos from this", () => "").keep.length, todo.actions.length);
  const ev = docAnswer(d, "add the dates to my calendar from this", now)!;
  assert.ok(ev.actions.some((a: any) => a.type === "add_event" && a.date === "2027-01-15" && a.time === "08:30" && a.title === "Our class is going to the Science Museum"), JSON.stringify(ev.actions));
  assert.equal(onlyAsked(ev.actions, "add the dates to my calendar from this", () => "").keep.length, ev.actions.length);
  const note = docAnswer(d, "save this as a note", now)!;
  assert.equal((note.actions[0] as any).type, "add_note");
  const recipe = await read("Pancakes.txt", enc("Fluffy Pancakes\nIngredients\n- 2 cups flour\n- 2 eggs\n- 1 1/2 cups milk\n- 2 tbsp sugar\n- 1 tsp baking powder\nDirections\nMix everything and cook on a hot pan."));
  const g = docAnswer([recipe], "make a grocery list from this recipe", now)!;
  assert.deepEqual((g.actions[0] as any).items, ["2 cups flour", "2 eggs", "1 1/2 cups milk", "2 tbsp sugar", "1 tsp baking powder"]);
});

const xlsx = () => zip({
  "xl/workbook.xml": `<workbook><sheets><sheet name="Grades" sheetId="1" r:id="rId1"/></sheets></workbook>`,
  "xl/sharedStrings.xml": `<sst><si><t>Student</t></si><si><t>Score</t></si><si><t>Status</t></si><si><t>Ava</t></si><si><t>Ben</t></si><si><t>Cara</t></si><si><t>Paid</t></si><si><t>Unpaid</t></si></sst>`,
  "xl/worksheets/sheet1.xml": `<worksheet><sheetData>
    <row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row>
    <row r="2"><c r="A2" t="s"><v>3</v></c><c r="B2"><v>91</v></c><c r="C2" t="s"><v>6</v></c></row>
    <row r="3"><c r="A3" t="s"><v>4</v></c><c r="B3"><v>78.5</v></c><c r="C3" t="s"><v>7</v></c></row>
    <row r="4"><c r="A4" t="s"><v>5</v></c><c r="B4"><v>85</v></c><c r="C4" t="s"><v>6</v></c></row>
  </sheetData></worksheet>`,
});

test("reads an Excel file and does the math", async () => {
  const d = await read("Grades.xlsx", xlsx());
  assert.equal(d.kind, "sheet");
  assert.deepEqual(d.sheets![0].rows[2], ["Ben", "78.5", "Unpaid"]);
  assert.match(describeDocs([d]), /Grades\*\*: 3 rows, columns Student, Score, Status/);
  assert.match(describeDocs([d]), /Score: total 254\.5, average 84\.83, from 78\.5 to 91/);
  assert.match(docAnswer([d], "what's the average score", now)!.reply, /average Score is \*\*84\.83\*\*/);
  assert.match(docAnswer([d], "who has the highest score", now)!.reply, /highest Score is \*\*91\*\*, for Ava/);
  assert.match(docAnswer([d], "lowest score?", now)!.reply, /78\.5\*\*, for Ben/);
  assert.match(docAnswer([d], "how many rows say unpaid", now)!.reply, /1 row in Grades mentions unpaid/);
  assert.equal(docAnswer([d], "what's the highest mountain in the world", now), null);
  const csv = await read("money.csv", enc('Item,Amount\nRent,"$1,200.00"\nFood,350\nGas,90.25\n'));
  assert.match(docAnswer([csv], "what's the total amount", now)!.reply, /total of Amount is \*\*1,640\.25\*\*/);
});

test("reads PowerPoint slides and a web page", async () => {
  const p = await read("Deck.pptx", zip({ "ppt/slides/slide1.xml": "<p:sld><a:p><a:r><a:t>Q4 Plan</a:t></a:r></a:p></p:sld>", "ppt/slides/slide2.xml": "<p:sld><a:p><a:r><a:t>Grow sales 20% &amp; hire two people</a:t></a:r></a:p></p:sld>" }));
  assert.equal(p.parts, 2);
  assert.match(p.text, /Slide 2:\nGrow sales 20% & hire two people/);
  const w = await read("page.html", enc("<html><head><style>x{}</style></head><body><h1>Hours</h1><p>Open 9&ndash;5, Monday to Friday.</p><script>evil()</script></body></html>"));
  assert.match(w.text, /Hours\nOpen 9–5, Monday to Friday\./);
  assert.doesNotMatch(w.text, /evil/);
});

/** A small PDF: one page, text drawn with a font. `flate` packs the page and uses a 2-byte font with a Unicode map,
 *  the way Word saves PDFs. */
function pdf(lines: string[], flate: boolean): Uint8Array {
  const objs: string[] = [];
  let content: string, font: string, extra = "";
  if (!flate) { content = `BT /F1 12 Tf 72 720 Td ${lines.map((l) => `(${l.replace(/[()\\]/g, "\\$&")}) Tj 0 -16 Td`).join(" ")} ET`; font = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"; }
  else {
    const chars = [...new Set(lines.join(""))];
    const code = (c: string) => (chars.indexOf(c) + 3).toString(16).padStart(4, "0");
    content = `BT /F1 12 Tf 72 720 Td ${lines.map((l) => `<${[...l].map(code).join("")}> Tj 0 -16 Td`).join(" ")} ET`;
    const cmap = `/CIDInit /ProcSet findresource begin 12 dict begin begincmap 1 begincodespacerange <0000> <FFFF> endcodespacerange ${chars.length} beginbfchar ${chars.map((c) => `<${code(c)}> <${c.charCodeAt(0).toString(16).padStart(4, "0")}>`).join(" ")} endbfchar endcmap end end`;
    font = "<< /Type /Font /Subtype /Type0 /BaseFont /Calibri /Encoding /Identity-H /ToUnicode 6 0 R >>";
    extra = cmap;
  }
  const body = flate ? deflateSync(Buffer.from(content)) : Buffer.from(content);
  objs.push("<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", "<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>");
  const chunks: Buffer[] = [Buffer.from("%PDF-1.7\n")];
  objs.forEach((o, i) => chunks.push(Buffer.from(`${i + 1} 0 obj\n${o}\nendobj\n`)));
  chunks.push(Buffer.from(`4 0 obj\n<< /Length ${body.length}${flate ? " /Filter /FlateDecode" : ""} >>\nstream\n`), body, Buffer.from("\nendstream\nendobj\n"));
  chunks.push(Buffer.from(`5 0 obj\n${font}\nendobj\n`));
  if (flate) { const c = deflateSync(Buffer.from(extra)); chunks.push(Buffer.from(`6 0 obj\n<< /Length ${c.length} /Filter /FlateDecode >>\nstream\n`), c, Buffer.from("\nendstream\nendobj\n")); }
  chunks.push(Buffer.from("trailer << /Root 1 0 R >>\n%%EOF"));
  return new Uint8Array(Buffer.concat(chunks));
}

test("reads PDFs: plain ones and ones saved from Word (packed, with a font map)", async () => {
  const lines = ["Invoice 2041 from Bright Plumbing", "Total due: $480.00 by January 31, 2027", "Thank you for your business (really)"];
  for (const flate of [false, true]) {
    const d = await read("invoice.pdf", pdf(lines, flate));
    assert.equal(d.kind, "pdf"); assert.equal(d.parts, 1);
    assert.match(d.text, /Invoice 2041 from Bright Plumbing\nTotal due: \$480\.00 by January 31, 2027\nThank you for your business \(really\)/, `flate ${flate}: ${d.text}`);
    assert.match(docAnswer([d], "how much do I owe on this invoice", now)!.reply, /\$480\.00/);
  }
});

test("says plainly what it can't read offline", async () => {
  const photo = await readFileBytes("receipt.jpg", "image/jpeg", new Uint8Array([255, 216, 255]));
  assert.match((photo as any).error, /works in the Arise iPhone app/);
  const scan = await readFileBytes("scan.pdf", "application/pdf", enc("%PDF-1.4\n1 0 obj << /Type /Page >> endobj\n%%EOF"));
  assert.match((scan as any).error, /couldn't read the words in scan\.pdf offline.*iPhone app can read those offline/);
  const bin = await readFileBytes("thing.bin", "", new Uint8Array(Array.from({ length: 400 }, (_, i) => (i * 37) % 256)));
  assert.match((bin as any).error, /can't read thing\.bin offline/);
});

test("Ari's chat reads files on the device in offline mode and answers follow-ups from them (every hub uses this chat)", async () => {
  const { readFileSync } = await import("node:fs");
  const s = readFileSync(new URL("../client/src/components/LifeAssistant.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(s, /Reading files needs the internet/);
  assert.match(s, /const \{ docs, problems \} = await readUploadsOffline\(sent\);/);
  assert.match(s, /const docOff = !sent\.length && offOn \? await askAboutUploads\(offDocs\.current, content, now\) : null;/);
  assert.match(s, /const newChat = \(\) => \{ abort\.current\?\.abort\(\); offDocs\.current = \[\];/);
  const lib = readFileSync(new URL("../client/src/lib/offlineAi.ts", import.meta.url), "utf8");
  assert.match(lib, /export async function readUploadsOffline/);
});

// Words in pictures (Dec 25, 2026): the iPhone app reads them with Apple's text recognition on the phone. Here a stand-in
// gives the words back, the way native/arise-local-ai's readText and readPdfText do.
const RECEIPT = "FRESH MART\n123 Main St\nBananas 1.29\nMilk 2% 3.49\nBread 2.99\nSubtotal $20.40\nTax $1.63\nTOTAL $22.03\nVisa ****4411\nThank you for shopping!";

test("reads a photo of a receipt on the phone, and answers what the total is", async () => {
  const r = await readFileBytes("IMG_2041.jpg", "image/jpeg", new Uint8Array([255, 216, 255]), { ocrImage: async () => RECEIPT });
  assert.ok(!("error" in r));
  const d = r as FileDoc;
  assert.equal(d.kind, "photo");
  assert.match(describeDocs([d]), /\*\*IMG_2041\.jpg\*\*: a picture/);
  assert.match(docAnswer([d], "what's the total", now, true)!.reply, /^- TOTAL \$22\.03/);
  assert.match(docAnswer([d], "how much was the tax on this receipt", now)!.reply, /Tax \$1\.63/);
  const blank = await readFileBytes("sky.png", "image/png", new Uint8Array([1]), { ocrImage: async () => "" });
  assert.match((blank as any).error, /didn't find any words in sky\.png/);
});

test("a scanned PDF is read page by page as pictures when its text can't be read directly", async () => {
  const scan = new TextEncoder().encode("%PDF-1.4\n1 0 obj << /Type /Page >> endobj\n%%EOF");
  let asked = 0;
  const r = await readFileBytes("lease.pdf", "application/pdf", scan, { ocrPdf: async () => { asked++; return { text: "RESIDENTIAL LEASE\nRent is $1,450 per month, due on the 1st.\nLease ends July 31, 2027.", pages: 3 }; } });
  assert.equal(asked, 1);
  const d = r as FileDoc;
  assert.equal(d.kind, "pdf"); assert.equal(d.parts, 3);
  assert.match(docAnswer([d], "when does the lease end", now, true)!.reply, /July 31, 2027/);
  // A PDF with real text never goes to the pictures route.
  asked = 0;
  await readFileBytes("invoice.pdf", "application/pdf", pdf(["Invoice 7 from Bright Plumbing", "Total due: $480.00 by January 31, 2027"], false), { ocrPdf: async () => { asked++; return null; } });
  assert.equal(asked, 0);
});

test("the iPhone app's plugin reads pictures with Apple's Vision framework, and the app uses it offline", async () => {
  const { readFileSync } = await import("node:fs");
  const swift = readFileSync(new URL("../native/arise-local-ai/ios/Sources/AriseLocalAIPlugin/AriseLocalAIPlugin.swift", import.meta.url), "utf8");
  assert.match(swift, /import Vision/); assert.match(swift, /import PDFKit/);
  assert.match(swift, /CAPPluginMethod\(name: "readText", returnType: CAPPluginReturnPromise\)/);
  assert.match(swift, /CAPPluginMethod\(name: "readPdfText", returnType: CAPPluginReturnPromise\)/);
  assert.match(swift, /VNRecognizeTextRequest/);
  assert.match(swift, /request\.recognitionLevel = \.accurate/);
  const lib = readFileSync(new URL("../client/src/lib/offlineAi.ts", import.meta.url), "utf8");
  assert.match(lib, /nativeCall\(\/AriseLocalAI\/, "AriseLocalAI", "readText", \{ image: f\.data \}\)/);
  assert.match(lib, /nativeCall\(\/AriseLocalAI\/, "AriseLocalAI", "readPdfText", \{ pdf: f\.data, maxPages: 20 \}\)/);
});
