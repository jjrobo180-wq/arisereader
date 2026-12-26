// Arise Docs on a real live-editing engine (the owner, Dec 13, 2026: "I want live typing"; picked "rebuild Docs on a
// real live engine"). The page is a Tiptap (ProseMirror) editor instead of a bare contentEditable, so it can be shared
// letter by letter through Yjs (lib/liveDoc.ts, server/liveDocs.ts) with everyone's cursor and name showing.
// What it saves is the same HTML Docs always kept (shared/office/docModel.ts sanitizeHtml, Word export, print): lists,
// checklists (ul[data-check] / li[data-checked]), page breaks (div[data-page-break]), handwriting pictures
// (img[data-ink]), fonts, sizes, colours, highlight, line spacing, indents, alignment, tables and links.
import { Extension, Node, mergeAttributes, type Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Paragraph from "@tiptap/extension-paragraph";
import { TextStyleKit } from "@tiptap/extension-text-style";
import TextAlign from "@tiptap/extension-text-align";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import Image from "@tiptap/extension-image";
import { TableKit } from "@tiptap/extension-table";
import { BulletList, ListItem } from "@tiptap/extension-list";
import Collaboration from "@tiptap/extension-collaboration";
import CollaborationCaret from "@tiptap/extension-collaboration-caret";
import { InputRule } from "@tiptap/core";
import { COMMAND_RE, type NoteCommand } from "@/components/arise-notes/pages/useNoteRecording";
import type { LiveRoom } from "@/lib/liveDoc";

const BLOCKS = ["paragraph", "heading", "blockquote", "listItem", "checkItem", "codeBlock"];

/** Line spacing and indents on paragraphs, headings and list items (kept as style="line-height; margin-left"). */
const BlockStyle = Extension.create({
  name: "blockStyle",
  addGlobalAttributes() {
    return [{
      types: BLOCKS,
      attributes: {
        lineHeight: { default: null, parseHTML: (el) => (el as HTMLElement).style.lineHeight || null, renderHTML: (a) => (a.lineHeight ? { style: `line-height: ${a.lineHeight}` } : {}) },
        indent: { default: null, parseHTML: (el) => { const m = parseFloat((el as HTMLElement).style.marginLeft || ""); return m > 0 ? Math.round(m) : null; }, renderHTML: (a) => (a.indent ? { style: `margin-left: ${a.indent}px` } : {}) },
      },
    }, {
      // Tables keep the borders and shading they were made with.
      types: ["table", "tableCell", "tableHeader"],
      attributes: { style: { default: null, parseHTML: (el) => (el as HTMLElement).getAttribute("style"), renderHTML: (a) => (a.style ? { style: a.style } : {}) } },
    }];
  },
});

/** Older documents wrote some lines as <div>; they open as paragraphs. */
const Para = Paragraph.extend({
  parseHTML() { return [{ tag: "p" }, { tag: "div", priority: 10, getAttrs: (el) => ((el as HTMLElement).hasAttribute("data-page-break") ? false : null) }]; },
});

/** A checklist: <ul data-check> of <li data-checked="true|false">. Tapping the box ticks it. */
const CheckItem = ListItem.extend({
  name: "checkItem",
  addAttributes() {
    return { checked: { default: false, keepOnSplit: false, parseHTML: (el) => el.getAttribute("data-checked") === "true", renderHTML: (a) => ({ "data-checked": a.checked ? "true" : "false" }) } };
  },
  parseHTML() { return [{ tag: "ul[data-check] > li", priority: 60 }]; },
  renderHTML({ HTMLAttributes }) { return ["li", mergeAttributes(HTMLAttributes), 0]; },
});
const CheckList = BulletList.extend({
  name: "checkList",
  content: "checkItem+",
  addOptions() { return { ...this.parent?.(), itemTypeName: "checkItem", keepMarks: false, keepAttributes: false, HTMLAttributes: {} }; },
  parseHTML() { return [{ tag: "ul[data-check]", priority: 60 }]; },
  renderHTML({ HTMLAttributes }) { return ["ul", mergeAttributes(HTMLAttributes, { "data-check": "" }), 0]; },
  addCommands() { return { toggleCheckList: () => ({ commands }: any) => commands.toggleList("checkList", "checkItem") } as any; },
  addKeyboardShortcuts() { return { "Mod-Shift-9": () => (this.editor.commands as any).toggleCheckList() }; },
  addInputRules() {
    // "[] " or "[ ] " at the start of a line makes a checklist.
    return [new InputRule({ find: /^\s*\[\s?\]\s$/, handler: ({ range, chain }) => { chain().deleteRange(range).toggleList("checkList", "checkItem").run(); } })];
  },
});

/** A page break: <div data-page-break>. */
const PageBreak = Node.create({
  name: "pageBreak", group: "block", atom: true, selectable: true,
  parseHTML() { return [{ tag: "div[data-page-break]" }]; },
  renderHTML() { return ["div", { "data-page-break": "" }]; },
  addKeyboardShortcuts() { return { "Mod-Enter": () => this.editor.chain().insertContent([{ type: "pageBreak" }, { type: "paragraph" }]).run() }; },
});

/** Pictures, including handwriting (data-ink: tapping it opens the drawing again). */
const Picture = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      style: { default: null, parseHTML: (el) => el.getAttribute("style"), renderHTML: (a) => (a.style ? { style: a.style } : {}) },
      ink: { default: null, parseHTML: (el) => el.getAttribute("data-ink"), renderHTML: (a) => (a.ink ? { "data-ink": a.ink } : {}) },
    };
  },
}).configure({ inline: true, allowBase64: true });

