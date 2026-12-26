// The Lesson Planner's downloads, made right in the browser with nothing to install:
//  - a PowerPoint (.pptx) from slides made with AI, speaker notes included;
//  - a worksheet or its answer key as a printable page, or as a file Word opens (.doc).
import { polishWorksheet } from "@shared/worksheetQuality";
import type { GenSlide, GenWorksheet } from "@shared/lessonPlanner";
import { renderVisual } from "@shared/worksheetVisuals";
import katex from "@/vendor/katex.mjs";

// ─── A small ZIP writer (files are stored, not squeezed; PowerPoint is happy with that) ───

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function zip(files: { name: string; data: string | Uint8Array }[]): Uint8Array {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const data = typeof f.data === "string" ? enc.encode(f.data) : f.data;
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, 0x0800, true); local.setUint16(8, 0, true);
    local.setUint16(10, 0, true); local.setUint16(12, 0x21, true); local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true); local.setUint32(22, data.length, true); local.setUint16(26, name.length, true); local.setUint16(28, 0, true);
    chunks.push(new Uint8Array(local.buffer), name, data);
    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true); cd.setUint16(4, 20, true); cd.setUint16(6, 20, true); cd.setUint16(8, 0x0800, true); cd.setUint16(10, 0, true);
    cd.setUint16(12, 0, true); cd.setUint16(14, 0x21, true); cd.setUint32(16, crc, true); cd.setUint32(20, data.length, true); cd.setUint32(24, data.length, true);
    cd.setUint16(28, name.length, true); cd.setUint16(30, 0, true); cd.setUint16(32, 0, true); cd.setUint16(34, 0, true); cd.setUint16(36, 0, true);
    cd.setUint32(38, 0, true); cd.setUint32(42, offset, true);
    central.push(new Uint8Array(cd.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((n, c) => n + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  const all = [...chunks, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of all) { out.set(c, at); at += c.length; }
  return out;
}

// ─── PowerPoint ─────────────────────────────────────────────────────────────

const x = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const W = 12192000, H = 6858000;

/** The deck's colours, by the class colour picked in the planner. */
const DECK_COLORS: Record<string, [string, string]> = {
  teal: ["0F766E", "CCFBF1"], sky: ["0369A1", "E0F2FE"], violet: ["6D28D9", "EDE9FE"], rose: ["BE123C", "FFE4E6"], amber: ["B45309", "FEF3C7"],
  emerald: ["047857", "D1FAE5"], indigo: ["4338CA", "E0E7FF"], orange: ["C2410C", "FFEDD5"], slate: ["334155", "E2E8F0"],
};

function textBox(id: number, name: string, x0: number, y0: number, w: number, h: number, paras: string, anchor = "t") {
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x0}" y="${y0}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="91440" tIns="45720" rIns="91440" bIns="45720" anchor="${anchor}"><a:normAutofit/></a:bodyPr><a:lstStyle/>${paras}</p:txBody></p:sp>`;
}
function rect(id: number, x0: number, y0: number, w: number, h: number, color: string) {
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Band ${id}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x0}" y="${y0}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="en-US"/></a:p></p:txBody></p:sp>`;
}
const para = (text: string, size: number, color: string, opts: { bold?: boolean; bullet?: boolean; align?: string; space?: number } = {}) =>
  `<a:p><a:pPr${opts.align ? ` algn="${opts.align}"` : ""}${opts.bullet ? ' marL="342900" indent="-342900"' : ""}>${opts.space ? `<a:spcBef><a:spcPts val="${opts.space}"/></a:spcBef>` : ""}${opts.bullet ? `<a:buClr><a:srgbClr val="${color === "FFFFFF" ? "FFFFFF" : "64748B"}"/></a:buClr><a:buFont typeface="Arial"/><a:buChar char="&#8226;"/>` : "<a:buNone/>"}</a:pPr><a:r><a:rPr lang="en-US" sz="${size}"${opts.bold ? ' b="1"' : ""} dirty="0"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:latin typeface="Calibri"/></a:rPr><a:t>${x(text)}</a:t></a:r></a:p>`;

function slideXml(slide: GenSlide, index: number, total: number, deckTitle: string, [dark, light]: [string, string]) {
  const first = index === 0;
  let shapes = "";
  if (first) {
    shapes += rect(2, 0, 0, W, H, dark);
    shapes += rect(3, 0, H - 228600, W, 228600, light);
    shapes += textBox(4, "Title", 685800, 1600200, W - 1371600, 1800000, para(slide.title, 4800, "FFFFFF", { bold: true }), "b");
    shapes += textBox(5, "Subtitle", 685800, 3500000, W - 1371600, 1800000, slide.bullets.map((b) => para(b, 2200, "FFFFFF", { space: 400 })).join("") || para(" ", 2000, "FFFFFF"));
  } else {
    shapes += rect(2, 0, 0, W, 1143000, light);
    shapes += rect(3, 0, 1143000, W, 45720, dark);
    shapes += textBox(4, "Title", 457200, 152400, W - 914400, 914400, para(slide.title, 3200, dark, { bold: true }), "ctr");
    const size = slide.bullets.length > 5 ? 2000 : 2400;
    shapes += textBox(5, "Body", 609600, 1447800, W - 1219200, H - 2133600, slide.bullets.map((b) => para(b, size, "1E293B", { bullet: true, space: 900 })).join("") || para(" ", 2000, "1E293B"));
    shapes += textBox(6, "Footer", 457200, H - 457200, W - 914400, 365760, para(`${deckTitle}  ·  ${index + 1}/${total}`, 1100, "94A3B8", { align: "r" }));
  }
  return `${HEAD}<p:sld ${NS}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${shapes}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
}

function notesXml(n: number, notes: string) {
  const body = notes.split(/\n+/).map((t) => `<a:p><a:r><a:rPr lang="en-US" dirty="0"/><a:t>${x(t)}</a:t></a:r></a:p>`).join("") || "<a:p><a:endParaRPr lang=\"en-US\"/></a:p>";
  return `${HEAD}<p:notes ${NS}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/><p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide Image ${n}"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp><p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes ${n}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>${body}</p:txBody></p:sp></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>`;
}

const THEME = `${HEAD}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Arise"><a:themeElements><a:clrScheme name="Arise"><a:dk1><a:srgbClr val="000000"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="1E293B"/></a:dk2><a:lt2><a:srgbClr val="F1F5F9"/></a:lt2><a:accent1><a:srgbClr val="0F766E"/></a:accent1><a:accent2><a:srgbClr val="0369A1"/></a:accent2><a:accent3><a:srgbClr val="6D28D9"/></a:accent3><a:accent4><a:srgbClr val="BE123C"/></a:accent4><a:accent5><a:srgbClr val="B45309"/></a:accent5><a:accent6><a:srgbClr val="047857"/></a:accent6><a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme><a:fontScheme name="Arise"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Arise"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
const CLRMAP = '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>';
const EMPTY_TREE = '<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree>';
const rels = (items: [string, string, string][]) => `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items.map(([id, type, target]) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"/>`).join("")}</Relationships>`;

/** A PowerPoint file of these slides. The first slide is the title slide. */
export function buildPptx(deckTitle: string, slides: GenSlide[], color = "teal"): Uint8Array {
  const colors = DECK_COLORS[color] || DECK_COLORS.teal;
  const list = slides.length ? slides : [{ title: deckTitle, bullets: [] }];
  const n = list.length;
  const files: { name: string; data: string }[] = [];
  const slideOverrides = list.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/><Override PartName="/ppt/notesSlides/notesSlide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>`).join("");
  files.push({ name: "[Content_Types].xml", data: `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/notesMasters/notesMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesMaster+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/ppt/theme/theme2.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>${slideOverrides}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>` });
  files.push({ name: "_rels/.rels", data: `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>` });
  files.push({ name: "docProps/core.xml", data: `${HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${x(deckTitle)}</dc:title><dc:creator>Arise WorkHub</dc:creator></cp:coreProperties>` });
  files.push({ name: "docProps/app.xml", data: `${HEAD}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Arise WorkHub</Application><Slides>${n}</Slides></Properties>` });
  files.push({ name: "ppt/presentation.xml", data: `${HEAD}<p:presentation ${NS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:notesMasterIdLst><p:notesMasterId r:id="rId3"/></p:notesMasterIdLst><p:sldIdLst>${list.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${10 + i}"/>`).join("")}</p:sldIdLst><p:sldSz cx="${W}" cy="${H}"/><p:notesSz cx="6858000" cy="9144000"/><p:defaultTextStyle><a:defPPr><a:defRPr lang="en-US"/></a:defPPr></p:defaultTextStyle></p:presentation>` });
  files.push({ name: "ppt/_rels/presentation.xml.rels", data: rels([["rId1", "slideMaster", "slideMasters/slideMaster1.xml"], ["rId2", "theme", "theme/theme1.xml"], ["rId3", "notesMaster", "notesMasters/notesMaster1.xml"], ...list.map((_, i): [string, string, string] => [`rId${10 + i}`, "slide", `slides/slide${i + 1}.xml`])]) });
  files.push({ name: "ppt/slideMasters/slideMaster1.xml", data: `${HEAD}<p:sldMaster ${NS}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg>${EMPTY_TREE}</p:cSld>${CLRMAP}<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle><a:lvl1pPr><a:defRPr sz="3200"/></a:lvl1pPr></p:titleStyle><p:bodyStyle><a:lvl1pPr><a:defRPr sz="2400"/></a:lvl1pPr></p:bodyStyle><p:otherStyle><a:lvl1pPr><a:defRPr sz="1800"/></a:lvl1pPr></p:otherStyle></p:txStyles></p:sldMaster>` });
  files.push({ name: "ppt/slideMasters/_rels/slideMaster1.xml.rels", data: rels([["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"], ["rId2", "theme", "../theme/theme1.xml"]]) });
  files.push({ name: "ppt/slideLayouts/slideLayout1.xml", data: `${HEAD}<p:sldLayout ${NS} type="blank" preserve="1"><p:cSld name="Blank">${EMPTY_TREE}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>` });
  files.push({ name: "ppt/slideLayouts/_rels/slideLayout1.xml.rels", data: rels([["rId1", "slideMaster", "../slideMasters/slideMaster1.xml"]]) });
  files.push({ name: "ppt/theme/theme1.xml", data: THEME });
  files.push({ name: "ppt/theme/theme2.xml", data: THEME });
  files.push({ name: "ppt/notesMasters/notesMaster1.xml", data: `${HEAD}<p:notesMaster ${NS}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/><p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide Image"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg" idx="2"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="381000" y="685800"/><a:ext cx="6096000" cy="3429000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:sp><p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" sz="quarter" idx="3"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="685800" y="4343400"/><a:ext cx="5486400" cy="4114800"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="en-US"/></a:p></p:txBody></p:sp></p:spTree></p:cSld>${CLRMAP}<p:notesStyle><a:lvl1pPr><a:defRPr sz="1200"/></a:lvl1pPr></p:notesStyle></p:notesMaster>` });
  files.push({ name: "ppt/notesMasters/_rels/notesMaster1.xml.rels", data: rels([["rId1", "theme", "../theme/theme2.xml"]]) });
  list.forEach((slide, i) => {
    files.push({ name: `ppt/slides/slide${i + 1}.xml`, data: slideXml(slide, i, n, deckTitle, colors) });
    files.push({ name: `ppt/slides/_rels/slide${i + 1}.xml.rels`, data: rels([["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"], ["rId2", "notesSlide", `../notesSlides/notesSlide${i + 1}.xml`]]) });
    files.push({ name: `ppt/notesSlides/notesSlide${i + 1}.xml`, data: notesXml(i + 1, slide.notes || "") });
    files.push({ name: `ppt/notesSlides/_rels/notesSlide${i + 1}.xml.rels`, data: rels([["rId1", "notesMaster", "../notesMasters/notesMaster1.xml"], ["rId2", "slide", `../slides/slide${i + 1}.xml`]]) });
  });
  return zip(files);
}

// ─── Worksheets and answer keys ─────────────────────────────────────────────
//
// A worksheet prints like one bought from a teacher store: a name/date/score header, numbered
// questions, real maths (stacked fractions, exponents, roots — typeset with KaTeX), pictures drawn
// exactly (graphs, number lines, fraction bars, clocks, shapes…), answer lines and work boxes. The
// answer key is the same pages with the answers filled in and the pictures completed.

const h = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const LETTERS = "ABCDEF";

/** Text with $maths$ in it, as HTML: the maths typeset by KaTeX, everything else escaped. */
export function mathHtml(text: string, mode: "katex" | "word" = "katex"): string {
  // Money is written \$ (shared/worksheetQuality.ts protectMoney): a dollar sign, never the start of maths.
  const parts = String(text || "").replace(/\\\$/g, "\uE024").split(/(\$\$[^$]+\$\$|\$[^$\n]+\$)/g);
  return parts.map((p) => {
    const m = /^\$\$?([^$]+)\$\$?$/.exec(p);
    if (!m) return h(p).replace(/\uE024/g, "$").replace(/\n/g, "<br>");
    const tex = m[1].replace(/\uE024/g, "\\$");
    if (mode === "word") return latexToSimpleHtml(tex);
    // Worksheet fractions are printed full size (\dfrac), the way they look in a textbook.
    try { return katex.renderToString(tex.replace(/\\frac/g, "\\dfrac"), { throwOnError: false, displayMode: p.startsWith("$$"), strict: false }); } catch { return h(tex); }
  }).join("");
}

/**
 * A reading passage or worked example: ONE box, its paragraphs inside (Dec 1, 2026: only the first paragraph was
 * boxed). A short first line with no full stop ("How the Westview School Garden Changed Town", "By Jordan Park") is
 * the article's title and byline, shown as such.
 */
export function passageHtml(passage: string, mode: "katex" | "word" = "katex"): string {
  const paras = String(passage || "").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  if (!paras.length) return "";
  const first = paras[0].split("\n");
  let head = "";
  if (paras.length > 1 && first.length <= 3 && first.every((l) => l.trim().length <= 90 && !/[.?!:]["”']?$/.test(l.trim()))) {
    head = `<div class="ptitle">${first.map((l, i) => (i === 0 ? `<b>${mathHtml(l, mode)}</b>` : `<span>${mathHtml(l, mode)}</span>`)).join("<br>")}</div>`;
    paras.shift();
  }
  // Each line is its own row, so a fraction never runs into the line under it (Dec 1, 2026: they overlapped). A study
  // guide's labels ("What it means:", "How to do it:", "Example:", "Watch out:", "Key words:") show as headings,
  // numbered steps as steps, and a line of maths gets room around it.
  const line = (raw: string) => {
    const l = raw.trim();
    if (!l) return "";
    const lab = /^(What it means|What it is|How to do it|Steps|Example|Watch out|Remember|Key words|Tip|What to know)\s*:\s*(.*)$/i.exec(l);
    if (lab) {
      const name = lab[1].replace(/^\w/, (c) => c.toUpperCase());
      const warn = /watch out/i.test(name) ? " warn" : "";
      return `<div class="plabel${warn}">${h(name)}</div>${lab[2] ? line(lab[2]) : ""}`;
    }
    const step = /^(\d{1,2})[.)]\s+(.*)$/.exec(l);
    if (step) return `<div class="pstep"><span class="pnum">${step[1]}</span><span>${mathHtml(step[2], mode)}</span></div>`;
    const dot = /^[-•*]\s+(.*)$/.exec(l);
    if (dot) return `<div class="pstep"><span class="pnum dot">•</span><span>${mathHtml(dot[1], mode)}</span></div>`;
    return `<div class="pline${/\$[^$]+\$/.test(l) ? " pmath" : ""}">${mathHtml(l, mode)}</div>`;
  };
  return `<div class="passage">${head}${paras.map((p) => `<div class="ppara">${p.split("\n").map(line).join("")}</div>`).join("")}</div>`;
}

/** LaTeX as plain HTML Word understands: ³⁄₄-style fractions, superscripts, √, ×, ÷. */
export function latexToSimpleHtml(tex: string): string {
  let s = tex;
  for (let i = 0; i < 6; i++) s = s.replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, "<sup>$1</sup>&frasl;<sub>$2</sub>");
  s = s.replace(/\\sqrt\{([^{}]*)\}/g, "&radic;($1)").replace(/\^\{([^{}]*)\}/g, "<sup>$1</sup>").replace(/\^(\w)/g, "<sup>$1</sup>").replace(/_\{([^{}]*)\}/g, "<sub>$1</sub>")
    .replace(/\\times/g, "&times;").replace(/\\div/g, "&divide;").replace(/\\cdot/g, "&middot;").replace(/\\le(q)?/g, "&le;").replace(/\\ge(q)?/g, "&ge;").replace(/\\ne(q)?/g, "&ne;")
    .replace(/\\pi/g, "&pi;").replace(/\\pm/g, "&plusmn;").replace(/\\circ|\\degree/g, "&deg;").replace(/\\(text|mathrm)\{([^{}]*)\}/g, "$2").replace(/\\(?:left|right|[,;!])/g, "")
    .replace(/\\begin\{array\}\{[a-z]*\}|\\end\{array\}|\\hline/g, "").replace(/\\\\/g, "<br>").replace(/[{}]/g, "");
  return s;
}

const WS_CSS = `
  @page { size: letter; margin: 0.55in; }
  * { box-sizing: border-box; }
  html, body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: "Century Gothic", "Avenir Next", "Segoe UI", Arial, sans-serif; color: #111827; background: #fff; font-size: 12.5pt; line-height: 1.45; max-width: 7.6in; margin: 0 auto; padding: 14px; }
  body.large { font-size: 15pt; }
  .top { display: flex; align-items: flex-end; gap: 14px; border-bottom: 2.5px solid #111827; padding-bottom: 6px; font-size: 10.5pt; }
  .top b { white-space: nowrap; } .top span { flex: 1; border-bottom: 1px solid #6b7280; min-height: 18px; }
  .score { margin-left: auto; border: 2px solid #111827; border-radius: 10px; padding: 3px 12px; white-space: nowrap; }
  h1 { font-size: 21pt; margin: 14px 0 2px; letter-spacing: -0.01em; }
  .tag { display: inline-block; font-size: 9pt; font-weight: 700; color: #4b5563; text-transform: uppercase; letter-spacing: .06em; }
  .key { display: inline-block; background: #dc2626; color: #fff; font-weight: 800; font-size: 10pt; padding: 3px 10px; border-radius: 6px; margin-left: 10px; vertical-align: middle; letter-spacing: .04em; }
  .inst { color: #374151; margin: 4px 0 10px; }
  h2 { font-size: 13pt; margin: 18px 0 4px; padding: 5px 10px; background: #f3f4f6; border-left: 5px solid #111827; border-radius: 4px; break-after: avoid; }
  .dir { font-style: italic; color: #4b5563; margin: 4px 0 8px; }
  .passage { border: 1.5px solid #9ca3af; border-radius: 10px; padding: 10px 14px; margin: 8px 0 12px; line-height: 1.6; text-indent: 1.4em; }
  .bank { border: 2px dashed #6b7280; border-radius: 10px; padding: 6px 12px; margin: 6px 0 10px; display: flex; flex-wrap: wrap; gap: 6px 22px; justify-content: center; font-weight: 700; }
  .items { display: grid; gap: 12px 26px; padding: 0; margin: 0; list-style: none; }
  .cols-2 { grid-template-columns: 1fr 1fr; } .cols-3 { grid-template-columns: 1fr 1fr 1fr; } .cols-4 { grid-template-columns: repeat(4, 1fr); }
  .item { break-inside: avoid; page-break-inside: avoid; display: flex; gap: 8px; }
  .num { font-weight: 800; min-width: 1.6em; }
  .body { flex: 1; min-width: 0; }
  .prompt .katex { font-size: 1.12em; }
  .vis { margin: 8px 0 4px; } .vis svg { display: block; max-width: 100%; height: auto; }
  .choices { list-style: none; padding: 0; margin: 6px 0 0; display: grid; grid-template-columns: 1fr 1fr; gap: 4px 20px; }
  .choices li { display: flex; gap: 6px; align-items: baseline; } .bub { display: inline-flex; width: 1.35em; height: 1.35em; border: 1.5px solid #111827; border-radius: 50%; align-items: center; justify-content: center; font-size: .78em; font-weight: 700; flex-shrink: 0; }
  .choices .right .bub { background: #dc2626; border-color: #dc2626; color: #fff; }
  .tf { margin-top: 4px; font-weight: 700; } .tf .on { color: #dc2626; text-decoration: underline; }
  .lines .line { border-bottom: 1.2px solid #9ca3af; height: 30px; }
  body.large .lines .line { height: 38px; }
  .work { border: 1.5px solid #cbd5e1; border-radius: 8px; margin-top: 6px; position: relative; }
  .work::before { content: "Show your work"; position: absolute; top: 4px; left: 8px; font-size: 8pt; color: #9ca3af; text-transform: uppercase; letter-spacing: .05em; }
  .work.small { height: 70px; } .work.medium { height: 120px; } .work.large { height: 190px; }
  .match { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 30px; margin-top: 6px; } .match div { padding: 3px 0; }
  .ans { margin-top: 6px; color: #b91c1c; font-weight: 700; } .ans .katex { color: #b91c1c; }
  .blank-ans { color: #b91c1c; font-weight: 700; }
  .foot { margin-top: 14px; font-size: 8.5pt; color: #9ca3af; display: flex; justify-content: space-between; break-before: avoid; page-break-before: avoid; }
  .passage { text-indent: 0; line-height: 1.55; } .passage p { margin: 0 0 8px; } .passage p:last-child { margin-bottom: 0; }
  .passage .ppara { margin: 0 0 10px; } .passage .ppara:last-child { margin-bottom: 0; }
  .passage .pline { margin: 3px 0; } .passage .pline.pmath { margin: 9px 0; line-height: 2; }
  .passage .katex { line-height: normal; } .passage .katex .mfrac { margin: 0 1px; }
  .passage .plabel { font-weight: 800; color: #3730a3; margin: 14px 0 4px; font-size: 1.02em; }
  .passage .ppara > .plabel:first-child { margin-top: 0; } .passage .plabel.warn { color: #b45309; }
  .passage .pstep { display: flex; gap: 9px; align-items: flex-start; margin: 6px 0; line-height: 1.6; }
  .passage .pnum { flex: none; display: inline-grid; place-items: center; width: 20px; height: 20px; margin-top: 2px; border-radius: 50%; background: #eef2ff; color: #3730a3; font-weight: 800; font-size: 9pt; text-indent: 0; }
  .passage .pnum.dot { background: none; color: #6b7280; }
  .line.starter { display: flex; align-items: flex-end; padding-bottom: 3px; } .line.starter span { color: #111827; font-size: .95em; }
  /* Step by step (GenWorksheet.steps): each part of the reading in its own box, its questions right under it. */
  .chunk { border: 2px solid #1f2a44; border-radius: 12px; margin: 0 0 14px; overflow: hidden; break-inside: avoid; page-break-inside: avoid; }
  .chunk .ph { background: #1f2a44; color: #fff; padding: 5px 14px; font-weight: 700; font-size: 11.5pt; }
  .chunk .read { padding: 10px 14px; line-height: 1.6; border-bottom: 2px dashed #cbd5e1; }
  .chunk .read .passage { border: 0; padding: 0; margin: 0; }
  .chunk .ask { padding: 10px 14px 12px; background: #f7f9fc; }
  .chunk .ask .items { gap: 10px; }
  .chunk .bank { margin: 0 0 8px; }
  /* A supported test (GenWorksheet.spacious, Dec 3, 2026): the layout of the modified test the owner's students did so
     well on. Each problem in its own block under a header bar, a HINT box, Step frames to fill in, a bar model, three
     choices one per row, and the answer in a box. */
  body.spacious { font-size: 13.5pt; line-height: 1.5; }
  .prob { break-inside: avoid; page-break-inside: avoid; margin: 0 0 30px; }
  .pbar { display: flex; align-items: center; gap: 12px; background: #efeaf7; border-radius: 10px; padding: 7px 14px; margin: 0 0 12px; break-after: avoid; }
  .pbar .pn { flex: none; width: 28px; height: 28px; border-radius: 50%; background: #4b2a8a; color: #fff; display: grid; place-items: center; font-weight: 800; font-size: 12pt; }
  .pbar .pt { font-weight: 800; color: #4b2a8a; font-size: 14pt; }
  .pbar .sk { margin-left: auto; font-size: 9pt; color: #6b7280; white-space: nowrap; }
  .prob .item { display: block; margin: 0 0 16px; }
  .prob .items { gap: 6px; }
  .ptag { font-weight: 800; margin-right: 4px; }
  .hint { display: flex; gap: 14px; background: #fff7d6; border: 1px solid #e9c46a; border-radius: 6px; padding: 8px 12px; margin: 10px 0; font-size: .9em; line-height: 1.45; break-inside: avoid; }
  .hint b { flex: none; color: #9a6b00; letter-spacing: .05em; }
  .stepbox { border: 1px solid #93c5fd; background: #eaf3fc; border-radius: 6px; margin: 10px 0; break-inside: avoid; }
  .stepbox > div { display: flex; gap: 18px; padding: 10px 14px; border-top: 1px solid #bfdbfe; align-items: baseline; }
  .stepbox > div:first-child { border-top: 0; }
  .stepbox b { flex: none; white-space: nowrap; }
  .circle-lead { margin: 10px 0 2px; }
  body.spacious .choices { grid-template-columns: 1fr; gap: 10px; margin-top: 6px; }
  body.spacious .bub { width: 1.6em; height: 1.6em; }
  .abox { display: flex; align-items: center; gap: 10px; margin: 14px 0 4px; font-weight: 700; }
  .abox .box { min-width: 2.3in; min-height: .48in; border: 2px solid #4b2a8a; border-radius: 9px; display: inline-flex; align-items: center; padding: 0 12px; color: #b91c1c; }
  .toolbox { border: 2px solid #4b2a8a; border-radius: 12px; padding: 12px 16px; margin: 12px 0 20px; break-inside: avoid; }
  .toolbox h3 { margin: 0 0 8px; color: #4b2a8a; font-size: 13pt; }
  .toolbox ul { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 24px; padding: 0; margin: 0; list-style: none; }
  .toolbox li { padding-left: 14px; position: relative; } .toolbox li::before { content: "•"; position: absolute; left: 0; color: #4b2a8a; font-weight: 800; }
  .toolbox .vis { margin-top: 10px; }
  .check { margin-top: 8px; padding: 9px 12px; border: 1.5px dashed #9ca3af; border-radius: 8px; break-inside: avoid; display: flex; flex-wrap: wrap; gap: 4px 18px; align-items: baseline; }
  .check b { flex: none; } .check span { white-space: nowrap; }
  .src { margin-top: 18px; font-size: 7.5pt; color: #9ca3af; }
  .tnotes h2 { background: none; border: 0; padding: 0; font-size: 17pt; }
  .tnotes table { width: 100%; border-collapse: collapse; font-size: 9.5pt; margin: 10px 0 14px; }
  .tnotes th, .tnotes td { border: 1px solid #d1d5db; padding: 6px 8px; vertical-align: top; text-align: left; }
  .tnotes th { background: #efeaf7; color: #4b2a8a; }
  .tnotes ul { margin: 4px 0 10px; padding-left: 18px; } .tnotes p { margin: 6px 0; }
  .passage .ptitle { margin-bottom: 8px; line-height: 1.4; } .passage .ptitle b { font-size: 12.5pt; } .passage .ptitle span { color: #4b5563; font-style: italic; }
`;

function itemHtml(it: GenWorksheet["sections"][number]["items"][number], n: number, answers: boolean, word: boolean): string {
  const M = (s: string) => mathHtml(s, word ? "word" : "katex");
  const kind = it.kind || (it.choices?.length ? "choice" : it.visual && !it.lines && !it.space ? "graph" : it.lines ? "short" : "short");
  // The right choice: the answer matches its text, or the answer is just its letter ("B", "B.", "B) 3/4").
  const ansLetter = /^([A-F])(?:[.)]|\s|$)/.exec(it.answer.trim())?.[1];
  const isRight = (c: string) => norm(c) === norm(it.answer) || (!!ansLetter && (it.choices || []).indexOf(c) === LETTERS.indexOf(ansLetter) && !(it.choices || []).some((x) => norm(x) === norm(it.answer)));
  let prompt = M(it.prompt);
  if (kind === "blank") prompt = prompt.replace(/_{3,}/g, () => (answers ? `<span class="blank-ans">${M(it.answer)}</span>` : "<span style=\"display:inline-block;min-width:4.5em;border-bottom:1.2px solid #111827\">&nbsp;</span>"));
  const visual = answers && it.keyVisual ? it.keyVisual : it.visual;
  let body = `<div class="prompt">${it.part ? `<span class="ptag">${h(it.part)}.</span>` : ""}${prompt}</div>`;
  // A supported item (Dec 3, 2026): the hint and the steps come before the picture, the way the student works it.
  if (it.hint) body += `<div class="hint"><b>HINT</b><span>${M(it.hint)}</span></div>`;
  if (it.steps?.length) body += `<div class="stepbox">${it.steps.map((st, i) => `<div><b>Step ${i + 1}</b><span>${M(st)}</span></div>`).join("")}</div>`;
  if (visual) body += `<div class="vis">${renderVisual(visual, { answers })}</div>`;
  if (kind === "choice" && it.choices?.length && (it.hint || it.steps?.length)) body += `<div class="circle-lead">Circle the answer:</div>`;
  if (kind === "choice" && it.choices?.length) body += `<ul class="choices">${it.choices.map((c, i) => `<li class="${answers && isRight(c) ? "right" : ""}"><span class="bub">${LETTERS[i]}</span><span>${M(c)}</span></li>`).join("")}</ul>`;
  if (kind === "truefalse") { const t = /^t/i.test(it.answer.trim()); body += `<div class="tf"><span class="${answers && t ? "on" : ""}">True</span> &nbsp;&nbsp; / &nbsp;&nbsp; <span class="${answers && !t ? "on" : ""}">False</span></div>`; }
  if (kind === "match" && it.matches?.length) body += `<div class="match">${it.matches.map((m) => `<div>____ ${M(m)}</div>`).join("")}</div>`;
  if (it.answerBox) body += `<div class="abox"><span>${M(it.answerBox)}</span><span class="box">${answers ? M(it.answer) : ""}</span></div>`;
  // A supported item writes in its steps, table or answer box: lines only when it asks for them.
  const supported = !!(it.hint || it.steps?.length || it.part);
  if (!answers && !it.answerBox && !(supported && !it.lines && !it.space && kind !== "work")) {
    // A sentence starter sits on the first writing line ("Emmett's mother was nervous because ________").
    if (it.starter && kind !== "choice" && kind !== "truefalse") body += `<div class="lines"><div class="line starter"><span>${M(it.starter)}</span></div>${'<div class="line"></div>'.repeat(Math.max(0, (it.lines || 2) - 1))}</div>`;
    else if (kind === "short" || (it.lines && kind !== "choice")) body += `<div class="lines">${'<div class="line"></div>'.repeat(Math.max(1, it.lines || 2))}</div>`;
    if (kind === "work" || it.space) body += `<div class="work ${it.space || "medium"}"></div>`;
  }
  if (answers && !it.answerBox && kind !== "choice" && kind !== "truefalse" && kind !== "blank" && it.answer) body += `<div class="ans">Answer: ${it.starter && !norm(it.answer).startsWith(norm(it.starter)) ? `${M(it.starter)} ` : ""}${M(it.answer)}</div>`;
  if (answers && kind === "choice" && it.answer && !(it.choices || []).some(isRight)) body += `<div class="ans">Answer: ${M(it.answer)}</div>`;
  if (n <= 0) return `<li class="item"><div class="body">${body}</div></li>`;
  return `<li class="item"><span class="num">${n}.</span><div class="body">${body}</div></li>`;
}
const norm = (s: string) => String(s || "").replace(/\$/g, "").replace(/^[A-F][.)]\s*/i, "").replace(/\s+/g, " ").trim().toLowerCase();

/** A worksheet as a full page to print, save as PDF or open in Word. With `answers` it is the answer key. */
type PageOpts = { className?: string; teacher?: string; word?: boolean; student?: string };
/** One copy of a worksheet (or its answer key): the name line, title, sections and footer. */
function worksheetPage(raw: GenWorksheet, answers: boolean, opts: PageOpts): string {
  // Every worksheet is cleaned as it's printed (shared/worksheetQuality.ts), so older ones print clean too.
  const ws = polishWorksheet(raw);
  if (ws.spacious) return supportedPage(ws, answers, opts);
  {
    let n = 0;
    const sections = ws.sections.map((s) => {
      const items = s.items.map((it) => itemHtml(it, ++n, answers, !!opts.word)).join("");
      const cols = s.columns && s.columns > 1 ? ` cols-${Math.min(4, s.columns)}` : "";
      if (ws.steps && (s.passage || s.items.length <= 3)) {
        const M = (t: string) => mathHtml(t, opts.word ? "word" : "katex");
        return `<section class="chunk"><div class="ph">${h(s.heading)}</div>${s.passage ? `<div class="read">${passageHtml(s.passage, opts.word ? "word" : "katex")}</div>` : ""}<div class="ask">${s.directions ? `<p class="dir">${M(s.directions)}</p>` : ""}${s.wordBank?.length ? `<div class="bank">${s.wordBank.map(h).join("<span>•</span>")}</div>` : ""}<ol class="items">${items}</ol></div></section>`;
      }
      return `<section><h2>${h(s.heading)}</h2>${s.directions ? `<p class="dir">${mathHtml(s.directions, opts.word ? "word" : "katex")}</p>` : ""}${s.passage ? passageHtml(s.passage, opts.word ? "word" : "katex") : ""}${s.wordBank?.length ? `<div class="bank">${s.wordBank.map(h).join("<span>•</span>")}</div>` : ""}<ol class="items${cols}">${items}</ol></section>`;
    }).join("");
    return `<div class="top"><b>Name</b><span class="who-name">${opts.student ? h(opts.student) : ""}</span><b>Date</b><span style="flex:.45"></span>${opts.className ? `<b>${h(opts.className)}</b>` : "<b>Class</b><span style=\"flex:.35\"></span>"}${ws.score !== false ? `<span class="score" style="border-bottom:2px solid #111827;flex:none">Score: ______ / ${n || ws.sections.reduce((a, s) => a + s.items.length, 0)}</span>` : ""}</div>
      ${ws.subject || ws.grade ? `<div class="tag" style="margin-top:10px">${h([ws.subject, ws.grade && `Grade ${ws.grade}`].filter(Boolean).join(" · "))}</div>` : ""}
      <h1>${h(ws.title)}${answers ? '<span class="key">ANSWER KEY</span>' : ""}</h1>
      ${ws.instructions ? `<p class="inst">${mathHtml(ws.instructions, opts.word ? "word" : "katex")}</p>` : ""}
      ${sections}
      <div class="foot"><span>${opts.teacher ? h(opts.teacher) : ""}</span><span>Made with Arise WorkHub</span></div>`;
  }
}

/**
 * A supported test (GenWorksheet.spacious, Dec 3, 2026), laid out like the modified Unit 4 test the owner's students did
 * so well on: a toolbox to refer to, then each problem (one section) in its own block under a numbered bar with its
 * skill, parts a, b, c inside it, roomy type, a check-yourself line at the end, the original's credit at the foot, and
 * with the answer key the teacher's notes on what changed.
 */
function supportedPage(ws: GenWorksheet, answers: boolean, opts: PageOpts): string {
  const M = (t: string) => mathHtml(t, opts.word ? "word" : "katex");
  const total = ws.sections.reduce((a, s) => a + s.items.length, 0);
  const probs = ws.sections.map((s, i) => {
    const skill = s.items.find((it) => it.skill)?.skill;
    const items = s.items.map((it) => itemHtml(it, 0, answers, !!opts.word)).join("");
    return `<section class="prob"><div class="pbar"><span class="pn">${i + 1}</span><span class="pt">${h(s.heading || s.items[0]?.title || `Problem ${i + 1}`)}</span>${skill ? `<span class="sk">Skill: ${h(skill)}</span>` : ""}</div>${s.directions ? `<p class="dir">${M(s.directions)}</p>` : ""}${s.passage ? passageHtml(s.passage, opts.word ? "word" : "katex") : ""}${s.wordBank?.length ? `<div class="bank">${s.wordBank.map(h).join("<span>•</span>")}</div>` : ""}<ol class="items">${items}</ol></section>`;
  }).join("");
  const tb = ws.toolbox;
  const toolbox = tb ? `<div class="toolbox"><h3>${h(tb.title)}</h3><ul>${tb.facts.map((f) => `<li>${M(f)}</li>`).join("")}</ul>${tb.visual ? `<div class="vis">${renderVisual(tb.visual)}</div>` : ""}</div>` : "";
  const check = ws.checklist?.length && !answers ? `<div class="check"><b>Check yourself:</b>${ws.checklist.map((c) => `<span>${h(c)} &#9675;</span>`).join("")}</div>` : "";
  const tn = answers && ws.teacherNotes;
  const notes = tn ? `<div style="page-break-before:always;break-before:page"></div><section class="tnotes"><h2>Teacher answer key &amp; modification notes</h2>${tn.summary ? `<p>${M(tn.summary)}</p>` : ""}
    ${tn.rows.length ? `<table><thead><tr><th>#</th><th>Original item</th><th>Modified item</th><th>Answers</th></tr></thead><tbody>${tn.rows.map((r) => `<tr><td><b>${h(r.n)}</b></td><td>${M(r.original)}</td><td>${M(r.modified)}</td><td>${M(r.answer)}</td></tr>`).join("")}</tbody></table>` : ""}
    ${tn.supports?.length ? `<p><b>Supports built into this version</b></p><ul>${tn.supports.map((x) => `<li>${M(x)}</li>`).join("")}</ul>` : ""}${tn.scoring ? `<p><b>Scoring idea:</b> ${M(tn.scoring)}</p>` : ""}</section>` : "";
  return `<div class="top"><b>Name</b><span class="who-name">${opts.student ? h(opts.student) : ""}</span><b>Date</b><span style="flex:.45"></span>${opts.className ? `<b>${h(opts.className)}</b>` : "<b>Period</b><span style=\"flex:.3\"></span>"}${ws.score !== false ? `<span class="score" style="border-bottom:2px solid #111827;flex:none">Score: ______ / ${total}</span>` : ""}</div>
    ${ws.subject || ws.grade ? `<div class="tag" style="margin-top:10px">${h([ws.grade && `Grade ${ws.grade}`, ws.subject].filter(Boolean).join(" · "))}</div>` : ""}
    <h1>${h(ws.title)}${answers ? '<span class="key">ANSWER KEY</span>' : ""}</h1>
    ${ws.instructions ? `<p class="inst">${M(ws.instructions)}</p>` : ""}
    ${toolbox}${probs}${check}${notes}
    <div class="foot"><span>${opts.teacher ? h(opts.teacher) : ""}</span><span>Made with Arise WorkHub</span></div>${ws.source ? `<div class="src">${h(ws.source)}</div>` : ""}`;
}

export function worksheetHtml(ws: GenWorksheet, opts: { answers: boolean; className?: string; teacher?: string; word?: boolean; both?: boolean }): string {
  const page = (answers: boolean) => worksheetPage(ws, answers, opts);
  const katexCss = opts.word ? "" : `<link rel="stylesheet" href="${typeof location !== "undefined" ? location.origin : ""}/vendor/katex/katex.min.css">`;
  const content = opts.both ? `${page(false)}<div style="page-break-before:always;break-before:page"></div>${page(true)}` : page(opts.answers);
  return `<!doctype html><html><head><meta charset="utf-8"><title>${h(ws.title)}${opts.answers && !opts.both ? " — Answer key" : ""}</title>${katexCss}<style>${WS_CSS}</style></head><body class="${[ws.large && "large", ws.spacious && "spacious"].filter(Boolean).join(" ")}">${content}</body></html>`;
}

/** A plain-text answer key (for copying into a gradebook or an LMS). */
export function answerKeyText(ws: GenWorksheet): string {
  let n = 0;
  const plain = (s: string) => s.replace(/\$([^$]+)\$/g, (_m, tex: string) => latexToSimpleHtml(tex).replace(/<sup>([^<]*)<\/sup>&frasl;<sub>([^<]*)<\/sub>/g, "$1/$2").replace(/<[^>]+>/g, "").replace(/&times;/g, "×").replace(/&divide;/g, "÷").replace(/&radic;/g, "√").replace(/&[a-z]+;/g, ""));
  return [`${ws.title} — Answer key`, ...ws.sections.flatMap((s) => [``, s.heading, ...s.items.map((it) => {
    n++;
    const letter = it.choices ? it.choices.findIndex((c) => norm(c) === norm(it.answer)) : -1;
    return `${n}. ${letter >= 0 ? `${LETTERS[letter]}. ` : ""}${plain(it.answer)}`;
  })])].join("\n");
}

/**
 * Leveled copies for a class, printed together. Each student's copy matches the original question for
 * question. `strips` (the default) prints every question as its own dashed strip with the student's
 * name and the question number, to cut apart and hand out one at a time; a section's passage, word bank
 * and directions get their own strip before its first question. Otherwise each student gets the whole
 * sheet with their name on it. No grade or level is printed on a student's copy; the answer keys (when
 * asked for) say which level they are.
 */
export function cutSheetsHtml(packets: { ws: GenWorksheet; level: string; students: string[] }[], opts: { className?: string; keys?: boolean; strips?: boolean } = {}): string {
  const plain = (ws: GenWorksheet): GenWorksheet => ({ ...ws, grade: undefined, subject: undefined, title: ws.title.replace(/\s*[(\[]?\s*(grade|gr\.?)\s*(\d+|k)\s*(level)?\s*[)\]]?\s*$/i, "").trim() });
  const strips = opts.strips !== false;
  const studentCopy = (ws: GenWorksheet, name: string) => {
    if (!strips) return `<div class="cut"><div class="cut-tag">&#9986; ${h(name)}</div>${worksheetPage(plain(ws), false, { className: opts.className, student: name })}</div>`;
    let n = 0;
    const tag = (what: string) => `<div class="strip-head"><span>&#9986; <b>${h(name)}</b></span><span>${what}</span></div>`;
    const parts = ws.sections.flatMap((sec) => {
      const lead = sec.passage || sec.wordBank?.length
        ? [`<div class="cut strip">${tag(sec.passage ? "Read this first" : "Word bank")}${sec.directions ? `<p class="dir">${mathHtml(sec.directions, "katex")}</p>` : ""}${sec.passage ? passageHtml(sec.passage, "katex") : ""}${sec.wordBank?.length ? `<div class="bank">${sec.wordBank.map(h).join("<span>•</span>")}</div>` : ""}</div>`]
        : [];
      return [...lead, ...sec.items.map((it) => { n++; return `<div class="cut strip">${tag(`Question ${n}`)}${!sec.passage && !sec.wordBank?.length && sec.directions ? `<p class="dir">${mathHtml(sec.directions, "katex")}</p>` : ""}<ol class="items">${itemHtml(it, n, false, false)}</ol></div>`; })];
    });
    return `<div class="student">${parts.join("")}</div>`;
  };
  const copies = packets.flatMap((p) => p.students.map((name) => studentCopy(p.ws, name))).join("");
  const keys = opts.keys ? packets.map((p) => `<div style="page-break-before:always;break-before:page"></div><div class="tag">Answer key${p.level ? ` &middot; ${h(p.level)}` : ""} &middot; for ${h(p.students.join(", "))}</div>${worksheetPage(p.ws, true, { className: opts.className })}`).join("") : "";
  const katexCss = `<link rel="stylesheet" href="${typeof location !== "undefined" ? location.origin : ""}/vendor/katex/katex.min.css">`;
  const cutCss = `.cut{border:2px dashed #64748b;border-radius:6px;padding:12px 14px 4px;margin:0 0 18px;break-inside:avoid;page-break-inside:avoid;position:relative}
  .cut-tag{position:absolute;top:-11px;left:12px;background:#fff;padding:0 6px;font-size:10pt;font-weight:700;color:#334155}
  .who-name{font-weight:700;font-size:13pt}
  .strip{padding:8px 14px 6px;margin:0 0 10px}
  .strip-head{display:flex;justify-content:space-between;gap:12px;font-size:10pt;color:#334155;border-bottom:1px solid #e2e8f0;padding-bottom:4px;margin-bottom:6px}
  .strip .items{margin:0;padding:0;columns:1!important}
  .strip .dir{margin:2px 0 6px}
  .student{break-after:page;page-break-after:always}
  .student:last-child{break-after:auto;page-break-after:auto}`;
  const title = packets[0] ? plain(packets[0].ws).title : "Worksheets";
  return `<!doctype html><html><head><meta charset="utf-8"><title>${h(title)}</title>${katexCss}<style>${WS_CSS}${cutCss}</style></head><body>${copies}${keys}</body></html>`;
}

/**
 * Modify for students: each student's rewording of the page (shared/levelWorksheets.ts), printed with
 * their name. `strips` (the default): every piece of the page is its own dashed strip to cut out and
 * hand over one at a time, labelled like the original ("Directions", "Evidence 2"); otherwise each
 * student gets one sheet with every piece in order. One student per page. No grade or level printed.
 */
export function rewordHtml(packets: { doc: { title: string; parts: { label: string; text: string }[] }; students: string[] }[], opts: { strips?: boolean; names?: boolean } = {}): string {
  const strips = opts.strips !== false;
  // names: false leaves the student's name off (a blank Name line on whole sheets); each student's set still starts its own page.
  const showNames = opts.names !== false;
  const text = (t: string) => mathHtml(t, "katex").replace(/\n/g, "<br>");
  const one = (doc: { title: string; parts: { label: string; text: string }[] }, name: string) => strips
    ? `<div class="student">${doc.parts.map((p) => `<div class="cut strip"><div class="strip-head"><span>&#9986;${showNames ? ` <b>${h(name)}</b>` : ""}</span><span>${h(p.label)}</span></div><div class="rw">${text(p.text)}</div></div>`).join("")}</div>`
    : `<div class="student"><div class="top"><b>Name</b><span class="who-name">${showNames ? h(name) : ""}</span></div>${doc.title ? `<h1>${h(doc.title)}</h1>` : ""}${doc.parts.map((p) => `<div class="rw-row">${p.label ? `<div class="rw-label">${h(p.label)}</div>` : ""}<div class="rw">${text(p.text)}</div></div>`).join("")}</div>`;
  const body = packets.flatMap((p) => p.students.map((n) => one(p.doc, n))).join("");
  const css = `.cut{border:2px dashed #64748b;border-radius:6px;break-inside:avoid;page-break-inside:avoid}
  .strip{padding:8px 14px 10px;margin:0 0 10px}
  .strip-head{display:flex;justify-content:space-between;gap:12px;font-size:10pt;color:#334155;border-bottom:1px solid #e2e8f0;padding-bottom:4px;margin-bottom:6px}
  .rw{font-size:14pt;line-height:1.5}
  .rw-row{margin:0 0 14px;break-inside:avoid}
  .rw-label{font-size:9.5pt;font-weight:800;text-transform:uppercase;letter-spacing:.08em;color:#64748b;margin-bottom:2px}
  .who-name{font-weight:700;font-size:13pt}
  .student{break-after:page;page-break-after:always}
  .student:last-child{break-after:auto;page-break-after:auto}`;
  const katexCss = `<link rel="stylesheet" href="${typeof location !== "undefined" ? location.origin : ""}/vendor/katex/katex.min.css">`;
  return `<!doctype html><html><head><meta charset="utf-8"><title>${h(packets[0]?.doc.title || "Reworded")}</title>${katexCss}<style>${WS_CSS}${css}</style></head><body>${body}</body></html>`;
}

// ─── Saving and printing ────────────────────────────────────────────────────

export const safeFileName = (s: string) => (s.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "lesson");

export function download(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function downloadPptx(title: string, slides: GenSlide[], color?: string) {
  download(`${safeFileName(title)}.pptx`, buildPptx(title, slides, color) as BlobPart, "application/vnd.openxmlformats-officedocument.presentationml.presentation");
}

/** Saves a worksheet as a file Word opens. */
export function downloadWorksheetDoc(ws: GenWorksheet, answers: boolean, className?: string) {
  const html = worksheetHtml(ws, { answers, className, word: true }).replace("<html>", '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">');
  download(`${safeFileName(ws.title)}${answers ? " - Answer key" : ""}.doc`, "﻿" + html, "application/msword");
}

/** Opens a page in a new tab and brings up the print dialog (Save as PDF lives there). */
export function printHtml(html: string) {
  const w = window.open("", "_blank");
  if (!w) return false;
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(() => { try { w.print(); } catch { /* the page is still open to print by hand */ } }, 350);
  return true;
}
