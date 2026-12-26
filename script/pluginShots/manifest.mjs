// Writes shared/pluginShotFiles.ts from what capture.mjs took: which plugins have real screenshots, and how many.
// Run after capture.mjs: node script/pluginShots/manifest.mjs
import { readFile, readdir, writeFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = join(HERE, "../../client/public/plugin-shots");
const plugins = JSON.parse(await readFile(join(HERE, "plugins.json"), "utf8"));
const count = {};
for (const key of await readdir(SHOTS)) {
  const n = (await readdir(join(SHOTS, key))).filter((f) => /^\d+\.webp$/.test(f)).length;
  if (n) count[key] = n;
}
// Every id that shows the plugin (LifeHub's and WorkHub's copies) points at the one set of pictures.
const alias = {};
for (const p of plugins) if (count[p.key]) for (const id of p.ids) if (id !== p.key) alias[id] = p.key;
const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
const body = `// Made by script/pluginShots/manifest.mjs: don't edit by hand. Real screenshots of the plugins in the Plugin Store
// (client/public/plugin-shots/<key>/<n>.webp, taken by script/pluginShots/capture.mjs from the real app with a
// made-up sample family). On arisetodo.com; the iPhone app loads them from there (client/src/main.tsx SERVER_FILES).

/** How many screenshots each set has, by its key (a plugin id). */
export const PLUGIN_SHOT_COUNT: Record<string, number> = ${JSON.stringify(sorted(count), null, 0).replace(/,"/g, ',\n  "').replace(/^\{/, "{\n  ").replace(/\}$/, ",\n}")};

/** Plugins that share another plugin's set (the same plugin in the other hub). */
const ALIAS: Record<string, string> = ${JSON.stringify(sorted(alias), null, 0).replace(/,"/g, ',\n  "').replace(/^\{/, "{\n  ").replace(/\}$/, ",\n}")};

/** The addresses of a plugin's real screenshots, or [] when it has none. */
export function pluginShotUrls(pluginId: string): string[] {
  const key = ALIAS[pluginId] ?? pluginId;
  const n = PLUGIN_SHOT_COUNT[key] ?? 0;
  return Array.from({ length: n }, (_, i) => \`/plugin-shots/\${key}/\${i + 1}.webp\`);
}
`;
await writeFile(join(HERE, "../../shared/pluginShotFiles.ts"), body);
console.log(`${Object.keys(count).length} sets, ${Object.values(count).reduce((a, b) => a + b, 0)} pictures, ${Object.keys(alias).length} aliases`);