/** Everything the Docs page is made of. With a live room, the page is shared and shows everyone's cursors. */
export function docsExtensions(live?: { room: LiveRoom; name: string; color: string } | null) {
  return [
    StarterKit.configure({
      paragraph: false, heading: { levels: [1, 2, 3, 4] },
      link: { openOnClick: false, autolink: true, HTMLAttributes: { target: "_blank", rel: "noopener noreferrer" } },
      // Undo is per person in a live document (Collaboration brings its own).
      ...(live ? { undoRedo: false } : {}),
    }),
    Para, BlockStyle, TextStyleKit, TextAlign.configure({ types: ["heading", "paragraph", "listItem", "checkItem", "blockquote"] }),
    Subscript, Superscript, Picture, TableKit.configure({ table: { resizable: false } }), CheckItem, CheckList, PageBreak,
    ...(live ? [
      Collaboration.configure({ document: live.room.doc, field: "default" }),
      CollaborationCaret.configure({ provider: { awareness: live.room.awareness } as any, user: { name: live.name, color: live.color } }),
    ] : []),
  ];
}

// ─── What the toolbar and menus do ───────────────────────────────────────────────────────────────────────────────

/** The old execCommand names Docs' buttons and menus use, done on the editor. */
export function runCommand(editor: Editor, cmd: string, value?: string) {
  const c = editor.chain().focus() as any;
  switch (cmd) {
    case "bold": return c.toggleBold().run();
    case "italic": return c.toggleItalic().run();
    case "underline": return c.toggleUnderline().run();
    case "strikeThrough": return c.toggleStrike().run();
    case "superscript": return c.toggleSuperscript().run();
    case "subscript": return c.toggleSubscript().run();
    case "undo": return c.undo().run();
    case "redo": return c.redo().run();
    case "selectAll": return c.selectAll().run();
    case "removeFormat": return c.unsetAllMarks().clearNodes().run();
    case "insertUnorderedList": return c.toggleBulletList().run();
    case "insertOrderedList": return c.toggleOrderedList().run();
    case "justifyLeft": return c.setTextAlign("left").run();
    case "justifyCenter": return c.setTextAlign("center").run();
    case "justifyRight": return c.setTextAlign("right").run();
    case "justifyFull": return c.setTextAlign("justify").run();
    case "foreColor": return value && value !== "#111827" ? c.setColor(value).run() : c.unsetColor().run();
    case "hiliteColor": return value && value !== "transparent" ? c.setBackgroundColor(value).run() : c.unsetBackgroundColor().run();
    case "fontName": return c.setFontFamily(value || "Arial").run();
    case "indent": return indent(editor, 1);
    case "outdent": return indent(editor, -1);
    case "formatBlock": {
      const t = value || "p";
      if (t === "p") return c.setParagraph().run();
      if (/^h[1-4]$/.test(t)) return c.setHeading({ level: Number(t[1]) }).run();
      if (t === "blockquote") return c.setParagraph().toggleBlockquote().run();
      if (t === "pre") return c.setCodeBlock().run();
      return c.run();
    }
    case "copy": case "cut": try { document.execCommand(cmd); } catch { /* the keyboard works */ } return true;
  }
  return false;
}
/** In a list: one level in or out. Anywhere else: the paragraph moves in or out by half an inch. */
function indent(editor: Editor, d: 1 | -1) {
  const item = editor.isActive("checkItem") ? "checkItem" : editor.isActive("listItem") ? "listItem" : null;
  if (item) return d > 0 ? editor.chain().focus().sinkListItem(item).run() : editor.chain().focus().liftListItem(item).run();
  const { from, to } = editor.state.selection;
  const tr = editor.state.tr;
  editor.state.doc.nodesBetween(from, to, (node, pos) => {
    if (!["paragraph", "heading", "blockquote"].includes(node.type.name)) return;
    const now = Number(node.attrs.indent) || 0;
    tr.setNodeMarkup(pos, undefined, { ...node.attrs, indent: Math.max(0, Math.min(360, now + d * 48)) || null });
  });
  editor.view.dispatch(tr); editor.commands.focus();
  return true;
}
export function setLineSpacing(editor: Editor, lh: string) {
  const { from, to } = editor.state.selection;
  const tr = editor.state.tr;
  editor.state.doc.nodesBetween(from, to, (node, pos) => { if (BLOCKS.includes(node.type.name)) tr.setNodeMarkup(pos, undefined, { ...node.attrs, lineHeight: lh === "1.5" ? null : lh }); });
  editor.view.dispatch(tr); editor.commands.focus();
}
export const setFontSizePt = (editor: Editor, pt: number) => (editor.chain().focus() as any).setFontSize(`${pt}pt`).run();
export const toggleChecklist = (editor: Editor) => (editor.chain().focus() as any).toggleList("checkList", "checkItem").run();

