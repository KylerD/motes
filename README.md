# Motes

Living scenes, warm jazzy lofi and dreamy synthwave. A place to leave open while you read, work or do nothing at all.

Four original illustrated places unfold through water, weather, light and small distant movements: **Neon rain**, **Golden hour**, **Last light station** and **The last chapter**. A new local calendar day chooses a different place and a fresh musical/atmospheric edition. You can visit any place or return to a date.

## Run

```sh
npm ci
npm run dev -- --host 127.0.0.1 --port 5175
```

`npm run build` produces a static `dist/` site. There is no backend, account or daily content-generation job. The only runtime dependencies, Mediabunny and its AAC encoder extension (both MPL-2.0), load only when someone makes a clip.

Analytics are off unless the build sets `VITE_POSTHOG_KEY` (the PostHog project token) and `VITE_POSTHOG_HOST`, and the page is served over HTTPS, so local dev servers and score runs send nothing. Production uses `/ingest`: `vercel.json` rewrites it to PostHog's EU hosts, following PostHog's Vercel proxy guide, and Vercel passes the visitor's IP on for PostHog's cookieless hash. The PostHog project needs **Cookieless tracking** turned on under Settings › Web analytics, or it discards the events. Motes then sends a handful of anonymous events: arrival (with its `ref`), the first Listen, 5, 20 and 60 audible minutes, one `engaged_week` per week, and shares. Nothing identifying is sent; PostHog derives a daily, salted visitor hash on its servers. The browser keeps only this week's audible minutes and the week it first listened; that record expires thirteen months after the first week and is never extended. Motes sends nothing when Global Privacy Control or Do Not Track is on, or after the listener presses **Stop counting my listening** on How Motes is made, which also deletes the record and remembers the choice (`motes-counting`). This follows the audience-measurement exemptions (CNIL, the Dutch Telecommunicatiewet, UK PECR Schedule A1) rather than a consent banner; Germany's TDDDG has no such exemption. Fonts, illustrations and piano samples are bundled locally; the page makes no font-service requests.

## Listen

Choose **Warm lofi** or **Dreamy synthwave** under **Sound & motion → Music style**. **Drums** is a separate On/Off choice for either style. Both preferences are remembered. Switching styles gently fades to a new musical hour while the scenery keeps its place in the evening; changing styles while paused stays paused. Synthwave starts without downloading piano samples. If a switch to lofi cannot load its piano, the current music continues and selecting lofi again retries.

**Listen** starts the radio. **Next track** moves to another arrangement. **Sound & motion** controls music and scene sounds separately, offers a version without drums, places scene sounds for **Speakers** or **Headphones** (**Listening on**), and freezes scene motion without stopping the music. Preferences stay in this browser. **Find a place** changes scenery; the current song finishes and the next one belongs to the new edition. The date control revisits a day. **Share** passes the current place on: send a link, or make a 15-second vertical clip of its arrival-to-evening light with its music. **Just the scene** hides the controls; Escape restores them. In Chrome and Edge on a computer, **Keep this place in a small window** floats the living painting in a small always-on-top window with its own Listen button, so the place stays in the corner of the screen while you work; the page keeps every control, and Bring it back (or closing the window) returns it.

