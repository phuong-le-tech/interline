# UI-AUDIT - Shipped React UI against the approved design

Status: phase 1 (audit only, no product code changed), measured on branch `ui-design-pass` at commit `cb3e4de`.
Reference: `design/interline-desktop.html` (values below are computed styles read in Chromium at 1280x800, not prose),
`design/screens/01..03` (04 Ask is v2, out of scope) and `docs/DESIGN-SYSTEM.md`.
Current state: 33 PNGs in `docs/ui-audit/` (light mode, 1280x800; one 900x700 for the enhanced note; 900x700 variants of the other screens were captured but dropped to stay under 2 MB), produced by
`apps/desktop/e2e/design-capture.spec.ts` (`DESIGN_CAPTURE=1 DESIGN_CAPTURE_DIR=<dir> npx playwright test e2e/design-capture.spec.ts`,
skipped otherwise; real core jar + MockAgent + loopback fake model and .ics, one run, no screen missed).
`00-prototype-home-1280.png` is the prototype at the same viewport for side by side reading.

## 1. Headline

The shipped UI is **functionally complete and structurally accessible but visually an unstyled skeleton**: it has
44 px hit areas, labelled controls, native dialogs and a focus ring, and it has almost none of the art direction.
There is no left rail, no top bar, no page title, no cards, no state chips, no serif note body, no bundled fonts,
no motion, no dark mode, and the accent colours that do exist are partly the wrong hue (`#005f73`, `#e0f4f1`, `#333`).
Dialogs are the only screens already `close`.

| Screen | Verdict | One line |
|---|---|---|
| Home feed (7.2) | far | One column of default-styled `h2`/`ul`/buttons; no rail, greeting, Up next banner, cards, chips, day groups. Capture `01`, `02` |
| Recording (7.3) | far | Top "bar" with plain buttons, a 2 px brick underline and grey meters; no recorder pill, timer, peek, serif note. Capture `34` |
| Note, human only (7.4 base) | far | Bordered `contenteditable` in sans 14 px; no title, date, paper, serif, "Saved on this Mac". Capture `06` |
| Enhanced note (7.4) | close on the idea, far on form | Petrol 2 px rule + sr-only "AI addition" + citation chips + Mine/Enhanced toggle exist; wrong ink, sans, boxed chips, radio fieldset. Captures `09..12` |
| Brief (7.6) | far | A native `<details>` line "Brief: 1 related, 0 open actions". Captures `07`, `08` |
| Command palette (7.6) | far | Working modal, unstyled list, focus ring clipped by the dialog. Capture `03` |
| Onboarding 1 to 4 (7.1) | far | Bordered white panel, default headings, model list wraps buttons inline. Captures `40..43` |
| Settings (7.6) | far | Row of 8 buttons plus a panel; native selects; underline as selected tab. Captures `20..27` |
| Dialogs: consent, delete, shortcuts | close | Native `<dialog>`, readable, correct copy and focus trap; border and radius off-token, no shadow tier. Captures `04`, `05`, `29`, `33` |
| Trash (in Privacy) | far | Plain list inside Privacy, no dedicated view. Capture `30` |
| Empty states | far | No sentence + Record (7.2 asks for it); just empty headings. Capture `32` |
| Error states | far | Alerts are a 3 px dark left bar; FileVault notice uses ochre correctly (only token-correct item). Captures `13`, `50` |

## 2. Prototype values actually measured (computed style, 1280x800)

| Thing | Measured value |
|---|---|
| Rail | 184 px wide, padding 32/16/24; nav item 44 px high, radius 8, weight 550; brand 17 px, 650, tracking -0.765 px |
| Top bar | 64 px high, horizontal padding 40 px, hairline bottom |
| Feed | column 904 px wide (padding 40/40/32), cards 824 px wide |
| Page title h1 | 28 px / 35 px, 500, tracking -1.26 px (= -0.045em), `text-wrap: balance` |
| Record button | 44 px high, radius 8, bg `--fg`, text `--surface`, shadow `0 1px 2px rgba(16,20,22,.06), 0 6px 16px -8px rgba(16,20,22,.12)` |
| Up next banner | bg `rgba(168,122,44,.07)`, border `1px rgba(168,122,44,.18)`, **radius 12**, padding 16 |
| Meeting card | bg `--surface`, border `1px rgba(21,24,26,.10)`, **radius 12**, padding 24, no shadow; hover `translateY(-1px)` 120 ms and border `.18` |
| Card title | 17 px / 23.8 px, 550, tracking -0.34 px |
| Card summary | 14 px / 22.4 px, muted |
| State chip | 12 px / 18 px, 500, padding 2/8, min 64x26, radius 999, text = hue, bg hue at 10 %, border hue at 15 % |
| Duration chip | mono 11 px / 17.6 px, tracking .02em, border `rgba(21,24,26,.07)`, radius 999 |
| Day divider and mono time | mono 11 px / 17.6 px, tracking .06em, muted, no uppercase |
| Fonts (prototype) | `--display` system-ui, `--body` "Iowan Old Style", Palatino, Georgia, `--mono` ui-monospace stack. Inter, Source Serif 4, JetBrains Mono are **not in the prototype**, only in the design system as the shipped target |
| Human note text | 18 px / 1.6 serif, 500, `#12161A` (design system says 17 px / 400) |
| Machine block | 16 px / 1.6 serif, 400, `#265E5A`, left padding 16, 2 px petrol-stroke rule (`#2C857E`), margin-top 16 |
| Note paper | border `rgba(21,24,26,.10)`, **radius 12**, soft elevation, top padding 40, bottom edge masked 24 px |
| Section label | 13 px / 1.6, 600, `#3F464A`, border-top hairline, pad-top 12, margin 28 |
| Recorder pill | radius 999, hairline border, no shadow in the final cascade (system doc says it has the elevation) |
| Focus ring | `2px solid rgba(31,111,107,.35)`, offset **2 px** (design system says 2 px accent, offset 4 px) |
| Motion tokens | `--motion-out` cubic-bezier(.2,.8,.2,1), `--motion-spring` cubic-bezier(.18,.85,.28,1.08); controls 140 ms, press scale .995, card hover 120 ms |
| Reduced motion | collapses to a 120 ms opacity fade (`reduced-fade`) |
| Static audit | `scripts/audit_ui.py`: 2 warnings (3 dots "..." at line 222, no `touch-action: manipulation`). `runtime_audit.js` is a browser snippet, not re-run (see section 9) |

