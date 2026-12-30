# Arise Reader (iPhone)

Arise Reader for students (bundle ID `com.arisereader.reader`), built by `.github/workflows/arisereader-ios.yml` from the
shared frontend with `VITE_NATIVE_APP=reader`. A push to `feat/arisereader-testflight` whose message has
`[approved-testflight]` uploads the build to TestFlight.

**No live updates** (App Review 2.5.2 / 2.5.19): the app runs only the web code in the build Apple reviewed. Every change
reaches the iPhone app in a new App Store build, and its Review Notes list what's new since the last version.

- Nov 25, 2026: build with CGMS-only prizes, school-only leaderboards by initials, and no Beginners, Math, History or Connect.
- Dec 26, 2026: eye gaze mode (the Library's menu, ⋮): bigger buttons, look to press, Up/Down/Pause, stories page by page, one quiz question on each page, big letter keys.
- Dec 27, 2026: eye gaze mode gets its own screens (Library, story page by page, quiz one question per page, written answers with big keys, score), edge to edge; covers fetched once and kept on the server, so they load fast.
- Dec 29, 2026: Arise Reader is free for students and parents everywhere in the app: Reader's own plan page (not Todo Super App's), no plan page after a parent signs up, free extras.