**Scene sounds** put you in the place, heard from where its painting's viewer stands, from CC0 field recordings ([provenance](public/audio/ambience/README.md)). Neon rain has rain all round on the garden, on the tea-house roof above to the left and on the pond ahead, drips from the eave, the gutter running over now and then, and the city far off to the right. The station has wind in the snowy trees, the clock and a hissing lantern above to the left, a peal or a dog carried up from the village now and then, and the evening train, which runs in from the left, waits and pulls away to the right. Golden hour has the meadow all round, the big tree's leaves above to the right, the pond lapping below, a blackbird in the tree, by the arch and down the valley, bees by day giving way to crickets, and house martins calling as they cross the sky. The last chapter has the bay washing on the rocks below, the harbour town's evening far off to the right, the curtain stirring close on the left, the moored boat's chains, a bell buoy out on the bay, gulls, and a boat's engine along the horizon. Each bed plays from two readings of its recording that swap with an equal-power crossfade every 6–22 seconds; spots recur with small changes of pitch, level and place. All of it comes from the day's seed, so an hour never loops and nothing takes randomness from the audio clock. Levels follow the place's evening light and hold after hours. With **Headphones** sounds are placed binaurally (HRTF); **Speakers** pulls them a third of the way toward the middle, and changing it crossfades the place into its new space. Moving events (the train, the boat, the birds) travel the path the picture draws, from the same plan, Halloween's included. Recordings load the first time a place is played; until then, or if they fail (the panel offers Try again), the place's quieter synthesised bed plays. Nothing plays before Listen.

The shelter-and-mote logo, warm brown radio, amber playback button and cream settings panels give every place the same welcoming interface. Original SVG brand masters live in [public/brand](public/brand/README.md); the self-hosted Nunito Sans and EB Garamond fonts retain their [licenses and sources](public/fonts/README.md). Desktop, phone and short landscape layouts keep the listening controls within reach.

Each lofi Listen session unfolds over an hour: eighteen connected songs, six chapters, related keys and a return to the opening theme. Every song is planned before it is played: one of four shapes (a 64-bar beat tape, a 56-bar hook, a 72-bar long form, a sparse 48-bar nocturne), a hand-picked four-bar chord loop with a contrasting middle, a two-bar theme that is stated, answered, echoed and brought home note for note, and its own comping, kick-and-bass and drum feel. Neighbouring songs never share a shape, loop, comp pattern or groove; about a third of the hour is in minor keys, including both nocturnes. Upright and softened felt piano give way to mellow electric keys and occasional mallet melodies. After the hour, gentler new arrangements continue without a hard stop. The piano uses local CC0 Kawai upright recordings; electric keys and mallets are synthesized. See [audio provenance](public/audio/README.md).

In lofi, piano, melody, bass and drums share one swung performance grid. Kick accents follow the bass, backbeats sit slightly behind the shared pulse, and restrained hat patterns leave space for the piano. The short kick and filtered percussion stay soft; piano echoes follow the track tempo.

Synthwave has its own composer: warm detuned pads, plucked arpeggios, mellow lead hooks, rounded pulsing bass and soft electronic drums on a straight pulse. Four song families alternate across eighteen tracks: arpeggio-led night drives, bass pulses, spacious drifting pads and lead melodies. Eight authored chord loops, six hook rhythms and four arpeggio patterns give songs their identity; contrasting sections and deliberate space shape 64-, 80- and 96-bar forms. Tempos are scaled together to keep the hour exactly 3,600 seconds, with the opening theme returning at the end and quieter fresh themes after hours. All synthwave sounds are generated locally with Web Audio; no new recordings, services or downloads are needed.

A dedicated Web Audio look-ahead clock schedules music independently of rendering: 2.5 seconds ahead in a visible tab and 6 in a hidden one, whose timers may be throttled. Hiding the tab stops visual rendering while audio continues; browser or operating-system suspension can still interrupt playback. Controls and media-session playback actions support pause/resume. Failed sample loading is visible and retryable.

On browsers supporting the Audio Session API, Listen requests the music playback category before starting audio so iOS Silent Mode does not mute the radio. Older iOS versions without that API may still require Silent Mode to be turned off.

## Finding a place to listen