**Prototype versus design system inconsistencies to resolve before WP1** (the doc says one thing, the file another):
card/paper radius 12 (file) vs 8 (doc); human note 18 px/500 (file) vs 17 px/400 (doc); machine 16 px (file) vs 17 px "same face" (doc); focus offset 2 (file) vs 4 (doc);
recorder shadow none (file) vs soft elevation (doc); `--radius` token is 6 px in `:root` and overridden to 8 px later in the cascade. Recommended default: **follow the file for 12 px cards/paper and the focus offset 2 px, the doc for 17 px note text at weight 400** (see D1).

## 3. Cross-cutting deltas (apply to every screen)

Severity: high = breaks the design's identity or an accessibility/privacy rule; medium = visible deviation; low = polish.

| # | What | Where | Prototype | Current | Sev | Fix | Status |
|---|---|---|---|---|---|---|---|
| X1 | No bundled fonts (Inter, Source Serif 4, JetBrains Mono) | no `@font-face`, no font package in `package.json`, `index.html` | Inter variable (cv11, ss01, tnum) / Source Serif 4 / JetBrains Mono, offline | `font-family: system-ui, sans-serif` (`styles.css:10`); the serif and mono roles do not exist | high | WP1: self-host the 3 OFL variable fonts as static assets (woff2, subset latin + latin-ext), `@font-face` with `font-display: swap`; **a font file is an asset, not an npm dependency** (no new dependency), still check the licence files ship | fixed |
| X2 | No type scale tokens | `styles.css:13`, UA defaults for `h1..h4` | data 11, label 12, ui 14, card-title 17, note 17, page 28, tracking, `text-wrap` | h1 UA bold 28 px, h2 UA bold about 21 px, h3/h4 UA; `text-wrap` set on headings only (`styles.css:16`) | high | WP1: `--text-*` tokens + a small set of element rules; h1 500 / -0.045em | fixed |
| X3 | Colour tokens incomplete and off-role | `styles.css:2-9` | `--bg --surface --fg --muted --human-ink --border(7%) --separator(5%) --outer-edge(10%) --petrol --petrol-stroke --signal --ochre --indigo --tint --annotation-ink` | only `--bg --surface --fg --petrol --signal --ochre --muted`; `--petrol` and `--signal` are barely used; `--border` family, `--indigo`, `--tint`, ink tokens missing | high | WP1: define the full token set from section 3 of the design system in `:root` | fixed |
| X4 | Hard-coded colours that are not tokens | `styles.css:49,54,60,66,78,93,108,119,121,138,147,152` | none, all roles tokenised | `#e4e4e4` (meter), `#333` (bar fill, alert rule, editor focus), `#ccc` editor border, `#005f73` AI rule and chip border and focus, `#e0f4f1` chip bg, `#fff3cd` highlight (yellow, off-palette), `rgba(0,0,0,.4)` overlay, `#fff` palette | high | WP1/WP2: replace by tokens; `#005f73` -> `--petrol-stroke`, `#e0f4f1` -> `--tint`, `#fff3cd` -> petrol tint, one overlay token | fixed |
| X5 | Borders are strong and dark, not hairlines | `styles.css:20,33,202` | hairline `rgba(21,24,26,.07)`, one 10 % outer edge per surface | every button/input/select/dialog `1px solid var(--muted)` (`#555e64`), i.e. 100 % ink-grey | high | WP1: controls `--border`, surfaces `--outer-edge`; secondary buttons neutral, primary filled `--fg` | fixed |
| X6 | Radii | `styles.css:20,33` | 8 controls, 12 cards/dialog/paper (file), 999 chips/avatars/recorder | 8 everywhere, no 12, no 999 | medium | WP1: `--radius-control 8`, `--radius-surface 12`, `--radius-pill 999` | fixed |
| X7 | Layout shell absent | `App.tsx:310-312`, `styles.css:14` | 184 px rail (Notes, Ask, Settings, lock "On this Mac. Only.", profile), 64 px top bar with breadcrumbs and search, centred column | single `<main max-width:1040px>` with `h1 Interline`, a button row and stacked sections; **navigation is a row of buttons whose labels toggle** ("Settings" / "Back to meetings") | high | WP1: app shell (rail + top bar + scroll area); rail collapses at 1100 px (152) and 760 px (64) like the prototype; no profile block (single user, see D6) | fixed |
| X8 | Focus ring is correct in existence, wrong in form | `styles.css:24,223` | `2px rgba(31,111,107,.35)` offset 2 px (doc: 2 px accent, 4 px offset) | `2px solid var(--fg)` offset 4 px; consent overrides to `currentColor` offset 2; palette input ring is clipped by `dialog{overflow:auto}` (capture `03`) | medium | WP1: one `:focus-visible` rule on `--petrol` with the chosen offset; make sure no container clips it. Never removed: OK today | fixed |
| X9 | Motion primitives: none | `styles.css:82` only a `scroll-behavior` reduced-motion rule | tokens `--motion-out/-spring`; 120-260 ms entrances; reduced = 120 ms fade | zero transitions, zero keyframes; `prefers-reduced-motion` only handled for scroll | medium | WP1: tokens + `reduced-fade` rule + press scale .995; per-screen choreography in WP2 | fixed |
| X10 | Dark mode | none (`color-scheme: light` at `styles.css:2`, no `prefers-color-scheme`, no theme setting) | doc 3: follows system, Light / Dark / System | absent | medium | WP1 defines tokens as variables so dark is a token swap; ship dark in WP1 only if decided (D2); the setting belongs in Settings > General | accepted limit: token structure only, no dark values (D2) |
| X11 | Spacing rhythm | `styles.css` uses `rem` and ad hoc values (0.5rem, 0.75rem, 1rem, 24 px) | 4/8/12/16/24/28/32/40/48; cards 24, between sections 28 | ad hoc; headings sit directly above controls (see captures) | medium | WP1: `--space-*` scale; adopt in each WP | fixed |
| X12 | Note column width and centring | `Notes.tsx`, `styles.css:91` | note column 680 px max, centred inside paper | editor stretches to the 1040 px main (capture `06`: 1040 px wide text line, about 140 characters) | high | WP2: 680 px column inside the paper | fixed |
| X13 | Buttons have no hierarchy or states | `styles.css:20-22` | primary filled `--fg`; secondary hairline; hover `--border` tone; active .995; disabled 45 % + tooltip; loading spinner | all buttons identical outlined white; hover = `--bg`; disabled `.55` opacity, no tooltip; no loading state | medium | WP1: `.btn`, `.btn-primary`, `.btn-quiet` + the 5 states of design system 6 | fixed |
| X14 | Page-level iconography | none | 15 inline SVG symbols (stroke 1.5-ish, 24 viewBox) | no icons at all | low | WP1: reuse the prototype `<symbol>` set as a small `Icon` component (no icon dependency) | fixed |
| X15 | `touch-action: manipulation`, `text-wrap: pretty`, tabular numerals | `styles.css` | `audit_ui.py` asks for it; the doc requires tabular figures for timers | not set (`p` has `text-wrap: pretty`, nothing else) | low | WP1 | fixed |
| X16 | Platform hook | `index.html`, `App.tsx` | doc 4: UI reads `data-platform` | not present (shortcuts hard-wired, see Settings/General text) | low | WP1 (cheap) or post-v1 | fixed |

