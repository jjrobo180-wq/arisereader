# Working in this repository

## The owner's standing instructions

- **Always push.** After a change is made and its tests pass, commit it and push it to `master`. Do not ask
  first and do not wait to be told "push" or "merge": the owner has said to push every change, every time.
- **TestFlight is automatic.** Every push to `master` that changes what runs in the app (`client/`, `shared/`,
  `native/`, `arisetodo/ios-app/`) starts the signed To Do build and uploads it to TestFlight by itself
  (`.github/workflows/arisetodo-signed-release.yml`; the owner, Dec 20, 2026: "I want it to be sent automatically
  every time"). Don't start another one by hand; tell the owner it is on its way and check it went through. The
  iPhone app gets no web updates (see "No live updates" below), so a fix reaches the owner's phone only in a new
  build. Changes only to `server/`, `tests/` or docs start no build.

- **Every hub, every time.** Anything added or changed for one hub goes to ALL hubs (LifeHub, FamilyHub and WorkHub;
  `pages/AriseTodo.tsx` is LifeHub and FamilyHub, `pages/TeacherHub.tsx` is WorkHub) unless the owner says otherwise.
  The owner said so on Nov 29, 2026.
- **Every premium plugin comes with a widget** (Dec 30, 2026: "going forward for every new premium plugin (put it in
  code so other ai's can see it)"). Adding a premium plugin means adding its widget in the same change: one line in
  `shared/premiumWidgets.json` (name, symbol, color, sizes, words when empty) and its card in `shared/premiumWidgets.ts`
  (`CARDS`, plus `FEEDS` if it asks the server). That one entry makes the iPhone Home and Lock Screen widget
  (`native/widget-extension/DuoPremium.swift`, written by `.github/scripts/add_widget.rb`) and the one on Home in every
  hub (`components/widgets/PremiumFace.tsx`). `tests/premium-widgets.test.ts` fails when a premium plugin has none.
- **Sharing is inside the plugins, not a separate hub** (Dec 13, 2026: "no more business hub"). To-do lists, notes,
  calendars and Kanban boards can be shared with people or with Chat's teams (`shared/collab.ts`, `server/collab.ts`),
  in every hub. The Business Hub was removed; don't bring it back.

## App Store rules this repository follows

- **No live updates.** No iPhone app downloads new web code for the app itself after App Review (guidelines 2.5.2 and
  2.5.19), so changes to the app reach the iPhone apps only in a new build, like native ones. Never add an updater or
  feature switches back. `server/ota.ts` answers older builds' updater with "nothing new".
- **Mini apps are the one exception, by guideline 4.7** (the owner, Dec 28, 2026: "make any plugin without an update,
  find a way"). HTML5 plug-ins by Arise live in `server/miniApps/` and reach phones with no build. They must keep
  4.7's rules (`shared/webPlugins.ts`): a sealed frame with no app bridge or native features, no internet (the page's
  CSP), only their own saved data, rated 4+, "Report a problem", and listed on arisetodo.com/mini-apps with universal
  links. Never give a mini app anything more without asking the owner and Apple first.
- **To Do alone in the To Do app.** Its build is `vite.todo.config.ts`. Pages of other products are left out by
  `script/todoBundle.mjs`, and `.github/scripts/prune_todo_bundle.sh` fails the build if anything hidden is left.
- **Nothing disguised, nothing for review only.** Every feature works the same for App Review as for everyone else.
- **Templates are data, not code** (Dec 1, 2026). A new Template (a Notion-style table: columns, rows, views,
  formulas; `shared/hubTemplates.ts`) is added on the server, as the admin with `PUT /api/templates/:id` or in the
  `hub_templates` setting (`server/hubTemplates.ts`), and reaches every hub and phone with no app build. Only a new
  kind of column, view or formula needs a build. Prefer a template over a new hand-built plugin when one fits.
- **Themes are data too** (Dec 29, 2026). A theme made on the server (`shared/serverThemes.ts`: seven colors, a font from
  the app's list, corners, shadows, a Home layout, and optionally a built-in look's designs) reaches every hub and phone
  with no build: the admin makes it in Customize › Theme › Make or change themes (`PUT /api/themes`, the `hub_themes`
  setting), or Claude adds it to `server/themesByArise.ts`. Only a new kind of design needs a build.

## Checking a change

- Shared logic has tests in `tests/` (`npx tsx --test tests/<file>.test.ts`). Add or update one with each change.
- A few older tests already fail on `master` (for example "one app for one job in the Plugin Store"); compare
  against `master` before treating a failure as your own.