Three static listening guides introduce Motes through a particular use: [reading](https://motes.sh/listen/reading/), [rainy work](https://motes.sh/listen/rainy-work/) and [winter study](https://motes.sh/listen/winter-study/). Each has practical sound suggestions, plain answers and a direct link to its place. They reuse the existing paintings and typefaces, load no player or audio code, and work without JavaScript. Their small pageview script uses the same privacy-aware measurement as the radio; place arrivals carry a guide reference.

`src/share/pages.ts` supplies all nine canonical pages and their previews to the build and sitemap. Listening guides live in `listen/` as Vite HTML entries. After changing them, run `npm test`, `npm run build` and `node scripts/verify-discovery.mjs` for production routes, no-script navigation, mobile layouts and accessibility. The score also scans each reading page and every sitemap preview.

## Living scenes, daily editions

The four paintings are authored assets, not new AI images generated each day. Each date changes the selected place and its seed for music, weather intensity, wind, light and event timing. Water reflections move; rain makes ripples, snow drifts, steam curls above cups, butterflies and distant birds pass through. A tap inside painted water makes a ripple. Reduced-motion preference starts with the scene still, independently of the radio.

The same date and place reproduce the same starting edition. An open session receives a quiet invitation at midnight instead of an abrupt change. Visiting today's edition resets to the daily place. Choosing a place moves to that place's own page, which pins it and carries its own link preview. Examples: `/?day=2026-09-17`, `/places/last-light-station/?day=2026-09-17`. Older `?scene=snow` links still open the place.

Listening gradually deepens the light, changes the weather and warms windows. A train briefly visits the snowy station, a small boat crosses the bay, birds and butterflies pass through the meadow, and a shower passes over the city. These moments belong to the hour rather than repeating every few seconds. A separate clock counts actual listening time: Pause holds it, Next changes only the music, and Still freezes only the picture. The clock continues during normal background listening and starts fresh on arrival in another edition, while the current song finishes naturally. After the hour, the scene stays in its evening state.

A phone or a portrait tablet shows about a quarter of each painting's width. There the frame also travels once across the painting on that clock, too slowly to see, from the view on arrival to the warmth by the settled evening: the stone lantern in the meadow, the cafe window at the station once the evening train has gone, the armchair on the coast once the sun has. Wider screens keep one framing. The words over the picture (the place's title and subtitle, and the tagline) step back a few seconds into listening and return on pause.

From 24 to 31 October, by the local date, every place is a **Halloween edition** with its own pair of authored paintings: an arrival with unlit jack-o'-lanterns and autumn colour, and an evening where they glow and a harvest moon rises with bats. They are composition-matched edits of the place's paintings, so masks, water and crops line up, and the usual lighting arc carries the place from one to the other; only the visited place's pair loads. The words turn seasonal after half an hour, with "Happy Halloween." on the 31st. The music opens and closes the hour in minor with a written Halloween motif, a creeping figure in both styles, and adds vibes and one more minor song; after hours returns to ordinary themes. Everything else about the edition (place, seed, weather) is what that date would otherwise be, and ordinary days compose exactly as before: `tests/halloween.test.ts` pins their fingerprints.

From 19 to 31 December, Last light station keeps **midwinter**: its own authored pair, in which someone at the café has hung a paper chain of old railway tickets in the window and left a brown-paper parcel on the ledge beside the cup, tied with the blanket's wool. Nothing else in either painting differs from an ordinary day. A place is in season only when it has that season's paintings, so the other three places are untouched, and the station's words, weather and music are the date's own: `tests/midwinter.test.ts` pins both.

Every place has a matched evening painting. Over roughly fifty minutes, the sky, distance, sheltered foreground and water change at their own pace:

- **Neon rain:** bright blue clouds give way to indigo, with neon and lantern reflections across the darkening rooftop pond.
- **Golden hour:** the sunlit clearing becomes a blue, lantern-lit evening. Pollen fades, butterflies settle and fireflies appear.
- **Last light station:** the last pink leaves the mountains; snow and valley settle into winter blue around amber cafe windows and platform lamps.
- **The last chapter:** the sunset and its reflection fade together into a silver-blue bay, leaving warm reading light and harbour windows.

Water animation samples the changing painting, so reflections follow the sky. Local lamps and scene captions follow each place's lighting arc. These are four original compositions with four additional lighting states, not eight separate places. Paintings load when their place is visited; revisits reuse the decoded images, and only the active place keeps a full-size composite. If evening artwork fails, the original remains visible with a retry action.