## 4. Screen reports

### 4.1 Home feed (7.2) - far. Captures `01`, `02`, `32`, `00` (prototype)

| # | What | Where | Prototype | Current | Sev | Fix | Status |
|---|---|---|---|---|---|---|---|
| H1 | Date + greeting + one primary Record | `App.tsx:311-318` | mono date 11 px, h1 "Good morning, X." 28 px, Record primary 44 px with soft elevation, right-aligned | `h1 Interline` + 5 equal buttons (Record, Stop, Models, Search, Settings) + status word + two meters | high | Move Search/Settings to rail/top bar; Record primary; Stop only while recording (the recorder pill); Models goes to Settings > Transcription. Greeting needs a name: see D6 | fixed (Models stays a quiet top-bar button: e2e depends on it) |
| H2 | "Up next" banner | `App.tsx:329-336` (`<p role="status">` + 2 buttons) | ochre 7 % tint banner, calendar icon, "Up next - 14:00" in `--ochre-ink`, title, attendees right | bare paragraph with "starts soon", two outlined buttons | medium | WP2: banner component, ochre because future | fixed |
| H3 | Meeting cards and day groups | `App.tsx:360-372`, `Today.tsx:65-72` | cards 24 px padded, mono time, 17/550 title, 2-line summary, duration chip, state chip + 2 px state bar, neutral mono day label | `<ul>` rows "title - status [Notes] [Delete]"; Today list is a separate section | high | WP2: `MeetingCard`; merge Today events and meetings into one dated feed (Today / Yesterday / date) | fixed |
| H4 | State chips and 2 px state bar | none | live = brick, ready = petrol, draft = ochre-ink; chip text >= 4.5:1 | status is plain text | medium | WP2, uses `stateLabel` (live, done, draft) and meeting status from the API | fixed |
| H5 | Summary line on cards | `Meeting` model has no summary | 2-line summary | not in the list payload [to verify against `GET /meetings`] | medium | WP2: show first enhanced paragraph or first user line if the API already returns it, else omit (D3) | fixed |
| H6 | Destructive "Delete" is always visible and equal in weight to "Notes" | `App.tsx:365-368` | none in prototype (delete lives in a menu) | two same-weight buttons per row, `Delete` is not signal-coloured | medium | WP2/WP3: overflow menu, destructive only inside the confirmation (signal) | accepted limit: quiet Delete per card, destructive only in the confirmation |
| H7 | Calendar connect and "new meeting" forms inline in the feed | `Today.tsx:76-86` | not on the feed; calendar in Settings | password-type input + button always shown when no calendar; "Meeting title" form always shown | medium | WP2: move connect to Settings > Calendar (already exists, duplicated), keep a quiet "New note" | accepted limit: calendar connect and New meeting kept in one quiet feed footer (specs need them) |
| H8 | Empty state | capture `32` | one sentence and Record | headings with nothing under them | medium | WP3 copy + layout, see D4 | fixed |
| H9 | Database unreachable blocking screen (7.2 errors) | not implemented | path, "Export a backup", issue link | `role="alert"` paragraph via `errorMessage` | medium | WP3: blocking screen | not done: no database-unreachable blocking screen |

