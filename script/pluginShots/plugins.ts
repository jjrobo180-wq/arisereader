// Which plugins get screenshots: one capture per plugin name (LifeHub's and WorkHub's copies of the same plugin
// share them). Writes script/pluginShots/plugins.json. Run: npx tsx script/pluginShots/plugins.ts
import { writeFileSync } from "node:fs";
import { pluginsFor } from "../../shared/pluginStore";

const byName = new Map<string, { key: string; id: string; hub: string; name: string; ids: string[] }>();
// LifeHub's copy first when there are two: it's the one most people see.
// Only what the store shows someone (a teacher sees the most); retired, merged and bundled ones are never on screen.
const PLUGINS = [...pluginsFor("life", { teacher: true, arise: true }), ...pluginsFor("work", { teacher: true, arise: true })];
for (const p of PLUGINS) {
  const have = byName.get(p.name);
  if (have) { have.ids.push(p.id); continue; }
  byName.set(p.name, { key: p.id, id: p.id, hub: p.hub, name: p.name, ids: [p.id] });
}
const out = [...byName.values()];
writeFileSync(new URL("./plugins.json", import.meta.url), JSON.stringify(out, null, 0));
console.log(`${out.length} plugins to capture (${PLUGINS.length} in the store)`);