The painting masters and their exact generation prompts live in [art/scenes](art/scenes/ARTWORK.md); they are not served. [How Motes is made](https://motes.sh/made/) (`made/index.html`) tells visitors the same story plainly: the live-composed music, the paintings made with an AI image tool, what the code animates, what is measured and the licences. Keep it true whenever one of those changes. Every painting is served with the **Motes finish**, one painting pass in code (a soft brush, shared inks, a glow round the lights and a faint paper grain), so the places look painted and read as one set; a few paintings also carry a colour key of their own beneath it (`KEYS` in `scripts/finish.py`). Each ships in two tiers: base (1672 wide) paints first everywhere, and desktop screens whose painting covers more device pixels than that then load full (3840) for the arrival and evening together. Paintings load on demand and crossfade between places. Each browser receives AVIF or WebP, whichever is the lighter it can decode. The evening painting waits until the arrival painting has loaded. If an image fails, sound and controls remain available with a retry action; a full tier that fails just leaves base on screen.

After changing a painting:

```sh
uv run scripts/finish.py          # the finish, both tiers, into .cache/scenes/finished/
node scripts/encode-scenes.mjs    # AVIF/WebP for both tiers, thumbnails, link-preview cards, made-page pictures, app icons
```

`finish.py` upscales the full tier with Real-ESRGAN on the local GPU (Vulkan). On first use it fetches the official portable build, checks its SHA-256 and keeps it in the gitignored `.cache/tools/`; upscales are cached in `.cache/scenes/upscaled/`. `encode-scenes.mjs` refuses to run on a missing or stale finish. Both take painting names to do only those; a named encode leaves the thumbnails, cards, made-page pictures and icons as they were. A seasonal painting that differs from the everyday one by a few objects is laid over its master by `scripts/lay-objects.py`, described in [ARTWORK.md](art/scenes/ARTWORK.md).

The scene paints at a steady 30 frames a second, 60 during crossfades and ripples. A still picture is redrawn only when something about it changes, so a tab left open for hours stays light. A hidden tab paints nothing, unless the place is in its small window: then painting follows that window, which keeps the scene's one canvas, so nothing is drawn twice.

## Code

| Module | Responsibility |
| --- | --- |
| `src/scenes/edition.ts` | Scene catalogue, validated local dates, deterministic daily atmosphere, the Halloween and midwinter seasons, their paintings and Halloween's words |
| `src/scenes/renderer.ts` | Paintings, water, light, weather, small events, transitions and ripples |
| `src/scenes/cover.ts`, `src/scenes/framing.ts` | Cover crops, and each place's frame journey across its painting on narrow views |
| `src/scenes/frame-budget.ts` | Steady, smooth and still frame rates |
| `src/scenes/small-window.ts` | The small window (Document Picture-in-Picture): moves the scene's canvas in and back, with its Listen button |
| `src/scenes/painting-source.ts` | Painting names, the base and full tiers, the upgrade rule and the AVIF → WebP fallback |
| `src/share/pages.ts`, `vite.config.ts`, `public/robots.txt` | Per-place pages with their own link previews and captions, built beside the home page; the made page's preview; `sitemap.xml` and the site name for search |
| `made/` | How Motes is made: a static reading page with no app bundle, linked from the place browser |
| `src/share/link.ts` | Share links and messages for the current place |
| `src/clip/` | Clip timeline, offline music, overlays, H.264/AAC encoding and the export job |
| `src/measure/` | Weekly engaged listening, visit milestones and cookieless PostHog events |
| `src/scenes/session-effects.ts` | Gradual evening light, train, boat, birds, butterflies and fireflies |
| `src/scenes/scene-light.ts` | Lighting arcs and spatial masks for all four places; cached painting compositing |
| `src/scenes/meadow-light.ts` | Meadow timing for sunlight, lantern light and fireflies |
| `src/session/environment.ts` | Listening-time clock independent of track skips and rendering |
| `src/session/session.ts` | Deterministic hour-long arrangement, chapters and environmental timeline |
| `src/music/composer/` | Pure, deterministic song planning (forms, loops, rootless voicings, themes) and realisation of piano, bass, melody and drums on one swung grid |
| `src/music/sound.ts` | Upright/felt piano, electric keys, mallets, bass, drums, reverb and the synthesised atmosphere |
| `src/music/ambience.ts`, `src/music/ambience-maps.ts` | Recorded scene sounds: loading, beds, spots, panning, the evening arc, and each place's sound map |
| `src/music/synthwave/` | Authored synthwave vocabulary, deterministic song planning/composition and synthesized voices |
| `src/music/audio.ts` | Playback clock, track continuity, loading, volume and lifecycle |
| `src/main.ts`, `src/style.css` | Listening interface, daily navigation, preferences and accessibility |

The organism simulation, names, stats, experiments, lenses, save/rewind tools and all previous renderers have been removed. Git history preserves the earlier direction.

## Verify

```sh
npm test
npm run build
node scripts/verify-scenes.mjs
node scripts/verify-music.mjs
node scripts/verify-ambience.mjs
node scripts/verify-ios-audio.mjs
node scripts/verify-mix.mjs
node scripts/verify-mix.mjs synthwave
node scripts/verify-synthwave.mjs
node scripts/verify-synthwave-sound.mjs
node scripts/verify-sessions.mjs
node scripts/verify-small-window.mjs
node scripts/verify-framing.mjs [directory]
node scripts/verify-clip.mjs
node scripts/capture-frames.mjs <day> <place> <directory> [minute ...]
node scripts/compare-cpu.mjs <rounds> <label=url> [<label=url> ...]
node scripts/render-clip.mjs [day] [place] [style]
node scripts/render-music-preview.mjs [seconds] [out.wav] [seed] [place] [index] [style] [--headphones] [--scene-only] [--no-spots]
node scripts/encode-ambience.mjs
```

`encode-ambience.mjs` rebuilds the scene recordings in `public/audio/ambience/` from their CC0 sources (downloaded once into `.cache/ambience/` and checked by hash). `verify-mix.mjs lofi rain` measures one place while calibrating.

The two clip scripts need installed Chrome and ffmpeg/ffprobe on the PATH; clips land in `captures/clips/`.

`verify-framing.mjs` checks the travelling frame on a phone and a portrait tablet, fixed framing on wide views, reduced motion, Still, and the caption and tagline stepping back while listening. It also lays out two sheets for judging a retuned journey by eye, in the directory it is given (`captures-framing/` by default): `phone-hour.jpg`, each place on a phone at minutes 0, 17, 33 and 50, and `phone-settled-before-after.jpg`. The journeys' numbers are in `src/scenes/framing.ts`.

`capture-frames.mjs` takes frames of one place on one day at chosen listening minutes, on four desktop sizes and a phone, for looking at before a visual change ships: `node scripts/capture-frames.mjs 2026-12-19 snow captures/frames 0 30 55` (set `MOTES_URL` for a site other than the dev server at 127.0.0.1:5175). `VIEWS=phone,laptop` keeps it to those views and `ENGINE=webkit` uses the engine Safari is built on (`npx playwright install webkit` first). It works on the live site too: Listen is never pressed and nothing is counted.

`npm run score` scores a change against the gates in [GOAL.md](GOAL.md): CPU in both music styles against a YouTube lofi stream (and again in a 2560×1440 window, where the full painting tier is drawn), first load on a slow phone, accessibility and link previews. `npm run score -- --full` also runs every check above. The CPU gate opens visible Chrome windows; installed Chrome is preferred. `--day 2026-10-31` measures CPU on another edition's day, and `--evening` holds the picture at its settled evening, so `npm run score -- --day 2026-10-31 --evening` prices the Halloween edition at its heaviest. The gate's window is too wide for a frame to travel, so a change to narrow views is priced with `compare-cpu.mjs`: it measures a listening phone-sized tab on two served builds in turn, `node scripts/compare-cpu.mjs 2 before=http://127.0.0.1:5195 after=http://127.0.0.1:5196` (`HEADED=1` for a visible Chrome window on the graphics card, as the gate has it; `VIEW=desktop` for the gate's own window). On a machine someone is using, `NODE_OPTIONS="--import ./scripts/mute.mjs"` in front of any check keeps its browsers silent.

Browser checks need Playwright Chromium (`npx playwright install chromium`). Scene/session checks use port 5175, overridable with `MOTES_URL`; music checks start their own temporary server. Checks cover all four scenes on desktop and phone, both painting tiers (files, the upgrade at 2560×1440, phones staying on base, late and failed full tiers), canvas sizing after a late viewport change with no window resize, intermediate/evening artwork, daily revisiting, control panels, pause (including song boundaries), retry for every evening asset, navigation during loading, bounded painting caches, preferences, visibility events, session continuity and bounded voice resources. The preview script renders a stereo WAV and reports peak/RMS/clipping; it takes duration, output path, seed, scene and zero-based track index arguments.

Technical audio checks establish playback and signal health, not a claim that every generated track meets someone's musical taste. The listening experience remains the quality bar.

The preview command accepts an optional style argument: `node scripts/render-music-preview.mjs 90 captures-synthwave/arpeggio.wav 20260928 rain 0 synthwave`. Indices 0, 1 and 2 preview the arpeggio, pulse and drift families. A final `halloween` argument renders the Halloween hour: `node scripts/render-music-preview.mjs 75 captures-music/halloween.wav 995008447 meadow 0 lofi halloween`. The synthwave browser check covers style loading failures, late requests, rapid switching, pause/resume, independent scenery time, preference migration and desktop/phone controls.

The synthwave sound builds from wide detuned pads into a rolling sixteenth-note bass gallop, arpeggios and electronic drums, with a thicker chord layer entering as the hook develops. Pads sustain across chord changes; four decaying dotted-eighth echoes carry the arpeggios, lead and chord accents between attacks. Filter brightness opens through the arrangement. A dedicated stereo chorus, a hall reverb keeping the first two seconds of its long decay, and a gated snare room give it its night-drive character. Notes at one tempo share one set of short mono delay stages; pause and switching fade it, so queued echoes are cancelled, and later notes start a fresh one. `node scripts/verify-synthwave-sound.mjs` checks the rendered tail, stereo width, headroom, timed repeats, cancellation, shared echoes and continuity at chord changes.

The mix check renders isolated music and atmosphere stems for all four scenes, with and without drums, across all four instrumental colours and the quietest late-session arrangements. At default levels and maximum weather gain, atmosphere must stay at least 18 dB below both the quiet opening and the theme in these fixtures. Scene-specific attenuation applies beneath the slider, so saved preferences receive the same calibration. Player and offline previews share the same defaults.

## Licences

- **Application code:** [AGPL-3.0](LICENSE). Code published up to and including commit `abf0a44` was dedicated to the public domain (CC0) and remains so.
- **Music engine** (`src/music/`): [MIT](src/music/LICENSE), so radio can be embedded elsewhere with a credit line.
- **Paintings, masks, evening arcs and the Motes identity** (`art/scenes/`, `public/scenes/`, `public/brand/`): all rights reserved, to the extent rights exist. The Motes name and logo are covered by [TRADEMARKS.md](TRADEMARKS.md).
- **The clip encoder uses Mediabunny (MPL-2.0)** and, where a browser lacks native AAC, `@mediabunny/aac-encoder` (MPL-2.0, a WebAssembly build of FFmpeg's LGPL AAC encoder).
- **Third-party assets keep their own licences:** the piano recordings are CC0 ([provenance](public/audio/README.md)) and the fonts use the SIL Open Font License ([sources](public/fonts/README.md)).

Contributions need a contributor licence agreement; see [CONTRIBUTING.md](CONTRIBUTING.md). Illustration prompts and piano provenance accompany their assets.