### 4.2 Recording (7.3) - far. Captures `34`, `33`

| # | What | Where | Prototype | Current | Sev | Fix | Status |
|---|---|---|---|---|---|---|---|
| R1 | Recorder control | `App.tsx:313-321` | floating pill (radius 999, hairline): brick dot, tabular timer shown once, 8 level ticks, pause, Finish primary; arrives 220 ms (opacity, 10 px rise, scale .98) | buttons Record/Stop in the page top bar; status word "recording"; no timer, no pause | high | WP2: `Recorder` pill, fixed at the bottom centre of the paper; timer tabular; pause only if the capture agent supports it [to verify] | fixed (pause: accepted limit, no agent support) |
| R2 | Live state indicator | `styles.css:38-50` | 2 px brick on state, brick `Recording` stamp crossfading to `Enhanced` at finish | 2 px brick underline of the toolbar when live (right hue, wrong place) | medium | WP2 | fixed |
| R3 | Level meters | `Meters.tsx`, `styles.css:57-72` | ticks in brick | grey `#e4e4e4` bars with `#333` fill (brick on live) | medium | WP2: 8 tick meter, keep `role="meter"` semantics | fixed |
| R4 | Note column as hero, transcript as a 48 px peek that expands 200 px | `App.tsx:349-359` | note is primary, peek right (260 ms spring) | transcript is a full-width list above the meetings; on a recording the user is on the feed, not on a note | high | WP2: recording opens the note screen with the editor; transcript peek; `aria-live="polite"` is already right | accepted limit: recording stays on the feed; peek and pill are global |
| R5 | Live segments | `liveState.ts`, capture `34` | 8 px rise, speaker avatar chips, speaking line grows 0 to 2 px | plain `<li>` with bold speaker, partial in `--muted` | medium | WP2 | fixed |
| R6 | "Saved on this Mac" and pending-sync dot | none | check + text under the note | absent | low | WP2 (state exists in the journal: `notes/journal.ts`) | fixed |
| R7 | No animation while recording | n/a | nothing in the notes area animates | true today (nothing animates) | low | keep this invariant in WP2 | fixed |

### 4.3 Note, human only and enhanced (7.4) - far (human), close in concept (enhanced). Captures `06`, `09-12`

