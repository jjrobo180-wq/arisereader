# Sports plugin: handoff (Dec 16, 2026)

Branch `sports-plugin`. A new Sports plugin in every hub (LifeHub, FamilyHub, WorkHub), built to the Dec 16 design
(Quiet look, desktop and iPhone layouts): Today with live scores, Schedule, Results, My teams, a "Before the next
game" to-do list, Follow a team, and Add game to calendar.

## Files
- `shared/todoSports.ts`: leagues, ESPN scoreboard and teams parsing, saved data (`SportsData`), view rules.
- `server/todoSports.ts`: `/api/arise-todo/sports/games` and `/api/arise-todo/sports/teams` (registered in `server/routes.ts`).
- `client/src/components/family-hub/Sports.tsx` and `sports.css`: the plugin page.
- Wiring: `shared/familyHub.ts` (section `sports`, `family.sports`), `shared/teacherHub.ts` (tab `sports`, `workspace.sports`),
  `shared/hubTabGroups.ts`, `shared/pluginStore.ts` (`life-sports`, `work-sports`, premium), `shared/appTileColor.ts`,
  `client/src/components/family-hub/lifeApps.tsx`, `Members.tsx`, `pages/AriseTodo.tsx`, `pages/TeacherHub.tsx`.

## Still to do before TestFlight
1. **Type-check.** `npx tsc --noEmit -p .` printed errors in files this branch touches. Most are TS2802 Set/Map
   iteration errors and a missing `"arise-bank"` key in records keyed by FamilySection, which look like they were on
   master already. Compare against master. Errors in `Sports.tsx`, `todoSports.ts` or the new lines are this branch's.
   The output was cut at 20 lines, so the full list wasn't seen.
2. **Tests.** None were run. Add `tests/sports.test.ts` (parsing an ESPN reply, `cleanSports`, `gamesFor`, hub wiring).
3. **Plugin Store screenshots.** `tests/plugin-shots.test.ts` needs real screenshots: add
   `client/public/plugin-shots/life-sports/1.webp` (1–3, each under 150 KB, from `script/pluginShots/capture.mjs`),
   `"life-sports": N` and `"work-sports": "life-sports"` in `shared/pluginShotFiles.ts`.
4. **Look at it against the design** on a computer and an iPhone width, light and night.

## Decisions to confirm with the owner
- Scores come from ESPN's public scoreboard feed (`site.api.espn.com`). It is unofficial, so using it in a store app
  needs the owner's OK; a licensed feed would replace `scoreboardUrl`/`teamsUrl` and the two parsers.
- Sports is listed as premium (added to `PREMIUM_ARISE`), like the other full Arise apps.

## Then
```
git checkout master && git merge sports-plugin && git push origin master
gh workflow run arisetodo-signed-release.yml -R jjrobo180-wq/arisereader --ref master -f upload=true
```
