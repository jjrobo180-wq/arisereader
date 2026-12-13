# Working in this repository

## The owner's standing instructions

- **Always push.** After a change is made and its tests pass, commit it and push it to `master`. Do not ask
  first and do not wait to be told "push" or "merge": the owner has said to push every change, every time.
- **Always send it to TestFlight.** After pushing any change to what runs in the app (`client/`, `shared/`,
  `native/`, `arisetodo/ios-app/`), also start the signed To Do build with TestFlight upload
  (`gh workflow run arisetodo-signed-release.yml -R jjrobo180-wq/arisereader --ref master -f upload=true`), without
  asking: the iPhone app gets no web updates (see "No live updates" below), so a fix reaches the owner's phone
  only in a new build. The owner said so on Nov 26, 2026. Changes only to `server/`, `tests/` or docs need no build.

- **Every hub, every time.** Anything added or changed for one hub goes to ALL hubs (LifeHub, FamilyHub and WorkHub;
  `pages/AriseTodo.tsx` is LifeHub and FamilyHub, `pages/TeacherHub.tsx` is WorkHub) unless the owner says otherwise.
  The owner said so on Nov 29, 2026.
- **The fourth hub: Arise Business Hub** (`pages/BusinessHub.tsx`, `server/business/`, Dec 12, 2026). Shared features
  go to all four hubs; business-only features (CRM, invoices, shifts, HR and the like) stay in the Business Hub. Only
  accounts that signed up as a business ("For my business") and the people they invite get it; personal accounts
  don't. Its data is kept row by row in the `biz_*` tables (not one file per hub), and every read and write is
  checked on the server with `shared/business/roles.ts`. WorkHub stays teacher-focused: no business features there.

## App Store rules this repository follows

- **No live updates.** No iPhone app downloads new web code after App Review (guidelines 2.5.2 and 2.5.19), so web
  changes reach the iPhone apps only in a new build, like native ones. Never add an updater, remote code or
  feature switches back. `server/ota.ts` answers older builds' updater with "nothing new".
- **To Do alone in the To Do app.** Its build is `vite.todo.config.ts`. Pages of other products are left out by
  `script/todoBundle.mjs`, and `.github/scripts/prune_todo_bundle.sh` fails the build if anything hidden is left.
- **Nothing disguised, nothing for review only.** Every feature works the same for App Review as for everyone else.
- **Templates are data, not code** (Dec 1, 2026). A new Template (a Notion-style table: columns, rows, views,
  formulas; `shared/hubTemplates.ts`) is added on the server, as the admin with `PUT /api/templates/:id` or in the
  `hub_templates` setting (`server/hubTemplates.ts`), and reaches every hub and phone with no app build. Only a new
  kind of column, view or formula needs a build. Prefer a template over a new hand-built plugin when one fits.

## Checking a change

- Shared logic has tests in `tests/` (`npx tsx --test tests/<file>.test.ts`). Add or update one with each change.
- A few older tests already fail on `master` (for example "one app for one job in the Plugin Store"); compare
  against `master` before treating a failure as your own.