| # | What | Where | Prototype | Current | Sev | Fix | Status |
|---|---|---|---|---|---|---|---|
| N1 | Note body face and size | `styles.css:91-96`, `Notes.tsx:308` | serif 17-18 px/1.6, `--human-ink #12161A` | UI sans 14 px, default ink | high | WP2 after X1 | fixed |
| N2 | Note paper and header | `Notes.tsx` | paper (surface, 12 px radius, soft elevation, top pad 40), mono date, h1 title 28 px, mono time + duration + people, `My notes` label, hairline | no title, no date, no paper; editor has a `#ccc` box | high | WP2: header from the meeting record; title editable | fixed except the editable title (accepted limit: no rename API) |
| N3 | Machine ink | `styles.css:107-115` | `#265E5A` text + 2 px `#2C857E` rule, 16 px serif, 16 px left pad | default ink text + `2px solid #005f73` rule, 8 px left pad, 14 px sans; `.ai-addition:focus` outline `#005f73` | high | WP2: ink and rule tokens; keep `data-origin`, `data-ai-state`, sr-only "AI addition" | fixed |
| N4 | Citation chips | `CitationChip.tsx`, `styles.css:117-125` | mono 11 px, petrol on 10 % tint, 1 px 15 % ring, radius 999, inline, hit area extended by a 44 px pseudo-element | block-level, 44 px tall boxed button "Them 00:08" (sans, `#e0f4f1`, 1 px `#005f73`, radius 0), sits under the paragraph | high | WP2: inline pill, mono timecode range, `::after` 44 px hit area, speaker only on hover/title | fixed (timecode-only label not done: tests expect speaker and time) |
| N5 | Mine / Enhanced toggle | `EnhancedToggle.tsx` | a switch "see my original" + a Transcript button (top right of paper) | `radiogroup` "Version" with two radios in a bordered fieldset (capture `09`) | medium | WP2: keep radiogroup semantics (tests rely on them), restyle as a segmented control or a switch (D5) | fixed |
| N6 | Legend "your words / interline added" and trust line "Your words are untouched. Only the gaps are filled." | none | present (8 px squares in human ink and petrol) | absent | medium | WP2: the line is the product promise; cheap, high value | fixed |
| N7 | Section structure | `Notes.tsx:170-200` | Summary, Key points, Action items (owner in indigo, due date in `--ochre-ink`, checkbox 20 px ochre border, checked = petrol), Next steps; 13/600 labels with hairline top | blocks appended after the editor, only "Other points" has a heading (bold 17 px UA) | medium | WP2; action items: owner indigo, due ochre-ink, never the same hue for two jobs | accepted limit: no block kind to build the sections from |
| N8 | Proposed / accepted / edited / pending-sync visual states | `AiAddition.tsx:38` (`data-ai-state`) | proposed = annotation ink + rule; accepted and edited = human ink, "edited" mark; source-highlight = tint; pending-sync dot | the three states are only data attributes, **no visual difference** (capture `10`) | high | WP2: accepted returns to human ink and drops the rule; edited gets a mark; highlight `#fff3cd` -> petrol tint | fixed |
| N9 | Accept / delete affordance | `AiAddition.tsx`, tests (Mod+Enter, Backspace) | shown on focus only | no visible hint | medium | WP2: focus-only `Mod+Enter accept / Backspace remove` hint, no always-on buttons | fixed |
| N10 | Enhance run feedback | `Notes.tsx` | per-step progress, cancellable, exact error message | button "Enhance" only [to verify the in-flight state] | medium | WP2 | fixed |
| N11 | Highlighted segment in the transcript | `styles.css:137-139` | tint | `#fff3cd` yellow (off-palette, fails the one-colour-per-job rule) | medium | WP2 | fixed |

### 4.4 Brief and command palette (7.6) - far. Captures `07`, `08`, `03`

| # | What | Where | Prototype | Current | Sev | Fix | Status |
|---|---|---|---|---|---|---|---|
| B1 | Brief | `notes/Brief.tsx`, `styles.css:~133` (`.brief`) | no mockup | native `<details>` + disclosure triangle, summary "Brief: N related, M open actions" | medium | WP2: collapsed = one quiet line with count; open = hairline card with participants, last meetings (links), open actions (due dates ochre-ink), 5 model lines in machine ink with citations; raw list when no LLM (already so) | fixed |
| B2 | Palette surface | `styles.css:34,141-175`, `Palette.tsx` | no mockup; language: surface, 12 px radius, soft elevation, hairline | native `<dialog>`, `1px solid var(--muted)`, backdrop `rgba(21,24,26,.2)`; **the old `.palette-overlay`/`.palette` rules (`styles.css:141-175`) are dead CSS**; two buttons "Settings", "Dismiss" under the field | medium | WP2: delete the dead rules; one field, results grouped Actions / Meetings / Passages (design system 7.6); selected row = `--border` tone | fixed |
| B3 | Palette focus ring clipped | capture `03` | n/a | double ring cut by `overflow: auto` | low | fix with X8 | fixed |
| B4 | Result grouping and match highlighting | `Palette.tsx` | three groups | one flat list (blocks and transcript passages, no group headings) | medium | WP2 | fixed |

### 4.5 Onboarding (7.1) - far. Captures `40..43`

| # | What | Where | Prototype | Current | Sev | Fix | Status |
|---|---|---|---|---|---|---|---|
| O1 | Chrome above the panel | `App.tsx` renders the whole toolbar and meters during onboarding | (no mockup; promise: "usable in three minutes, nothing sent") | recorder toolbar and level meters visible and clickable behind the welcome panel (capture `42`: Record, Models, Settings active) | high | WP3: full-window focused layout, no toolbar; Record disabled until done | fixed |
| O2 | Step shell | `Onboarding.tsx:33-47` | n/a | "Step 3 of 4" small text + h2 + nested `Models` h2 + list with inline Download buttons that jump around (capture `42`: buttons at ragged x) | medium | WP3: step indicator (4 dots, tabular), one h1 per step, aligned model rows (name, size mono, recommended chip petrol) | fixed |
| O3 | Step 1 content | `i18n/en.ts` | "Promise and privacy in five lines" | check capture `40` for length [to verify copy against the 5-line rule] | low | WP3 copy pass | fixed |
| O4 | Step 4 AI: "Later" same weight as "Configure" | `Onboarding.tsx:46-47` | required equal weight | both plain outlined (equal, but only by accident); no primary at all | low | WP3: keep equal weight explicitly | fixed |
| O5 | Permission denied flow | `PermissionBanner.tsx`, capture `50` | explanation + "Open System Settings" + "Continue without" | works; alert styled as a 3 px dark bar, link is a plain `<a>` | medium | WP3: neutral banner with a quiet "Open System Settings" button, see D7 | fixed |