/** What the cursor is in, for the toolbar (style, font, size, bold…, alignment, lists, table). */
export function readEditorState(editor: Editor) {
  const ts = editor.getAttributes("textStyle");
  const block = editor.isActive("heading", { level: 1 }) ? "h1" : editor.isActive("heading", { level: 2 }) ? "h2" : editor.isActive("heading", { level: 3 }) ? "h3" : editor.isActive("heading", { level: 4 }) ? "h4"
    : editor.isActive("blockquote") ? "blockquote" : editor.isActive("codeBlock") ? "pre" : "p";
  const headingPt: Record<string, number> = { h1: 20, h2: 16, h3: 13.5, h4: 12, pre: 10 };
  const size = ts.fontSize ? Math.round(parseFloat(String(ts.fontSize)) * (/px$/.test(String(ts.fontSize)) ? 0.75 : 1)) : Math.round(headingPt[block] ?? 11);
  const align = ["center", "right", "justify"].find((a) => editor.isActive({ textAlign: a })) || "left";
  return {
    block, font: String(ts.fontFamily || "Arial").split(",")[0].replace(/['"]/g, "").trim() || "Arial", size,
    b: editor.isActive("bold"), i: editor.isActive("italic"), u: editor.isActive("underline"), s: editor.isActive("strike"),
    align, ul: editor.isActive("bulletList"), ol: editor.isActive("orderedList"), inTable: editor.isActive("table"),
  };
}

/** Table buttons. */
export function tableCommand(editor: Editor, op: "rowAbove" | "rowBelow" | "colLeft" | "colRight" | "delRow" | "delCol" | "delTable") {
  const c = editor.chain().focus() as any;
  return ({ rowAbove: () => c.addRowBefore(), rowBelow: () => c.addRowAfter(), colLeft: () => c.addColumnBefore(), colRight: () => c.addColumnAfter(), delRow: () => c.deleteRow(), delCol: () => c.deleteColumn(), delTable: () => c.deleteTable() })[op]().run();
}

/** Typed @ariserecord, @arisepause, @ariseresume, @arisestop and @arisemark: taken out of the page and run. */
export function takeTypedCommandsPM(editor: Editor): NoteCommand[] {
  if (!/@arise/i.test(editor.state.doc.textContent)) return [];
  const found: { from: number; to: number; c: NoteCommand }[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return;
    const re = new RegExp(COMMAND_RE.source, "gi"); let m: RegExpExecArray | null;
    while ((m = re.exec(node.text))) found.push({ from: pos + m.index, to: pos + m.index + m[0].length, c: m[1].toLowerCase() as NoteCommand });
  });
  if (!found.length) return [];
  const tr = editor.state.tr;
  for (const f of [...found].reverse()) tr.delete(f.from, f.to);
  editor.view.dispatch(tr);
  return found.map((f) => f.c);
}

/** Find and replace on the page. */
export function findHits(editor: Editor, q: string, matchCase: boolean): { from: number; to: number }[] {
  if (!q) return [];
  const out: { from: number; to: number }[] = []; const needle = matchCase ? q : q.toLowerCase();
  editor.state.doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return;
    const t = matchCase ? node.text : node.text.toLowerCase();
    let at = t.indexOf(needle);
    while (at >= 0) { out.push({ from: pos + at, to: pos + at + q.length }); at = t.indexOf(needle, at + needle.length); }
  });
  return out;
}

/** The handwriting picture with this id gets its new drawing. */
export function setInkPicture(editor: Editor, inkId: string, src: string) {
  let at = -1;
  editor.state.doc.descendants((node, pos) => { if (at < 0 && node.type.name === "image" && node.attrs.ink === inkId) at = pos; });
  if (at < 0) return false;
  const node = editor.state.doc.nodeAt(at)!;
  editor.view.dispatch(editor.state.tr.setNodeMarkup(at, undefined, { ...node.attrs, src }));
  return true;
}

/** Ticking a checklist box (a tap in the box's area at the start of the line). */
export function toggleCheckAt(editor: Editor, pos: number) {
  const $pos = editor.state.doc.resolve(pos);
  for (let d = $pos.depth; d > 0; d--) {
    const node = $pos.node(d);
    if (node.type.name === "checkItem") { editor.view.dispatch(editor.state.tr.setNodeMarkup($pos.before(d), undefined, { ...node.attrs, checked: !node.attrs.checked })); return true; }
  }
  return false;
}
