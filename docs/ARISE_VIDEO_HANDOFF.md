# Arise Video (CapCut-style editor plugin): handoff

Branch: `arise-video-plugin`. **Not ready for TestFlight yet.** The screen is not written. Until it is, the plugin
shows in the Plugin Store but opens the calculator tool by mistake: `KitPlugin.tsx` doesn't know the `video` type and
falls through to `CalcTool`.

Design to match (owner picked design 1, desktop and phone):
https://claude.ai/artifact/XQnbUUp2u878zyfQqqPNmW (artboards "1 · Classic timeline" and "1 · Classic timeline — phone").

## Done (on this branch)

- `shared/videoEditor.ts`: the timeline's arithmetic, with no React or browser code. Clips laid end to end
  (`clipSpan`, `clipStarts`, `clipAt`, `projectLength`), `splitAt`, `trimClip`, `setClip` (speed 0.25–4, volume,
  opacity), `addText`/`setText`/`textsAt`, `removeItem`, `fadeAt`, `usedMedia`, `clock`/`clock2`, `rulerStep`,
  `cleanProject` (reads a saved project back safely).
- `shared/pluginKit.ts`: new kit type `KitVideo` (`type: "video"`) and the def `video-editor` ("Arise Video",
  category Tools, icon `Film`, colour `#18181b`, featured), in `KIT_LIFE_IDS`. Kit apps are offered in every hub
  through `crossKitPlugin`, so LifeHub, FamilyHub and WorkHub all get it.
- `shared/kitIndex.ts`: `video-editor` added (tests/kit-index.test.ts).
- `tests/plugin-kit.test.ts`: counts now 467 kit plugins, 242 LifeHub.
- `tests/video-editor.test.ts`: 11 of 12 pass. The last one waits for the screen: it checks that `KitPlugin.tsx` has
  `def.type === "video"` and `lazy(() => import("./VideoEditor"))`.

## Left to do

1. **`client/src/components/plugin-kit/VideoEditor.tsx`** (default export, takes `KitProps`). Lazy-load it in
   `KitPlugin.tsx` like `WeekPlanner`. For `def.type === "video"`, render the editor alone, without KitPlugin's icon
   header and `PageHead`: the design has its own header. Add `video: "Editor"` to the eyebrow list for completeness.
2. **Layouts.** Measure the editor's own width with a ResizeObserver. 900 px or more gets the desktop layout (design 1),
   narrower gets the phone layout (design 1 phone).
3. **Media stays on the device.** Store files as Blobs in IndexedDB (db `arise-video`, store `files` keyed by media
   id). Store the project JSON there too (store `projects`, key `current`), read back with `cleanProject`. Files are too
   big for the hub's synced `kit` records. Say "Your clips stay on this device" (the plugin's description already does).
   After an edit, drop files that `usedMedia` no longer lists.
4. **Playback.** Draw to a 1920×1080 `<canvas>` (the label says "16:9 · 1080p"). Keep one hidden `<video playsInline>`
   per media and an `<img>` per picture. Drive time from a wall clock (`performance.now()`). Each frame, use `clipAt` to
   find the clip, seek its video when it drifts by more than 0.25 s, and set `playbackRate` to the clip's speed. Use
   the clip's `opacity` × `fadeAt` for alpha. Contain the frame, or cover it when `project.fill` is on. Draw `textsAt`
   boxes centred near the bottom: a white rounded box with #18181B Inter 600 text. Music plays on an `<audio>` synced
   to `t`.
5. **Sound and export.** On the first play (a user gesture), make one AudioContext. Route each element through
   `MediaElementSource → Gain`, then to both `ctx.destination` and a `MediaStreamDestination`. Gain = clip volume ×
   fade, or 0 when `muteClips` is on. Music gain = `music.volume` × fade. Export = `canvas.captureStream(30)` plus the
   audio track into `MediaRecorder`. Try `video/mp4;codecs=avc1`, then `video/mp4`, then `video/webm;codecs=vp9,opus`,
   then `video/webm`. Play the timeline once from 0 in real time, with a progress overlay and Cancel. Save the result
   with `downloadBlob` from `client/src/components/office/officeUi.tsx`: Photos or the share sheet in the iPhone app,
   a download on the web.
6. **Edits.** Keep undo and redo stacks of `VProject` (up to 50). Clicking a clip selects it. Trim handles on the
   selected clip's edges drag through `trimClip` (Δpx / pps × speed). Clicking the ruler or empty track seeks.
   Zoom: pps = 8 × 2^(zoom/20), default zoom 40.
7. **Honesty.** The design's "Auto captions" and "Remove silence" toggles can't run on the device, so they are not
   built. The QUICK FIXES rows are **Fade in / out** (`fade`), **Mute clip audio** (`muteClips`) and **Fill the frame**
   (`fill`). The design's "Linked to task" chip has nothing behind it in `KitProps`, so it shows "N clips · m:ss".
   The back chevron has no close handler in a kit screen, so leave it out. The breadcrumb reads "Arise Video / ‹project
   name›", with the name as an editable input styled like the h1.
