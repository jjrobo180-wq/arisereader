# Arise To Do: iPhone app

Arise To Do for iPhone and iPad (bundle ID `com.arisereader.arisetodo`). It is a Capacitor app with the web code
**bundled inside it**, so it opens without a connection and talks to https://arisetodo.com for sign-in, sync and AI.

- **Build:** GitHub Actions, never a local Terminal. `.github/workflows/arisetodo-ios.yml` builds an unsigned simulator app;
  `.github/workflows/arisetodo-signed-release.yml` makes the signed device archive (HealthKit, Sign in with Apple, push,
  app groups, widgets, Apple Watch and Apple TV apps). It uploads to TestFlight only for a commit message containing
  `[approved-testflight]` or a manual run with the upload option.
- **No live updates in any app** (App Review 2.5.2 / 2.5.19): the build Apple reviews has everything, and every change
  ships as an App Store/TestFlight build. `server/ota.ts` answers the updater in older builds with "nothing new".
- **Share to Arise To Do:** the share sheet's Arise To Do button (`native/share-extension`, added by
  `.github/scripts/add_share_extension.rb`, App ID `com.arisereader.arisetodo.share`) reads a shared screenshot, text or
  link on the phone (Apple's text recognition, and Apple's on-device model where there is one) and turns it into to-dos
  for LifeHub or WorkHub. Its rules are `shared/shareTodos.ts`, bundled to `native/share-extension/ShareTodos.js`
  (`node script/buildShareTodos.mjs`). It hands them to the app through a keychain group the two share.
- **Only To Do inside:** `vite.todo.config.ts` builds To Do alone (no other product's pages or apps), and
  `.github/scripts/prune_todo_bundle.sh` leaves out other products' files, then fails the build if any are left.
- **Purchases:** Arise To Do Unlimited is sold with Apple in-app purchase. In the US App Store the app may also link to the website,
  where it shows the website price; elsewhere it shows only the Apple price.
- **Privacy:** `PrivacyInfo.xcprivacy` goes into the app and each extension (`.github/scripts/add_privacy_manifest.rb`).
  Every permission has its sentence in `configure-ios.py`, and AI features ask before the first request
  (`client/src/lib/aiConsent.ts`).
- **Account deletion:** ⋯ → Account & privacy → Delete my account. Privacy Policy, Terms and Support are at
  https://arisetodo.com/privacy/, /terms/ and /support/.

Still done by hand in App Store Connect: app name and subtitle, App Privacy answers, age rating, screenshots (iPhone and
13-inch iPad), a demo account and review notes, and attaching the All Access subscription to the version.
See `docs/audits/arise-to-duo-app-store-audit.md`.
