// Bundles shared/shareTodos.ts for the iPhone share extension, which runs it with JavaScriptCore
// (native/share-extension/ShareViewController.swift): one global, AriseShare, with extract, parseWhen, label,
// cleanTitle and fallbackTitle. The output is checked in; tests/share-todos.test.ts fails if it's out of date.
//   node script/buildShareTodos.mjs
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
async function esbuild() {
  try { return await import("esbuild"); } catch { return await import("/opt/npm-tools/node_modules/esbuild/lib/main.js"); }
}

export async function buildShareTodos() {
  const { build } = await esbuild();
  const r = await build({
    entryPoints: [path.join(root, "shared/shareTodos.ts")], bundle: true, write: false, format: "iife", globalName: "AriseShare",
    target: "es2020", platform: "neutral", charset: "utf8", legalComments: "none", logLevel: "error",
  });
  return `// Built from shared/shareTodos.ts by script/buildShareTodos.mjs. Don't edit: run the script.\n${r.outputFiles[0].text}`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFileSync(path.join(root, "native/share-extension/ShareTodos.js"), await buildShareTodos());
  console.log("native/share-extension/ShareTodos.js written");
}