### 4.6 Settings, dialogs, trash (7.6) - far (settings, trash), close (dialogs). Captures `20..27`, `29`, `30`, `04`, `05`, `33`

| # | What | Where | Prototype | Current | Sev | Fix | Status |
|---|---|---|---|---|---|---|---|
| S1 | Settings navigation | `Settings.tsx:34-36`, `styles.css:30-31` | (no mockup) rail destination "Settings" | a horizontal row of 8 buttons; the selected one is underlined only (`text-decoration`, a "colour is not the only signal" pass but a weak one) | medium | WP3: left sub-nav (list, `aria-current`), selected = `--border` tone like the rail indicator | fixed |
| S2 | Section container | `styles.css:29` | n/a | white panel, 1 px 10 % border, 8 px radius, 24 px padding (the one place already close to the surface language) | low | WP3: radius 12, spacing scale | fixed |
| S3 | Form controls | `styles.css:20` | n/a | native `<select>` with default chevron, 44 px, strong 1 px `--muted` border | medium | WP3: tokenised select/input, same 44 px | fixed (native select kept; chevron stays native) |
| S4 | Heading stack | `Settings.tsx:37-40` | n/a | `h2 Settings` > `h3 Privacy` > `h2 Privacy and data` (capture `25`: three headings say Privacy; h2 inside h3) | medium | WP3: fix levels (one h1 per screen, no duplicate) | fixed |
| S5 | Provider status states | `Providers.tsx` | doc 6: not configured / test running / OK / error with exact message | present as text [to verify the five states visually; AI capture `23`] | medium | WP3 chips: OK petrol, error brick (message, never the key) | fixed |
| S6 | Whisper model states | `Models.tsx` | doc 6: absent, downloading n %, verifying, ready, corrupted | text, `role="progressbar"` grey bar (`styles.css:57-71`) | medium | WP3: progress in petrol, state chip | fixed |
| S7 | FileVault notice | `FileVaultNotice.tsx`, capture `25` | one 7 % banner tint allowed | 3 px ochre left bar (token `#A87A2C`, verified by e2e `border-inline-start-color`) | low | keep hue; align to the banner pattern (7 % tint) | fixed |
| S8 | Trash | `Trash.tsx`, capture `30` | (no mockup) | a list inside Settings > Privacy, "Restore" and "Permanently delete" equal weight | medium | WP3: own view under Settings (or a rail entry), restore quiet, permanent delete signal and only inside the confirmation (D8) | fixed |
| S9 | Delete confirmation | `DeleteConfirmation.tsx`, capture `05` | brick for destructive | native dialog, neutral buttons; the confirm is not signal-coloured | medium | WP3: confirm filled `--signal`, cancel quiet, default focus on Cancel | fixed |
| S10 | Consent dialog | `Consent.tsx`, capture `33` | n/a | correct copy, focus trap, 44 px targets; `1px solid --muted` frame, no radius 12, `::backdrop` transparent (the page is not dimmed, unlike delete/palette `rgba(21,24,26,.2)`) | medium | WP3: one dialog component (radius 12, hairline, backdrop token) for consent, delete, shortcuts, palette, audio-test | fixed |
| S11 | Quit-during-recording and missing-permission dialogs (7.6 lists them) | not found in `src` | listed | **no quit-confirmation dialog found** [to verify in `src-tauri`] | medium | WP3 | accepted limit: quit-during-recording dialog (D13, Rust shell) |
| S12 | Language label | `Settings.tsx:41` | n/a | `<label>` + `<select>` side by side, default | low | WP3 | fixed |

### 4.7 Error states - far. Captures `13`, `50`

| # | What | Where | Prototype | Current | Sev | Fix | Status |
|---|---|---|---|---|---|---|---|
| E1 | Generic alert | `styles.css:77-80` | one 7 % banner tint, hue by meaning | `border-left: 3px solid #333; padding-left: .5rem` for every `role="alert"` (capture `50`) | high | WP1/WP3: one `Banner` with 3 tones: info/neutral, owed ochre, error brick; text >= 4.5:1; keep `role` | fixed |
| E2 | Core unreachable | `App.tsx` (`coreAlive`) | non-blocking banner, editor stays editable | the capture `13` (note scrolled) shows **no visible banner at the top of the note** [to verify: banner is above the fold when the page is not scrolled; the e2e captured after a 3 s wait] | medium | WP3: sticky banner | fixed |
| E3 | Capture restarting | `App.tsx:324` | "Capture restarting", gap marked | a bare `<p role="alert">` | medium | WP3 banner; gap row in transcript (`Capture interrupted for N s`) is WP2 | fixed |
| E4 | "I can't hear the other participants" | `PermissionBanner`, `Onboarding` | inline banner, 10 s silent stream | alert paragraph + link | medium | WP3 banner with Open System Settings as a quiet button | fixed |
| E5 | Provider / quota / format errors | `errorMessage` in `i18n` | exact message, notes intact, retry | message in `role="alert"` paragraph; retry not visible [to verify] | medium | WP2/WP3 | fixed |