8. **Night mode.** Light colours are the design's exact hexes, as CSS variables in a small stylesheet next to the
   component. Give them night values under `:where(.todo-night, .hub-night) .ave` (LifeHub/FamilyHub and WorkHub).
   Suggested night values: bg #191919, panel #202020, border #2f2f2f, ink #f4f4f5, muted #a1a1aa, chip #2c2c2c,
   preview #262626, clip rgba(59,130,246,.18) / border rgba(96,165,250,.4). Accent buttons at night: #f4f4f5 with
   #18181b text. See `tests/plugin-night-audit.test.ts`.
9. Then run `npx tsx --test tests/video-editor.test.ts tests/plugin-kit.test.ts tests/kit-index.test.ts
   tests/plugin-count.test.ts`, check `npx tsc --noEmit` and the To Do build (`vite.todo.config.ts`), merge to
   `master`, and start the signed TestFlight build (CLAUDE.md).

## Design tokens (light, exact)

| Token | Hex | Use |
|---|---|---|
| ink / accent | #18181B | text, Export and Play buttons, selected-clip border, playhead, checkboxes, sliders |
| page | #FAFAFA | editor background |
| panel | #FFFFFF | header, side panels, timeline |
| border | #E9E9EB | panel borders, 1 px |
| muted | #6B6B73 | secondary text, ruler, caps labels |
| faint | #A1A1AA | "/" separator, preview play icon |
| icon | #3F3F46 | icon buttons, tool labels |
| chip | #F1F1F3 | chip, text clips, icon-button hover |
| segmented | #F4F4F5 | Media/Text/Audio tabs track |
| preview | #EDEDEF | preview box |
| video clip | #E8EEFD, border #C9D7FB | video track |
| text clip | #F1F1F3, border #E4E4E7 | text track |
| music | stripes #BFE3CD 2 px / #EAF6EF 3 px, border #CDE9D7 | audio track |
| dashed | #D4D4D8 | Import / Add buttons |

Font: Inter 400/500/600 (already loaded in `client/index.html`). Icons: lucide, stroke 1.8, 16–20 px.

### Desktop (design 1)

- Header 56 px, white, bottom border. Left to right: breadcrumb (14 px muted), project name (15 px / 600), chip
  (26 px tall, 999 px radius, 12 px). Spacer. Undo and Redo (36 px icon buttons, 8 px radius). Export (36 px, 0 16 px
  padding, 8 px radius, 13 px / 500, ink background, white text).
- Body is three columns. Left panel 240–280 px, 16 px padding, 14 px gap. Segmented Media/Text/Audio control
  (3 px track padding, 9 px radius; 30 px tabs, 7 px radius; the active tab is white with a 0 1px 2px rgba(0,0,0,.06)
  shadow). Dashed Import button (40 px, 10 px radius). Media grid of 2 columns, 10 px gap, tiles 16:10 with 8 px
  radius, the duration badge bottom right (10 px / 500 on rgba(255,255,255,.9)), the name under it at 12 px.
- Centre: preview with max width 640, 16:9, 12 px radius, then a row with the time (13 px tabular), Play (40 px ink
  circle), and "16:9 · 1080p" (13 px muted).
- Right panel 240–280 px. "CLIP · NAME" in caps (11 px / 600, .06em). Speed, Volume and Opacity sliders, each with
  its value on the right. A divider, then "QUICK FIXES" with three checkbox rows (18 px checkboxes).
- Timeline: white, top border, 8 px 16 px 16 px padding. Toolbar of Split, Delete, Text and Music (36 px, 13 px / 500
  with a 16 px icon), then a spacer and "Zoom" with a 120 px slider. Ruler at 11 px muted. Tracks 52 / 28 / 28 px
  tall, 6 px gap, 4 px between clips. Video clips have 8 px radius and their name at 12 px / 500 with 6 px 8 px
  padding; the selected one has a 2 px ink border. Text and music clips have 6 px radius and 11 px labels. Playhead:
  2 px ink line from the ruler down.

### Phone (design 1 phone, 390 wide)

- Header 56 px (8 px above it): name (16 px / 600), Undo, Redo (44 px), Export (36 px, 8 px radius).
- Chip row (16 px side padding, 10 px below). Preview at full width minus 32 px, 16:9, 12 px radius.
- Time row: "00:12 / 01:04" on the left, "16:9 · 1080p" and a 40 px Play on the right, 12 px 16 px padding.
- Timeline fills the rest: top border, #FCFCFC background. The playhead is fixed and the tracks scroll under it
  (drag to scrub). Video track 64 px, text and music 30 px, 8 px gap. Under them, dashed "Add text" and
  "Add audio or voiceover" rows, 36 px tall and 220 px wide.
- Selected-clip strip: the name (12 px / 600) and a Speed slider with its value.
- Bottom bar: Split, Media, Text, Music, Adjust and Delete, 60 px tall each, labels 11 px / 500. The active tool sits
  on #F4F4F5 with 12 px radius. 26 px of bottom padding for the home indicator. Adjust opens a bottom sheet with the
  desktop's right-panel controls.