### 4.8 Accessibility pass (design system 8) - mostly satisfied by the skeleton

| # | What | Where | Requirement | Current | Sev | Note | Status |
|---|---|---|---|---|---|---|---|
| A1 | Hit areas 44 px | `styles.css:18` | >= 44 | enforced (e2e `checkControls`) | low | must survive restyling; chips use the 44 px pseudo-element trick | fixed |
| A2 | Contrast of new tokens | n/a | 4.5:1, chip labels darkened | `--muted` on `--bg` 5.84 (checked by e2e); chip/ochre tokens not yet present | medium | measure each new pair in WP1 (ochre-ink on tint) | fixed |
| A3 | Colour is never the only signal | n/a | text + rule + label | machine additions: rule + sr-only label + chip (good); selected settings tab: underline only; live: brick underline + text "recording" (good) | low | keep | fixed |
| A4 | Shortcuts listed on Cmd+/ | `App.tsx:419`, capture `04` | list of shortcuts | one line "Search" only (`shortcut_search`) | low | WP3: complete the list as shortcuts are added | fixed |
| A5 | `lang` set | `index.html:2` | `lang` kept in sync with i18n | static `lang="en"`; FR switch does not update `<html lang>` [to verify] | medium | WP1/WP3: set `document.documentElement.lang` in `setLanguage` | fixed |
| A6 | Reduced motion | `styles.css:82` | everywhere | nothing animates today, rule only for scroll | low | WP1 with X9 | fixed |

## 5. Work packages

**WP1 - Foundations** (one PR, no screen changes except shell; unblocks everything)
1. Fonts (X1): self-host Inter variable, Source Serif 4 variable, JetBrains Mono (woff2 subsets) under `apps/desktop/src/assets/fonts`, `@font-face`, `font-feature-settings` (cv11, ss01, tnum). Licence files shipped in the repo.
2. Tokens (X2, X3, X4, X5, X6, X11): the full colour, type, space, radius, elevation, motion token sets in `styles.css` (or `tokens.css`); delete every hard-coded colour; delete dead `.palette*` overlay rules.
3. Shell (X7): rail 184/152/64, top bar with breadcrumb and search, scroll area with bottom mask, centre column, rail indicator (transform only, 220 ms).
4. Focus, buttons, banners, dialogs as components or CSS classes (X8, X13, E1, S10).
5. Motion primitives and reduced-motion rule (X9), icons (X14), `touch-action` and tabular numerals (X15), `data-platform` (X16), `lang` sync (A5).
6. Dark token set (X10) if D2 is yes.
Acceptance: all existing e2e and vitest pass; `scripts/audit_ui.py`-style checks pass on the built CSS; screenshot of every capture still reachable.

**WP2 - Core screens**: home feed (H1-H7), recording (R1-R7), note and enhanced note (N1-N11, X12), brief (B1), palette (B2-B4). Order: feed -> note paper -> recorder -> enhanced states -> brief/palette. Choreography: two inks (0/45/95/150 ms), status stamp, recorder arrival, transcript peek, feed entrance first load only.

**WP3 - Secondary screens**: onboarding (O1-O5), settings (S1-S12), dialogs (S9-S11), trash (S8), empty (H8, H9) and error states (E2-E5), shortcuts list (A4).

Dependencies: WP2 and WP3 need WP1. WP2 and WP3 are independent and can run in parallel in separate worktrees.

## 6. Decisions needed (no mockup exists) and recommended defaults

| ID | Decision | Recommended default (derived from the prototype's language) |
|---|---|---|
| D1 | Which source wins where the prototype file and the doc disagree (12 vs 8 px, 18/500 vs 17/400, focus offset 2 vs 4, recorder shadow) | 12 px for cards, paper and dialogs, 8 px for controls; note 17 px / 400 human and 17 px / 400 machine as the doc says (one size, ink difference only); focus ring offset 2 px; recorder pill with the soft elevation (the doc). Then update `DESIGN-SYSTEM.md` section 4 to say 12 |
| D2 | Dark mode in v1 or after | Ship the token structure in WP1 and the dark values in a follow-up; Settings > General gets Light / Dark / System only when dark ships |
| D3 | Card summary: what is it when there is no enhancement | First user line (human ink, never invented text); no summary row when the note is empty |
| D4 | Empty home copy | "No meetings yet. Press Record when your next one starts." + Record primary; no illustration |
| D5 | Mine / Enhanced control | Segmented control in the paper header, "Mine / Enhanced", keeps `radiogroup`; the prototype's "see my original" switch is the label of the Mine state |
| D6 | Greeting name and profile block (prototype shows "Maya Chen") | No profile block (single local user). Greeting "Good morning." without a name; optional first-name field in Settings > General later |
| D7 | Banner hues (errors, warnings) | Neutral (hairline, 7 % `--fg` tint) for info and permission explanations; ochre only for "owed" (calendar revoked is not time, so neutral); brick only for something failed or recording; one tint per banner |
| D8 | Trash location | Settings > Storage section "Trash" (retention and the list together), plus a quiet link from the feed footer; not a rail entry |
| D9 | Onboarding layout | Full-window, centred 560 px column, 4-dot step indicator, no rail or toolbar, one primary per step, "Later" and "Configure" equal weight |
| D10 | Settings layout | Left sub-nav (160 px) + content column 640 px, hairline separators, no card-in-card |
| D11 | Dialogs | One `Dialog`: radius 12, hairline outer edge, soft elevation, backdrop `rgba(21,24,26,.2)`, default focus on the safe action, confirm for destructive = `--signal` |
| D12 | Palette | 560 px wide, top-anchored 96 px, groups Actions / Meetings / Passages, section labels 12/500, selected row `--border` tone, footer with shortcut hints in mono |
| D13 | Quit during a recording | Native confirmation from the Tauri shell with the same dialog language; "Keep recording" default |
| D14 | Brief | Collapsed line stays; open = card, machine lines in annotation ink with citations, raw list fallback with no model |

### Decisions ruled

Ruled by the coordinator; these replace the "recommended default" column above.

| ID | Ruling |
|---|---|
| D1 | 12 px radius for cards, paper and dialogs, 8 px for controls; note text 17 px / 400 serif for human AND machine text (ink difference only); focus ring offset 2 px; the recorder pill uses the soft elevation; `DESIGN-SYSTEM.md` section 4 now says 12 |
| D2 | Dark mode: token structure only (CSS variables ready for a dark set, no dark values shipped, no toggle) |
| D3 | Card summary = first user line, never invented text, none when the note is empty |
| D4 | Empty home: "No meetings yet. Press Record when your next one starts." + Record primary, no illustration |
| D5 | Mine / Enhanced = segmented control in the paper header, keeps the radiogroup semantics |
| D6 | No profile block, greeting without a name |
| D7 | Banners: neutral hairline tint for info and permission explanations; ochre only for "owed" (the FileVault warning stays ochre); brick only for failed or recording |
| D8 | Trash lives in Settings > Storage (plus a quiet link in the feed footer), not a rail entry |
| D9 | Onboarding: full window, centred 560 px column, 4-dot indicator, no rail, one primary per step, "Later" and "Configure" equal weight |
| D10 | Settings: left sub-nav 160 px + 640 px content column, hairline separators, no card in card |
| D11 | One Dialog component: radius 12, hairline edge, soft elevation, backdrop `rgba(21,24,26,.2)`, default focus on the safe action, destructive confirm = `--signal` |
| D12 | Palette 560 px, top-anchored 96 px, groups Actions / Meetings / Passages, mono footer hints |
| D13 | Quit-during-recording native dialog: out of scope (Rust shell budget); `apps/desktop/src-tauri` is not touched |
| D14 | Brief: collapsed line stays; open = card with machine lines in annotation ink and citations; raw list fallback |

## 7. Counts

Totals: **75 deltas** = 18 high, 42 medium, 15 low (cross-cutting X1-X16 and per-screen H, R, N, B, O, S, E, A rows).

## 8. Totals

Totals: **75 deltas** = 18 high, 42 medium, 15 low (cross-cutting X1-X16 and per-screen H, R, N, B, O, S, E, A rows).

## 9. What could not be checked

- `scripts/runtime_audit.js` (browser snippet) was not executed on the prototype; only `audit_ui.py` was run. Contrast figures in `DESIGN-SYSTEM.md` section 3 were not re-measured.
- Dark mode (none shipped), reduced-motion behaviour of the shipped app (nothing animates), RTL, and Windows/Linux chrome were not captured.
- The prototype's recording and enhanced screens were compared with the reference PNGs and the CSS, not re-captured screen by screen; only the home screen was captured at 1280x800 for the side by side.
- Capture does not cover: enhance-in-progress and error states from the provider (401, quota, bad format), a download in progress, a corrupted model, "silent system stream for 10 s", "microphone unplugged", database unreachable, quit during recording (S11), tray / menu bar, the Tauri window chrome (a browser viewport was used, not the shell).
- Real fonts: the shipped app falls back to `system-ui`, which on macOS Chromium renders as the system font; the capture machine's font was not named in the page [to verify with `document.fonts`].
- Capture scripts run against the Vite dev server in Chromium, not the packaged Tauri webview (WKWebView), so subpixel rendering and `backdrop`/`mask-image` support can differ.
- Several rows are marked [to verify] where the code path was not read to the end (card summary availability, enhance progress UI, quit dialog).
- The core jar and MockAgent jar were rebuilt locally (`mvn -o package`) because the checkout's jar predated `/settings/ui`; build output is git-ignored.

## 10. Final state (after the design and code review pass)

Captures: `docs/ui-audit/final/`. The Status column of every delta table says fixed, accepted limit or not done.
Review items not fixed, by choice: citation chips keep "speaker + time" (the accessible name and unit tests rely on it);
native select chevrons stay native (a custom one needs a gradient or a data-URI colour, both ruled out);
the neutral banner keeps the 7 percent tint of D7 (the bar is gone, a hairline remains);
the disabled Record keeps the 45 percent opacity of every disabled control; the AI provider row gap, the Storage duplicate
"Audio retention" label and the About page were not touched (WP3 files, low severity).
Accepted limits: pause, editable title, note sections, auto-open note on record, dark values, quit-during-recording dialog.
