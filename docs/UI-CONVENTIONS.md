# KinderCore — UI conventions

> Maintained by the **`ui-ux-designer` agent** (`.claude/agents/ui-ux-designer.md`). This is *how we build UI in
> this codebase* — the concrete palettes, components, layouts and copy. The *principles* behind it live in
> `.claude/skills/design-guidelines/SKILL.md`: Apple HIG for behaviour, Stripe for look, states and copy, and the
> **`apple-design` skill for feel only** — press feedback, motion and Reduce Motion. It does not decide looks (no
> materials, type, colour, background or layout from it — user, 2026-12-30: "I found that using apple design skill, the
> ui not nice"); what was already built under it is kept (the glass tab bar, the tap feel, the Home tidy-ups).
> **The box below is the user's own rules and wins over all of it.** Code is the fact: if this disagrees with what the shared components do, this is wrong.

## Non-negotiables
- Font Awesome solid only — no emoji, no other icon set.
- No hover lift (no `translateY`, no growing shadow); `cursor: default` on disabled controls — never `not-allowed`.
- `DeleteDialog` / `ConfirmDialog` for hard-to-undo actions — never `confirm()`.
- Every change works at phone width; Back goes where the person came from.
- Buttons stay disabled until the form is valid; never silently change what the user typed.
- No "what this page is" subtitle under a title.
- No advice or policy lines on form fields — a label, at most a short placeholder, and real errors (user, 2026-12-23; §7).
- Icon buttons side by side each have their own real box on touch, 44 × 44 with no overlap: the invisible touch area (`main.tsx`) lets the later button take the earlier one's taps.
- **No bottom sheets on a phone** — short content or a choice: a pop-up centred on screen; longer, a form, tabs or steps: a new page (user, 2026-12-30; overrides Apple's sheets; §5 "Phone pop-ups").
- Never hide a filter or picker because it has 0–1 choices — show it (one choice: still pickable; none: disabled) with a visible reason (user, 2026-12-06; §6, which lists the few exceptions, e.g. the user's own for Our culture's language switch).
- No dark mode — the app is light only.

## 1. Two audiences, two looks

| | **Admin desktop** | **Staff app (teacher mobile)** |
|---|---|---|
| Where | Navbar areas, Settings, HRMS, Operation, Analysis, Tools | `/teachers/:id/…` (Home, Timetable, Notices, Career, Pay, Rewards…) and any page at phone width |
| Behaviour rules | HIG macOS (pointer, keyboard, ≥ 28 px targets) | HIG iOS (touch, ≥ 44 px targets) — but centred pop-ups or pages, never bottom sheets (§5 "Phone pop-ups") |
| Page background | `#f8fafc` | violet wash on a phone (`#ede9fe` easing to `#f5f3ff`, never grey — `components/common/teacherPageBg.ts`, applied by the layout; user, 2026-12-30, turning down Apple's grey) — **in the staff view at every width** (ADR 0094; built on dev 2026-12-31, not released: `teacherPageBg(staffView)`, the layout's `.teacher-wash` when `teacherSurface`); the manager view stays `#f8fafc` |
| Font | `system-ui, sans-serif` | `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif` — both the platform font (decided 2026-12-30) |
| Accent | indigo `#5a67d8` (soft `#eef2ff`) | violet `#7c3aed` (soft `#ede9fe`; text-size accent `#6d28d9`) |
| Text | slate (§2) | plum / ink / dusk — `staffTheme.ts` `STAFF` (§2 "The staff app's colours") |
| Body text | 13 px | 15–17 px |
| Page title | 24 px bold (20 px on a phone) | `STAFF_H1`: 30 / 800 plum on a phone, 24 wider |

**Staff font** (decided 2026-12-30): the system font — Nunito was never loaded, so iPhones showed
Arial. Every staff page uses the stack above (*being replaced across the staff pages, 2026-12-30*); never add a web font.
Staff pages show their title at desktop width too (Home included, from 2026-12-30), at the size in the row below.

**A staff page at computer width** (audit 2026-12-31; most pages already do this):
- **Column:** one centred column, **640** wide. Home is 760 (its tile grid). A form is up to 960, two columns from 1200
  (§3 "A form fits a 13-inch laptop").
- **Padding:** 28 top, 32 sides.
- **Title:** `STAFF_H1` at 24.
- **Same look as the phone:** STAFF tokens, `STAFF_CARD` groups, the staff `SegmentedControl`, `StaffStateCard`. Never
  the admin look because the window is wide.
- **Pages still off** (*to fix*):
  - Onboarding: the title is staff, the progress card and period cards still the admin look (`MyOnboardingPanel.tsx`,
    `components/onboarding/PeriodCards.tsx`).
- *Fixed on dev 2026-12-31, not released:* Guides and the guide page at every width; My profile, Report a bug, Request a
  feature (staff tokens, 640); `STAFF_H1` 30 → 24 from 768 in one place; 640 columns; the violet wash at every width;
  28 px content top (`App.tsx`); no footer in the staff view. Then (reviewed 2026-12-31): the staff search field
  (`StaffSearchField`, §5 "Fields and pickers") on Guides, How to earn, Nominate, Find a colleague and a notice's read list; the Mission
  board (`career/StaffMissionBoard.tsx` — rows open `MissionDetailPopup`; HR's `?view=hr` keeps the old board); Skill badges
  (`SkillBadgeTile`, below); Grow my pay (the `GrowStaffLook` context — HR's `/teachers/:id/compensation` keeps the admin
  look); Notifications (switch rows); Career journey (the winding trail at every width, `layout="trail"` — HR's page keeps
  its framed timeline, the user's choice).

**Two views on one bar, on a computer** (*built on dev 2026-12-31, reviewed, not released* — `components/common/ViewSwitch.tsx`, `Navbar.tsx`; BR-VIEW-2, 4, 5, 7, 12, 13, 17;
replaces the phone-width column agreed earlier that day). For a **linked account**, from 768 px wide:
- **The page decides the view** (`isTeacherSurface`).
  - A staff page is the **staff view**: the bar shows only the staff links (`STAFF_LINKS`, as built).
  - Any other page is the **manager view**: only the admin menus, exactly as an unlinked account with the same access
    roles gets them (no `teacherId` special cases).
  - Staff pages keep their full-width desktop layout.
- **The right cluster** is `[view ▾] [bell] [avatar chip]` in every tier, 10 apart (`styles.right`; swapped from bell-first
  by the user, 2027-01-01). The account menu is unchanged. **It is the
  same width in both views and every tier**, so switching never moves the bell or the switch (review 2026-12-31: the
  manager view stepping down to compact moved the bell 81 px): for a linked account the avatar chip is the circle only
  (the name is in its menu), and the switch keeps its icon in every tier. Only the left-hand links react to the fit.
- **The view switch:**
  - A bordered pill: 32 high, radius 999, `1px rgba(255,255,255,0.32)`, 13 / 600 white.
  - It shows `faIdBadge` **"Staff view ▾"** or `faBriefcase` **"Manager view ▾"**, the icon in every tier.
  - Its width is fixed to the wider label, so the bell never moves.
  - Hover `rgba(255,255,255,0.12)`, open `0.18`, a white focus ring. **Every control on the bar keeps a white ring in
    the staff view too**: the staff violet ring (`main.tsx` `.kc-staff :focus-visible`) is about 1.6:1 on the bar's
    `#5a79c8`; the white panels under it keep the violet.
- **Its menu:**
  - The bar's `profileMenu` panel, right-aligned, 208 wide.
  - Two `menuitemradio` rows in a fixed order, Staff view then Manager view, 34 high (44 on a coarse pointer).
  - A `faCheck` `#5a67d8` on the current view.
  - Keyboard as `RowMenu`: opening focuses the checked row; Escape returns focus to the trigger.
  - Choosing the current view only closes it.
  - Staff view goes to `/teachers/:id/home`; Manager view goes to the admin start page, not `/manage`.
- **Where the switch shows:**
  - On own staff pages: only when the person has something to manage.
  - On an admin page: always (the way back for someone with nothing to manage).
  - Never for unlinked accounts or on View Staff App.
- **☰ tier (768–1023):** the switch stays on the bar, before the bell (the bell is last; the avatar is in the drawer).
  The drawer holds only the current view's links, then the account part.
- **Below 768:** unchanged (⋯ → "Manager view"; the Manager view header).

Pay surfaces may add gold accents — and show **real money only** (no points or scores on salary screens; no estimate shown
as RM — §5 "Team pools on Pay").

## 2. Colour

- **Neutrals carry the page:** background `#f8fafc`, cards `#ffffff`, hairlines `#e2e8f0` / `#eceef2`, text `#0f172a`
  (strong) · `#334155` / `#475569` (body) · `#64748b` (secondary — the lightest allowed for small text).
  These are the **admin** neutrals; staff pages use the set below.
- **The staff app's colours** (the v4 look, decided 2026-12-31 — Home's pass b, then Timetable, Notices, Ranking, Guides
  and the Rewards pages; one copy, `components/common/staffTheme.ts` `STAFF`; admin screens never import it). A staff page's
  own palette points at these — never its own copy of a shade (known debt: older staff pages still hold slate; move them
  when touched):

  | Token | Value | For |
  |---|---|---|
  | `plum` | `#2E1065` | titles, headings, names, unread titles, glyphs on glass (15.2:1) |
  | `ink` | `#3B3355` | body text, read titles, times (11.7:1) |
  | `dusk` | `#57506B` | secondary text, meta, hour labels (7.6:1 white, 6.4:1 lilac) — the lightest staff text |
  | `violet` / `violetText` / `violetDeep` | `#7C3AED` / `#6D28D9` / `#5B21B6` | fills (white on it 5.7:1) / small accent text, links, Retry (7.1:1) / the tab bar's lit tab |
  | `lilac` / `lilacSoft` | `#EDE9FE` / `#F5F3FF` | soft fills: secondary buttons, icon circles, switch tracks / the softest fill |
  | `track` | `#DDD6FE` | a progress track's empty part (Home's ring and goal track), the owner's plaque edge — never text, never the only sign of a state (1.5:1) |
  | `hairline` | `#F0EBFD` | lines inside white cards |
  | `outline` / `tileFill` | `#E2E8F0` / `#F3F1F8` | an outlined tile's edge (a date that's off or ended) / a quiet tile (an upcoming date) |
  | `chevron` | `#8B84A0` | chevrons and decorative glyphs only, never text (3.6:1) |
  | `amberText` / `amberBg` | `#92400E` / `#FEF3C7` | "Required", the Action required count (6.4:1) |
  | `errorText` / `errorBg` | `#B91C1C` / `#FEE2E2` | a failed load's circle, error lines |

  Status green stays `#047857` (text) and the climber pill `#166534` on `#DCFCE7`; gold stays the High Performer's
  (`teacherPay/benefits/benefitsTheme.ts` `GOLD`).
- **Staff status tones** (decided 2026-12-31, the Around school lists; `staffTheme.ts` `STAFF_STATUS`, staff pages only —
  admin keeps its own status maps, e.g. `facilityLook.STATUS_LOOK`, `PURCHASE_STATUS_LOOK`). Calmer than the admin set:
  red only for a real problem (Urgent), never for "Open".

  | Tone | `fg` / `bg` | For |
  |---|---|---|
  | `waiting` | `#92400E` / `#FEF3C7` (amberText / amberBg) | Open, Waiting for approval, Needs changes |
  | `moving` | `#6D28D9` / `#EDE9FE` (violetText / lilac) | In progress, Parent informed, Approved (a request), In review, On trial |
  | `done` | `#047857` / `#ECFDF5` | Resolved, Bought, Approved (a guide idea) |
  | `off` | `#57506B` / `#F3F1F8` (dusk / tileFill) | Not buying, Withdrawn, Not approved |

  Shown as `StaffStatusLine` where the status is a real sequence, else a pill in the tone (§4).
- **A category's colour as a tile or chip** (notice and guide categories): `components/common/categoryTone.ts` —
  `categoryTone(color)` → `bg` (the colour 14 % on white), `fg` (the colour mixed 50 % with plum — every palette colour
  reaches ≥ 5.1:1 on its own `bg`, so it's safe for 12 px text; the raw colour isn't for amber, lime, green, cyan, teal,
  orange, fuchsia), and for school news `strongBg` (24 %), `tint` (8 %), `tintBorder` (30 %); `categoryToneStyle(color)`
  gives `{ background, color }`. Never `${color}22` by hand (test: `categoryToneContrast.test.ts`).
- **`#94a3b8` is never small text** (2.6:1) — only dividers, disabled state, decorative icons, ≥ 18 px text.
- **One accent per surface** (indigo admin, violet staff app). Other colours mean status only:
  green `#047857` / `#ecfdf5` done · amber `#b45309` / `#fffbeb` waiting / needs attention · red `#b91c1c` / `#fef2f2` problem.
  Status is never colour alone — always with a word or an icon.
  "Now" (a calendar's now-line, a "Now" label) uses the accent, not red. Red means a problem — except **count badges**
  (the bell, the Notices tab): iOS's badge, red `#dc2626`, white 11 px 700, 18 px high, radius 999 (`NotificationBell`
  `s.badge`, text from `badgeText`, "9+" past 9). Only ever on an unread count.
- **A task block never looks like a lesson** (BR-TCAT-18): a subject
  and a task category may share a colour, so the difference is the **pattern and the icon**, in every view where both show
  (Planner Class / Teacher views, the staff day grid — Mine, My team; Home's Next up card was removed, user 2026-12-31). One helper,
  `src/utils/blockFill.ts`: `blockFill(color, isTask)` — lesson = a solid wash `color-mix(in srgb, C 16%, white)`; task =
  `repeating-linear-gradient(135deg, mix 10% 0 6px, mix 24% 6px 12px)` (solid, so hour lines never show through) — and
  `blockEdge(color, isTask)` for a 4 px colour bar (task: `135deg, C 0 4px, mix 35% 4px 8px`). The task's icon leads its title
  and takes the **title's text colour** (never the block colour — a 500-shade on a wash is ~2:1). Secondary text on any block
  fill is `#475569`, never `#64748b` (it drops under 4.5:1 on the darker stripe). The word "Task" is screen-reader text, not
  shown. The Planner's Task view is the exception: its rows are tasks, so blocks are plain in the teacher's colour.
  **On the staff Timetable a task is flat, never striped** (decided 2026-12-31, phone and desktop — Mine, By class, My
  team: `DayCalendar`, `DayList`, `TeacherTimetablePage`): a flat `#F1EEF8` fill (`DayCard.tsx` `C.taskFill`), the 4 px
  left bar in the **category colour** (BR-TCAT-17), the task's icon in `categoryTone(color).fg`, the name ink. A lesson
  is the colour's wash with the same bar, so the fill and the icon tell them apart. The stripes above stay for the
  admin Planner (`WeekTimeline`). The secondary-text rule (`#475569`, or `STAFF.dusk`) holds on the task fill.
  **A personal task is a third look** (*built 2026-12-09, not yet released*; `personal-tasks.md` BR-PTASK-13) — the staff
  member's own plan on the staff day grid (Mine, My team): **no fill** — white `#ffffff`, `1px solid #a78bfa` all round, the
  4 px bar `#7c3aed` (the staff accent; never a category or subject colour, so it's one look for every personal task), and
  `faUser` leading the title in the title's colour. Outline vs wash vs stripes: the pattern tells the three apart, not the
  colour. Screen-reader text "Your task, " (My team: "Their task, "). One copy: `PERSONAL_BLOCK` beside `blockFill` in
  `utils/blockFill.ts`. Only blocks the viewer can open look pressable — the whole block is one button
  (`TeacherTimetablePage.tsx` `Tappable`, class `kc-ptask`): hover `#faf5ff`, pressed `brightness(0.97)`, focus
  `2px solid #7c3aed` drawn **inside** (offset −2; the block clips anything outside) — school blocks stay inert.
- Per-feature palettes in code (e.g. the appraisal `runTheme.ts` `ADMIN` / `TEACHER`) must use these values. Don't
  invent a new `const C = {…}` with different shades (known debt: per-file palettes — reuse an existing one).

## 3. Spacing, type & shape

- Spacing steps only: **2 · 4 · 8 · 12 · 16 · 24 · 32 · 48**. Tight within a group (4–8), generous between groups (24–32).
- **px, not rem — and how we still respect the user's text size** (designer's decision, 2026-12-30): the whole app writes sizes as inline px numbers, and a mix of rem and px would break the one
  scale, so new work **keeps px** on the steps above — no rewrite. Its aim (a bigger text size never breaks the layout) is
  met instead by: **`minHeight`, never `height`, on anything that holds text** (rows, pills, buttons, cards); text wraps
  rather than clips (an ellipsis only on a one-line title with its full text in `title` / the opened view); and every
  layout checked at 200 % zoom. Never set `font-size` on `html` / `:root`. Moving the app to rem is the user's call.
- **The house type scale** — each level is a size, weight, line height and tracking together (as built on Home and the
  staff top bar, and already on the admin analysis titles). Reuse these; don't invent per component, and don't re-type a
  page just to match — apply it to new work and to what a change touches:

  | Level | Staff app | Admin | Leading | Tracking |
  |---|---|---|---|---|
  | Large title | `STAFF_H1` 30 / 800 phone, 24 wider | 24 / 700 (20 phone) | 1.1–1.15 | −0.02em |
  | Section heading (a page's sections) | `STAFF_H2` 20 / 800 | 16–18 / 700 | 1.25 | −0.01em |
  | Group heading (a list's groups) | `STAFF_H3` 17 / 800 | — | 1.3 | −0.01em |
  | Heading in a reading view, a card's big title | 20–22 / 800 | 16–18 / 700 | 1.25 | −0.01em |
  | Body | 15–17 / 400–600 | 13 / 400–500 | 1.45–1.55 | 0 |
  | Caption, meta | 12–13 / 400–600 | 12 / 400–500 | 1.35–1.4 | 0 |
  | Eyebrow (small uppercase group label) | **none on staff pages** — a group is a sentence-case `STAFF_H3` (`<h2>`) | 11 / 700 | 1.3 | +0.06 to +0.09em (e.g. `NoticeParts` `eyebrow` in the admin look) |

  `STAFF_H1`–`H3` live in `staffTheme.ts`, colour plum, margins built in (`0 2px 12px` for H2 / H3). Emphasise with weight
  before size. On the built glass (the tab bar, the top bar's circles) glyphs and labels are plum (§8 "Materials").
- Phone side gutters **16 px** (`.m-pad`); admin pages `24px 32px 48px`, content max-width ~900 px (Settings pages get
  their spacing and 1040 px column from `SettingsLayout` / `.settings-frame` — never set your own).
- **A form fits a 13-inch laptop** (user, 2026-12-23): on desktop a whole form page — title, every field, Save — shows
  **without scrolling in a 1280 × 720 viewport** (a 1280 × 800 screen less the browser's bars; the app's 50 px top bar
  included). Check it with `screenshot.cjs <page> --width 1280 --height 720`, with the most fields the form can show.
  How: the card goes up to **960 wide** (no 680 cap; 960 = the settings column at 1280); **from 1200 px, two columns**
  where fields or groups pair naturally (column gap 48, aligned at the top; a pair inside a column gap 16); below 1200
  and on a phone, one column. Text areas grow to ~6 rows, then scroll inside. Save / Cancel stay at the form's foot.
  A long list of rows (e.g. Set RM values) may scroll; a form's own fields may not. A page that is **one column of rows**,
  each a name with its box at the right (Set RM values), stays **680** — width only helps a form with two columns.
- **One back row per screen** below 1024 px (where `SettingsLayout` draws its "‹ Settings · Earning rules" bar): a settings
  page with its own back row ("‹ Earning rules", 44 high, `useGoBack`) draws it whenever that bar would show, and calls
  `useOwnBackRow(true)` (`settings/settingsBackRow.ts`) so the bar goes. Never two back rows stacked. The same under
  the phone's Manager view header (`ManagerTopBar`, which has ‹): an admin page there draws no "← Back" of its own
  (*agreed 2026-12-31, not built — the school event page, `SchoolEventDetailPage.tsx:48`, still does*).
- Radius: admin — controls 8 px · cards 12 px · pills 999 px. Staff app — `STAFF_RADIUS`: hero 28 (Home's identity card,
  Ranking's Top 4) · group 24 (a card of rows, a state card) · banner 20 (a single-item card: a guide, a news banner, a
  note) · block / tile 14 (calendar blocks, date tiles) · pill 999 (every button, chip, switch, search field). Icon tiles
  on staff pages are **circles**.
- **Hairlines over boxes** — between rows and under sticky bars; shadows only on things that float (menus, pop-ups, the "+" button, tooltips, the
  tab bar) — deeper for a bigger surface (a pill `0 4px 12px rgba(15,23,42,.16)` < a menu `0 8px 24px rgba(15,23,42,.12)` <
  the tab bar's `0 10px 30px rgba(15,23,42,.16)`), never changed on hover or press. The floating tab bar has no hairline (it's a capsule with
  its own shadow, §8 "Materials"); every sticky bar, the collapsed staff top bar included, has one.
- **No hover lift** — no `translateY`, no growing shadow. Hover = tint / background / border, only under
  `@media (hover: hover)`.
- **Press shows at once, on pointer-down** (feel — the apple-design skill): buttons, tiles, chips, icon buttons, compact cards —
  `:active { transform: scale(0.97) }`, `transition: transform 100ms ease-out` (built, without the transition:
  `AchievementStrip`'s badge cards);
  full-width rows and list cards — a tint or `filter: brightness(0.97)` instead (built: `.card-link`, the
  personal-task block); tab bar items — dim to opacity .6, never move (iOS; §5 "The tab bar, redesigned").
  Never a lift or a shadow change. Under Reduce Motion there's **no scale**; the tint / dim / darker icon still
  shows (built so on Home). Use the shared classes (`kc-press`, `kc-press-row`, `kc-press-text`, …): §5 "The staff
  tab pages: the shared feel kit".
- Numbers that line up use `font-variant-numeric: tabular-nums`.

## 4. Use the shared component — don't rebuild it

| Need | Use | Notes |
|---|---|---|
| Confirm a hard-to-undo action | `ConfirmDialog` | Verb button ("Withdraw"), exactly "Cancel" — never `window.confirm()`. `message` may hold a field (a reason): `disabled` keeps the button off until it's valid, with the reason under the field; Return in a text box is a new line, never the confirm. **One exception to "Cancel"** — when the action itself is a cancel, the dismiss button would sit beside its twin: cancelling a school event reads "Keep event" / **"Cancel event"** (red, `cancelLabel="Keep event"`), cancelling a reward "Keep reward" / "Cancel reward". While it saves, `loading` disables both buttons and the confirm says what's happening: `loadingLabel` ("Cancelling…"; default "Working…"). A field in `message` takes the focus on open (a ref + `focus()`), not the dismiss button. A failure that isn't "already done elsewhere" keeps the dialog open with what was typed and a red line under the field. **A third choice** (built 2027-01-01, "Save your ticks for …?"): `altLabel` / `onAlt` / `altDestructive` — never the default; desktop: it sits far left, Cancel and the confirm right; phone: all three stack full width (confirm, third, Cancel). Red third = `#b91c1c` on `#fef2f2`. Three buttons is the most a dialog has |
| Delete something | `DeleteDialog` / `useDeleteDialog()` | Destructive red, not the default. Title `Delete “Name”?` + one line of consequence, button "Delete". Any dependency → the *blocked* state: title `Can’t delete “Name”`, no Delete. Look up dependencies before opening it; the button that opens it reads "Checking…" (disabled) meanwhile, and the pop-up it sits in closes only once the answer is in. A refusal with no list (e.g. the last category) passes `blocked: true` + `blockedHint` — never a made-up "1 category" row. **Blocked because it's on timetables** (`places` + `intro` + `blockedAction`; rows from `pages/planner/plannedWhere.ts` `deletePlaces` / `deleteHint` — BR-PLAN-34; BR-LIST-22/26 reuse it): intro "It’s planned on these timetables:", rows `Published “Term 2”` · `Scheduled “Term 3” · 1 Jan` · `Working copy` · `Draft “Term 2 v2”` with the count right-aligned ("12 times", tabular), in that order, grouped under branch names (headings only when more than one branch; the branch on screen first); the first 5 rows, then "Show all 14". The hint says how to clear them. When one place can be fixed from where you are (the editor's own week), `blockedAction` makes that jump the filled button ("Show in this week") with "Close" beside it; otherwise "Close" alone. **A removal that needs a reason** (built 2026-12-18 — Staff points → a history row's Remove…, `hr/points/StaffPointsPage.tsx` `RemoveDialog`): the component form `<DeleteDialog>` (not the hook — the reason is state), a labelled reason textarea in `extra`, `confirmDisabled` keeping the confirm off until it's filled (a reason past its limit is kept as typed, red, and also keeps it off), `actionLabel` "Remove". While it's off, the line under the field says why — grey `faCircleInfo` "Add a reason. Aisyah sees it." (just "Aisyah sees it." once filled) — and the reason field takes the focus on open. A refusal from the server is an error toast and the dialog stays open. Blocked (`blocked` + `blockedHint`) leaves `extra` out |
| A small form pop-up | `FormModal` | Desktop: Cancel leading, primary trailing, Return / Escape. Escape closes the innermost thing: an open list inside it (`SearchSelect`, `MultiSearchSelect`, a menu) calls `preventDefault()` on its Escape so only the list closes, never the half-filled form. Phone: **always a centred pop-up** (built 2026-12-30; the `phone` prop is deprecated — don't pass it; §5 "Phone pop-ups"). With a `primary` the backdrop doesn't close it (Cancel / Escape only); without one (read-only) the backdrop does. *Built 2026-12-31 (ADR 0091):* a form that keeps a draft passes `onCancel` (personal task, Use a reward) — the Cancel button calls it (it asks first when something is typed, §5 "Half-written staff forms"), and the backdrop and Escape close it through `onClose`, keeping the draft. Something too long for it is a page, not a `FormModal`. `destructive` = red text far left of the footer (confirm it with `DeleteDialog`, after closing the pop-up); `header` = a picker that *is* the title on desktop, a row under the title bar on a phone — in the Planner always `planner/TitlePicker.tsx` (Details → Classes / Subjects / Teachers / Tasks…): the name hugging its ▾ (the "select that must hug the chosen text" pattern below), never a stretched select with the arrow far right, and no caption above it; while the form has changes it reads as plain text (no ▾, no hover) with "Save or cancel to switch task" (12 px `#64748b`; *becomes "Unsaved changes · Discard" with ‹ › beside the picker when the pop-ups stay open after Save — §5 "Edit pop-ups stay open after Save", not built*) on the same line after it on desktop — so the header never changes height — and under it on a phone. Edit pop-ups only — a "New …" pop-up has a plain title, no picker; `notice` = what pressing the primary will cause, shown beside it, never a second dialog — built as a quiet line (12 px, `role="status"`; Confirm event, §6): desktop the footer's leading slot (not shown with `destructive`), phone the strip under the header / tabs, which a `problemText` takes while there is one. The amber warning form of §6 (BR-PLAN-36) is *not in the code yet*; `tabs` = a pop-up's panes and `problemText` = why the primary is off, in words — see §5, §6. `footer` = a question asked in place of the buttons (built 2026-12-23 — the Planner's "Unsaved changes to Aisyah." §5): desktop replaces the footer's contents, phone takes the strip under the header. `secondary` may be `disabled` (shown, `#64748b`, no fade; the reason in `problemText`) and carry an `id`: **when the primary turns off while focused, move focus to what's left** — e.g. Review request's RULE_OFF focuses "Decline…" by that id — never let it fall to the page |
| "Saved" / "Nomination withdrawn" | `useToast().showToast(message, type, link, action)` | Under 4 words; anything needing action is a banner, not a toast. `type` (`ToastType`): `success` (default; dark `#0f172a`, `faCircleCheck` `#4ade80`) · `error` (red `#b91c1c`, `faCircleXmark`, `role="alert"`) · **`info`** (built 2026-12-17, FB-106; dark, `faCircleInfo` `#cbd5e1`, `role="status"`) — a heads-up with nothing to celebrate, e.g. what opening a saved timetable left out or found ("3 blocks are on Aisyah, who has left."). An info toast may run past 4 words, but only when something on screen keeps saying it (the Planner's red chip); 5 s, with its ✕ |
| Loading | `LoadingSpinner` | Page / section / `inline`; on staff pages `delay={250}` |
| A staff page's empty or failed card | `components/common/StaffStateCard.tsx` — `StaffStateCard` (`title`, `body?`, `icon?`, `iconSlot?`, `tone?: 'error'`, `role?`, `titleId?`, `action?` or `children`) + `StaffStatePill` (`variant` `secondary` · `outline`, `busy`, `busyLabel`, `icon?`). Built: Timetable, Notices, Guides, the Rewards pages (`rewardsUi` `LoadState` / `EmptyCard`) | White, `STAFF_RADIUS.group`, padding `32px 16px`, centred; a 56 circle (lilac + violet glyph — or `iconSlot`, any 56 node in its place, e.g. a notice kind's `CategoryTile` 56; `tone="error"`: `errorBg` + `errorText`, `faTriangleExclamation` unless `icon` names another, and announced as `alert`); title 17 / 800 plum ending in a period; `body` 14 dusk; the pill(s) 16 below. Pills are ≥ 44 high, `padding: 0 16px`, 15 / 800 `violetText`: **secondary** (lilac — Retry, Clear search, Show all …) or **outline** (1.5 px violet on white — the create action of "nothing yet", e.g. "Add task" with `faPlus`). `busy`: "Trying again…", `aria-disabled`, dusk, `cursor: default`, still focusable, a second tap does nothing. Feed it from `useFailedLoad` (§6). Admin pages keep their own cards |
| A staff page's list of records (reports, requests, ideas) | `components/common/StaffRowList.tsx` — `StaffRowList` (`label?`) of `StaffRow` (`divided`, `lead`, `trail?`, `to?`), `StaffLeadCircle` (`icon`, `bg`, `fg`), `StaffNote` (`icon?`, `lines?`), `STAFF_ROW_TITLE`, `STAFF_ROW_META`. Built 2026-12-31: Requests, Facilities, Incident log, My guide ideas (teacher look) | One `STAFF_CARD` `<ul>`. A row: padding 16, gap 12, min-height 72, top-aligned; a 44 lead, then title 16 / 700 plum, meta 13 / 500 dusk (2 under), status 8 under. From the second row a 1 px `hairline` from x = 72 (past the lead). `to` makes the whole row a `Link` (`kc-press-row kc-hover-tint kc-focus-in`, trail = a `STAFF.chevron` › 13). A row with actions has a `RowMenu` ⋯ at its top right, its dots level with the title, on every row; only the title line leaves room for it — meta, notes and the row's pill use the full width. **Lead:** a pastel circle in the colour of the page's Home tile (Facilities `#0369a1` on `#e0f2fe`, Requests `#047857` on `#d1fae5`, Guide ideas `#a16207` on `#fef3c7` — glyph only, never text or buttons), or a date tile for a dated log (Incident log: 44 × 44, radius 14, `tileFill`, day 17 / 800 plum over month 12 / 700 dusk). **`StaffNote`** (an office's note, a reason, feedback): 12 above, `8px 12px`, radius 14, `lilacSoft`, 14 / 400 ink; `lines` clamps on an inner block so no part-line shows in the padding. No per-row borders, no separate cards |
| A staff hero card's soft coloured top | `components/common/StaffCoverColour.tsx` — `StaffCoverColour` (`height`, `gold?`) | Violet `#D4C5FC` (gold `#FDE08A`) masked by the S-curve fade (`coverFade`), scaled to `height`; no line, no shadow, `aria-hidden`. Give it a `position: relative` parent and paint over it. Used by Home's identity card (`CardCover`, 156) and My career's hero (184) |
| Progress as a ring round a category tile | `components/career/RingTile.tsx` — `RingTile` (`size`, `icon`, `pct`, `arcColour`, `tile`, `children?` pips) + `RING_TILE_CSS` once per page | Track `STAFF.hairline`, stroke 4, arc from 12 o'clock, tile inset 7; the arc grows in on first paint (none under Reduce Motion). `aria-hidden` — the row names the count. My career's quests (64 featured / 48 rows) and skill medals (64) |
| Where a staff row stands | `components/common/StaffStatusLine.tsx` — `StaffStatusLine` (`step` 0–3, `tone`, `label`, `children?`) | For a status that is a real sequence (an incident, a facility issue, a purchase request): three 8 px dots, 4 apart, filled up to `step` in the tone's `fg`, the rest `STAFF.track`, `aria-hidden`; 8, then the word 13 / 700 in the tone's `fg` — the word always says it. `step 0` = stopped (Not buying, Withdrawn): no dots, the word in dusk. `children` sit 8 after the word (Facilities' "Urgent" pill — white 12 / 800 on `#dc2626`, only while not resolved). Not a sequence (guide ideas) → a pill: 13 / 700, `4px 10px`, the tone's `fg` on `bg` |
| A staff list page's one "add" | `components/common/StaffCreateAction.tsx` — `StaffCreateAction` (`label`, `onClick`), in `RewardsFrame`'s `action` | Phone: the `TeacherFab` "+" (leave `TEACHER_FAB_CLEARANCE + 16` under the list, only while it shows); wider: a violet pill beside the title, `faPlus` 13, 40 high, `padding: 0 20px`. Left out in someone else's app (`OthersAppBand` under the title instead). The empty state repeats it as the **outline** `StaffStatePill` with `faPlus` ("Request an item") |
| A query that failed with nothing to show, and its Retry | `hooks/useFailedLoad.ts` — `useFailedLoad(...queries)` → `{ failed, retrying, retry }` | Check `failed` before `isPending`. `failed` = no data and an error seen (remembered by `errorUpdatedAt`, so the card stays while Retry runs and "Trying again…" shows); data already on screen is never `failed` (§6 "A failed refresh"). Replaces `error={isError}` on staff pages |
| A long list that grows as you scroll | `LoadMoreSentinel` (`components/common/LoadMoreSentinel.tsx`, `onReach`) at the end of the rows — the Notices board, Past notices, the SOP library | Fires 200 px before the end; give it `key={count}` so it fires again if the new rows still don't fill the screen. No "Load more" button, no spinner when the rows are already loaded. Only under the rows — never under an error card |
| An event's date | `schoolEvents/EventDateTile.tsx` (`day`, `size` 36 / 44 / `'board'`, `tone`) — Home's Upcoming events card (44, `accent`; *the card leaves Home — §5 "Upcoming events on the board", designed 2026-12-30, not built*), the admin board (36) and **the staff board / Past notices rows (`'board'`, built 2026-12-31)** | **`'board'`** (the v4 look): 40 × 44, radius 14, **the day on top 16 / 800, the month under it 11 / 700 ("Jan")** — `today` violet fill, both white · `accent` lilac, both `violetText` · `upcoming` `tileFill`, day ink, month dusk · `ended` / `off` white, `STAFF.outline` edge, dusk (`off` struck through). **36 / 44** (month over day, as before): `upcoming` `#f1f5f9`, month 11 px 800 `#475569`, day 800 `#0f172a` · `accent` `#f5f3ff`, month violet, day `#0f172a` (an upcoming day that should stand out — Home's card; the board's Upcoming events group) · `today` `#f5f3ff`, both violet · `off` (cancelled) white, `1px #e2e8f0`, `#64748b`, the day struck through · `ended` the same outline, not struck. `aria-hidden` — the row says the date in words |
| One-of-few views of the same list | `SegmentedControl` (`tone="staff"` on staff pages — built: Timetable's Schedule / Planner, the Leaderboard's period, Guides' views and Full / Steps only) | Staff tone: a pill track `rgba(124,58,237,0.10)`, white thumb `0 1px 3px rgba(46,16,101,0.12)`, labels 14 — chosen 800 plum, others 700 dusk; 44 high on a phone. Admin keeps the default. Equal width, ≤ 5 on a phone (five take 4 px side padding instead of 8, so five "Q2 ’25"-wide labels fit at 320 — built 2026-12-31, measured: 55 px each at 320, none cut), text only, never actions. A short-hand label gets its read-out name from `srLabel` on the `Segment` ("Q2 2025" for "Q2 ’25"; it becomes the button's `aria-label`). A label never changes width when chosen (bold): each reserves its bold width (`.kc-bold-width`, a hidden bold copy in the same grid cell), so nothing jumps and nothing is cut — give the control room for its widest bold label, never a fixed half. Exception (user's choice): the staff Timetable's whose-view (Mine / By class / My team) is a pill dropdown beside the title. **When its rows open other pages, the view lives in the address** (*agreed 2026-12-16* — the Guides library; the staff Rewards page did this from 2026-12-17 until its views became screens of their own, 2026-12-18): `?view=…`, the default view = no param (so the bare link from Home or a tab opens it), changed with `replace` (a switch is never a Back step; Back from a row returns to the same view), merged with the page's other params (`preview=1`), an unknown value → the default. A view with nothing to open (the Leaderboard's period) may stay in state. **Something waiting for the person goes above the control, not in a view** — shown in every view, left out at 0 |
| One choice from a fixed, short set inside a form — a Planner pop-up ("Any / Only these", "Any number / A set number"), a settings row (Settings → Talent matrix: each section "Performance · Values · Not counted"), the personal-task form's Day | `components/common/Segmented.tsx` `Segmented` (a `radiogroup`; `pages/planner/Segmented.tsx` re-exports it for the Planner) | Chosen = raised white + bold. Fixed, short sets only — a list that can grow is a select. In a label-left row (§5) it hugs its options (`fit`); on a phone full width with `height={44}`, under its label. An option that can't be picked takes `disabled` (built 2026-12-09): stays in place, text `#94a3b8`, `aria-disabled`, `cursor: default`, a tap does nothing — say why under the control (§5 "A weekday picker…") |
| Several on at once inside a Planner pop-up (days) | `DaysPicker` (same file) | Not a segmented control — toggle pills like the toolbar filters: on = `#eef2ff`, `1px #5a67d8`, text `#4338ca` 600 + a ✓; off = white, `1px #e2e8f0`, `#475569` 500. 32 px, radius 999, 6 apart, natural width on desktop; on a phone one row that never wraps — equal width (`flex: 1; minWidth: 0`), 44 px, `padding: 0 4px`, 4 apart. One per row in a list of classes (a subject's preferred days): the compact *day strip*, §5 "Preferred days for a subject" (designed, not built) |
| Pick one item from a list the school manages in Settings (task categories, …) | native `<select>` (`selectStyle`); `SearchSelect` past ~15 items | Never segments or chips — the list can grow. An item with a colour shows an 8 px dot inside the field, left of the text (`.frame` + `.in-frame`, below) — the name still says it; an item with an icon and a colour shows its 24 px tile instead (as built: the notice form's Category, `staffNotices/NoticeFormPage.tsx`, with the category's starting values as a 12 px caption under it on a new notice — *the field and its "Manage categories" link leave the form: every HR notice is an Announcement, designed 2026-12-30, not built; §5 "Notice kinds"*). E.g. the task pop-up's Category (`planner/EditTaskModal.tsx`, from Settings → Task categories, in list order). The way to change the list is a quiet text link after the field ("Manage categories" + `faArrowUpRightFromSquare`, opens in a new tab; the list refetches on return), shown only to people who may open that page — **never an option inside the native select** (arrow keys on a closed select pick it, and leaving the pop-up loses the form) |
| A choice a rule rules out, in a native select (why isn't X here?) | `<optgroup>` per group, built — Settings → Positions "Reports to" (`settings/PositionsPage.tsx` `reportsTo`; reasons from `settings/orgStructure.ts` `blockedChoices`) | Greyed out with the reason, **never just missing**. A whole group ruled out → one `<optgroup disabled label="Academic · not Management">` holding its items (reason after a `·`, 2–3 words, in the label — not on every item). One item ruled out in an open group → a disabled option with the reason in brackets: "Principal (already reports to this line)". Order: the empty choice ("Nobody — top of its line") → the saved value if the rules now refuse it, "(needs changing)" → its own group (a flat list, no labels, when no other group shows) → the other groups, open or ruled out, in their Settings order. A rule that hides a whole kind of choice says so as the **last, disabled option** — "Only the head, Supervisor, reports outside Academic" — no full stop, never a tooltip |
| A toggle chip a rule affects (*built 2026-12-17*: Settings → Appraisal forms "Who it’s for", `appraisalForms/PositionChips.tsx` `notes` (`ChipNote { text, locked }`); a position is held only by a **live** form — user, 2026-12-17) | The chip stays, with the reason after its name: `Junior EI · Live on “Teachers 2026”` (12 px 400 `#64748b`, ellipsis past 220 px, full text in `title`). Allowed but blocking a later step (a draft) → still tickable; ticked it turns amber (`#fffbeb`, `1px #b45309`, text and note `#b45309`, ✓ kept) and the step's problem list says how to fix it ("Junior EI is on the live form “X” — untick it, or take it off that form first."). Not allowed (a live form, or a live form's next draft) → `#f8fafc`, `1px #e2e8f0`, a 10 px `faLock` `#94a3b8` before the name, name and note `#64748b`, `aria-disabled`, `cursor: default`, stays focusable; a ticked chip can always be unticked. Never hidden. Phone 44 px, `padding: 0 16px`. The same rule on the list row (`AppraisalFormsPage`, drafts only): an amber `faTriangleExclamation` line under "For …" — "Junior EI is live on “X”" (one line per holding form). *Gap: the 220 px cut hides a long reason on a phone, where there is no `title` — fix when touched* |
| An item's colour (subject, task category, notice category, teacher, placeholder) | `ItemColorField` (`components/common/ItemColorField.tsx`; `color`, `onChange`, `sharedWith`, `isMobile`) — used by the task and notice category pop-ups (*the notice one goes with Settings → Notice categories — notice kinds get fixed colours, designed 2026-12-30, not built*); older colour fields adopt it when touched | Set by the system, never a grid or a hex box (`item-colours.md`). 24 px circle (inset `1px rgba(15,23,42,0.08)` ring) · "Change colour" text button (accent, 13 px 600; 44 px on a phone). `onChange` = the caller's next unused colour in its group (`utils/freeColor.ts` `changedColor`). Shared with another item in its group → one quiet line under it, 12 px `#64748b` (`sharedColorText`): "Malay has this colour too." / "A and B have…" / "A, B and 3 more have…" — never a warning, Save stays on |
| Several filters on at once | toggle pills (`FilterPill`) with a ✓ when on | Options that can grow to many → a dropdown / `SearchSelect`, never pills |
| A list page's toolbar controls (year, month, view, a filter that's on / off) | `components/common/FilterPill.tsx` — `PillSelect` (a styled native select, optional icon), `PillToggle` (2–3 views), `PILL_HEIGHT` 36; include `<FilterPillStyles />` once | Operating costs, the Analysis pages, School events. A list of presets plus a list that grows (the Talent matrix's period) is one `PillSelect` with an `<optgroup>` for the growing part (built: `PillOption.group` — consecutive options with the same `group` share one `<optgroup>`), never a toggle + a second pill. One height, border and radius for every control in a toolbar — never a bare checkbox or native select beside them. Hover = background `#f8fafc` + border `#cbd5e1` only — **no shadow growth** (house rule); focus = border `#5a67d8` + 3 px soft ring. **Disabled** (`disabled`; built 2026-12-06 — no fade, as opacity would take a shown value under 4.5:1): background `#f8fafc`, border `#e2e8f0`, no shadow, no opacity; text `#64748b` 13 px 600 (still readable — it may show a value, e.g. the one form); icon and chevron `#94a3b8`; no hover, no focus ring, `cursor: default`, not a tab stop; same size and place as when on. `title` / `describedBy` props carry the reason (§6 "0–1 choices"). In a filter bar (built): `prefix`, `clearValue` (applied look + ✕) and `PillOption.short` (the closed text, "All") — "A filter bar" below |
| Search a list | `SearchBar`; pick from many → `SearchSelect` | On a phone pass `size="phone"` (built 2026-12-18, Staff points): 44 high, `padding: 0 16px`, input text 16 px (a 44 px target, and iOS zooms into smaller text). Older phone searches adopt it when touched |
| Pick several from a list that can grow (staff, branches, departments) | `pages/appraisals/StaffMultiSelect.tsx` | A `SearchSelect` you tick in: ✓ per row, stays open while picking, "Select all shown"; closed it reads "Amelia", "Amelia and James", "Amelia and 4 others" (`pickedLabel`). Now `components/common/MultiSearchSelect.tsx` with an `accent` prop (violet in the staff app) — also the notice form's audience. *Designed 2026-12-31 (FB-163), not built:* `allLabel` — a first row, under a hairline, that is an explicit "all" value (Settings → Training & qualification's "All positions"): ticking it clears the picks, picking one unticks it, and the closed field reads it; nothing ticked is then a real problem ("Choose positions", `aria-invalid`), unlike `FilterMultiPill`'s `allLabel`, where empty means all. Placeholder says what to do ("Choose branches") until another filter makes empty mean "any" ("Any branch"). Never chips. A form field only (Clear is 44 px on a phone). A row's hint drops whole under the name, never wrapping beside it. A qualifier lives in the label *or* the hint, never both ("Old form (retired)", not "Old form (retired) retired"). In a filter bar use `FilterMultiPill` (next row). **A person who can't be picked** (built 2026-12-18 — the Grant points pop-up, §5; `SearchOption.disabled` in `SearchSelect.tsx`, honoured by `MultiSearchSelect`): the row stays, after the pickable ones (each group in the order given), name and hint both `#64748b` (still readable), the tick's 16 px slot left blank — the missing box and the reason say it can't be picked, not the colour — the reason as its hint ("Left 30 Nov"), `aria-disabled`, `cursor: default`, no hover highlight, a click does nothing; "Select all shown (n)" counts and ticks only pickable rows and shows with 2+ of them. `SearchOption.searchOnly`: the row shows only while the search box has text (leavers). **The viewer themselves** is one such row, always last: "Nur (you)" · "You can’t grant to yourself" (revised 2026-12-16). People who have left show **only while a search matches them** (the list never fills up with years of leavers, and "where's Mei?" is answered when it's asked). A rule that leaves a kind of person out is the **last disabled row**, no full stop ("Only staff who report to you"); the people it leaves out who'd be looked for by name show as `searchOnly` disabled rows, the reason as the hint (built 2026-12-18 — the Grant points pop-up: "Junior EI · Not in your reporting line" for every such row; *open: BR-PTS-122 wants "Not in your team" / "Nobody set above them: admin only", one per reason*) |
| Pick several in a filter bar | `components/common/FilterMultiPill.tsx` (built 2026-12-06: the Talent matrix's Forms and Staff) | A button trigger with the `PillSelect` filter-bar look ("Staff  All" / "Staff  Aisyah" / "Staff  3 selected" — `selectedLabel`; names as the trigger's tooltip) and a popover under it (§4 "A filter bar"). Props: `prefix`, `emptyText` (closed text with nothing ticked: "All", "None"), `allLabel` (a first row meaning no filter — "All staff", ticked while nothing is picked, clicking it clears), `clearable` (applied look + ✕; filters only — never Forms), `closedLabel`, `searchPlaceholder`, `noMatches`, `disabled` + `title` + `describedBy`. A search field from 8 options; "Select all shown (n)" only while searching. Nothing is `required` — every tick can come off |
| Who something is for (staff audience) | `pages/staffNotices/AudienceField.tsx` — the notice form and the school-event form | "Who it’s for": Everyone / Some staff `SegmentedControl`, then Branches (only with more than one — *breaks the 0–1 choices rule (§6); fix when touched*) and Departments as `MultiSearchSelect`s, then the live count (`faUsers` + "3 staff", dimmed while it recounts). The caller runs the count query. Zero staff: notices red, blocking ("No staff match. Choose another branch or department."); `emptyAllowed` (events, BR-EV-8) grey `faCircleInfo`, not blocking ("No staff match yet, so nobody would be told. You can still save."). On a pop-up tab already named "Who it’s for" (the event pop-ups) the visible heading is left out — the segmented control keeps it as its `ariaLabel` (`heading={false}`) |
| Who a staff member reports to | `pages/settings/ReportsToField.tsx` (*agreed 2026-12-04; built in v1.232.0 — details not yet re-audited against the code* — lifted from `EditTeacherPage`'s Reporting card) — the staff record, `/teachers/new`, `candidates/HireDetailsModal` (Confirm & hire, Approve & add to staff); rules in `orgStructure.ts` (`personReportsToProblem`, `suggestedManagers`; `staff-records.md` BR-STAFF-4..17) | Three values: **unanswered** (`''`), a person, **`NOBODY`** — never the empty option standing for Nobody. Label "Reports to" ("Reports to *" in the hire pop-up). Select (`SearchSelect` past ~15): a disabled placeholder **"Choose who they report to"** it starts on (never pre-filled) · "Nobody — top of the organisation" (only for a Management position) · the allowed current staff A–Z · a last disabled option naming the rule ("Only people above Junior EI in its line: Supervisor, Principal"; no position: "Only Management staff, until a position is chosen"). Under it the **suggestions**: "Their position reports to Supervisor: [Use Aisyah] [Use Siti]" (`#eef2ff`, `1px #c7d2fe`, `#5a67d8` 13 px 600, 32 px / 44 phone; one click, never applied by themselves; hidden once one is chosen). A choice the rules no longer allow stays chosen — "Aisyah (needs changing)" — with the reason in red 13 px under it; a manager who has left reads "Siti (has left)" + "**Needs changing — Siti has left.** Choose a current manager." No department marked Management and nobody to choose → the amber note "No department is marked Management, so nobody can be at the top." + "Mark one in Departments" (`faArrowUpRightFromSquare`, new tab, refetch on return, only for people who may open it). The form's add / save button stays off until it's answered and allowed, the reason as its tooltip **and** in words |
| An on / off setting in a form | `FormSwitch` (`components/common/FormRow.tsx`) | Title + one-line hint; `trailing` on a phone (switch at the right); `accent` = the surface's accent (violet in the staff app, indigo default). **`disabled`** (built 2026-12-18 — first use: the staff record's "Show on the Leaderboard" for those who may not change it): stays in place showing its state (knob position + `aria-checked`), track on `color-mix(in srgb, <accent> 40%, white)` / off `#e2e8f0`, title and hint `#64748b`, the input `disabled`, `cursor: default` on the whole row; the hint says who changes it — never hidden |
| A yes / no about **this one save** (not a setting): "Announce the good news to staff" when a child is enrolled | a checkbox row (built 2026-12-08, not yet released: `components/students/AnnounceToStaff.tsx` + `useAnnounceChoice` — Enroll Student, Add Student, the add-sibling form; BR-NB-72 to 75) | The last field, just above the buttons. One `<label>`: box 16 px (20 phone, accent) · 8 · title 13 px 600 `#0f172a` over a hint 12 px `#64748b`; ≥ 44 px high on a phone; no card, no icon. The hint says what others will see. A default that follows another field stops following once the person ticks or unticks; while that default is off, the hint says why instead ("Left unticked because the first day is more than 30 days ago."); once they’ve set it themselves, just the fact ("The first day is more than 30 days ago."). In a tabbed form the choice lives in the form, not the pane (a pane forgets it when left). Turned off in Settings → still shown, unticked and disabled, the hint naming the setting. Never blocks the save |
| A row's actions in an admin table or list (Staff points: a staff row's Grant / Deduct, a history row's Correct / Remove, the person page's ⋯) | `components/common/RowMenu.tsx` (built 2026-12-18; `label`, `items: RowMenuEntry[]` — `{ icon, label, onClick, disabledReason?, disabledNote?, danger? }` or `'separator'`; `title?`; *in 1.257.0, on the test site, not in production:* `busy?`). The staff list's ⋯ (`teachers/ActionMenu.tsx`) is on it since 2026-12-24 (title = the person's name); `onboarding/ActionMenu.tsx` adopts it when touched. **Inside a phone card** the card is a plain `div` with `onClick` and the name is the real link (never a `role="button"` card around the ⋯ — nested controls, WCAG 4.1.2; §5 "An admin page at phone width"); lift the ⋯'s wrapper (`position: relative; z-index: 1`) and stop its click reaching the card | ⋯ button `faEllipsis` 14 `#64748b`, 28 × 28 (44 × 44 on a phone), radius 6, hover / open `#f1f5f9`, `aria-label` names the row ("Actions for Aisyah binti Rahman"), `title` "Actions", `aria-haspopup="menu"`. **Desktop:** a popover 220 wide, under the ⋯ right-aligned (flips above near the screen's foot), white, `1px #e2e8f0`, radius 10, the floating shadow; it closes on a click outside, Escape (focus back to the ⋯) and on scroll. Items 34 high, `padding: 0 16px`, icon-to-verb 8, FA icon 12 + verb 13 / 500 `#334155`, "…" when it opens a dialog, hover `#f8fafc` (only under `@media (hover: hover)`, one shared stylesheet for every menu on the page); the destructive one red `#b91c1c`, last, after a separator. Opening focuses the first item (even a disabled one, so its reason is read); ↑ / ↓ move round the items. **Phone:** *(to change: a centred pop-up, §5 "Phone pop-ups"; the layout inside stays)* an action sheet from the bottom — `title` (when given) as a first 13 px `#64748b` line naming the row ("Redeemed: Coffee voucher"; the sheet sits away from the row it came from), items 48 high, `padding: 0 24px`, 16 px, then a separate "Cancel" (48, bordered). **A disabled item stays in the list** (`#94a3b8`, `aria-disabled`, `cursor: default`, nothing happens) and its reason is **one 12 px `#64748b` line at the menu's foot** under a hairline (a phone has no tooltip), and the item's `title`; different reasons join in one line, each once. When the reason names a page the viewer may open, `disabledNote` is the same words with that page as a link (the foot line uses it; `title` keeps the plain `disabledReason`) — e.g. "… cancel the reward in [Rewards to deliver]." Put the ⋯ on **every** row of a table so the column lines up — items that don't apply to a row are disabled with the reason, never missing. The row's own click (open the person) stops at the ⋯ cell. **`busy`** (*in 1.257.0, on the test site, not in production*; first use: Delete… in Settings → Earning rules and Rewards, §5): while something picked in it is being checked, the ⋯ takes no presses (`aria-disabled`, `cursor: default`), the caller's `label` says what ("Checking Coffee voucher…"), and after about 300 ms (`useDelayedFlag`) `faSpinner` turns in place of the dots, same box |
| A staff-app spoke's secondary actions (edit, pin, delete…) | a ⋯ portaled into `TeacherTopBar`'s `#teacher-topbar-right-slot` | As on a guide (`operations/SopTemplateStepsPage.tsx`) and a notice (`staffNotices/NoticeDetailPage.tsx` `NoticeMenu`): the glass circle beside the back chevron; items icon + verb, separators, the destructive one last in red, "…" on items that open a dialog. The menu closes on an outside tap and on Escape. At desktop width (no top bar) the same ⋯ sits at the right of the page's title row, never on a row of its own |
| Which branch you're looking at | `pages/branches/BranchPicker` + `useBranch()` | Pin · name · chevron; hidden with one branch — *breaks the 0–1 choices rule (§6); fix when touched*. Default: a 36 px bordered pill in a filter row (Planner home, Settings → Timetable). `quiet`: 30 px, no border until a hover tint — in a title row (Planner editor) |
| Add photos / videos / documents on a form (Facilities, purchase requests, nominations) | `components/common/AttachmentPicker.tsx` (`files`, `onChange`, `rules: AttachmentRules`, `theme`, `disabled`) | Tiles 84 × 84, radius 12, 8 apart; the **Add** tile 1 px dashed `#cbd5e1`, `faCamera` 18 accent, "Add" (`aria-label` "Add photos or a video"; when the rules take PDFs — nominations only, *agreed 2026-12-23, not built*: `faPaperclip` 18 and "Add photos, a video or a document"; staff notices pass `addLabel` "Add photos or documents"), one tap = the phone's own chooser (camera, library, files); at `max` the Add tile goes and the hint says so. A picked tile shows the photo (cover), **a document** (PDF) as `#f1f5f9` with `faFilePdf` 22 `#475569` (not red — red means a problem; as notices) 14 from the top over its name 11 / 600 `#334155`, centred, 2 lines then "…", padding 0 6 (`aria-label` "Open “Report.pdf”", the full name in the viewer; its ⊗ "Remove document 1"), or the video's first frame with a bottom-left chip `faPlay` + its length ("0:24"; its size when the length can't be read); a tap opens it in `PrivateFileViewer` from the local copy. **Remove ⊗**: a 24 px circle `rgba(15,23,42,.7)` + `faXmark` 11 white, centred in a **44 × 44 box (28 desktop) inside the tile's top-right corner** — never overlapping the next tile; `aria-label` "Remove photo 1" / "Remove the video" (never the phone's file name); focus then goes to the next ⊗, or Add. **No hint under the tiles** (§7 "No advice lines"; `AttachmentRules.hint` goes — Facilities and Purchases drop theirs when touched). **A pick keeps its good files** and refuses only the bad ones: one red line each under the tiles (13 / 600 `#b91c1c`, `role="alert"`, at most 3, then "and 2 more weren’t added."), cleared on the next pick or remove. An async `prepare(file)` (shrink a photo, read a video's length) shows the tile at once as `#f1f5f9`, `faSpinner` 16 `#64748b` after 250 ms, its ⊗ working. *Agreed 2026-12-23 for nominations (ADR 0054), not built: today's picker has a 24 px ⊗ with no larger box, refuses the whole pick, a 1.5 px dash and a hint line — Facilities and Purchases inherit the fix*. **`layout="rows"`** (*designed 2026-12-30, not built*; Nominate's step 2, §5 "Nominate"): files as hairline rows in a card (56 thumbnail · name 15/600, middle "…" · bin 44) and a text button "Add …" / "Add another" under them, in place of the tiles |
| Show a record's private photos / videos / documents (facility issues, purchase requests, nominations, moments) | `components/common/PrivateAttachments.tsx` (`files: PrivateFile[]`, `cacheKey`, `load`) | Thumbnails 64, radius 10, **8** apart, 8 above (built: 6 / 10 — align when touched). A photo loads at once; a video is a `#0f172a` tile with `faPlay` and its size, loaded only when opened; **a document** (`kind: 'pdf'`, *agreed 2026-12-23, not built*) is a `#f1f5f9` tile, `faFilePdf` 18 `#475569` over its name 11 / 600 `#475569` — **the name without ".pdf" (the glyph says it), one line, cut with "…" at the end, never broken mid-word** (built: the whole name in 2 lines with `word-break`, which splits "certificate. / pdf" and "attendanc / e-slip.pdf" — fix when touched; review 2027-01-01) — loaded only when opened, `aria-label` "Open the document “Report.pdf”". On a moment's 48 thumbnail (and the record's 40) a document is `faFilePdf` 16 alone. Failed: `faCircleExclamation` `#64748b` (never a tooltip-only `#94a3b8` icon). **A file that's gone** (`{ id, kind, gone: true }`; *agreed, not built*): stays in its slot, not a button — `#f8fafc`, 1 px dashed `#cbd5e1`, "No longer available" 11 / 600 `#64748b`, 2 lines, centred. Never who removed it or why |
| Open a private photo / video / document | `PrivateFileViewer` (same file; *upgrade agreed 2026-12-23, not built*: `files`, `index`, `caption?: { title, sub }`, `onRemove?`, `allowDownload` — default true, **false for points files**) | **Phone: full screen** — `#000` over the top bar and tab bar, page scroll locked, safe areas: a 44 bar under the notch with × at the left (`aria-label` "Close"), "1 of 3" centred 15 / 600 white, the take-down bin at the right; the media fitted; at the foot (16 above the home bar) the caption 15 / 600 white over 13 `#cbd5e1`, ‹ › 44 either side. Swipe left / right moves too. **Desktop: a lightbox** — `rgba(2,6,23,.9)`, a click outside closes; caption top-left (14 / 600 white over 13 `#cbd5e1` "21 Dec · 1 of 3"), top 16 sides 24; top-right [`faTrashCan` "Remove…"] (×) 44; media max `calc(100vw - 176px)` × `calc(100vh - 176px)`, radius 8; ‹ › 44 glass circles (`rgba(255,255,255,.15)`) at mid-height. ‹ › only with 2+ files; at an end the arrow stays, off (35 %, `cursor: default`); ← → keys; a video stops when left; reduced motion = swap, no slide. Focus to × on open, trapped, back to the thumbnail on close; **Escape is handled on the viewer and stopped** — it never also closes a `FormModal` under it. Middle states: loading → nothing for 250 ms, then `faSpinner` + "Loading photo…" / "Loading video (12.4 MB)…" 14 `#e2e8f0`; failed → `faCircleExclamation` + "Couldn’t load this photo." + "Retry" (white outline, 36); **gone** → `faImage` / `faVideo` 32 `#94a3b8` + "This photo is no longer available." 15 `#e2e8f0`, no Retry, still counted in "1 of 3"; can't play (HEVC on a desktop browser) → "This video can’t play in this browser. Try it on your phone." (+ "Download" only where `allowDownload`). **A document** (*agreed 2026-12-23, not built*): **desktop** — the PDF in an `<iframe>` of its blob (`application/pdf`, the browser's own reader, scrollable, white) filling the media box; **phone** — an inline PDF doesn't render reliably (Android Chrome shows nothing; iOS shows page 1), so a centred card: `faFilePdf` 40 `#e2e8f0`, the name 15 / 600 white (wraps, never cut), "PDF · 1.2 MB" 13 `#cbd5e1`, 16 below **"Open document"** (white outline, 44) — opens the blob in the browser's own reader (a new tab). The browser's reader has its own save button; that's accepted (BR-PTS-229: nothing promised about downloading). Loading "Loading document (1.2 MB)…"; failed "Couldn’t load this document." + Retry; gone `faFilePdf` 32 + "This document is no longer available.". Its own `ConfirmDialog` (take-down) sits **above** it (today both are z 1100). Built today: one file, a 0.9 overlay on a phone, no Retry, no gone state, "Loading…" at once |
| A private file shown inline, in place (the student's greeting clip, `components/students/GreetingClip.tsx`) | `usePrivateFileUrl` (same file; returns `url`, `isError`, `reason` — the server's words only for an `ApiError`, `code`, `retry`) | In the slot the file takes: nothing for 250 ms (`useDelayedFlag`), then `faSpinner` + "Loading greeting…" 12 px `#64748b`; failed → `faCircleExclamation` + the reason, 12 px `#b91c1c`. `FILE_MISSING` ("This file is no longer on the server.") gets no Retry — name the fix that's on screen ("Regenerate to make a new one."); any other failure "Couldn’t load the greeting." + a Retry text button. Older inline uses (`StepPhoto`, `AiPosterSheet`) show "Loading photo…" at once and a grey reason — align when touched |
| Staff-app page chrome | `TeacherTopBar` (title + back), `TeacherMobileNav` (tabs), `TeacherFab` (main "+") | New staff page → add to `TEACHER_SURFACE` (App.tsx), `TEACHER_PATH` (TeacherMobileNav) and a title in `teacherTopBar()` |
| A note before acting (Settings) | `SettingsNote` | Only caveats — never a "what this page is" subtitle |
| Route guards | `RequireModule` / `RequireView` | Mirror the backend's rule. A page any one of several functions opens: `RequireView anyOf={[…]}` (Staff points); its Manager-view tile takes the same list as `anyView` (`managerAreas.ts`) |

A new shared component goes in `components/common/` only after 2–3 real uses with the same shape (see CLAUDE.md
"Component sharing"). Until then it lives next to its page.

**Field borders** (`main.tsx`): every `input` / `select` / `textarea` gets the app-wide box — `1px #e2e8f0`, `#cbd5e1` on
hover, `#93c5fd` + a 3 px soft-blue ring on focus — with `!important`, so an inline `border: 'none'` does nothing (nor an
inline red border). **A field with a problem** sets `aria-invalid="true"` (+ `aria-describedby` on its reason line): the app
rule makes it `#b91c1c` at rest and on hover, and `#b91c1c` + a 3 px `rgba(185,28,28,.12)` ring on focus — never a red
`border` style of your own (e.g. Settings → Talent matrix's cut-offs and box names). Opt out
with a class, never your own override:
- `className="bare-input"` (input / select) — reads as plain text until clicked: no box at rest or on hover, the standard
  focus box while typing. A hover cue, if any, is a background tint. E.g. the Planner title, the Details pop-up's title picker.
- `className="frame"` on the wrapper that draws the box (it sets its own border, normally `1px solid #e2e8f0`, radius 8) + `className="in-frame"`
  on the control inside — one box, never a box inside a box; the frame takes the hover border and the focus ring
  (`:focus-within`). For a field with an icon, label, chevron or clear button inside its border. E.g. `BranchPicker`.
  Add `frame-quiet` for a frame with no border at rest (`1px solid transparent`): a `#eef1f6` tint on hover, like the
  Planner's menu-bar words.
- `className="stepper-input"` — the number inside a stepper group (`ClassLessonsRows`): borderless in every state.
- **A select that must hug the chosen text** (a native select is as wide as its *longest* option, leaving a gap): show the
  chosen name as text + an FA `faChevronDown` right after it, and lay the real `<select className="in-frame">` over the whole
  frame, invisible (`position: absolute; inset: 0; opacity: 0; font-size: 16px` — no iOS zoom). Clicks, the system list
  and the keyboard still work. E.g. `BranchPicker`.
- **A filter bar** (built 2026-12-06 — first the Talent matrix, `analysisUi.tsx` `AnalysisToolbar`; user: "improve the
  dropbox ui"; Stripe's filter bar). Pills **hug their text** — never a fixed width, never `grow` on desktop — so the chevron sits right after
  the value. Anatomy, left to right: [✕ when applied] · **prefix** (13 px 500 `#64748b`, e.g. "Branch") · 4 · **value**
  (13 px 500 `#1e293b`; max 220 px, "…", the full text as the tooltip) · 6 · `faChevronDown` 10 px `#64748b`. Padding
  `0 10px 0 12px`; 36 px, radius 9, `1px #e2e8f0`, white, the pill shadow. Phone: 44 px, text 15 px, padding
  `0 12px 0 14px`, the pill at most the row's width (the value takes the "…"). **No icons** in a filter bar — the prefix
  names the pill (an icon stays only on a lone pill, e.g. a year picker). Two kinds:
  - *A choice* (what's plotted — Form, Period): prefix + value, never an applied look, never ✕. Forms can be all
    unticked (user, 2026-12-06): it then reads "Form  None".
  - *A filter* (off by default — Branch, Position, Staff): off reads "All" (the open list still says "All branches");
    **applied** = the value in 600 `#4338ca` + a leading ✕ (`faCircleXmark` 12 px `#64748b`, a 28 × 28 button — 44 × 44
    on a phone — `aria-label` "Clear branch filter", `title` "Clear") that resets just that filter. No tint, no border
    change — the value and the ✕ say it, not colour alone.
  - Several picked (Forms, Staff): one → the name; more → "**3 selected**" (prefix "Forms" for 2+ forms), names as the tooltip.
  - Hover `#f8fafc` + border `#cbd5e1`; the same while its list is open. Disabled as in §4 `FilterPill` (prefix and value
    both `#64748b`, no ✕).
  - **Layout:** one row that wraps, by meaning in two groups — *what's plotted* (Form · Period) then *who* (Branch ·
    Position · Staff): 8 inside a group, 16 between groups, 8 between wrapped rows; a group that wraps starts at the
    left edge. Phone: the same wrapping, 8 everywhere (as built: Form / Period / Branch · Position · Staff; a set
    filter's ✕ can push Staff to a fourth row).
  - **Open lists:** a single choice stays a native `<select>` laid invisibly over the pill (`font-size: 16px` — no iOS
    zoom): the system menu on a Mac, the picker on iOS, type-ahead for free. Several-pick (`FilterMultiPill`, §4 table)
    opens a popover under a **button** trigger that keeps showing the pill: 4 below it, left-aligned,
    `max(pill width, 280)` to 360 wide (phone: the screen less 16 a side), radius 10, `1px #e2e8f0`, `0 8px 24px
    rgba(15,23,42,.12)`, max 320 tall. A filter's list starts with its **"All …" row** ("All staff": ticked while nothing
    is picked; clicking it clears — user, 2026-12-06), under a hairline. A search field tops it from 8 options (36 px —
    44 phone — `faMagnifyingGlass` 12 `#64748b`, placeholder "Search staff", 13 px — 16 phone — a hairline `#e2e8f0`
    under it), focused on open on desktop, not on a phone; **"Select all shown (n)"** appears only while searching.
    Rows 13 px / 32 high (15 px / 44 phone), checkbox 14, hint 1 px smaller in `#64748b`. Escape or a click outside
    closes it and focus returns to the pill.

**Staff fields** (decided 2026-12-31; `main.tsx`, scoped by the `kc-staff` class `App.tsx` puts on `<body>` on a staff
page, so pop-ups in portals get it too). The admin box above is 1.2:1 on white — too faint for a field's edge (WCAG
1.4.11) — and focuses blue. On staff pages every `input` / `textarea` / `select` instead has:
- edge `#8B84A0` (`STAFF.chevron`, 3.6:1) at rest · `#57506B` (dusk) on hover (`@media (hover: hover)`) · on focus
  `#7C3AED` + a 3 px `rgba(124,58,237,0.18)` ring, no outline;
- the placeholder in dusk `#57506B`, **kept while focused** until they type (iOS; the admin rule hides it on focus).

Left out of the staff rule, so they keep their own: checkbox, radio, range and file inputs, `[aria-invalid="true"]`
(stays red), `.bare-input`, `.in-frame` and `.stepper-input` (`.in-frame` = the control draws no box of its own because
something around it shows the look: a `.frame`, a `kc-select-pill`, an invisible select over a pill, the borderless staff
search capsule. Any staff input styled `border: none` needs it. Borderless — without these exclusions the staff rule would
put a box back inside a frame or stepper, e.g. on the Timetable). **Frames** on staff pages: hover `#57506B` (a quiet
frame: a `#F5F3FF` tint), focus-within `#7C3AED` + the same violet ring (a quiet frame only for keyboard focus,
`:has(:focus-visible)`, in its own rule); the resting border stays the component's own. A staff field still sets
`border: 1px solid STAFF.chevron` inline, so it reads right on its own.

## 5. Page patterns

- **Phone pop-ups: centred, or a page — never a bottom sheet** (the user, 2026-12-30, on the Moment sheet: "remember,
  don't use this kind of design in the mobile view, use popup in center or new page instead"; overrides Apple's sheets;
  principle in the `design-guidelines` skill §2). Anywhere below that says "sheet on a phone" / "bottom sheet" /
  "action sheet" means this now.
  - **Centred pop-up** = `FormModal` on a phone (always — the `phone` prop is deprecated, built 2026-12-30). Backdrop,
    entrance and max height come from `components/common/phonePopup.ts` (`phonePopupBackdrop(z)` rgba(15,23,42,.4),
    `PHONE_POPUP_CLASS` fade + scale .96 in 200 ms, none with reduced motion, `PHONE_POPUP_MAX_HEIGHT`) — any hand-made
    phone pop-up uses them, never its own.
    - Layout: 16 px from the sides, max 420 wide, radius 20. Its height follows the content, up to the screen less 32, and
      the body scrolls inside. Menus and confirms (`RowMenu`, `ConfirmDialog`) are the smaller alert card: max 320, radius 14.
    - The header row: Cancel / Close leading, title centred, the primary trailing.
    - **Closing** (ruling 2026-12-30): Escape always (never while busy). **The backdrop closes only a pop-up with no main
      action** — read-only details (a Moment, "About this page"), pickers (`IconChoices`), row menus — and only when the
      press both starts and ends on the backdrop (a drag out of the card never closes it). **A form (a `FormModal` with a
      `primary`) ignores the backdrop** and closes by Cancel or Escape, as on desktop: a stray tap must never lose what
      was typed, and a pop-up that sometimes asks "Discard changes?" and sometimes doesn't is worse than one that
      just stays. No grabber, no swipe.
      *Built 2026-12-31 (ADR 0091):* **a form that keeps a draft** (personal task, Use a reward — `FormModal`'s
      `onCancel`) **closes on the backdrop too** — closing loses nothing now — so a phone has two plain exits: tap
      outside = put it aside (kept), Cancel = throw it away (asks first when something is typed). Still no ✕. §5
      "Half-written staff forms".
    - For: read-only details, a confirm-with-a-field, a form that fits without much scrolling (about 4 short fields),
      a picker grid, a row's actions.
  - **New page** (its own route, Back via `useGoBack`, the staff top bar's title) for:
    - tabs or steps;
    - a list that grows that you search or pick from (people, guides, SOPs);
    - a form with file uploads plus several fields;
    - anything that needs a long scroll.
  - **The plan** (agreed 2026-12-30). **Phase 1 built 2026-12-30:** `FormModal`'s `sheet` branch (grabber, swipe,
    `kcSheetUp`) is deleted — every `FormModal` is a centred pop-up on a phone, so the "Becomes a centred pop-up" list
    below is done by that alone; `IconChoices`, `RowMenu`, `TeacherTopBar`'s "About this page" and `AchievementStrip`'s
    badge details are centred pop-ups; `SopProposePage`'s icon grid uses `IconChoices`. Also centred: the Moment pop-up,
    `PersonalTaskSheet` (both), the appraisal month (`TeacherMyAppraisalPage`), `VisionBanner`'s editor,
    `SopCategoryModal`. **Phase 2, not built:** the "Becomes a page on a phone" list — until each moves, it shows as a
    centred pop-up (long ones scroll inside).
  - **Becomes a page on a phone** (desktop keeps its modal). Each moves with its own address.
    - `rewards/FindColleagueSheet.tsx` — Find a colleague: a growing, searchable list. Nominate's draft is kept in memory
      (in the shared `utils/formDrafts.ts`, ADR 0091), so it survives the trip.
    - `operations/SopAuthorPage.tsx:104` — "Improve an existing guide": a guide picker.
    - `settings/appraisalForms/SopPickerModal.tsx` — Add SOPs to a section: a picker.
    - `planner/PlanningDetailsModal.tsx` — Details → Classes / Subjects / Teachers: two columns and lists; it will also hold
      the new Shadowing field.
    - `planner/StaffToPlanModal.tsx` — a staff list.
    - `planner/EditTaskModal.tsx` — tabs.
    - `schoolEvents/EventPopups.tsx` `EditEventModal` / `ConfirmEventModal` — tabs. `SetDateModal` stays a pop-up.
    - `hr/points/GrantPointsModal.tsx` — staff picker, activity, points and note.
    - `hr/points/ReviewRequestModal.tsx` "Review nomination" — rows, files and a decision. Its Decline stays a pop-up.
    - `medicalClaims/ClaimDialogs.tsx` "Record claim" / "Edit claim" — a form with receipts.
    - `facilities/ReportFacilityModal.tsx` — a form with photos.
    - `payIncentives/CoursesSheet.tsx` — a course list.
    - `company/CoreValueModal.tsx` and `company/MissionModal.tsx` — a 62-icon searchable grid, and the mission's steps.
    - `branches/BranchFormModal.tsx` — name, address and opening hours.
  - **Becomes a centred pop-up** (built 2026-12-30 with Phase 1 — nothing else changes):
    - Pay & HR: `ChecklistEditor` (Add / Edit step), `TeacherMyTrainingPage` (Record training given),
      `appraisals/InfoSheetButton` ("What it means"), `appraisals/NewAppraisalModal`, `appraisals/RunActions` (Submit these
      scores?), `hr/points/CorrectGrantModal`, `DeductPointsModal`, `PointChangesModal`, `hr/rewards/DeliverRewardModal`,
      `DeliveryDetailsModal`, `PayDialogs`, `profitSharing/PublishMonthDialog`.
    - Operations: `facilities/UpdateFacilityStatusModal`, `operating-costs/ImportNoticeBanner` ("Not recorded from this
      P&L"), `sop-import/useSopImport` ("Fix these, then import again"), `planner/AutoPlanResult`.
    - Purchases: `AddItemModal`, `BoughtDetailsModal`, `ItemNoteModal`, `NotBuyingModal`, `TeacherPurchasesPage` (Record of
      your request; Mark as bought / Cost & receipt).
    - Rewards: `rewards/UseRewardSheet` (both).
    - Settings: `settings/EventStageModal`, `TaskCategoryModal`, `appraisalForms/CriterionModal`.
    - Events: `schoolEvents/EventPopups` `SetDateModal` and `TakenFirst`.
    - The timetable's `SheetHost` error (`TeacherTimetablePage`).
    - Names that end in "Sheet" can keep their names; the look is what changes.
  - **Not `FormModal`, the same change** (built 2026-12-30):
    - `components/common/IconChoices.tsx` — the phone sheet becomes a centred pop-up: the title, the grid (44 tiles, 6 per
      row for Favourite icon) and Cancel under it. This covers the earning rule / reward icon, Favourite icon, and
      `operations/SopProposePage.tsx:1297`'s own icon grid sheet, which should use `IconChoices`.
    - `components/common/RowMenu.tsx` — the phone action sheet becomes a centred pop-up list (a 13 px title naming the row,
      48 px items, a separate Cancel) at max 320 wide, like `ConfirmDialog`'s phone card.
    - `components/common/TeacherTopBar.tsx:675` — the top bar's info sheet becomes a centred pop-up.
    - `components/career/AchievementStrip.tsx:369` — the mobile achievement sheet becomes a centred pop-up, as
      `TeacherMyCareerPage` already did.

- **Admin list page:** title (top-left) → primary action top-right (≤ 3 header actions, the rest in a ⋯ menu) →
  filters in one row → the list / table (rows tint on hover; drill-in shows a chevron or a link).
  Full-page data on desktop = a real table; on a phone the same data becomes a card list.
  Views of the list by state (e.g. HRMS → Staff notices: Current · Drafts · Past · Withdrawn): a `SegmentedControl` on
  desktop, counts only when above 0; on a phone, where the labels would be cut off, a native select pill ("Current (3) ▾").
  A rarely opened audit view (Deleted notices) is not a segment — a quiet row after the list ("Deleted notices 2 ›"), with
  "← All notices" to come back.
  **Records that need fixing** (the staff list, HRMS → Staff `/teachers` — *agreed 2026-12-04; built in v1.232.0 (`teachers/NeedsManagerNotice.tsx`) — details not yet
  re-audited*;
  `staff-records.md` BR-STAFF-15, 16): an amber **banner** above the list in the shape of the "2 new staff waiting for
  approval" one (`#fffbeb`, `1px #fde68a`): `faUserTie`, "**4 staff** need a manager", "Show them →" at the right — only
  above 0 (current staff outside Management with no manager, or whose manager has left). "Show them" filters
  (`?needs=manager`, in the address); the banner then reads "Showing the 4 staff who need a manager" + "Show all"; filtered
  to nothing "Everyone has a manager." + "Show all". Never a status-select option (that's employment status). Each such row
  gets a **badge** after the name in the shape of "STARTS · DEC 4", amber (`#fffbeb` / `#b45309`, `faCircleExclamation`):
  "NEEDS A MANAGER" / "MANAGER HAS LEFT"; the row opens the record at Reports to (`?focus=reports-to`). Phone: the
  banner full width, the badge under the name.
- **An admin page at phone width** (audit of the Manager view pages, 2027-01-02 — what broke most often):
  - **A card keeps its row's tap.** Where a table row opens a record on desktop, the phone card that replaces it opens
    it too: the whole card, with a › at the right, or its ⋯ there if it has one. The ⋯ stays for actions; it is never
    the only way in. **A card with no controls inside** may itself be the `Link` (Staff points) or a `role="button"`
    (`components/analysis/LeadPhoneList.tsx`). **A card with its own buttons inside** (a ⋯, stage buttons, Contact) is
    never a `Link` or a `role="button"` — a control inside a control fails WCAG 4.1.2 (axe `nested-interactive`: the
    screen reader hears only "Open Siti, button", and the buttons inside can't be reached). Instead (decided 2027-01-02,
    the code review of the phone fixes): the card is a plain `div` with `onClick` (a tap anywhere opens it; no role,
    no `tabIndex`, no `aria-label`); **the name is the real control** — a `Link` to the record, or a `<button>` when it
    opens a pop-up — which Tab, Return and screen readers use; the buttons inside call `stopPropagation()` and sit in
    their own 44 × 44 boxes. Because the card has no role, `main.tsx`'s touch area (`::after` on buttons, links and
    `role="button"`) no longer covers the whole card, so nothing needs switching off.
  - **Initials on an avatar** (`getInitials`, `components/onboarding/avatar.ts` — one rule everywhere): the first
    letters of the first two words; a one-word name gives one letter ("Siti" S); words in brackets ("(demo)") don't
    count. *Agreed 2027-01-02, not built:* nor do the joining words of Malaysian names — `bin`, `binti`, `bte`, `bt`,
    `a/l`, `a/p`, `s/o`, `d/o`, `@` — so "Aisyah binti Rahman" is AR, not AB.
  - **A phone pop-up's title-bar verb is one word** ("Add", "Save", "Send") — `FormModal`'s phone header is
    `1fr auto 1fr`, so "Add campaign" or "Save changes" wraps onto two lines. The desktop footer keeps the full verb
    ("Add task" / "Add" is the precedent, §5 Planner).
  - **The phone row to copy:** Staff points' `PhoneList` (`hr/points/StaffPointsListPage.tsx:288`). Hairline rows in
    one white card, each a `Link`: min-height 64, padding `12px 16px`, `1px #e2e8f0` between rows. The name is
    15 / 600 `#0f172a`, with the key figure or status right on the same line (15 / 700, tabular, no wrap). Under it,
    one meta line 13 `#64748b` joined with " · ", and a `faChevronRight` 12 `#94a3b8` last.
  - **A card's buttons go under its content.** Only a 44 ⋯ (`RowMenu`) may sit beside the title. Verb buttons (Resolve,
    Mark in progress, Create now) take their own row under the text, side by side or full width, never a right-hand
    column that squeezes the title.
  - **No sideways table that hides what matters.** The money, status or date column is visible without swiping. Keep the
    first column and the key figure, and move the rest to the card's meta line or the record's page. A table kept for
    comparing (a 12-month grid) pins its first column at ≤ 140 px so at least two data columns show.
  - **List + detail becomes list → detail.** A desktop pane beside a list is a page (or a centred pop-up) on a phone,
    opened by the tap. Never stacked under the list, where a tap seems to do nothing.
  - State views that wrap onto a second row become the select pill ("Admin list page" above). That pill is
    `PillSelect prefix="Show" grow` in its own full-width row (44 high with a prefix), with options like "Open · 4" (count
    after " · ", left out when it isn't known). Built this way: Rewards to deliver (`prefix="View"`,
    `hr/rewards/RewardsToDeliverPage.tsx:244`). Filters that don't fit one
    row go two to a row at full width, or behind one "Filters" pill. Never a select cut to "All |".
- **Choosing who a new staff member reports to** (*agreed 2026-12-04; built in v1.232.0 — details not yet re-audited*; BR-STAFF-4..17) — `ReportsToField`
  (§4) on every way of adding staff:
  - *`/teachers/new`*: the Reporting group shows for new staff too, as on every record (user's choice; the Edit page has
    no tabs since Personal and Operations merged — "The staff record's Edit page" below). The add button — renamed **"Add staff member"** (user's choice) — stays
    off, and beside it the amber pointer "Choose who they report to" (`StaffEditForm`) focuses the field.
  - *`HireDetailsModal`* (Confirm & hire, Approve & add to staff): on step 1 "Hire details", **right after Position** (the
    choices depend on it), before Level / Employment type / Join date; until a position is picked the select is disabled
    with "Choose a position first". Next (and the step-2 tab) stays off until phone, position, join date and Reports to are
    answered, the reason as a 12 px `#64748b` line at the footer's left. A server refusal (not allowed, has left, no such
    person) goes back to step 1 with the server's words in red under the field; nothing is made.
  - *A manager who has left*: their reports' records show "Siti (has left)" + "Needs changing — Siti has left." and Save waits
    (the same pointer); the saved line never changes by itself. On the leaver's record, entering a resignation date while
    they have direct reports shows the amber note right under the date, before Save (no dialog, Save keeps its label):
    "**2 staff report to Siti:** Aisyah, Mei. Once Siti has left they'll show Needs changing — choose their new manager on
    their records." (up to 3 names, then "and 2 more"); the save goes ahead.
- **The staff record's Edit page** (`/teachers/:id`, `/teachers/new`; user 2026-12-24 "the edit and operations can be
  merged into 1 edit", three columns with pay chosen; built 2026-12-24, not released, reviewed 2026-12-24;
  `settings/EditTeacherPage.tsx` frame + `StaffEditForm` / `StaffEditGroups` / `StaffEditParts` / `staffRecordForm` /
  `MedicalLimitField`). One page, one Save — Personal and Operations are no longer separate; the ⋯ menu's **"Edit"** opens
  it, and the other sections stay their own (`?tab=` career · strengths · salary · medical · appraisals).
  - *Frame:* "Staff / Aisyah" (`Staff` links to `/teachers`; a section adds " / Salary"), then the colour dot, the name
    (24 / 800) and a **leaving chip** — amber "Leaving 27 Nov" before the last day, grey "Resigned" after, none while
    active. New: title **"New staff member"**, "Staff / New". Back, Cancel and Save all go back (`useGoBack('/teachers')`).
  - *One white card*, radius 14, padding 24 (16 phone), groups headed 11 / 700 caps `#64748b`, labels 12 / 600 `#475569`,
    boxes 36 / 13 px (44 / 16 px phone), rows 16 apart, groups 24 apart. **Columns** (as built 2026-12-24): Personal +
    Employment │ Schedule │ Reporting + Pay — 1,120 wide with "See pay & salaries"; without it Personal + Employment │
    Reporting + Schedule at 960; a phone stacks Personal, Employment, Reporting, Schedule, Pay with a hairline and 24
    between groups. **Must fit 1280 × 800 with Save showing** — the test case is the tallest real record: needs a manager
    (the "Use …" suggestions wrap to two rows), a last working day (its caveat) and in profit share (the weight shows).
    **Met** (browser 2026-12-24, 1280 × 800, no page scroll: Save at 752–788 for Wani and Amirah, 672–708 for Aisyah).
    The three-column layout is Personal + Employment │ Reporting + Schedule │ Pay; rows inside a group 12 apart (groups
    stay 24), page top 24, breadcrumb → title 8, title → card 12, footer 16 below the groups. Anything added to the
    record must keep Wani's Save on screen at 1280 × 800.
  - *Groups:* **Personal** Name · Phone number | Date of birth · Colour (swatch, hex box 120, "Random colour"; phone a 44
    `faShuffle`, `aria-label` "Random colour"). **Employment** Type | Join date · Confirmation date | Last working day (when set, the
    caveat "They can sign in until the end of their last working day, then not at all.") · hairline · "Show on the
    Leaderboard" (`FormSwitch`, its refusal reason as the hint). **Reporting** `ReportsToField`. **Schedule** Start | End ·
    Days (five 44-wide toggles, `aria-pressed`, filled accent when on, `#f1f5f9` off) · Lunch break · Branches
    (`MultiSearchSelect`, "Choose branches", always shown) · planners' pointer "Subjects, classes and how lunch is split are
    set in the Planner. Open the Planner ↗" · *Shadowing after Branches, whole-school HR only (designed 2026-12-30, §5
    "Shadowing")*. **Pay** Salary type (+ Fixed amount / Hourly rate while chosen) · Employer
    contributions ☑ EPF ☑ SOCSO ☑ EIS (checkboxes) · ☐ Leave out of profit share · Profit-share weight (only while not
    left out — it means nothing then) · ☐ Leave out of staff cost · Medical claim limit (not on Add; §5 "Medical claims").
  - **"The default unless ticked"** (`DefaultUnlessTicked`) — one pattern for three fields: the box shows the default,
    greyed (`#f1f5f9`), words beside it, a tick under it — Lunch break "minutes (the school’s default)" / "Use a different
    lunch break for this person"; Profit-share weight "from position and level" ("no position yet") / "Use a different
    weight"; Medical claim limit "RM [200.00] a quarter (the school’s)" / "Use a different limit for Aisyah". Ticking
    starts the box at the default; what's typed stays as typed; the red reason sits **under the box, above the tick**
    (`aria-describedby`), and Save is off. A focused tick shows a 2 px accent ring, offset 2 (a `?focus=` target).
  - *Save:* "Save" / "Saving…" ("Add staff member" / "Adding…"), off until valid; the **first reason** at the footer's left,
    12 px, grey while missing ("Enter their name." · "Set their working hours (Start and End).") and red when wrong
    ("Lunch break: …" · "Profit-share weight: …" · "Medical claim limit: …"); Reports to unanswered shows the amber
    pointer "Choose who they report to" instead, which focuses the field. Nothing changed → Save just goes back. A refusal
    or no answer → red line in the same place with the server's words ("No answer from the server. Try again."), the page
    stays. Toast "Aisyah updated" / "Aisyah added". The medical limit goes in the same PUT (`medicalOwnLimitSen`, only
    when changed). The fields lock while saving (`aria-busy`), with no change of look — the grey fill is the read-only one.
  - *Read-only* (`canEditRecord === false`): every field shown, disabled (`fieldset disabled` + the grey fill, class
    `et-readonly`), Save `aria-disabled` with the reason at the footer's left — "Aisyah isn’t in your team, so you can’t
    change this record." (outside their team) or "Only their HR can change this record." — and the left button reads
    **"Back"**, not Cancel.
  - *States:* loading — nothing for 250 ms, then the spinner under the title; failed "Couldn’t load this staff record." +
    Retry; gone "Staff member not found." + "Back to staff".
  - ***`?focus=`*** (the old `?tab=operations` still opens Edit and drops itself, `replace`): `hours` (the Planner's "Edit
    teacher" / "Set working hours") → Start; `reports-to` (staff list "Needs a manager" rows, Staff points "Set who … reports
    to") → Reports to; `medical-limit` (Medical claims' "Change") → the limit's tick. A computer focuses the field; a phone
    scrolls the group's heading to 16 below the top, no focus (no keyboard or picker popping up). Once per arrival.
- **A managers' list of dated things, by year** (built: `schoolEvents/SchoolEventsPage.tsx` `page`; BR-EV-31, 43, 44;
  ADR 0026). **Two pages, not a segmented control** (user, 2026-12-03), both under Operation → Planning (Navbar, Title Case):
  **"Event Planning"** `/operations/school-events/planning` (planners, `PLAN_EVENTS_VIEW`) — title "Event planning" +
  "Add event"; and **"Upcoming Events"** `/operations/school-events` (trackers and planners) — title "Upcoming events", no
  add. An old `?view=planning` link redirects to Event Planning.
  **The two pages are one skeleton** (redesign agreed by the user 2026-12-03 — built; `WhenCell`, `PairLink`, `joinEmpty`
  in the same file):
  - *Frame*: content max-width **1040**. Title row: title 24 px 800 left; at its right a quiet link to the other
    page (13 px 700 accent: "Event planning ›" on Upcoming, planners only · "Upcoming events ›" on Planning), then Planning's
    "+ Add event" (filled); 16 below it, the card.
  - *Toolbar = the card's header bar* (user agreed 2026-12-03 — built: `toolbar`, `YearPill`, `TogglePill`, `pill()`):
    the first row inside the table card, `display: flex; align-items: center; gap: 8px; padding: 12px 16px; border-bottom:
    1px solid #e2e8f0; background: #fff`; left the year + the page's filter, right (`margin-left: auto`) **Collapse all /
    Expand all** (only with 2+ months that have events). Every control in it has the **pill look** of
    `components/common/FilterPill.tsx` (`PillSelect`): `PILL_HEIGHT` 36, white, `1px #e2e8f0`, radius 9, `0 1px 2px
    rgba(15,23,42,.04)`, 13 px 600; hover background `#f8fafc` + border `#cbd5e1` (no shadow change); focus border `#5a67d8`
    + 3 px `rgba(90,103,216,.15)` ring.
    - **Year stepper** (`?year=`): one pill, `overflow: hidden` — ‹ button 32 wide · "2026" (13 px 700 `#0f172a`,
      tabular, padding `0 12px`, min-width 56, a `1px #e2e8f0` hairline each side, `aria-live="polite"`) · › button;
      chevrons 11 px `#64748b`, hover `#f1f5f9`. When another year is shown, a quiet **"This year"** text button (13 px 600
      accent) right after it jumps back (user agreed).
    - **Show cancelled** (Upcoming; user agreed — replaces the checkbox): a toggle pill, `<button aria-pressed>`, off to
      start, kept in the address (`?cancelled=1`). Off: `faBan` 11 px `#64748b` + "Show cancelled" `#475569`. On:
      `#eef2ff`, border `#5a67d8`, `faCheck` 11 px + text `#4338ca`.
    - **Months** (Planning; user, 2026-12-03: "need a checkbox to select multiple months" — built,
      `schoolEvents/MonthsFilter.tsx`; lives by its page until a second toolbar needs a pill multi-select, then it moves
      into `FilterPill.tsx`): a pill button (the `PillSelect` look, ▾) opening a popover under it — 288 px (phone: the
      toolbar's full width, 16 gutters), white, `1px #e2e8f0`, radius 8, `0 8px 24px rgba(15,23,42,.12)`, padding 4,
      max-height `min(400px, room below)`, scrolls. Inside: two **preset rows** — **Active months** (this month on, plus any
      earlier month still holding an event not confirmed in time; the default; not offered for a past year) and **All
      months** — ✓ in a 16 px slot on the one the list equals; a hairline; then the **12 months in two columns** (Jan–Jun |
      Jul–Dec), rows 32 px (44 phone): a 16 px tick box (radius 4, `1.5px #cbd5e1`; on = `#5a67d8` + white `faCheck`, name
      600), the month 13 px, its event count right-aligned 12 px `#64748b` tabular (blank at 0). Real checkboxes in labels;
      presets are buttons with `aria-pressed`.
      **The boxes always show the months being listed** (user's choice): under a preset its months are ticked; ticking edits
      that set; a set equal to a preset shows that preset's ✓. Unticking the last month goes back to Active months (All
      months in a past year) — never an empty list. Changes apply as you tick, the popover stays open; it closes on an
      outside click or Escape (focus back to the pill). One popover at a time.
      **Pill text**: "Active months" / "All months"; "April"; "April, May"; a run of 3+ "March – May"; else "5 months"; the
      full list as `title`. **Address**: absent = Active months, `?months=all`, `?months=03,04,05` (sorted, 2 digits; an old
      `?months=03` is a set of one); a year change goes back to Active months. Chosen months with nothing are the usual
      empty-month lines; when none of them has an event, the in-card empty state "Nothing planned in these months." (one
      month: "Nothing planned in April.") + "Show all months".
    - **Collapse all**: the same pill, `faAnglesUp` / `faAnglesDown` 11 px `#64748b` + 13 px 600 `#334155`.
    The Past view's bar: "← Upcoming events" (text link) + the year stepper.
  - *Table*: one card, one real table, `table-layout: fixed`, shared widths (`COLUMN_WIDTH`) so the months line up. Header row
    36 px, white, 12 px **600** `#64748b`, sentence case, `1px #e2e8f0` under it. Cells `12px 16px`, rows ≥ 56 px, hover tint.
  - *Month band* (lighter — user agreed): 36 px, `#f1f5f9`, `1px #e2e8f0` on top (no `2px #cbd5e1` rule); chevron 11 px
    `#64748b`, name 13 px 700 `#0f172a`, " · This month" accent, the count 12 px 400 `#64748b` 8 after the name; the whole band
    one button that folds the month. **A run of empty months is one slim line** (user agreed), not a band each: "January –
    May · Nothing planned" (one month: "July · Nothing planned"), 36 px, white, 13 px `#64748b`, not a button. Planning still
    accounts for all twelve months.
  - *When column* (replaces separate Date and Starts): 200 px, two lines, never wrapping, tabular. **Upcoming leads with the
    countdown** (line 1, 13 px 700 `#334155`; "Today" / "On now" accent; "Tomorrow"; "In 12 days"; whole months past 60
    days) and the date + start time under it (12 px `#64748b`, "Thu 3 Dec · 10:00 AM" — the full range is on the event's
    page). **Planning leads with the date**
    (line 1, 13 px `#334155`, + the start time: "Sat 19 Dec · 10:00 AM"; a month-only event the **"No date yet"** pill —
    `1px dashed #94a3b8`, `#475569` 12 px 600, `faCalendarDays`) and the countdown under it (12 px `#64748b`, accent on the
    day, amber `faCircleExclamation` "Not confirmed in time"). Dates "Sat 12 – Mon 14 Dec", the year only when not the year
    shown.
  - *Columns*: **Upcoming** When 200 · Event · Stage 240 · actions **176**. **Planning** When 200 · Event · Status 140 ·
    actions **240** — wide enough for their buttons plus the cell padding, so nothing spills past the card and ⋯ sits at the
    same x on every row. **Past** When · Event · Status **170** (fits "Ended Wed 2 Dec") ·
    Stage · actions; When = the date, then the time, never struck (the Status says Cancelled). Event = title link 13 px 700
    + a 12 px `#64748b` line (place · clash mark).
  - *Stage* (`StageMeter`): bars in the stage's colour, then the name **in `#334155`** 13 px 600 (user agreed: colour on the
    bars only — a crimson or orange name read as a problem), **one line**, ellipsis, the full name as `title` and as
    screen-reader text "Stage 3 of 4: Student preparation & material readiness".
  - *Row actions* (right-aligned; the row itself doesn't open; ⋯ always last, 28 px, so it lines up down the column):
    Upcoming **Next stage** + ⋯; Planning **Set date** (outline, accent text, `faCalendarDays`) + **Confirm** (filled, no "…")
    + ⋯ on a Planning row — **a Confirmed row shows ⋯ only** (user agreed; the green Confirmed pill says why). ⋯ = Edit… (planners) · Open event · Cancel event… (red, after a separator, Confirmed
    only, planners).
  - *Cancelled rows on Upcoming* ("Show cancelled"): When line 1 the red Cancelled pill, line 2 the date struck out; title
    `#64748b`; no stage; ⋯ only; after the live rows of their month.
  - *States* — the card and its toolbar are always drawn (so the year and filters stay usable); loading, error and empty
    take the card's body under the bar, in place of the table: loading = a 200 px body with the spinner after 250 ms (the
    page doesn't jump — `<LoadingSpinner inline />` centred in a 200 px box, never the full-area spinner); error "Couldn’t load events.
    Retry" / "Couldn’t load the 2026 plan. Retry"; empty Upcoming "Nothing coming up in 2026." (+ "Go to Event planning" for
    planners; the Past and cancelled row still shows, as the empty card's last row); empty Planning "Nothing planned for 2026." + "Add event"; Active months
    with nothing "Nothing planned from December on." + "Show all months".
  - *Past and cancelled* (Upcoming only): **the card's last row** (user agreed — built, `pastRow`): 44 px, `#fafbfc`, `border-top: 1px solid #e2e8f0`, "Past and cancelled" 13 px 600 `#334155`, the count `#64748b`
    tabular, then a chevron; `?view=past`, Back works. That view: 50 rows then "Show 50 more"; title "Past and cancelled
    events".
  - *Phone*: title row (Planning's "+ Add", 44 px); under the list the Past and cancelled box (a separate box — there's no
    table card), then the other-page link as a 44 px text link, last; the toolbar stays above
    the month cards, 8 apart, every control 44 high, `flexWrap: wrap` — one row whenever it fits; when it can't
    (Upcoming with 2+ months: 145 + ~139 + 44 + gaps = 344 px > 328), Collapse drops to a second line, still at the right
    (`margin-left: auto`); the year and the filter never split — the year stepper (chevrons 44 wide; when
    another year is shown, tapping the year goes back to this year — `aria-label` "2027, back to this year" — instead of a
    "This year" button; the year then reads in the accent, no hairlines), then Upcoming's Show cancelled pill (the full
    words at every width — "Cancelled" alone reads like a status) or Planning's months pill (`flex: 1; minWidth: 0`) and
    Collapse all as a 44 px icon-only pill (`aria-label` / `title`). Month = the eyebrow heading + one card with
    hairline rows; the empty-month run is one eyebrow line with the whole run ("JANUARY – MAY Nothing planned"). Each row one link with a chevron, no row buttons (Set date / Confirm are on the event's page):
    line 1 title + at the right the countdown (Upcoming) or the status word with its icon (Planning); line 2 date · time or
    "No date yet" (Planning adds "· In 16 days" / amber "Not confirmed in time"); line 3 the stage — bars + name, one line
    (Upcoming; bars replace "3/4"); line 4 the clash mark.
  A **clash mark** (BR-EV-12, `EventParts.tsx` `ClashMark`) is amber `faCircleExclamation` + "Clashes with Sports day" /
  "Clashes with 2 events" (names in the tooltip) — a warning, never red.
  **Set date, Confirm and Edit open pop-ups, never pages** (user, 2026-12-03 — built: `schoolEvents/EventPopups.tsx`
  `SetDateModal` / `ConfirmEventModal` / `EditEventModal`, the fields shared with the add page from `eventDraft.tsx`): the
  list stays where it was (scroll, folded months). **When** is a `SegmentedControl` **Month only · Exact dates** (month first
  — the plan starts as a month; only while Planning), then the date(s) or month with the hint under the date field
  ("Planned for June." — the year added when it isn't this year), the clash mark.
  - *Set date*: `FormModal` 480 "Set date", the event's name as its subtitle, only the when + optional times — Save, toast
    "Date saved". **Save is on whenever the form is valid** (user, 2026-12-03: "why cannot save"); with nothing changed it
    just closes — no request, no toast. Same for Edit.
  - *Confirm*: §6 "An action that needs a few fields, then tells people".
  - *Edit* ("Edit…" in the rows' ⋯ on both pages and on the event page): `FormModal` 560 "Edit event", the same three tabs
    and Basics order as Confirm (Name · When · Place · Times | Person in charge · Details | Who it’s for); every field
    optional while Planning. On a **Confirmed** event a save that changes the date, time or place tells staff, so it says so
    first — the `notice` with an **amber `faBell`** ("3 staff are told about the change.") and the button **"Save and tell
    staff"** (desktop; in the phone sheet's title bar it stays "Save" — the strip under the tabs says who's told); a new
    audience only: "Anyone new to the audience is told it’s on.", button "Save". Toast "Saved" / "Saved — staff told".
  All three open at once and load the event inside, in the shape of the loaded pop-up (spinner after the usual delay;
  "Couldn’t load the event. Retry"; "Already confirmed." / "This event was cancelled." / "A past event can’t be changed."
  with Close). A date already past shows its red reason under the field the moment the pop-up opens. Someone else saved
  first (409): the amber box on Basics keeps only this person's changes ("Confirm again to keep yours, or use their
  version"); if they confirmed or cancelled it meanwhile, the pop-up becomes one line ("Aisyah confirmed this event on 3 Dec,
  10:02 AM.") + Close.
  Adding stays a page (`/operations/school-events/new`): a **new** event asks only for the name + when (+ optional times).
- **A managers' detail page with a status lifecycle** (built: `schoolEvents/SchoolEventDetailPage.tsx`; the shape of
  `StaffNoticeAdminDetailPage`): Back link → title 24 px 800 with the **status pill** beside it → one meta line (dates · time
  · place · countdown) → any caveat (12 px "Only managers see it." on Planning; amber `faCircleExclamation` "Not confirmed
  in time. Change the date to confirm it.") → the clash box → one card of label-left facts (When / Where / For "Everyone · 3 staff" / In charge / Stage),
  the details text under a hairline → History. Actions top-right follow the status — the filled one only when
  something waits (Planning: ⋯ · Edit… · **Confirm…**, which open the Edit and Confirm pop-ups; Confirmed: ⋯ · Edit…); rare and
  destructive ones in the ⋯ (Cancel event… red, Confirmed only; Delete… red, Planning only). A refused primary stays visible, `aria-disabled`,
  with the reason in words on the page. Cancelled: a red band on top ("Cancelled by Admin on 1 Dec: reason."), no actions.
  Phone: the actions get their own row under the meta — primary `flex: 1` (44 px), Edit, ⋯.
  **History rows**: icon (`#64748b`) + **verb** by name (· "3 staff told" · ": reason") · time; a change lists each field
  "Place Hall → Field" (12 px `#64748b`, `faArrowRight`). Every kind has a verb in `KIND_LOOK` — never the raw kind
  ("STAGE"); a stage move reads **"Stage moved"** + the line "Stage Initial planning → Program design".
  **Status pills** (`EventParts.tsx` `EventStatusPill`, on `StatusPill`): Planning `#f8fafc` / `#475569` `faEyeSlash` (tooltip
  "Only managers see it") · Confirmed `#ecfdf5` / `#047857` `faCircleCheck` · Cancelled `#fef2f2` / `#b91c1c` `faBan` ·
  "Ended 14 Dec" `#f1f5f9` / `#475569` `faClock`. Three statuses only — Tentative and Postponed are gone (user, 2026-12-03;
  old dev data migrated); an old "Postponed" history row still reads as such.
  **The clash box** (`ClashBox`, form and detail): amber notice, `faTriangleExclamation`, bold "Same day as another event" /
  "Same day as 2 other events", one link per event ("Sports day · Sat 12 – Mon 14 Dec · Planning", new tab so a form isn't
  lost), then one plain line that it doesn't block.
- **Granting points** (HRMS → Staff Points, `/hr/points` and `/hr/points/:teacherId`; *agreed 2026-12-16, revised by the
  designer 2026-12-18 (FB-102 HR spec), built 2026-12-18 (F1), not yet released; **"only a person's managers grant"**
  (user, 2026-12-18) built 2026-12-18, not yet released — the parts marked ⟨line⟩*; `points-rewards.md` BR-PTS-114 to
  123, ADRs 0037, 0042; files
  `pages/hr/points/`: `StaffPointsListPage`, `StaffPointsPage`, `GrantPointsModal`, `DeductPointsModal`,
  `CorrectGrantModal`, `PointChangesModal`, `pointsHrUi.tsx` (look, pills, reasons in order), `staffPointsList.ts` /
  `staffPointsHistory.ts` (sort, search, row words, correction checks — pure)). **Settled in the build** (where the spec
  was silent): Grant from a person's page opens prefilled with them, the full staff list loading when it opens so others
  can be added; a refused Remove is an error toast with the dialog left open, a refused Correct is the pop-up's red
  `problemText`; Correct's "Why it’s corrected" is required only once something has changed (nothing changed → Save just
  closes); the Changes pop-up opened with an empty log reads "No changes yet."; the Redeemed row's reason links "Rewards to
  deliver" for whole-school HR (`RowMenuItem.disabledNote`); Grant / Correct from a row or person open with **For**
  focused; no text field has `maxLength` — past its limit (191 / 2,000 / 500) the text is kept as typed, the hint turns
  red "Use 191 characters or fewer." and the primary is off; a leaver's picker hint reads "Senior EI · Left 27 Nov". The old `teacher-view` 3-step wizard is **one `FormModal`**. The person view is a **page, never a
  panel** (long history, pop-ups from it, an address for Back and links). It is the admin ledger; the staff Rewards page
  (`/teachers/:id/rewards`, view-only band) is what the person sees, opened from the page's ⋯ "See Aisyah’s Rewards page".
  - *Who* (first reason that applies — own → left → access → nobody above → line): readers are admins, HR + Whole-school
    HR, HR + "Grant points" (their line); never listed themselves. ⟨line⟩ **Only someone above a person in the "Reports
    to" chain grants, deducts, corrects or removes their points** (holding "Grant points"); an admin, anyone.
    Whole-school HR still *sees* everyone, but changes points only inside their own line. **The server decides, the
    screen only words it**: one code per person, `StaffPointsRow.changeRefusal` / `TeacherPoints.viewer.changeRefusal`
    — `'own' | 'left' | 'noGrant' | 'noManager' | 'notInLine'`, or null when the reader may (always null for an admin
    past own / left) — worded by `pointsHrUi.tsx` `refusalText` (BR-PTS-121's words; `isPersonRefusal` = own / left,
    which outrank a history row's kind). The list's `viewer.canGrant` only says whether they hold "Grant points".
    **Controls are never hidden**: Grant / Deduct stay `aria-disabled` with the reason as one 12 px `faCircleInfo`
    line under the title (`aria-describedby`) and as the ⋯ menu's foot line: no "Grant points" → "View only. Granting
    points isn’t part of your access." (the menu foot without "View only."); own "These are your points. Nobody grants,
    deducts or corrects their own."; a leaver "Mei left on 30 Nov, so Mei’s points can’t change."; ⟨line⟩ nobody set
    above them "Nobody is set above Aisyah in the reporting line, so only an admin can change Aisyah’s points. Set who
    Aisyah reports to on their staff record."; ⟨line⟩ outside your line "Aisyah isn’t in your team. Only someone Aisyah
    reports to, directly or higher up, or an admin, can change Aisyah’s points." (first name, never "her" / "his").
    *Open (designer review 2026-12-18): the last two run 5 lines in the 220 px ⋯ foot — shorter words proposed.*
    Correct / Remove follow the same reasons (no separate "only whole-school HR corrects" rule any more). The correction
    log is content, not a control — not drawn for those the server refuses.
  - *List* (Staff notices frame: 900, `24px 32px 48px`): title **"Staff points"** + filled "+ Grant points" → toolbar:
    `SearchBar` "Search staff" (`?q=`) + a **toggle pill "Show staff who have left · 4"** (the "Show cancelled" look,
    `aria-pressed`, `?left=1`; 0 → disabled, `title` "Nobody has left yet.") → one table card: Staff (name link 13/600,
    position 12 `#64748b` under) · Balance 96 · This month 112 (a 0 in `#64748b`) · Last granted 240 ("3 Dec · Perfect
    monthly…", 12 `#64748b`, "…" + `title`; none "—") · ⋯ 44 (Grant points… · Deduct points…, disabled items with a
    reason line at the menu's foot). **Sortable headers** (`aria-sort`, arrow 10 px; figures start high → low; `?sort=`,
    replace). Leavers, with the toggle on, follow under a 36 px `#f1f5f9` band "Left · 4". Pills, **neutral on this page**
    (nothing to act on): "Last day 31 Dec" (`faDoorOpen`, `lastDayText`) and "Left 27 Nov" (`faUserSlash`), `#f1f5f9` /
    `#475569`, 11/700. Under the card one `faCircleInfo` 12 px line: "Staff who report to you." (team) and / or "You
    aren’t listed: nobody grants points to themselves." (viewer on staff). ⟨line⟩ Whole-school HR holding Grant points
    with some, not all, current rows changeable (`changeRefusal` null): "You can grant points to the 8 staff who report
    to you." (one: "… to Aisyah, who reports to you."); all (an admin, the head) — no such line. Current rows but none
    changeable → the view-only line under the title instead (`NO_ONE_IN_LINE`): "View only. Points are granted by each
    person’s managers, and nobody reports to you." (the "+ Grant points" off, the same words as its `title`). No row marker for "in your line" — the ⋯ and the pop-up say it. Phone: "+ Grant" 44 in the title row; search
    and toggle (+ a "Sort" `PillSelect`) 44, wrapping; one card of link rows — name + "420 pts" ›, "Junior EI · 30 this
    month", the pill on its own line; leavers in their own card under a "LEFT · 4" eyebrow; no row ⋯.
  - *States*: title, button and toolbar always drawn; card body 200 px, spinner after 250 ms; "Couldn’t load staff
    points. Retry"; nobody in scope "No one reports to you yet." / "No other staff yet." (Grant disabled, `title` "No one
    to grant points to yet."); searched to nothing "No staff match “ais”." + "Clear search" (+ "Include staff who have
    left" while the toggle is off and some have left).
  - *Grant pop-up* (`FormModal` 560, label-left; sheet on a phone): **Staff** (`MultiSearchSelect` "Choose staff";
    prefilled from a row or a person; the rows with no `changeRefusal` A–Z, pickable; ⟨line⟩ current staff with one
    disabled + `searchOnly`, "Junior EI · Not in your reporting line" (as built, for both `noManager` and `notInLine`);
    leavers disabled "Left 30 Nov" only while a search matches; self last "Nur (you)" · "You can’t grant to yourself";
    the last rule row "Only staff who report to you" in team scope or whenever a current row is refused) · **For** (native
    select, `SearchSelect` past ~15: disabled "Choose a reason", `<optgroup label="Earning rules">` "Perfect monthly
    attendance (30)", then "Other reason"; no rules → "No earning rules yet." + "Add rules ↗" when `viewer.scope` is
    `all`) ·
    **Reason** (Other only, "Staff see this in their history.") · **Points** (96, `inputMode="numeric"`; a rule fills
    and locks it, "Set by the rule."; Other 1–10,000, grey "Enter the points." / red "Use a whole number." · "Use 1 to
    10,000 points.") · **Note** (optional, "Only managers and HR see it."). Notice `faBell` "**Aisyah gets 30 points** and
    is told now." / "**3 staff get 30 points each** and are told now."; "Grant points" ("Granting…"; phone "Grant"); toast
    "Points granted". Some fail: the pop-up stays, the granted leave the field, red `problemText` "Granted to Aisyah and
    Siti. Couldn’t grant to Mei: ⟨server’s words⟩".
  - *Deduct* (`FormModal` 440, subtitle the name): the 12 px `faCircleInfo` line "Granted by mistake? Correct or remove
    that grant instead, so the Leaderboard stays right." (one wording — whoever may deduct may correct) → Points ("Aisyah has
    420 points."; red "Aisyah has 420 points. Deduct 420 or fewer.") → Reason (required, "Aisyah sees this.") → Note
    (optional). Notice `faBell` "Aisyah loses 10 points and is told why."; **"Deduct points"** red `#b91c1c`
    ("Deducting…"); toast "Points deducted". Sent through the grant endpoint as a negative amount — only via
    `api/points.ts` `deductPoints`, never negated on a screen. No answer or a 5xx (`wasRefused` is false; *1.259.0, on test, not in production*): it may have been
    saved, so red "We couldn’t confirm the deduction from Aisyah. Check Aisyah’s history before deducting again.", as Grant points says. At 0 points the buttons are off: "Aisyah has no points to
    deduct."
  - *Sent twice* (ADR 0047; *built 2026-12-22, not released; reviewed*; strings in `hr/points/sentTwice.ts`, ids in
    `utils/requestIds.ts`): Grant and Deduct each keep one `requestId` per person (`purposeOf.grant` / `.deduct`); after a lost
    answer the next press re-sends it. The words come from the screen, never the server's message. Separate ids mean an earlier
    send is always the same kind as the pop-up's. Points always shown positive, `en-MY`.
    - *Grant, per person*: a new grant, `repeated` (granted once — counts as granted), `ALREADY_SENT` and `removed` all leave the
      field and the run goes on; a refusal, no answer / 5xx, or `REQUEST_ID_USED` stops it, as today. **No answer now keeps that
      person in the field** (their id is kept, so the next press can't give twice); the words stay "We couldn’t confirm the grant to
      Mei. Check Mei’s history before granting again." in this release.
    - *Grant, all done, nothing to explain* → closes, toast: all new "Points granted"; one person, `repeated` "Already granted";
      several with any `repeated` "Granted once each".
    - *Grant, otherwise* → stays open; `problemText` in this order, one sentence each (tone `error` if a failure is among them,
      else `info`): "Granted to Aisyah and Siti." (new ones only — never a name twice) · "Mei’s earlier grant went through, so nothing more was
      given." (`repeated`, when the pop-up stays for another reason; several in one sentence: "Mei’s and Ken’s earlier grants
      went through, …") · `ALREADY_SENT` "Your earlier grant to Mei went through —
      30 points for “Helping” — so nothing more was given. To grant this too, choose Mei again." · `removed` "What you
      sent Mei earlier went through and was later removed, so nothing was given now. To grant this, choose Mei again." · then the
      failure as today, or `REQUEST_ID_USED` "Couldn’t grant to Mei. Nothing was given — grant again." Once anyone was granted
      in this pop-up, Cancel reads **"Close"**.
    - *Deduct*: `repeated` → closes, toast "Already deducted". `ALREADY_SENT` → stays open, the form as it was, `info`: "Your
      earlier deduction from Mei went through — 10 points for “Late” — so nothing more was taken. To take this too, press
      Deduct again."; `removed` "What you sent Mei earlier went through and was later removed, so nothing was
      taken now. To deduct this, press Deduct again."; `REQUEST_ID_USED` red "Couldn’t deduct from Mei. Nothing was taken —
      deduct again." The next press is the new confirm (new id). No answer: unchanged.
    - *Next release* (ADR 0047 piece 3, not before — a new page may meet an old server): no answer may say "We couldn’t
      confirm the grant to Mei. Grant again — it won’t be given twice." (Deduct: "… Deduct again — it won’t be taken twice.").
  - *A person*: "‹ Staff points" (13 `#64748b`; phone one 44 px button, `useGoBack('/hr/points')`) → the real name
    24/800 + the neutral pill → meta "Junior EI · Branch" → actions top-right **⋯** (See Aisyah’s Rewards page) ·
    **Deduct points** (outline) · **Grant points** (filled); phone their own row, Grant `flex: 1`, 44 → one card of three
    figures (Balance · Earned this month · Earned in total: 12 `#64748b` over 24/700 tabular; phone 20/700, "This month" /
    "In total") → **History** heading with **"Changes · 3 ›"** at its right (Whole-school HR and admins, above 0 — at the
    heading, never after a list that loads as you scroll) → the table, 20 rows then `LoadMoreSentinel`: Date 88 (`fmtDay`)
    · What (a grant's reason; other kinds lead with `LEDGER_KIND_WORD`) · By 140 (`createdByName`; "—" for a lapse or no
    name) · Points 80 (signed, true minus, green `#047857` only for `kind === 'earned'`) · Balance 88 (`#64748b`) · ⋯ 44.
    Under What: the note (`faLock` 10 + 12 `#64748b`); a corrected row's **"Corrected"** badge (11/700 `#475569` on
    `#f1f5f9`) and one "Was ~~50~~" / "Was ~~Open day~~" line per changed fact (§5 "Was"). Phone: card rows — What +
    points + ⋯ (44), then "3 Dec · Nur · Balance 420", note, Was. States: no title while loading; "Couldn’t load Aisyah’s
    points. Retry"; history alone failing keeps the figures; 403 "You can’t see this person’s points." + "Back to Staff
    points"; 404 "This person isn’t on the staff list."; no rows "No points yet." + "Points granted to Aisyah show here."
  - *Row ⋯* — on **every** history row, so the column lines up: "Correct…" · separator · "Remove…" (red). On only grant
    and deduction rows, for whoever may grant to this person (the page's `changeRefusal` is null). Otherwise disabled
    with one reason at the menu's foot (`staffPointsHistory.ts` `correctBlocker`: the person's own / left reason → the
    row's kind → the reader's no-access / nobody-above / not-in-line reason): a Redeemed row "Points spent on a reward
    can’t be changed. To give them back, cancel the reward in Rewards to deliver, if it hasn’t been delivered yet." (a
    link for whole-school HR); "Points back from a cancelled reward can’t be changed."; "Lapsed points can’t be changed.";
    then the *Who* reasons above.
  - *Correct* (`FormModal` 480 "Correct grant" / "Correct deduction", subtitle "Helped at the open day · 12 Nov"; all
    prefilled): Points (always positive — a deduction's is the amount taken off; sent signed) · For ("Staff see this in
    their history.") · Note · **Why it’s corrected** (required, up to 500, "Aisyah sees it.", a counter past 450). Red from
    the balance on screen: a minus → "A grant stays a grant. Remove it and make a deduction instead." / "A deduction stays
    a deduction. Remove it and grant points instead."; "Aisyah has spent some of these points. Use 20 or more."; "That
    would take Aisyah below zero. Deduct 450 or fewer." Notice `faBell` "Aisyah is told, with your reason." (only the note
    changed: none). "Save" on whenever valid; unchanged closes. Toast "Grant corrected" / "Deduction corrected".
  - *Remove*: `DeleteDialog` component form, reason in `extra` ("Why it’s removed", "Aisyah sees it."), `confirmDisabled`
    until filled, `actionLabel` "Remove": `Remove “Helped at the open day”?` · "Aisyah loses these 30 points and is told
    why. The change is logged." (a deduction: "Aisyah gets these 10 points back …"). A grant larger than the balance →
    blocked: "Aisyah has spent some of these points, so removing this grant would take the balance below zero." Toast
    "Grant removed" / "Deduction removed".
  - *Changes* (read-only `FormModal` 520 "Changes to Aisyah’s points", Close only), newest first: "**Corrected** by Nur on
    14 Nov" / "**Removed** by …" → "Helped at the open day: 50 → 30 points" (`faArrowRight`), "“Open day” → “Helped at the
    open day”", removed "Helped at the open day, 50 points", **neither changed → "Note changed"** (the log keeps no note)
    → "Reason: ⟨why⟩" 12 `#64748b`.
- **On the Leaderboard** — a per-person setting on the staff record (user, 2026-12-18; *built 2026-12-18, not yet
  released*; replaces the "first three career steps" rule; BR-PTS-124 to 127; `settings/EditTeacherPage.tsx`): the
  **Personal** section, its own card **"Points & rewards"** (the eyebrow card look) last (after Employment, outside the
  pay block — pay surfaces never carry points), also on `/teachers/new` (on by default). One `FormSwitch` (`trailing`
  on a phone): title **"Show on the Leaderboard"**, hint "Ranked with colleagues by points earned. Points and rewards
  work either way." Saved with the record's Save, like every other field there — no instant save, no toast of its own;
  sent only by those who may change it. Whole-school HR and admins change it, **never on their own record**; anyone
  else sees it `disabled` in its state, the hint's second sentence saying who changes it: "Only whole-school HR changes
  this." / on your own record "Someone else in whole-school HR changes this for you." A per-person *inclusion* setting
  goes in the section about the thing it includes them in, never in a pay block.
- **A queue HR works through** (HRMS → Rewards to Deliver, `/hr/rewards`, `pages/hr/rewards/RewardsToDeliverPage.tsx` +
  `DeliverRewardModal`, `DeliveryDetailsModal`, `rewardsHrUi.ts` (view param, "17 days ago", leaver counts and
  sentences, own-reward words — pure); *agreed 2026-12-16, revised by the designer 2026-12-18, built 2026-12-18 (F2), not
  yet released*; BR-PTS-14, 24, 25, 37, 39): frame 1040; title "Rewards to deliver", no create button, **no filled button
  on the page**.
  - *Leaver banner* — **the pattern for "some rows need doing before a date" on a work queue**: a `role="status"` amber
    strip (`#fffbeb`, `1px #fde68a`, radius 12, `12px 16px`, `faCircleExclamation` `#b45309`, 13 `#334155`, the count
    bold) **above the segments, on every view** (it's about the queue, not the view you're on), left out at 0 and until
    the open rows load, no link (the rows below are the fix; the pills mark which). Worked out on the client from the open
    rows: "**2 rewards** are for staff who are leaving. Deliver them before their last day." / "**1 reward** is for
    someone who has left. Deliver it or cancel it." — one or both sentences.
  - `SegmentedControl` **To deliver (5) · Delivered · Cancelled** (`?view=delivered|cancelled`, replace; count only on To
    deliver, from the summary) → one table card.
  - *Words*: HR reads **New · Pending · Delivered · Cancelled** (`HR_REWARD_STATUS`: amber `faClock`, amber
    `faHourglassHalf`, green `faCircleCheck`, red `faBan`); staff read Requested · Being arranged · Received · Cancelled.
    "In wallet" is never on a screen.
  - *To deliver*: **one list, oldest redeemed first** — New and Pending mixed, the Status column tells them apart (the
    oldest waiting is the most urgent). Columns: Redeemed 112 ("1 Dec" over "17 days ago") · Reward (24 px neutral tile,
    name 13/600, code 12 `#64748b`) · Staff 200 (name; **amber** "Last day 31 Dec" / "Left 30 Nov" pill under it — here a
    reward must reach them first) · Status 120 · Points 80 · Value 104 ("RM 15.00", or "—" with `title` "Redeemed before
    the reward had an RM value.") · actions 148: **"Deliver"** outline (`1px #c7d2fe`, `#4338ca`, 28) + ⋯ = Mark as
    pending (New only) · Open Mei’s points · separator · Cancel reward… (red). Mark as pending needs no dialog; the
    pill reads "Pending…" until the list holds the new status; toast "Marked as pending"; a 409 is an info toast +
    refetch. The bell's link `?r=:id` scrolls that row into view (centred; instant under reduced motion) with the
    `#eef2ff` tint + an inset 3 px accent bar (`box-shadow: inset 3px 0 0`, so nothing shifts) until the next click on
    the page; the param is then removed (replace). Row hover `#f8fafc` only under `@media (hover: hover)`.
  - *Your own* (BR-PTS-39): "Nur (you)"; Deliver and ⋯ items `aria-disabled`, `title` "You can’t deliver or cancel your
    own reward."; one 12 px `#64748b` line in the row "Your own reward. Someone else in HR delivers or cancels it."
  - *Deliver* (`FormModal` 480 "Deliver reward", subtitle "Coffee voucher · Mei Ling"): Voucher code (optional, 60, "If
    there is one. Mei sees it.") · Instructions (optional textarea, "How to use or collect it. Mei sees it."); notice
    `faBell` "Mei is told it’s delivered."; "Mark as delivered" (phone "Deliver") on unless a field is past its limit
    ("Delivering…"); toast "Reward delivered". 409 → the body becomes "Nur already delivered this on 3 Dec." + Close
    (closing refetches); 403 → "You can’t deliver your own reward." the same way.
  - *Cancel*: `ConfirmDialog` "Cancel Mei’s Movie tickets?" · "The 350 points go back to Mei, and Mei is told your
    reason." + a required Reason (up to 500) whose hint is **one constant awaiting Q18**: "Mei is told this reason." (true
    either way), "Add a reason. Mei is told this reason." while empty, the Reason focused on open · **"Keep reward" /
    "Cancel reward"** (red — the §4 cancel exception; "Cancelling…" while saving); toast "Reward cancelled"; 409 / 404 →
    the dialog closes, an info toast with the server's words, refetch; any other failure keeps the dialog and the reason,
    with a red line under it.
  - *Delivered* (newest first, 50 at a time, `LoadMoreSentinel`): Delivered ("3 Dec" over "by Nur") · Reward · Staff ·
    Points · Value · ⋯ "View delivery details…" (read-only pop-up: voucher code, instructions, "Delivered by Nur on 3 Dec,
    10:42 AM", redeemed, code, value). *Cancelled* (same paging): Cancelled ("5 Dec" over "by Nur") · Reward · Staff ·
    Points back · Reason (2-line clamp + `title`). No leaver pill and no status column in these two views.
  - *States*: card and segments always drawn; body loading 200 px; "Couldn’t load rewards. Retry"; none waiting
    "Nothing to deliver." + "Show delivered"; "No rewards delivered yet."; "No cancelled rewards."; a failed page under
    the rows "Couldn’t load more. Retry". *Phone*: segments full width (44); one card of rows — reward + points, staff +
    pill, "(New) · 1 Dec · 17 days ago · RM 15.00", then Deliver (outline, `flex: 1`, 44) · ⋯ 44; Delivered rows
    "Delivered 3 Dec by Nur · RM 15.00" with the ⋯ at the right under the facts; Cancelled rows show the reason in full.
    The pop-ups become sheets; the Cancel dialog stays a centred `ConfirmDialog` (buttons 44).
- **A staff-app page seen by someone who isn't its owner** (a manager, HR or an admin on `/teachers/:id/rewards…`, and the
  Settings preview `?preview=1`; *built 2026-12-16*; BR-PTS-33, 34; `ViewOnlyBand` in `pages/rewards/rewardsUi.tsx`):
  one neutral band under the title (`#f1f5f9`, radius 12, `12px 16px`, 24 below, `faEye` `#64748b` + 13 px `#475569`):
  "Viewing Aisyah’s rewards. Only Aisyah can redeem." (preview: "Preview of Aisyah’s rewards. …"; *the goal words
  removed with the goal feature, built 2026-12-16*). Every owner-only control — Redeem — **stays in place, shown off**
  (`offStyle`: `#f1f5f9` / `#64748b`, `cursor: default`, no fade), `aria-disabled` (still focusable, pressing does
  nothing), `aria-describedby` on the band (`VIEW_ONLY_BAND_ID`), `title` "Only Aisyah can redeem." (`onlyOwnerCan`);
  never hidden, and no second reason line under it — the band is the reason. Navigation (the views, How to earn, a
  reward's page) stays live. Owner = `useRewardsViewer` (`user.teacherId === id` and not preview); `link()` keeps
  `?preview=1` on every rewards link.
- **Settings page:** inside `SettingsLayout`, listed in `settingsNav.ts`; title only (24 px, no breadcrumb, no subtitle).
  **Fixed parts first, a growing list last** (first Settings → Talent matrix, §5 "A named grid"): sections of a known
  size go on top; a list that grows (forms, branches…) goes last, one row per item with a one-line summary. *Built
  2026-12-06 (user):* each row is a drill-in link (trailing ›) to the item's own page with its own Save — the page's
  Save covers only its own fields, never the items'. Items that need action are named in an amber `SettingsNote` at the
  top whose link opens the item (one) or jumps to the list (several). Leaving a page with unsaved changes through its
  own links asks first (`ConfirmDialog` "Leave without saving?" · "Leave"); the tab, `beforeunload`.
- **Staff onboarding** (*agreed 2026-12-20; built 2026-12-22, not released; reviewed* — FB-109; rules: `staff-onboarding.md` BR-ONB-1 to 47). The user chose pages
  for HR and for staff, and kept the pop-up for students: `ChecklistModal`, `ChecklistEditor` without its new prop and
  `OnboardingPage` look and work as before. The layout, words and details here are the designer's unless a rule is named.
  - *Shared list of periods* — one component for both pages (`components/onboarding/PeriodList.tsx`; `accent`, `touch`),
    the server or one pure helper giving the periods and dates, never each screen. **One white card, a hairline between
    periods.** Period header = one button, `aria-expanded`, inside an `h2`: `faChevronRight` 11 (90° open) · 8 · name 14/600
    (staff 16/700) · 8 · dates 13 `#64748b` · right: the count 13 tabular. 44 high (staff 56).
    | Period is | Dates | Right | Opens as |
    |---|---|---|---|
    | Overdue | "Was due 10 Jan" | red `#b91c1c` 600 `faCircleExclamation` "2 overdue" | open |
    | Open now | "11 – 17 Jan" (Before start "Due 3 Jan"; a Day, First day too: "Due 4 Jan") | "1 of 3 done" | open |
    | Any time | "No due date" | "0 of 2 done" | open |
    | Later | "18 Jan – 3 Feb" | "0 of 4 done" | folded |
    | All ticked | its dates | green `#047857` `faCircleCheck` "All 3 done" | folded |

    In that order (BR-ONB-17). **One group per When used** (FB-141, BR-ONB-56): "Before start", "First day" (Day 1), "Day 45",
    "Week 6", "Month 9", "Any time" (`staffOnboarding/periods.ts` `periodName`); periods may overlap (Week 3 inside Month 1),
    so two can be open at once. Dates in the style of `schoolEvents/eventDisplay.ts` `shortDatesLabel` but with no weekday, the
    year only when it isn't this year.
    An overdue period's tasks share one due date, so it's said once, in the header; each unticked box adds it for screen
    readers ("overdue, was due 10 January"). **Order and folding are settled when the page opens**: ticking a period's last
    task turns its count green, but nothing moves or folds under the finger until the next visit.
    **Before start** (user, 2026-12-20: "yes"; HR's tasks only, so never on My onboarding or Home) is open from set-up, due the
    day before the start date and overdue from the start date, so it comes ahead of First day. Someone added to the app
    after their start date keeps the heading, overdue at once like their other past tasks (BR-ONB-15). Only for someone given
    tasks through "Create Onboarding Tasks" after they had started do they sit under Any time: no heading, never overdue.
  - *A task row* — the whole row is the checkbox's `<label>`: box 18 (staff 24), accent when ticked · 12 · text 14 (staff 15)
    `#334155`, ticked `#64748b`, not struck through · `ChecklistStepInfo` · `ChecklistLinkButton` (phone: the button under the
    text, left-aligned with it). Min height 36 (staff and phone 48). No box or tint per row.
  - *Ticking* saves that one task at once (BR-ONB-23): the tick shows straight away, no spinner, no toast; a second press on
    the same box waits for the answer. **Not saved:** the tick goes back and the row gets, under its text, red 12 px
    `faCircleExclamation` "Couldn’t save that tick." + **"Try again"** (`role="alert"`), gone once it saves. **Steps changed
    meanwhile** (409): the latest list loads and a `#f1f5f9` `faCircleInfo` band comes into view above it, with focus: "These
    steps have changed. Check your last tick." + ✕.
  - *HR's page for one person* (`/hr/onboarding/:teacherId`, `StaffOnboardingPersonPage`; `HR_SEE_ALL_STAFF`, else
    `/no-access`), 860 wide, "A person" pattern (Staff points): "‹ Staff onboarding" (`useGoBack('/hr/onboarding')`) → name
    24/800 (phone 20) → meta 13 `#64748b` "Senior EI · Week 2 · Started 4 Jan 2027" (ahead: "Senior EI · Starts on 4 Jan 2027";
    day 1 "First day"; past the end, the period that ended last: "After Week 8", BR-ONB-57) → right: **⋯ · Complete onboarding** (the one filled button; phone: their own row, the
    button `flex: 1`, 44).
    - Until both lists are done the button is off (`#f1f5f9` / `#64748b`, `aria-disabled`) with the reason on the line below,
      12 px `faCircleInfo`: "2 HR tasks and 1 of their own left." · "Set up the HR tasks first." Saving "Completing…"; then back
      to the list, toast "Onboarding complete". No confirmation (BR-ONB-32). Failed: the server's words on that same line, red.
    - Inside a period, two small headings 12/600 `#64748b`: **"HR tasks"**, then **"Their own tasks"**; one with no task there is
      left out. Group by period first, list second: what is due this week is one place, whoever does it.
    - ⋯ (`RowMenu`): "Open staff record" · "WhatsApp Aisyah" (off: "No phone number on their record.") · separator · "Mark all HR
      tasks done…" · "Mark all their own tasks done…" (off: "All HR tasks are done." / "Aisyah’s own tasks are all done." /
      "Aisyah has no tasks of their own."). `ConfirmDialog` "Mark all HR tasks done?" / "Mark all of Aisyah’s own tasks done?" —
      "This ticks 5 of HR’s tasks for Aisyah. 3 aren’t due yet." / "This ticks 4 tasks on Aisyah’s own list. 1 isn’t due yet."
      (nothing early: first sentence only) · **"Mark all done"** ("Saving…"); toast "Tasks ticked".
    - A list differs from Settings (BR-ONB-27): a `#f1f5f9` `faCircleInfo` band above the card — "The steps in Settings have
      changed since Aisyah’s list was made." + outline **"Update to latest steps"**. One `ConfirmDialog` for both lists, "Update
      to the latest steps?": one line per list that differs ("HR tasks: 2 added, 1 removed."; parts at 0 left out; both at 0: "HR tasks: only
      the order, descriptions, links or times changed." — the server doesn't count changed times), then "Ticks
      stay on steps that still match.", then, above 0, amber `#b45309` `faTriangleExclamation` "4 tasks will be overdue straight
      away." · **"Update steps"** ("Updating…"); toast "Steps updated".
    - No HR tasks: above the card, "No HR tasks yet." + **"Add steps from Settings"**; Settings empty too: the button is off, "There
      are no HR steps in Settings yet." + "Add them ›" (`/settings/staff-onboarding`). No own tasks: the heading is left out.
    - Loading: no title, one 200 px card, spinner after 250 ms. Error "Couldn’t load this onboarding." + Retry. Completed:
      "Aisyah’s onboarding is complete." Left, or a Last Working Day is saved (they
      may still be working): "Aisyah is no longer onboarding." Unknown: "This person isn’t on the staff
      list." — each with "Back to Staff onboarding" and no boxes to tick.
  - *My training → Onboarding* (user, 2026-12-24: onboarding "should show under the training"; 2026-12-28: "should only
    have 2 options, trainee and trainer. this onboarding should be in trainee"; 2026-12-30: "for the onboarding ui, can refer
    to this design" — the page redesigned from the user's mock-up; *built 2026-12-30, not released* —
    `TeacherMyTrainingPage.tsx`, `staffOnboarding/TeacherMyOnboardingPage.tsx`, `staffOnboarding/MyOnboardingPanel.tsx`,
    `components/onboarding/PeriodCards.tsx`, `teacherHome/myTraining.ts` `showsOnboarding`). My training (title "My
    training" 30/800, top bar "My Training", content max 640) has **two segments, "Trainee · Trainer"** (violet, each with
    its open count). An old `?tab=onboarding` opens Trainee.
    - **The Onboarding row**, first on Trainee, only while they're onboarding with tasks of their own (`showsOnboarding`: `status`
      "onboarding" and at least one task — a deliberate exception to "never hide a control", §6: it's content that exists
      only for new joiners): one link card (as built, `TeacherMyTrainingPage.tsx` `OnboardingRow`), white, radius 20
      (`STAFF_RADIUS.banner`), padding 16, no border · a 44 circle `faRocket` white on violet · "Onboarding" 15/800 · "4 of 6
      done" 13/700 `violetText` (all ticked: "Done" green) · an 8 px track (`STAFF.track`, violet fill, `#16A34A` when done)
      · "2 tasks to do" 13 dusk ("All tasks ticked") · `›`; `aria-label` "Onboarding, 4 of 6 done". Opens the Onboarding
      page. The **External training** card is the same card (*built on dev 2027-01-01*, FB-163: one local `SummaryCard`
      used twice, after Onboarding in one `<ul>`, gap 12; `count: null` → no count and no bar) — §5 "External training".
    - **The Onboarding page** `/teachers/:id/my-training/onboarding` (title "Onboarding" 30/800, top bar "Onboarding",
      `GO_BACK`; `/my-onboarding` redirects here with `FIRST_ENTRY_STATE`, so Back from a bookmark falls back to Home):
      ```
      ┌──────────────────────────────────────────┐
      │ [▣]  4 of 6 tasks complete          67%  │   progress card
      │      ▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░                  │
      └──────────────────────────────────────────┘
      Remaining tasks (2)
      ┌──────────────────────────────────────────┐
      │ [▦] Any time            (2 of 3 done)  ⌃ │   one card per unfinished period; one open at a time
      │     No due date                          │
      │ ───────────────────────────────────────  │
      │ [ ] Read the staff handbook               │   unticked: bold, on a soft violet band
      │ [✓] Learn the fire-drill procedure        │   ticked: grey, not struck through
      └──────────────────────────────────────────┘
      ┌ [▦] Week 2   4 – 10 Jan 2027  (0 of 1 done)  › ┐
      Completed (2)
      ┌ (✓) Day 4  Due 31 Dec              Done  › ┐   one card, a row per finished period
      ```
      - *Progress card*: white, radius 18, `1px #eceef2`, padding 16 · tile 48 `faClipboardCheck` violet on `#f5f3ff` ·
        "4 of 6 tasks complete" 16/800 · the percentage 20/800 violet, tabular, right · 8 px bar (decorative — the words say
        it). Ahead of the start date: "You start on 4 January 2027" 13 `#64748b` under the words. All ticked: the card's
        place is the green band (`#ecfdf5`, `#047857`, `faCircleCheck`, `role="status"`) "All done. HR will complete your
        onboarding."; only the tick that finishes it scrolls up to it (instant under reduced motion). **No HR task, "Mark all
        done" or "Complete onboarding" — not even disabled.**
      - *Section headings* 20/800 + a count pill (13/800, radius 999): **"Remaining tasks"** with the tasks still to tick
        (violet on `#f5f3ff`), **"Completed"** with the finished periods (green on `#ecfdf5`); 24 between the sections. A
        section with none is left out.
      - *A period card* (unfinished): a header button (`aria-expanded`, `aria-controls`, inside an `<h3>`, min 64): tile 44
        `faCalendarDays` violet on `#f5f3ff` · the period's name 17/800 · its dates 13 regular `#64748b` ("No due date",
        "4 – 10 Jan 2027") · the count pill "2 of 3 done" 13/700 (violet; overdue red `#fef2f2` + `faCircleExclamation`) ·
        chevron `›` closed / `⌃` open. **One period open at a time**; the first unfinished one that should be open starts
        open. Open: a hairline, then its tasks (`TaskRow` `card`): unticked 15/700 `#0f172a` on a soft violet band,
        ticked 15 regular `#64748b` — **not struck through** (the ticked box says it); a 44 hit area per row.
      - *Completed*: one card, hairline rows (min 52): `faCircleCheck` 20 green · name 16/800 · dates 13 `#64748b` (one
        line, "…") · "Done" 14/700 green · `›`. A row opens to its tasks, which can still be unticked (it then reads its
        count and moves back to Remaining on the next load).
      - Ticking: shared with HR's `PeriodList` through `usePeriodTicks` (HR's page is unchanged). "These steps have changed.
        Check your last tick." as before. Someone else's (a manager, HR: they may tick): `ViewOnlyBand` "This is Aisyah’s
        onboarding. Ticks you make here are saved for them." Loading / failed: `LoadState` ("Couldn’t load your onboarding."
        + Retry).
    - *Errors (My training):* onboarding failed → above the segments, `faCircleExclamation` `#b45309` + 14 `#334155`
      "Couldn’t check your onboarding." + **Retry** (44); Trainee / Trainer work as ever. Training failed → "Couldn’t load
      your training." + Retry.
    - *The old address* `/teachers/:id/my-onboarding` redirects to `my-training/onboarding` with `FIRST_ENTRY_STATE`
      (`hooks/useGoBack.ts`): a redirect's target gets a fresh key, so `hasInAppHistory` also reads that state — Back from a
      bookmark falls back to Home. Switching segments keeps the state (`replace` with `state`). Home stays lit.
    - The Home "My training" tile gets no badge for onboarding; its badge counts only training they've been asked to give.
  - *Staff onboarding, HR's list* (`/hr/onboarding`): one card, a hairline between people, the row opens the page. Desktop
    columns: avatar 36 + name 14/600 over the position · **Period** 130 ("Week 2" / "Starts on 4 Jan 2027" / "First day" / "After Week 8") ·
    **Next due** 90 ("17 Jan"; none: "—") · **Overdue** ("1 HR task, 2 of their own" red with `faCircleExclamation`; none: "On
    track" `#64748b`; both lists done: outline button **"Complete onboarding"**) · ⋯ 44. Phone: avatar, name, ⋯ (44); then "Week 2
    · Next due 17 Jan"; then the overdue line or "On track"; the button full width. Progress bars, "Up next" and the two task
    buttons go. Overdue people first, then ready to complete, then by next due date.
    - Filter: All · **Overdue** · Not started · In progress · Ready to complete, each with its count, one at a time (phone: one
      `PillSelect`, 44, "Overdue (2)"). Overdue cuts across the other three, so the counts don't add up to All. At 0: there, off,
      the 0 is the reason.
    - ⋯: "Open staff record" · "WhatsApp Aisyah" · separator · "Complete onboarding" (off: what's left, as above) · "Complete all
      tasks…" → `ConfirmDialog` "Complete all of Aisyah’s tasks?" — "4 tasks aren’t ticked yet. This ticks them all, on both lists,
      and completes Aisyah’s onboarding." · "Complete all".
    - "Couldn’t load new staff." + Retry · "No one is onboarding." · "No one is overdue." / "No one in this group." + "Show all".
  - *Settings → Staff onboarding* — **"When" is set on the row itself**, not only in the pop-up: every step starts as Any time,
    so HR sets them all once. `ChecklistEditor` takes `timed` (`'hr'` / `'own'`, staff's two lists only; students never pass it): a
    **unit + number** (FB-141, user 2026-12-24 "Number + unit"; BR-ONB-49 to 51; `ChecklistEditor` `WhenField`, built
    2026-12-24, not released, reviewed in the browser 2026-12-24): a native `<select>` **Any time · Before start (HR's list only) · Day · Week · Month**, and
    for a unit a text box (`inputMode="numeric"`) beside it — "Week [6]". No First day choice: Day 1 is it. On a desktop row
    a fixed slot before the pen so the rows line up (select 120 + 8 + box 64, 36 high, 13 px); the step pop-up on a computer
    160 + 72 at 38 / 14 px (the Step box's size); a phone 44 / 16 px, on its own line under the text, the slot running from
    the text's left edge under the pen and ✕ to the row's right padding (`marginRight: -ROW_ACTIONS_W`) — select a fixed
    152 whatever the unit (no jump when the box appears), box 72, gap 8; the reason line in the same slot. `aria-label` "When: Sign the employment contract" / "Week number:
    …". Picking a unit with no number focuses the box; changing the unit keeps the number and checks it again; Any time /
    Before start set it aside. Under the control (a desktop row: flush right, one line): grey `faCircleInfo` "Enter a
    number." / red `faCircleExclamation` "Use a whole number from 1 to 365 / 52 / 12." — typed text stays. Beside "Save
    changes" (off, the same words as its tooltip): "Step 3 needs a number." (grey) · "Step 3: Use a whole number from 1 to
    52." · "Steps 3 and 5 need fixing." (red when any is wrong). On their own list, a step that already has Before start
    shows it as "Before start (HR’s list only)" so it can be moved off. The step pop-up has the same control under Step,
    **no hint line** (the old per-choice hints are gone); its other optional fields keep "(optional)" in the label
    (Description, Button), as "Core values (optional)" does. Where a period is named (groups, Period column, reminders):
    "First day" (Day 1 and the old `'firstDay'`), "Day 45", "Week 6", "Month 9"; the period they're in "Week 29" / "After
    Week 8" (`periods.ts` `periodName`, `currentPeriodLabel`).
    - The two help lines go (HR's is wrong: both lists are needed). In their place, once, above the tabs' card, 12 px
      `#64748b`: "Anyone already onboarding keeps their steps until you update them on their page."
  - *Reminder words* (part 2, BR-ONB-39 to 46). Joiner: "3 onboarding tasks to do" / "Week 2 · by 17 January"; "2 onboarding tasks
    overdue" / "They were due 10 January."; both at once: "2 onboarding tasks overdue" / "3 more to do by 17 January." HR: "Aisyah
    has overdue onboarding tasks" / "1 HR task and 2 of their own."
  - *As built — decisions where this spec was silent* (review 2026-12-22): desktop filters are buttons with ✓ and the count,
    a 0 shown but off; the phone `PillSelect` can't turn an option off, so a 0 group can be picked and says "No one in this
    group." · "Complete all tasks…" is off once both lists are done, "All tasks are ticked."; with an empty HR list its
    dialog reads "Their HR tasks aren’t set up yet. This adds them from Settings, ticks every task on both lists, and completes
    Aisyah’s onboarding." · (the joiner's own list is now My training → Onboarding, above) · someone else's page
    names them: "Aisyah’s onboarding is complete." / "Aisyah is no longer onboarding." ("They’re …" only without a name);
    (their own "Your onboarding is complete." / "You’re no longer onboarding." went with the old page — the segment goes
    instead) · **"Add steps from Settings" fills every
    list that's empty** (HR's, and their own when that's empty too), toast "Steps added" · a **Home-card tick that isn't
    saved** behaves as on the pages — the tick goes back and the row gets the red "Couldn’t save that tick." + "Try again"
    under its text; never a toast (it needs an action) · the editor's Save is off only while a When can't be saved (its
    reason at the field and beside Save, FB-141 above) · Before start shows on the
    staff's own list only for a step that already has it, labelled "Before start (HR’s list only)" so it reads as one to
    move off · the settings page's title is sentence case, "Staff onboarding", as its menu item and breadcrumb.
- **External training** (*designed 2026-12-31; built on dev 2027-01-01, not released* — FB-163; rules `external-training.md` BR-TRN-1 to 29, ADR 0095).
  The shape to reuse for **anything staff must do outside, prove with a file, and someone else decides**:
  - *Staff list* (`/teachers/:id/my-training/external`, the Onboarding page's frame): a white-capsule period picker under
    the title (stays white whatever is chosen — a lilac fill vanishes on the wash; `?semester=`, `replace`), then
    `STAFF_H3` groups by **how often** ("This semester" · "This year" · "Once only"; a past period names its groups
    "Jul – Dec 2026" · "2026"), mandatory rows first. A row is a `StaffRow` whose **lead is a 44 status circle** —
    To do `lilac` + `faGraduationCap` violet · Waiting `amberBg` + `faClock` · Not approved `tileFill` + `faRotateLeft`
    dusk (+ `StaffNote` "Why: …") · Done `#DCFCE7` + `faCheck` `#166534` · Not done `tileFill` + `faMinus` — and the word
    under the meta in its tone; no `StaffStatusLine` dots (the circle is the step). Every row opens its page.
    **Items no longer theirs but with a record or a waiting proof** (*designed 2027-01-01*) go in a last group, "No
    longer on your list": the same rows and circles, **not greyed** (they still open a page; grey reads as "can't
    press" — the admin record greys its "Removed from the list" group only because its boxes there are off), meta =
    how often ("Once a year") instead of Mandatory / Optional. Something waiting for **another** period shows on the
    row whatever its status, 13 / 600 `amberText`: "Sent for Jan – Jun 2027, waiting". Dates read "12 Feb", with the
    year only when it isn't the shown period's year ("4 Feb 2025").
  - *Item page*: the name as `STAFF_H1`, its kind in words under it ("Mandatory, once a year"), a status card (radius
    20: circle + word 17/800 + facts — "By 31 Dec 2027", "Sent 3 Mar", "From your proof", "Recorded by the school on
    3 Feb"; **never who decided**; a period that's over: "Not done" + "Jul – Dec 2026 has ended."; an item no longer
    theirs: its real status + a last line "No longer on your list"), the one filled action ("Send proof") only while
    there's something to send, then "Proofs sent" (files, note, reason; one that counts for another period says
    "Counts for Jan – Jun 2027"). Withdraw = a text button → `ConfirmDialog` "Keep proof" / "Withdraw"; a failed
    withdraw keeps the dialog open with a red line in it ("Couldn’t withdraw the proof. Try again.", or the server's
    sentence), as Withdraw nomination — never a long error toast. **Top bar: the kind of page, "Course"** (as "Reward",
    "Notice", "Competition"), never the item's name, which is the h1; loading, failed and not found keep a visible h1
    "Course", since there's no name yet.
  - *Send proof*: a page (files + fields), the staff report form's look; files by `AttachmentPicker` (medical's rules),
    the date required, a note optional; `StaffSendArea` off until valid. A must-know line under the date only when it
    counts for another period than the one on screen ("Counts for Jul – Dec 2026."). The date's `min` / `max` and
    which period a date falls in come from the server's send window (`sendFor`, `today`) — the screen does no
    semester maths. A date that can't be sent stays as typed with a red reason ("A proof for Jan – Jun 2026 is already
    waiting."). Nothing that can be sent (left the school, or nothing open) → a `StaffStateCard` in place of the form.
    A note past 500 stays as typed: red edge, the red line under the field ("Use 500 characters or fewer. This has
    512."), the same words above Send when it's the first thing wrong, Send off.
  - *Staff pages built on dev 2027-01-01* (`pages/externalTraining/`: `TeacherExternalTrainingPage`,
    `TeacherExternalCoursePage`, `TeacherSendProofPage`; words `staffTrainingWords.ts`; the status circle table
    `staffTrainingUi.tsx` `STATUS_LOOK`). A page's h1 shows in every state, loading included (the top bar's title
    appears only once scrolled). *The review's fixes (top bar "Course", h1 while loading, the withdraw failure line,
    the note's field line) are pending.*
  - *The deciders' side* (staff record → **Training**, `?tab=training`): the **waiting queue first** (every waiting
    proof, whatever period is picked: files, note, **Reject…** quiet text + **Approve** outline; phone: the two side by
    side, half width, 44; each item's meta **always names the period it counts for** — "For Jul – Dec 2026 · Attended
    20 Dec 2026 · Sent 31 Dec 2026" ("For 2026" yearly, "Once only" once only), since the picker below may show another
    one — *pending: the read must send the proof's `semester`*), then the record
    (period picker, groups, ticks, **Save training** — the page's one filled button). Reject = `ConfirmDialog` with a
    required reason ("Aisyah sees it."). A tick that also decides something says so under its row before Save
    ("Saving approves Aisyah’s proof."). Own record: a band, every control off in place.
    *Record part built on dev 2027-01-01* (`pages/externalTraining/StaffTrainingSection.tsx`; ⋯ → "Training"
    `faGraduationCap` after Strengths; how each Done was recorded under its status — "Ticked by Lee, 3 Aug" · "From
    proof, attended 12 Jul" · "Done Jan – Jun 2024, too long ago to change here" (box ticked, off); a greyed "Removed
    from the list" group last; the waiting queue, `WaitingProofsCard.tsx`, and View proof built with slice 3). **A tick list saved as one: the box
    is the unsaved change, the status beside it is what's saved** — it changes only after Save (a "Done" beside an
    unsaved tick reads as recorded, and nothing else marks it unsaved). **Unsaved ticks in one period at a time**
    (saving one period can change another's — a yearly course): changing the picker with unsaved ticks asks first —
    `ConfirmDialog` "Save your ticks for Jan – Jun 2026?" (the period being left) · "Unsaved ticks can’t be kept while
    you look at another semester." · **Save** (filled, the Return default; "Saving…", then switches) · **Discard**
    (red, never the default; drops them, then switches) · **Cancel** (stays; the picker never moved). They survive a
    trip to another section of the record (one draft per person, memory only), and the section reopens on their
    period. Ticks whose record changed meanwhile are dropped, said in a grey band above the rows that names the period.
  - Mock-ups and the full spec are the designer's working files (`external-training/SPEC.md`), not kept in the repo.
- **Settings → Earning rules and Settings → Rewards** (*built 2026-12-20, not yet released* — user: "separate into different
  pages"; `settings/points/`: `EarningRulesPage` and `RewardsSettingsPage` on one `PointsItemList`). Two items side by side in Compensation & Benefits,
  after Payroll; no tabs, no hub page:
  **Earning rules** `/settings/earning-rules` `faAward` (Staff Points' icon) "What staff earn points for, and how many." ·
  **Rewards** `/settings/rewards` `faGift` "What staff can redeem, its cost and RM value.". Both `HR_ALL`. Forms at
  `…/new` and `…/:id/edit`. Old addresses redirect (`replace`): `/settings/points-rewards` and its rule forms → Earning
  rules, its reward forms → Rewards (`PointsRewardsRedirect`).
  **Settings holds set-up only** (user, 2026-12-20: "these are not needed in settings"): no "Staff points ›", no "Preview
  teacher view", no figure cards (the table says the same). The "To deliver" card goes too — it's waiting work, not set-up
  (user, 2026-12-20: "yes"); HR reaches it from HRMS → Rewards to Deliver and the bell.
  - *Page*: wrapper `m-pad` (16 at the sides on a phone) → title row: `<h1>` left, the one filled button right ("Add rule" /
    "Add reward", `faPlus`, indigo `#5a67d8` — Settings' accent, never violet; 36 high, 44 on a phone), 24 below → Rewards
    only: the amber RM value note → one card (`listCard`). The table has no heading of its own (it would repeat the title).
  - *Desktop table*: Rule · Category · Points ("+500 pts", right) · ⋯ / Reward · Stock · Cost ("4,000 pts", right) · RM value
    (right) · ⋯; headings sentence case, 12 px 600 `#64748b`, as Staff points. First cell: icon tile 36 (`#eef2ff` / `#5a67d8`) · 12 · the name as a link, 14 px 600, over the
    description, 12 px `#64748b`. The row opens the form; ⋯ is `RowMenu`: Edit · — · Delete… (red). **No Status column**:
    an inactive item has an "Inactive" pill after its name and a `#64748b` name — never faded. "In stock" is plain text;
    "Limited" amber and "Out of stock" grey are pills. Category is plain text — its colour meant nothing.
  - *Phone*: no table and no sideways scroll. Hairline rows ≥ 56: tile · name 15 px 600 (wraps) · description 13 px
    (2 lines) · a facts line 13 px `#475569` tabular ("+500 pts · Referral" / "4,000 pts · RM 15.00 · Limited"; "In stock" is
    left out, only "Limited" / "Out of stock" show, as plain text; no value → amber `faCircleExclamation` "No RM value") · ⋯ 44. The row opens the form.
  - *States*: title and Add always drawn. Loading: the card 200 px high, spinner after 250 ms. Failed with nothing to show:
    "Couldn’t load the earning rules." / "Couldn’t load the rewards." + Retry — **never the empty state while loading or
    after a failure**. Empty: "No earning rules yet." + "Add rule" / "No rewards yet." + "Add reward" (text links).
  - *RM value note*: one reward as today; several: the same words with no "Show rewards" — the list is right under it, and
    each "Not set" links to that reward's form.
  - *Form* (`PointsItemPage` + `PointsItemForm`): a settings detail page ("Earning rules" / "Rewards" as the parent link, "‹ Rewards"
    44 on a phone, `useGoBack`). Title "Add earning rule" / "Edit earning rule" / "Add reward" / "Edit reward"; no
    breadcrumb, eyebrow or subtitle; the form card at most 960 wide (§3 "A form fits a 13-inch laptop"; was 680). Button "Add rule" / "Add reward", editing "Save"; saved →
    back where they came from, toast "Rule added" / "Reward added" / "Saved". Editing: the form shows only once the item is
    in; failed → "Couldn’t load this reward. Retry"; gone → "This reward was deleted." + "Back to Rewards" — never a blank
    form that could save over it.
    **Child-safety line** (BR-PTS-41) and **Active**: see "The earning rule and reward form, redesigned" below (the line
    is removed, Q44; Active loses its hints). A failed save keeps the form and toasts "Couldn’t save the rule." / "…the reward."
    An empty name keeps the button off and says why in the grey line under the box, as RM value does: "Enter the activity." /
    "Enter the reward’s name.". Every line under a box sits outside its `<label>`, tied to the box by `aria-describedby`, so
    a screen reader names the box "Activity" and then reads them.
  - *Delete*: rule "Points already granted for it stay."; reward "Rewards already redeemed keep their name, cost and
    value.". Failed: the dialog stays open, toast "Couldn’t delete the rule." / "…the reward."
- **Earning rules and Rewards, redesigned** (user, 2026-12-21: "redesign the rewards and earning rules page. ensure it has a good ux
  design"; *in 1.257.0, on the test site, not in production*, except what is marked FB-115; FB-119, BR-PTS-207 to 217 — layout and words are the designer's). Changes the 1.253.0 pages above;
  what isn't named here stays. **[S]** = needs the server, everything else is screen only.
  - *Table* (screen 1200 wide and up; below that the rows): first cell as today, then
    | Page | Columns (width) |
    |---|---|
    | Earning rules | Core values 200 **[S]** (Category stays in its place until then) · Points 96 right · Given in 12 months 160 **[S]** · On 64 · ⋯ 52 |
    | Rewards | Stock 120 · Cost 96 right · RM value 112 right · Redeemed in 12 months 176 **[S]** · On 64 · ⋯ 52 |

    The row still opens the form. No "Inactive" pill any more: the switch says it, and the name is `#64748b`.
  - *Used* **[S]**: "17 times" 13 `#475569` tabular over "Last 17 Dec" 12 `#64748b` (`fmtDay`); "1 time"; none in 12 months "Last given 3 Mar
    2025"; "Never given" / "Never redeemed" `#64748b`. Always neutral: unused isn't an error. A cancelled
    redemption is counted nowhere (BR-PTS-208). Usage not sent (an older server) → "—" in the table, left out of the rows' facts.
  - *On* — one shared `RowSwitch` (`FormSwitch`'s track 36 × 20, no words; `role="switch"`, `aria-label` = the item's name) in a real box of its own,
    44 × 44 on a phone, 44 × 28 wider, never opening the row. In the rows, 8 between it and the ⋯ from 768 up, so the ⋯'s touch area stays off it; none on a
    phone, where both boxes are 44. Moves at once, saves only `{ active }`, no question, no toast; further presses on
    it wait for the reply. Failed → it goes back, toast "Couldn’t switch off Coffee voucher." ("… switch on …"); gone (404) → toast "This
    reward was deleted." and the list loads fresh.
  - *Something is waiting* **[S]**: while a row is off, `faCircleInfo` 12 `#475569` as the last line under its name, `role="status"`: "2 already
    redeemed still need delivering." / "3 nominations can’t be approved while it’s off." (with FB-115; self-nominations counted too, BR-PTS-260). It stays as long as it's true, so it isn't a
    toast. No link, and nothing while the row is on.
  - *⋯ menu*: Edit · — · (rewards) **Mark as in stock · Mark as limited · Mark as out of stock**, the current one off with "Already in stock."
    etc. · — · Delete… . Saves only `{ stock }`, toast "Stock updated"; failed "Couldn’t update the stock.". While a change to
    that row is still saving, the three are off with "Saving…". The Stock column stays plain text
    and pills: the menu is as many clicks as a select in the row and keeps the row quiet.
  - *Order*: on first, then off; rules by most points, rewards by lowest cost, then A–Z, as staff see them. The order is fixed by the first
    up-to-date list after the page opens, so nothing moves under the pointer; coming back from a form sorts again. No band, headings to sort, search or pages.
  - *Rows* (phone, and any screen under 1200): `padding: 12px 4px 12px 16px`. Line 1, `flex-wrap`: tile 36 · name 15/600 (`flex: 1 1 8em`, wraps) · switch · ⋯, the last two
    in one no-wrap group, so very large text drops them under the name. Then, full width from the name's left edge, 4 apart but with no gap above the first one: description
    13, 2 lines → the facts 13 `#475569` tabular → the values line (none: "No core value" 13 `#64748b`, without the heart) → the nominations line ("Nominate a colleague (3 a month) · Themselves (once a month)", §5 "Nominate") → the waiting line. Facts, each item `nowrap`: "50 pts · Given 17
    times · last 17 Dec" / "100 pts · RM 15.50 · Redeemed 6 times · last 17 Dec · Limited"; unused "… · Never given". In stock isn't said.
  - *Notes* (`SettingsNote`). Above the card: no RM value (amber) — several: today's words + **"Set values"** → the page below; one: today's "Set
    value" → its form. **Under the card**, 24 below it, in an always-present `role="status"`: everything off (info): "Every rule is off, so staff see no ways to
    earn." / "Every reward is off, so the staff catalogue is empty." Never above: the last switch would push the rows down under the pointer.
  - **Set RM values** `/settings/rewards/rm-values` **[S]** (a page like the forms: parent link "Rewards", title "Set RM values", **680 wide** — one column of rows, so more width would only lengthen the trip from a name to its box, §3). 13 `#475569`
    above the card: "Used from now on. Past redemptions keep what was recorded. Staff never see these values." One card, a row for each reward with none,
    on or off, in the list's order: name 14/600 over "4,000 pts · 2-night staycation, RM 800 value" 12 `#64748b` (off: "Off · …") · RM box 144 at the right
    (phone: full width under the name, 44 / 16), `aria-label` "RM value for Weekend getaway". Same checks and colours as the form's RM value, under the
    box; an empty box says nothing. **Nothing suggested from the detail line.** Foot: Cancel · **Save**, off with one grey line "Enter at least one value." (half typed, as "15.": "Finish the value above.") or red
    "Fix the values marked above."; "Saving…" locks the boxes. All saved or none: failed → toast "Couldn’t save the values.", everything typed kept. Done → back to
    Rewards, toast "Values saved". One already set by someone else, or deleted: stay, and an info note on top says "Coffee voucher already has RM 15.00, so
    yours wasn’t saved." / "Tea was deleted."; the rest are saved and leave the list. None left: "Every reward has an RM value." + "Back to Rewards".
  - *Form order and layout*: superseded by "The earning rule and reward form, redesigned" below (the icon moves beside the name; three groups). Still true:
    name focused on Add; description 2 rows, grows; name over 191 characters, or description over 2,000 (rule) / 191 (reward): red
    "Use 191 characters or fewer." under the box and Save off, nothing cut (`tooLongText`, as the HR points forms).
  - *Points and cost*: **empty on Add** (a filled-in 50 gets saved by accident), grey "Enter the points." (both, from `pointsProblem`); red only for a wrong one.
    **No "Other rules give 30 to 500 points." / "Other rewards cost …" line** (removed 2026-12-23, §7 "No advice lines"; not a placeholder either — a
    placeholder goes the moment the box is focused, `main.tsx`). The number is left-aligned, as RM value is.
  - *Save* on Edit sends **only what changed**, so it can't undo a switch or stock change made in the list meanwhile; nothing changed → no request, "Saved".
    A newer copy of the list arriving meanwhile updates the fields not touched here; what was typed stays.
  - *Delete* (`DeleteDialog`) **[S]**: unused "Nobody has been given points for this." / "Nobody has redeemed this." Used: "Given 12 times. Those
    points stay, with this name." / "Redeemed 5 times. Those keep their name, cost and value; 2 still need delivering." + (FB-115) "3 waiting nominations can then only be declined." + while
    it's on, "To stop using it but keep its record here, switch it off instead."
    The latest numbers are fetched first; meanwhile the row's ⋯ is `busy` (§4) and Delete… on the other rows is off with "Checking Coffee voucher…" (just "Checking…" if its name is gone). Can't be
    fetched → no question, toast "Couldn’t check the reward. Try again." ("… the rule …"). Gone by then → toast "This reward was deleted." and the list loads
    fresh. The list left meanwhile → nothing. Today's words (the 1.253.0 *Delete* above) only for an older server, whose reply has no usage.
  - *Left out*: figure cards, RM per point, charts, sorting, search, a preview of the staff page (user, 2026-12-20: "not needed in settings").
- **The earning rule and reward form, redesigned** (user, 2026-12-23: "Improve or redesign this page" of Edit earning rule;
  *agreed, not built*; `settings/points/PointsItemForm.tsx` + `PointsFields.tsx`, both kinds). Supersedes the form's layout,
  hints and limit look in the bullets above and in §5 "Nominate"; their behaviour (what's checked, sent, kept) stays.
  Page frame, title, states and Save logic unchanged.
  - *Three groups, by whitespace only* — no headings, no new boxes or lines: 16 between fields in a group, **32 between
    groups**; card padding 24 (16 phone). (1) **What**: icon + name, description. (2) **Worth**: Points granted | Core values
    (rule); Cost | RM value (reward). (3) **Who** — whether and how it's available: Active, then (rule) Nominations;
    (reward) Stock, then Active. Then the foot, full width under everything (hairline `#eceef2`, 16 above; Cancel · Save at
    the right; phone: the two as equal halves, 44, Save on the right). Buttons stay at the end of the form — never sticky,
    never also in the header — and **show without scrolling at 1280 × 720** (§3 "A form fits a 13-inch laptop").
  - **Two columns from 1200 px wide** (user, 2026-12-23: the whole form fits a 13" laptop; checked at 1280 × 720 — the one
    column with both limits on put Save below the fold). Card **960 wide at most** (at 1280 the settings column is
    1280 − 240 − 80 = 960, so it fills it). Inside the card one grid, `minmax(0,1fr) minmax(0,1fr)`, column gap **48**,
    aligned at the top, no line between: **left** = groups 1 and 2 (What, Worth), **right** = group 3 (Who). 768–1199: one
    column, the groups in order (Points | Core values still side by side). Phone: one column as below. Worst case at
    1280 × 720 (both limits on, each with a problem line, 3+ core values): the card ends ≈ 640 — Save stays on screen.
    **Description** grows to 6 rows then scrolls inside (`max-height: calc(9em + 18px)`, `overflow-y: auto`), so a long
    one can't push Save down.
    ```
    Earning rules
    Edit earning rule
    ┌─────────────────────────────────────────────────────────────────────────────────────────────┐
    │ Activity                                    (●) Active                                      │
    │ [★] [Strong appraisal                  ]                                               24   │
    │                                             Limit per person  [A set number|No limit]       │
    │                                             [ 3 ]  times a month for each person       24   │
    │                                     16      Nominations                                     │
    │ Description                                 (●) Staff can nominate a colleague              │
    │ [Recognised when your appraisal meets  ]        Limit  [A set number|No limit]              │
    │ [the performance bar.                  ]        [ 3 ]  times a month for each colleague     │
    │                                     32                                                 16   │
    │ Points granted   Core values (optional)     ( ) Staff can nominate themselves               │
    │ [200         ]   [Kindness and 2 oth… ▾]                                                    │
    │                  Kindness · Respect · Teamwork                                              │
    │ ─────────────────────────────────────────────────────────────────────────────────────────── │
    │                                                                         [Cancel]  [Save]    │
    └─────────────────────────────────────────────────────────────────────────────────────────────┘
    Reward, right column: Stock [In stock ▾] (240 wide), 24, (●) Active.
    Phone (switch trailing):            Staff can nominate a colleague   (●)
                                        Limit
                                        [   A set number   |   No limit   ]
                                        [ 3 ]  times a month for each colleague
                                        Staff can nominate themselves    ( )
    ```
  - **Rule form, v2** (user, 2027-01-01: "improve this ui"; *built on dev 2027-01-02, not released*, except "Who can
    receive it"; supersedes the sketch above and the two-line limit rows below for **rules**; reward form unchanged but
    for the icon). The screenshot showed the right column unreadable: three limits all labelled "Limit" and
    "Nominations" looking like one more field.
    - *Columns*: **left** — Activity (icon fused to the name), Activity in Chinese, Description, 32, Points | Core values.
      **Right** — Active, 24, **Limit per person**, 24, Nominations (as built: Limit per person stays after Active, where
      the agreed test puts it; at 1280 × 720 with both nominations on, Save ends ≈ 635). **When FB-165 adds "Who can
      receive it"** (right column, after Active) the right column outgrows 720: then Limit per person moves to the left
      column, 16 under Points | Core values (it's how often one person gets the points), and its test changes with it.
    - *Limit row = one line, a sentence*: `Segmented` **"Up to · No limit"** (was "A set number · No limit"), the box
      64 × 36, the unit: "a month" (Limit per person; nominating themselves) · "a month per colleague" (nominating a
      colleague), 8 apart. "No limit" → box and unit go. No "Limit" label: the nested rows sit 8 under their switch, indented 48;
      Limit per person keeps its field label above. Problem line 4 under the row, same left edge. Phone: `Segmented` full
      width 44, then box 64 × 44 + unit 15 on the next line. Names unchanged (radiogroup / box `aria-label`s).
    - *Icon fused to the name*: one control — the button 48 × 36 (44 tall phone), `#f8fafc`, `1px #e2e8f0` with no right
      border, radius 8 0 0 8, the icon 14 `#5a67d8` + `faCaretDown` 9 `#64748b`; the input radius 0 8 8 0. Focus as before.
    - *"Activity in Chinese"* (FB-165, BR-PTS-386) under Activity, full width, `lang="zh"`, optional, ≤ 191, no placeholder.
      *"Who can receive it"*: "Open to all or some positions" (§4) — on the two-column form the select sits **beside** the
      `Segmented` (same row, fills the rest), names line under both.
    - *"Nominations"* label 13/600 `#0f172a` like a field label; "Evidence" stays label-left at the group's left edge.
  - *Icon* — no longer a row of tiles: a **button leading the name's box**, same row, 8 apart; the label ("Activity" /
    "Reward name") above the row, `htmlFor` the box. 36 × 36 (44 phone), radius 8, the list's tile look — `#eef2ff`, icon
    16 `#5a67d8` — plus `1px #e2e8f0`, hover border `#cbd5e1`, focus `2px solid #5a67d8` offset 2; `aria-label` "Icon: Star",
    `title` "Change icon", `aria-haspopup="listbox"`, `aria-expanded`. It opens **the core value icon picker** (§5 "Core value
    icons" → *Picker*: desktop popover, tiles 36; phone bottom sheet titled "Icon for this rule" / "Icon for this reward",
    Cancel only, tiles 44), 5 a row (9 icons: 5 + 4), the caption under the grid = the focused tile's label, else the
    chosen one's (the words in `RULE_ICON_OPTIONS` / `REWARD_ICON_OPTIONS`); no "has this icon too" line. One picker for
    both: lift the grid out of `company/CoreValueIconPicker.tsx` into `components/common/` taking `options` and `perRow`.
    Tab order: icon button, then the name.
  - *Lines under fields* (§7 "No advice lines"). **Gone**: Description's "Staff see this under the name…" (both kinds),
    Points' "Other rules give … points." / "Other rewards cost … points.", Cost's "What staff spend.", RM value's "Staff never
    see this.", Core values' "Staff see these with the rule.", Active's "Staff can see it." and "Inactive: staff don’t see
    it…" (the switch already says on / off), the limits' "Turn on to set a limit.". **Stay** — each a reason or a fact about
    this item, not advice: the problem lines (grey "Enter the activity." / "Enter the points." / "Enter the limit.", the red
    ones), the core values' off states, the reward's "2 already redeemed still need delivering." as Active's hint while it's
    off with some waiting, RM value's amber "No RM value yet. Other changes still save.", and "No one can nominate for this
    rule while it’s inactive." under Nominations. Placeholders stay ("Complete a mission", "Given when a mission is approved").
  - *Child-safety line* (BR-PTS-41) — **removed** (user, 2026-12-23, Q44: "Remove it"). The rule form shows no line about
    what not to reward; nothing replaces it (`SAFETY_HINT` goes). The child-safety rule is the approvers' (Review's reminder).
  - *Points | Core values*: from 768 up one grid, gap 16, aligned at the top — `160px minmax(0,1fr)` in the two-column
    layout (a 3-digit number needs no more), `minmax(0,1fr) minmax(0,1fr)` in one column; Core values' names line (3+ picked)
    under its own box. Phone: one column, full width. Reward: Cost | RM value the same way (`160px` for Cost); Stock moves to
    the Who group (a select, 240 wide; phone full width).
  - *Who*: `FormSwitch` "Active", no hint (reward: the waiting line only). 24 below, **"Limit per person"** (rules only,
    below); 24 below that, "Nominations" 13/600 `#334155` (+ the inactive line 4 below it); 8 to the colleague switch; 16
    between the two blocks.
  - **Limit per person** (user, 2026-12-30: "missing a limit for whole months" → a monthly limit **per person received**,
    applying to everyone, managers included; *agreed, not built*): how many times one person may be given this rule's
    points in a month (Malaysia's month), however it comes — an approved nomination by anyone, or a direct grant. It isn't
    a nomination setting, so it sits **above "Nominations"**, its own group, and works with both nomination switches off
    and while the rule is inactive. No switch: the segment is the on / off.
    - Desktop, label-left so it costs two rows (≈ 80; the worst case ends ≈ 720 — Save stays on a 1280 × 800 screen):
      line 1 "Limit per person" 13/600 `#334155` · 12 · `Segmented` `fit`, `height={32}` **"A set number · No limit"** (the same order as the nomination limits);
      8 below, line 2 (only with "A set number"), at the group's left edge so it stays one line: box 64 × 36 (`pointsInput`, numeric, tabular) ·
      unit 13 `#475569` "time a month" / "times a month" + " for each person". **A new rule and every existing rule start
      on "No limit"**; "A set number" starts at 1. Problem line under line 2: grey "Enter the limit." · red "Use a whole
      number." · red "Use 1 to 31." (BR-PTS-286) — typed text kept, Save off. "No limit" → line 2
      goes, not checked or sent; what was typed comes back. Phone: label over the `Segmented` (full width, 44), then box
      64 × 44 (16 px) + unit 15. Names: radiogroup `aria-label` "Limit per person"; box "Times a month for each person".
    - No hint line (§7). It doesn't change the nomination limits or check against them (both apply; the lower one bites).
    - *List*: first on the rule's nominations line, 12 `#64748b`: "Up to 3 a month per person · Nominate a colleague (3 a
      month)"; alone "Up to 3 a month per person"; "once a month per person" at 1; no limit → nothing.
    - *When it's reached* — a limit, not a mistake: `faCircleInfo` 13 `#475569`, never red; counted on what's been given
      (granted, and nominations approved) this month. Words (Ali / "you" for Myself; "Help a colleague" = the rule):
      - **Nominate**, a person and the rule picked: the info line takes the place of the points and values lines, Send off:
        "Ali can’t receive “Help a colleague” again in December." (Myself: "You can’t receive “Help a colleague” again in
        December."). **Never the count** — a colleague's count stays private (BR-PTS-290); the count wording below is only
        for the granter and the approver (BR-PTS-294). In For, with the person picked, the rule stays listed, `disabled`,
        " · Ali can’t receive it this month" (" · you can’t receive it this month"). If the nominator's
        own limit is reached too, theirs is the one said (the existing lines).
      - **Grant points**: in Staff, with the rule chosen, a person at the limit is a disabled row, hint "Limit reached in
        December" (after the pickable ones, as `disabled` rows are). Someone already picked when the rule is chosen stays
        picked; `problemText` in its info tone (grey, not red) and Grant off: "Ali has received this rule 3 times in December, the most
        this rule allows. Remove Ali to grant." / two or more: "Ali and Siti have reached this rule’s limit for December. Remove them
        to grant." Other reason is never limited.
      - **Approving a nomination** at the limit (Review): Approve off, the info line "Ali has received “Help a colleague” 3
        times in December, the most this rule allows. You can approve it from 1 January." (BR-PTS-289, 294), Decline still on.
      - **Where they stand, before the limit** (BR-PTS-294, AC-PTS-332): for the granter and the approver, whenever the
        rule has a limit — a grey line under For, 13 `#64748b`: "Ali has received this 3 of 4 times in December." On
        Review always; in Grant points only with **exactly one** person picked (with several, the disabled rows and the
        at-limit line say enough). At the limit, the reached line above takes its place. No limit → nothing. **The person
        nominating never sees it** (BR-PTS-290).
      - The server refuses anything past the limit anyway (another tab, two managers at once): `RECEIVE_LIMIT` → a toast in
        the **info tone** (a limit, not a mistake): "Couldn’t grant: Ali has reached this rule’s limit for December." /
        "Couldn’t approve: …". **A grant to several people goes on past a refused one**, then says who got it and who
        didn't, in the pop-up's `problemText`: "Granted to Aisyah and Mei. Not granted: Ali has reached this rule’s limit
        for December."
  - **A limit shows only while its switch is on** (replaces "never hidden"). The switch is the visible control and says the
    state; a limit under an off switch set nothing and read wrong ("No limit" beside a grey "1 time a month for each
    colleague"). §6's never-hide is for a control that vanishes because of data; this follows the person's own choice, as
    iOS Settings reveals a switch's options. On → the row appears under the switch at once (or a 150 ms opacity fade; none
    under reduced motion); focus stays on the switch; the switch has `aria-controls` = the row's id while it's shown. Off →
    the row goes; what was typed is kept for this form, the saved limit is what stays stored.
  - *The limit*, desktop: under the switch's title (`padding-left: 48` = track 36 + gap 12), 8 below it, items centred,
    8 between: line 1 "Limit" 13/500 `#475569` · `Segmented` `fit`, `height={32}` (36 outer) "A set number · No limit";
    8 below, line 2 (only with "A set number") box 64 × 36 (`pointsInput`, `inputMode="numeric"`, tabular) · unit 13
    `#475569` "time a month" / "times a month" (+ " for each colleague"). Always two lines, never left to wrap (the right
    column is ≈ 430 wide). **"No limit" → line 2 goes** (not greyed); the number typed comes back with "A set number". Its
    problem line under line 2, same indent. Phone: no indent; "Limit" 13/600
    `#475569`, 4, the `Segmented` full width, 44; 8; box 64 × 44 (16 px) + the unit 15 `#475569`, wrapping beside it.
    Names: radiogroup `aria-label` "Limit for nominating a colleague" / "Limit for nominating themselves"; box `aria-label`
    "Times a month for each colleague" / "Times a month for themselves", `aria-describedby` its problem line.
- **Core values on earning rules** (user, 2026-12-20: "it should be able to bind to the core values of the company" · "Core
  values should repace catgegory"; *the rule form, the list, How to earn and the Company question are in 1.257.0, on the test site, not in production; Grant points, the notification, Point history and Staff points history are in 1.258.0, on test, not in production*; BR-PTS-152 to 163, ADR 0044). Several per rule, optional, from the list in Settings → Company
  (an admin edits it; HR only picks). **Category goes** — field, column and `RULE_CATEGORY_META`; existing rules start with
  none. Names always in the Settings → Company order, joined " · " (the dot stays with the name before it).
  - *Rule form*: "Core values (optional)" (Category goes; its place in the form is in "Earning rules and Rewards, redesigned"): `MultiSearchSelect` in the form's `Field`, at
    the form's box size (36 / 13, phone 44 / 16), accent indigo, with its `compact`, `disabled` and `describedBy` props. Placeholder
    "Choose core values", "No core values match.", **no hint** (the old "Staff see these with the rule." goes, 2026-12-23). 3 or more picked → all the names
    under the box, 12 `#475569` (the closed box says "Kindness and 2 others"). Off states, always in place: "Loading…" ·
    "Couldn’t load the core values." + Retry (picks kept, the rest still saves) · none set up: grey `faCircleInfo` "No core
    values yet. An admin adds them in Settings → Company." (an admin: "Add them in **Settings → Company**", new tab). A
    picked one removed meanwhile: red "“Kindness” was removed from the core values. Choose again." From 768 up it sits beside
    Points granted, half the width ("The earning rule and reward form, redesigned").
  - *Earning rules list*: **Core values** column 200: the first two names, then "+1 more" (`title` and screen
    reader: all); none → "No core value" `#64748b`, plain, never amber. Rows (under 1200): a line of its own with every name.
  - **The values line** (`CoreValuesLine`; phone list and every staff row): `faHeart` 11 `#64748b` · 8 · names 13
    `#475569`, 4 above, wrapping under the names, never cut (names can be 191 characters: `overflow-wrap: anywhere`);
    screen reader "Core values: …". No values → nothing, no gap. *With value icons (agreed 2026-12-23, not built):* each
    name gets its own icon instead of the one heart — icon 11 `#64748b`, 4, name; 12 between values and **no " · "** (the
    icons separate them); a value wraps as a unit except a long name, which wraps inside itself. Takes `{ name, icon }[]`. How to earn: under the description. Point history: between
    the label and the date. Staff points history: first line under What, 12.
  - *How to earn* (`TeacherEarnPointsPage.tsx`, *in 1.257.0, on the test site, not in production*): one `card`, a row per rule, 12 above and below, hairline between. Tile 36 at the top left ·
    12 · line 1, at least 36 high so it's level with the tile: name 15/700 (`flex: 1 1 8em`, wraps) and "+500 pts" 15/800 tabular at the right, on one baseline
    (very large text drops the points under the name). Then, the full width from the name's left edge: description 13 `RC.muted`, then the values line.
    *Superseded for the value page and search by the expanding rows below.*
  - *How to earn — an opened activity* (user, 2027-01-02: "this is hard to read, redesign it"; *built on dev 2027-01-02, not released*;
    `RuleList` / `RuleDetail`). **What to do first, then the facts**: the description leads, straight under the title
    with **no "What it takes" heading** (the title is its heading); under it, the facts as **two lines at most**.
    - Row (closed and open): padding 12 16, min 52; name 15/700 `STAFF.plum`; "+20 pts" 15/800 `STAFF.violet` tabular;
      chevron 11 `STAFF.chevron` (decorative, never `dusk`), turns 180° (no turn under Reduce Motion). **No tint on the
      open row** (the old `#faf7ff` made a card inside the card): it stays white; rows split by the `STAFF.hairline`
      inset 16 (where the text starts), as the v4 look.
    - Open, `padding: 0 16px 16px`, pulled up 4 (8 under the title block): the description **15 / 1.5 `STAFF.ink`**
      (`pre-wrap`; ≈ 45 characters a line at 390). 12 below, the facts, a column 8 apart, each icon 14 `STAFF.violetText`
      + 8 + text 13/500 `STAFF.dusk`:
      - **Who puts you forward — one line, never two**: both switches → "Nominated by you or a colleague" (`faUsers`);
        only yourself → "Nominated by you" (`faUserPlus`); only colleagues → "Nominated by a colleague" (`faUsers`);
        neither → "Given by your manager" (`faUserTie`).
      - **The monthly limit, only when the activity has one** (user's earlier choice, BR-PTS-368 to 370): "Earn it once
        a month" / "Earn it up to 4 times a month" (`faCalendarCheck`). No limit → no line.
      - No description → the facts sit straight under the title (8). Never money (BR-PTS-381).
  - *Grant points* (*1.258.0, on test, not in production*): under For, a `FieldHint` "Core values: Kindness · Respect"; nothing for none or "Other reason".
    The picked rule stays as it was picked (name, points, values) while the pop-up is open: a refresh behind it never changes or removes it, also when the
    rule was only switched off. Only a refused grant does (BR-PTS-161), said in the red `problemText` in place of "Couldn’t grant to Mei: …". Staff not yet
    granted and the note always stay:
    - *Its points changed*: "The points changed from 20 to 30. Check before you grant." Points and the notice show 30 (the number comes with the refusal, so
      they always agree); "Grant points" stays on. Some already granted: "Granted to Aisyah and Siti. Then the points changed from 20 to 30. Check before
      you grant to the rest."
    - *It was deleted*: For goes back to "Choose a reason" and takes the focus, the rule leaves its list, the values line goes, Points is empty, and "Grant
      points" is off: "“Helped a colleague” was deleted. Choose another reason." Some already granted: "Granted to Aisyah and Siti. Then “Helped a
      colleague” was deleted. Choose another reason for the rest."
  - *Notification of a grant* (*1.258.0, on test, not in production*): title as today, "You received 20 points"; text = the rule's name, then its values: "Helped a colleague ·
    Kindness", several "Helped a colleague · Integrity · Kindness". No values, "Other reason", deductions and corrections: as today.
  - *Settings → Company* (`CompanySettingsPage.tsx`, `pages/company/`) — **redesigned** (user's mock-up, 2026-12-29: "alloww
    to add ffor chinese version. and for the core values, it should not be auto selected before adding any"; answers: the
    Chinese under the English, missions get a title + icon, a value's icon required in a pop-up, value colours by order —
    *built 2026-12-29, not released; the review's six fixes being made*; replaces the Vision textarea and the two inline list editors with their list-level
    Save / Cancel).
    ```
    Company                                     [ Company | Branches ]
    ┌ ◉ Vision ─────────────────────────────── [Edit vision] ─┐
    │ To be the most trusted childcare provider      (art)    │
    │ in every neighbourhood we serve.                         │
    │ 成为每个社区最值得信赖的幼儿教育机构。                      │
    └──────────────────────────────────────────────────────────┘
    ┌ Mission (3)        [+ Add mission] ┐ ┌ Core values (4)    [+ Add value] ┐
    │ ⠿ [■] Teachers               ✎ 🗑 │ │ ⠿ [■] Kindness             ✎ 🗑  │
    │       Support every teacher…       │ │       仁爱                         │
    │       支持每一位老师…               │ │ ⠿ [■] Integrity            ✎ 🗑  │
    └────────────────────────────────────┘ └──────────────────────────────────┘
    ```
    - *Header*: title "Company" for both views (no subtitle, no "Read-only access…" line — a non-admin gets
      `ViewOnlyChip` (`company/companyParts.tsx`: `faEye` 11 + "View only", 12/600 `#475569` on `#f1f5f9`, 24 tall, radius
      999) beside the title. Not `ViewOnlyPill`, which is the View Staff App window's floating badge; move the chip to
      `components/common` when a second page needs it); **Company | Branches** a `SegmentedControl` top-right (phone: full width, 44, under the title), the
      view in the address as today (`#branches`, replace). The old tabs go.
    - **No filled button on the page**: "Edit vision", "+ Add mission", "+ Add value" are secondary — 32 tall (44 phone),
      white, `1px #e2e8f0`, radius 8, indigo 13/600, `faPen` / `faPlus` 11.
    - **Every action saves at once** — a pop-up's Add / Save, a delete, a reorder. A 409 (changed meanwhile) keeps the pop-up
      open, `problemText` "Someone changed the list meanwhile. Close this and try again.", and the list reloads. A failed
      reorder puts the order back + toast "Couldn’t save the order."
    - *Vision banner*: radius 14, padding 32 (20 phone), min height 180, `linear-gradient(135deg, #eef2ff, #e0f2fe)`, no
      border. `faEye` 12 + "Vision" 12/700 `#4338ca`; the vision 22/700 `#0f172a` (18 phone), max 640 wide, line height 1.35,
      wraps, never cut; its Chinese 15 `#475569`, 4 below, `lang="zh"`. **No line under it** (the mock-up's "The single
      long-term goal…" goes: no subtitles). "Edit vision" top-right (phone: a 44 `faPen` icon button, `aria-label` "Edit
      vision"). **The art** is an inline SVG component (`company/VisionArt.tsx`, `aria-hidden`, no motion), 280 × 160 at the
      right, clipped by the corner: two hills `#c7d2fe` / `#a5b4fc` 60 %, sun `#fde68a`, three trees `#6ee7b7` / `#34d399`,
      2–3 birds as `#64748b` strokes. Left out when the banner is under 760 wide (and on a phone). None yet: "No vision yet."
      22/700 `#64748b` and the button "Add vision".
      **With a banner photo** (user, 2026-12-30: "for the banner allow user to upload a photo" · "in settings"; *designed
      2026-12-30, not built*; storage is the architect's): the photo takes the art's place — the right 280 of the banner,
      full height, `object-fit: cover`, its left edge faded into the gradient (`mask-image: linear-gradient(to right,
      transparent, #000 40%)`), `alt=""`, "Edit vision" over it unchanged; under 760 wide it's left out like the art (the
      pop-up shows it). Loading or failed → the art, nothing said.
    - *The two cards*: white, `1px #e2e8f0`, radius 14; side by side (`1fr 1fr`, gap 24, top-aligned) when the content is
      ≥ 960 wide, else stacked, Mission first. Header padding 16 24, hairline under: title 15/700 `#0f172a` · count badge
      12/600 `#475569` on `#f1f5f9`, radius 999, padding 0 8 (`aria-label` "3 missions") · the Add button at the right.
      **Rows** (padding 12 24 — 12 16 phone — hairlines `#f1f5f9`): grip `faGripVertical` 12 `#94a3b8` (desktop drag; none on a
      phone) · **tile** 32, radius 8, icon 14 · text · pencil and bin, 28 (44 phone), `title` + `aria-label` "Edit Kindness" /
      "Delete Kindness" ("Edit Teachers"; untitled mission "Edit mission 2"). Non-admin: no grip, buttons or Add.
      - Mission row: title 13/700 `#0f172a`, the mission 13 `#334155` under it (no title → the mission alone); each Chinese
        line under its English, 12 `#64748b`, `lang="zh"`. Tile `#eef2ff`, icon `#5a67d8` (one colour for all missions).
        **No icon → its number** (user, 2026-12-31: "if no icon selected for the missions, use numbers"; *built
        2026-12-31, not released*; BR-CO-22): its place among all the missions, 1 to 10, icons or not (mission 3 shows "3"
        even when mission 2 has an icon), 14/700 tabular `#4c51bf` on `#eef2ff` (`MISSION_NUMBER_TILE`; `#5a67d8` is too
        light for a digit). One helper: `missionTile(icon, index)` (`company/companyParts.tsx`); `IconTile` takes `icon` or
        `text`. Moving a mission renumbers it. No default icon any more (the bullseye is gone); nothing is saved for it.
      - Value row: name 13/600 `#0f172a`, its Chinese 12 `#64748b` under. **Tile colour by order**, cycling (`valueTile(i)`,
        nothing stored; moving a value changes its colour — only on value *tiles* (Settings, How to earn, Nominate, Our
        culture), never on a value's name or a line of names, which stay "never coloured by value"): rose `#fdf2f8` / `#be185d` · sky `#eff6ff` / `#1d4ed8` · emerald `#ecfdf5` / `#047857` · violet
        `#f5f3ff` / `#6d28d9` · amber `#fffbeb` / `#b45309` · teal `#f0fdfa` / `#0f766e` (tile / icon, each ≥ 4.5:1).
      - Empty: body "No missions yet." / "No core values yet." 13 `#64748b`, padding 24; the badge reads 0.
      - Reorder: drag on desktop, and **"Position"** in the Edit pop-up for keyboard and touch.
      - **At most 10 missions**: with 10, "+ Add mission" is off (stays, `#64748b`, `cursor: default`) with `title` and the
        line beside the badge "Up to 10 missions." 12 `#64748b`.
    - *Pop-ups* — `FormModal` 640 (phone: sheet), Cancel left, primary right; **English and Chinese side by side** on desktop
      (labels over the boxes), stacked on a phone (English first). Chinese boxes optional, `lang="zh"`, same limits. Over a
      limit: "Keep it to 191 characters. This has 204." (never `maxLength`); the primary off until valid, the reason in
      `problemText`; "Saving…" / "Adding…" while busy.
      - **Edit vision** ("Add vision" when none): "Vision" textarea 3 rows, required (blank → "Enter the vision."), ≤ 1,000 ·
        "Vision in Chinese" ≤ 1,000 · **"Banner photo"** (optional, full width under the pair; *designed 2026-12-30, not
        built*). **Save**; toast "Vision saved".
        - *The photo field* — the profile photo's rules (`guidePhotos/guidePhotoRules.ts`): `PHOTO_ACCEPT` JPG, PNG or
          WebP, picked up to 25 MB, shrunk on the device with `shrinkPhoto(file, MAX_PHOTO_SIDE)` (1600, JPEG) before it's
          sent. **One crop everywhere: 2 : 1, centred** (`aspect-ratio: 2 / 1; object-fit: cover`) — so the preview *is*
          what staff see on Our culture, phone and desktop alike. None: a 2 : 1 button, 296 wide (phone: full width),
          `1px dashed #cbd5e1`, radius 10, white; centred `faImage` 20 `#5a67d8` over "Add photo" 13/600 `#5a67d8`; hover
          `#f8fafc`; one tap = the device's chooser. With one: the 296 × 148 preview (radius 10, `1px #e2e8f0`), and beside
          it (phone: under it, 8 apart) **"Replace photo"** (secondary, `faImage` 11) and **"Remove photo"** (text button
          13/600 `#475569`, 32 tall — 44 phone). Nothing is uploaded or removed until **Save** (so no confirm: Cancel undoes
          it). While a pick shrinks: the preview `#f1f5f9`, `faSpinner` 16 `#64748b` after 250 ms, Save off with
          `problemText` "Preparing the photo…". A refused pick keeps the old photo, and one red line under the field
          (13/600 `#b91c1c`, `role="alert"`, cleared on the next pick) in `pickedPhotoProblem`'s words: "“IMG_0042.heic”
          isn’t a photo we can take (JPG, PNG or WebP)." / "“party.jpg” is too big — choose a photo under 25 MB." A photo
          under 1,000 px wide (before shrinking) is kept, with the one caveat line, grey `faCircleInfo` 12 `#64748b`: "This
          photo is small, so it may look blurry." No other hint. Upload fails at Save → the pop-up stays open, `problemText`
          "Couldn’t save the photo. Try again." The vision stays required: a photo never shows without the vision.
      - **Add mission / Edit mission** — desktop rows: **"Title" | "Icon"**, then **"Mission" | "Mission in Chinese"**, then
        (Edit only) "Position"; phone one column: Title, Mission, Mission in Chinese, Icon, Position (review 2026-12-29:
        Icon fills the half-row the title left). **The title is English only** — no "Title in Chinese" (the server stores
        one title, ADR 0070). "Title" one line, optional, ≤ 40 · "Mission" textarea 3 rows, required ("Enter the
        mission."), ≤ 500 · "Mission in Chinese" ≤ 500 · **"Icon"**, optional: the 32 tile + its label (beside the tile, or screen-reader only when the half-row is too tight —
        a screen reader always hears it, and the tile's `title` says it on desktop) + "Choose icon" (secondary). **No icon:
        the tile shows the number the mission will have** (its Position, live as the Position field changes; a new
        mission the next number) and the label reads **"No icon, shows its number"** (built 2026-12-31). With one picked,
        "Remove icon" (text button) beside it puts the number back and saves `icon: null`. No "None" tile in the grid. "Choose icon" swaps the fields for the icon grid **inside the pop-up** (a step with "Back" at the
        top-left, never a second pop-up); a tile marks it and returns to the fields · "Position" select ("1 of 3").
        **Add** / **Save**; toasts "Mission added" / "Mission saved".
      - **Add core value / Edit core value**: "Name" (required — "Enter a name." — ≤ 191) | "Name in Chinese" (≤ 191) ·
        **"Icon", required, the searchable grid inline** (§5 "Core value icons" → *Picker*; region 216 tall on desktop so the
        pop-up stays ≈ 560 on a 1280 × 800 laptop; the phone sheet scrolls whole). **Nothing picked on Add**: no ring, empty
        caption, Add off — "Enter a name." while the name is blank, then "Choose an icon." until one is picked. Icons that
        suit the typed name are **listed first** (*Suggested name order* below) but never picked. Edit opens on the value's
        icon · Edit only: "Position". **Add** / **Save**; toasts "Core value added" / "Core value saved". A name already
        there, ignoring capitals and extra spaces → "“Kindness” is already a core value." / for the Chinese "仁爱 is already a
        core value." (red, beside its box; typed text kept).
    - *Delete*: `DeleteDialog` "Delete “Teachers”?" (untitled: "Delete this mission?") / "Delete “Kindness”?"; a value rules
      use adds the server's count (its 409 to the first try): "2 earning rules use “Kindness”. They’ll lose it." / "1 earning
      rule uses “Kindness”. It’ll lose it." · **Delete**. Saved at once; toast "Mission deleted" / "Core value deleted".
    - *Where staff see the Chinese* — **off for now: the staff app is English only** (user, 2026-12-30: "for the app by
      default should only show english, unless there's a toggle to chinese function"; built in 1.268.10). One switch,
      `STAFF_SHOWS_CHINESE` in `components/common/CoreValuesLine.tsx` (false), hides every Chinese value name on staff
      screens; Settings → Company still shows and edits it. **When a language switch is built** (the user, 2026-12-30:
      "English only for now"), choosing 中文 shows the **Chinese name in place of the English** ("Chinese only"), the English
      when a value has no Chinese — so the placement below is kept only for a later "both" option, not used by the switch.
      Placement as built in 1.268.9, always `lang="zh"`, regular weight `#64748b`:
      - **Under the name**, 13 (12 on admin), where the value is a heading or has its own line: How to earn's value cards
        and the value page's title; My values in action — the Known for card and the values list.
      - **Inline after the name**, "Kindness 仁爱", where the value sits in a sentence or a one-line list (a line under
        each name would break them; the main session told the user): `CoreValuesLine` — How to earn's rule lines, Point
        history, the timeline, **the Nominate form**; and **Home's "Known for" chip** ("Known for Kindness 仁爱", §5 "My
        strengths"): the Chinese follows the name (weight 400) and shortens with it ("…"), so the chip stays one line.
      - Vision and missions show to staff only on **Our culture** (§5 "Our culture"). **That page is the one exception
        to English only**: its own EN | 中文 switch (user, 2026-12-30: "allow to toggle betwen en and chinese"), Chinese
        in place of the English item by item — the rule above. The rest of the app stays English (`STAFF_SHOWS_CHINESE`
        stays false).
  - **Core value icons** (user, 2026-12-23: "allow user to choose icon for core value"; *agreed, not built*). Each value
    `{ id, name, icon }`, `icon` a key from one fixed set; none or unknown → `heart` (so every value today shows the heart).
    - *The set* (`constants/coreValueIcons.ts`, key · Font Awesome solid · label = what the picture is, never a value's
      name). **62 in 9 groups** (user, 2026-12-28: "if every company core value is different, how would you make new icon
      each time?" → approved a larger set with search; *agreed, not built* — built today: the first 20 in 4 rows of 5, no
      headings). The 20 keys never change (saved values use them); a key names the picture, never a value. The server's
      `CORE_VALUE_ICONS` lists the same keys in the same order (parity test). Each icon also has `words` for search (what
      people would type: "team", "honest", "tree"). New keys marked +:
      **Care & kindness** `heart` faHeart "Heart" · `hand-heart` faHandHoldingHeart "Hand holding a heart" · `helping-hand`
      faHandshakeAngle "Helping hand" · +`open-hands` faHandsHolding "Open hands" · +`warm-drink` faMugHot "Warm drink" /
      **Children & family** `child` faHandsHoldingChild "Hands holding a child" · +`children` faChildren "Two children" ·
      +`child-reaching` faChildReaching "Child reaching up" · +`baby` faBaby "Baby" · +`pram` faBabyCarriage "Pram" ·
      +`family` faPeopleRoof "Family under a roof" /
      **Teamwork & communication** `people` faPeopleGroup "Group of people" · `handshake` faHandshake "Handshake" · +`carry`
      faPeopleCarryBox "Two people carrying a box" · +`clapping` faHandsClapping "Clapping hands" · +`puzzle` faPuzzlePiece
      "Puzzle piece" · `speech` faComments "Speech bubbles" · `ear` faEarListen "Listening ear" /
      **Integrity & trust** `scales` faScaleBalanced "Scales" · `anchor` faAnchor "Anchor" · +`fingerprint` faFingerprint
      "Fingerprint" · +`raised-hand` faHand "Raised hand" /
      **Growth & learning** `seedling` faSeedling "Seedling" · +`stairs` faStairs "Stairs" · `book` faBookOpen "Open book" ·
      +`reader` faBookOpenReader "Person reading" · +`pencil` faPencil "Pencil" · +`graduation-cap` faGraduationCap
      "Graduation cap" · +`brain` faBrain "Brain" · +`flask` faFlask "Flask" · `bulb` faLightbulb "Light bulb" /
      **Excellence & purpose** `gem` faGem "Gem" · `target` faBullseye "Target" · `compass` faCompass "Compass" · +`peak`
      faMountainSun "Mountain and sun" · +`rocket` faRocket "Rocket" · +`flame` faFire "Flame" · +`stopwatch` faStopwatch
      "Stopwatch" /
      **Joy & creativity** `smile` faFaceSmile "Smile" · +`laughing-face` faFaceLaughBeam "Laughing face" · +`sun` faSun "Sun"
      · +`rainbow` faRainbow "Rainbow" · `palette` faPalette "Palette" · +`paintbrush` faPaintbrush "Paintbrush" · +`music`
      faMusic "Music notes" · +`shapes` faShapes "Shapes" · +`blocks` faCubes "Building blocks" /
      **Wellbeing & safety** `dove` faDove "Dove" · +`lotus` faSpa "Lotus flower" · +`leaf` faLeaf "Leaf" · +`heartbeat`
      faHeartPulse "Heartbeat" · +`apple` faAppleWhole "Apple" · +`water-drop` faDroplet "Water drop" · +`umbrella`
      faUmbrella "Umbrella" · +`first-aid` faKitMedical "First aid kit" /
      **Community & world** `globe` faEarthAsia "Globe" · +`hands-circle` faHandsHoldingCircle "Hands around a circle" ·
      +`universal-access` faUniversalAccess "Person in a circle" · +`languages` faLanguage "Languages" · +`bridge` faBridge
      "Bridge" · +`tree` faTree "Tree" · +`recycle` faRecycle "Recycle arrows".
      **Never** shield, star, medal, trophy, crown, lock, ring or check (that's rank, skill badges and status, §5 "My strengths"),
      nor an icon that already means something else in the app: magnifying glass (the picker's search), hourglass (waiting,
      §5 Rewards), flag (the next career step), eye (view only), house (Home), bullhorn (Notices), link, gift (rewards), key.
    - *Suggested name order* (`suggestedIcons(name)` in `constants/coreValueIcons.ts` — **orders, never picks**; user,
      2026-12-29: "it should not be auto selected before adding any"; built in 1.268.9, replacing `suggestIcon`, which
      preselected the add row's icon): a word in the name matches a
      hint (`NAME_HINTS`, first matching hint wins, up to 3 icons each; stems match at the **start of a word** (`\b`), so
      "Heart" or "Smart start" never hits "art"). While the search box is empty and the name matches, the grid opens with a
      group **"Suggested"** (same heading style) holding those icons, before the 9 groups (they stay in their own groups
      too); no match → no Suggested group. Updates as the name is typed; nothing is ever chosen by it.
    - *Editor*: the icon is chosen **only in the Add / Edit core value pop-up** (*Settings → Company* above). The row's icon
      button and the add row (icon button · box · Add) go. Not an admin: the tile, not a button.
    - *Picker* — `IconChoices`. **A small set (the earning rule / reward form's 9) keeps the plain grid**: desktop a popover
      under the button (flips up when there's no room), white, `1px #e2e8f0`, radius 8, static shadow
      `0 4px 16px rgba(15,23,42,.12)`, padding 12: tiles 36 × 36 radius 6, 4 apart, 8 between rows. Phone a bottom sheet,
      the title 13 `#64748b`, tiles 44, 8 apart, 12 between rows, Cancel at the bottom. Opens with focus on the chosen tile;
      arrows move (left / right 1, up / down a row), Home / End; Return / Space / a click chooses and closes; Escape, Tab or
      a click outside closes with no change.
      **In the staff app** (Favourite icon, §5): `accent="violet"` — chosen tile `#7c3aed` icon + 2 px inset ring on
      `#f5f3ff`, focus ring `#7c3aed` (*built 2026-12-30, not released*; default stays indigo `#5a67d8` / `#eef2ff`).
      **A large set (the company icons, 62) is searchable and grouped, and lives only inline in a pop-up**
      (`SearchableIconChoices`, inside the Add / Edit core value pop-up and the mission pop-up's icon step; *built
      2026-12-29, not released* — the popover / sheet of its own planned on 2026-12-28 was never built and isn't wanted).
      It holds no popover, sheet, outside-click or Escape of its own (Escape is the pop-up's). Its height is **fixed** —
      filtering never makes the pop-up grow or jump:
      ```
      [⌕ Search icons                                       ×]   <- full width of the pop-up body
      Suggested                                                   <- only while the name suggests icons
      ▢ ▢ ▢
      Care & kindness
      ▢ ▢ ▢ ▢ ▢                       (region scrolls, 216 tall on desktop)
      ──────────────────────────────────────────────────────────
      Hand holding a heart
      Integrity has this icon too.                                <- caption, two lines always held
      ```
      - *Search box*: **the full width of the pop-up body** (its right edge on the fields' right edge — review
        2026-12-29: 356 / 304 wide under 592 / 358-wide fields looked broken). Desktop 32 tall, radius 6, `1px #e2e8f0`,
        13 px `#0f172a`; phone 44 tall, 16 px (no iOS zoom), radius 10, clear 44 × 44, `enterKeyHint="search"`, no
        autocorrect / capitalise. Placeholder "Search icons" `#64748b`, `faMagnifyingGlass` 12 `#64748b` 10 from the left
        (text 30 in); focus as `.pts-input:focus` (border `#5a67d8` + `0 0 0 3px #eef2ff`); with text a clear button at
        the right, `faXmark` 12 `#64748b` (28 × 28 desktop), `aria-label` "Clear search", out of the Tab order. Not
        focused on a phone (the keyboard would cover the icons).
      - *Region*: 8 under the box; desktop 216 tall (`overflow-y: auto`, `overscroll-behavior: contain`), so the pop-up
        stays ≈ 560 on a 1280 × 800 laptop; on a phone it doesn't scroll by itself — the sheet scrolls whole. Tiles **left
        on the box's edge**, desktop 36 with 4 apart, phone 44 with 8 apart; **tiles a row from the width**:
        `floor((width + gap) / (tile + gap))`, capped at 9 (every group one row on desktop) — at 390 a phone gets 7
        (356 ≤ 358), at 360 it gets 6 (review 2026-12-29: a fixed 6 left "Listening ear" alone on a row). The arrow keys
        use the same number. 8 between rows. Group **heading** 12/600 `#64748b` (13 on a phone), sentence case, 8 above
        its tiles, 16 between groups (24 on a phone). Then a hairline `#eceef2` (8 above and below) and the **caption**,
        12 `#64748b` (13 phone), two lines always held, so focusing a tile never changes the pop-up's height.
      - *Tiles* as the small set: icon 16 `#475569`, hover `#f1f5f9`; **chosen** `#eef2ff` + inset `2px #5a67d8` ring,
        icon `#5a67d8`, `aria-selected` (the ring marks it, not the colour). **Used by another value**: a 6 px dot
        `#64748b` (`#5a67d8` on the chosen tile) 3 from the top-right corner (5 on a phone) — allowed, never blocked.
      - *Caption*: line 1 the focused tile's label, else the chosen one's. Line 2 "Integrity has this icon too." /
        "Integrity and Care have this icon too." when that icon is used by another value; else, when any tile has a dot,
        the key "● Used by another value" (the same 6 px dot); else empty. Only line 2 is read out (`aria-live`).
      - *Search*: filters as you type, no button, starts empty each time. Lower case, accents and punctuation dropped;
        **each typed word must start a word** of the icon's label, its `words` or its group heading ("art" finds Palette,
        never Heart; "team" finds Group of people, Two people carrying a box…). Results: one grid in set order, **no
        headings**; the region scrolls back to the top on each change; a hidden `aria-live` says "8 icons" / "1 icon".
        Nothing matches: in the region, 16 from its top, 13 `#475569` "No icons match “unicorn”." and 8 below a text button
        "Clear search" 13/600 `#5a67d8` (28 tall, 44 on a phone) — clears and puts focus back in the box. The chosen icon
        stays chosen while filtered out.
      - *Keys*: the box and the grid sit in the pop-up's Tab order (box, then the grid as one Tab stop). In the box: ↓ →
        the grid (the chosen tile if shown, else the first); Escape with text clears it (empty: the pop-up's Escape). In
        the grid (`role="listbox"`, `role="group"` per heading, `aria-labelledby` it): ← / → one tile in set order; ↑ / ↓
        the same column in the row above / below (each group starts a row; a shorter row takes its last tile); ↑ from the
        top row → the box; Home / End; **Return / Space / a click marks the tile** (`aria-selected`, the ring) and closes
        nothing — the core value pop-up stays open for Add / Save; the mission's icon step goes back to its fields;
        typing a letter goes to the box with that letter.
    - A chosen icon is stored with its pop-up's Add / Save (no list-level Save any more).
    - *A value tile on a tinted page* (the user, 2026-12-30, on How to earn's value page: "can't see the ico" — the 56 px
      tile's lilac tint vanished on the violet page wash; built 1.268.10): a tile that sits **straight on the page wash**
      (no white card under it) is **white with the cards' hairline** (`1px RC.border`), the icon keeping its colour. A tile
      inside a white card keeps its tint (How to earn's value cards in the list). Never a tint on a tint.
    - *Where it shows* — always beside the value's name, never alone, never coloured by value (only the value tiles take its
      colour, by order — Settings → Company's rows, How to earn's value cards and value page, and Nominate's value tiles and rule panel — Nominate by `valueTile(i)` on the company's order; How to earn still uses its own four `TINTS` by the order of values with rules, so one value can differ between the two: move How to earn to `valueTile` when touched; My values in action's tiles too, by `valueColours`, since 2026-12-31): Known for tile (18);
      "Other values" rows (14, on a 36 tile); Home "Known for" row (13 `#7c3aed`); ~~Leaderboard~~ (its badge is gone, BR-PTS-279);
      `CoreValuesLine` — How to earn, Point history, the Nominate form, the timeline (11 `#64748b`). **Not** in admin tables,
      the staff record, the rule form's picker, the Grant points hint or notifications (names only). A value no longer
      in the list (on a moment or a strength) shows the heart. The icon comes from today's list by id, as the name does.
- **Staff competitions** (user, 2026-12-30: "inhouse competition e.g. best costume competition … a function to 'announce' and
  can grant points"; answers: one prize for 1st by default, more places allowed; staff vote, only HR / admin grant;
  announced on the Notice board + a notification, **no banner on Home** — *agreed 2026-12-30, not built*; the rules are the
  BA's, being written in `points-rewards.md`; where they settle a question below, they win and this is brought in line).
  Icon `faFlagCheckered` everywhere (not `faTrophy`: that's the Ranking tab; not `faFlag`: the next career step).
  - *Where*: HR's is a workflow, so **HRMS → Compensation & Benefits → "Competitions"** `/hr/competitions` (after Staff
    Points; shown to those who grant points), not Settings. Staff: **Rewards** — a section on Rewards home and its own
    screen `/teachers/:id/rewards/competitions` (+ `/:competitionId`); the notice and the bell open the competition.
    Default prize places, if the BA makes them a school setting: one row on Settings → Rewards ("Competition prizes"),
    the same place rows as the form below; otherwise nothing in Settings.
  - **HR list** (`/hr/competitions`, admin look, page title "Competitions", primary **"New competition"** top-right): a
    table Name · Status · Voting · Prizes · Winners, newest first; phone stacked rows. Status pill (word + colour, never
    colour alone): Draft `#f1f5f9`/`#475569` · Announced (voting not open yet) and Voting `#eef2ff`/`#4338ca` · Voting
    closed `#fffbeb`/`#b45309` (needs HR) · Results published `#ecfdf5`/`#047857` · Taken back `#f1f5f9`/`#475569`.
    Voting "5 – 8 Jan" · Prizes "1st 100 · 2nd 50" · Winners "Mei" / "Mei and Ali" / "—". A row opens the competition.
    Empty: "No competitions yet." + "New competition". Loading / error as every HR list ("Couldn’t load the
    competitions." + Retry).
  - **Create / edit** (a page like the earning rule form, `/hr/competitions/new` and `/:id/edit`, card ≈ 960, two columns,
    fits 1280 × 800 without scrolling; phone one column). Title "New competition" / "Edit competition", no subtitle.
    ```
    ┌───────────────────────────────────────────────┬────────────────────────────────────────────┐
    │ Name                                          │ Event date        [Fri 9 Jan 2027      ▾]  │
    │ [Best costume                              ]  │ Voting opens      [Mon 5 Jan] [9:00 AM ]   │
    │ Description                                   │ Voting closes     [Thu 8 Jan] [5:00 PM ]   │
    │ [Dress up as a storybook character…        ]  │ Who can win       [Everyone|Chosen staff]  │
    │ Cover photo                                   │ Prizes                                     │
    │ [ 84 × 84 tile + Add photo ]                  │ 1st  [ 100 ] points                        │
    │ Core values (optional)                        │ + Add place                                │
    │ [Choose core values                     ▾]    │                                            │
    ├───────────────────────────────────────────────┴────────────────────────────────────────────┤
    │                                         [Cancel]  [Save draft]  [Announce…]                 │
    └────────────────────────────────────────────────────────────────────────────────────────────┘
    ```
    Left: **Name** (required, ≤ 100, "Enter a name.") · **Description** (textarea, grows to 6 rows, ≤ 1,000, optional) ·
    **Cover photo** (`AttachmentPicker`, one image, optional) · **Core values (optional)** (`MultiSearchSelect`, as the
    rule form). Right, label-left: **Event date** (date) · **Voting opens** / **Voting closes** (date + time, Malaysia
    time; closes after opens: red "Voting must close after it opens.") · **Who can win** `Segmented` "Everyone · Chosen
    staff" (Chosen → a `MultiSearchSelect` "Choose staff" under it, at least 2: "Choose at least 2 staff.") · **Prizes**:
    one row per place, "1st" 13/600 + points box 96 (`inputMode="numeric"`, 1–10,000: "Use 1 to 10,000 points.") +
    "points"; starts with 1st only (or the school default); "+ Add place" adds the next ("2nd", "3rd"…) up to 5, then
    off with "Up to 5 places."; only the last row has a bin ("Remove 3rd place"). No hint lines.
    Buttons: Cancel · **Save draft** (secondary; a draft only HR sees) · **Announce…** (primary; off until valid, the
    reason in words beside it) → `ConfirmDialog` "Announce “Best costume”?" · "All staff get a notification and see it
    on the notice board." · **Announce**. Once announced the form has **Save** (no Announce); changing the voting times or
    prizes after voting opened is the BA's call (if allowed: the notice is updated, nobody is told again).
  - **HR competition page** (`/hr/competitions/:id`, admin look; title = the name, its status pill beside it; Edit and
    ⋯ top-right — ⋯ holds "Close voting now" while voting, "Delete draft" (`DeleteDialog`) for a draft, "Take back
    results…" once published). Under the title one facts line 13 `#475569`: "Event Fri 9 Jan · Voting 5 Jan, 9:00 AM – 8
    Jan, 5:00 PM · 42 of 58 staff voted".
    - *Tally* (from voting opening; only HR sees it): card "Votes", rows ranked — place 13/700 tabular ("1", "2", tied
      both "2") · avatar 28 · name 13/600 · position 12 `#64748b` · votes right, 13/700 tabular ("12 votes"); entrants
      with no votes after, "0 votes"; no bars, no percentages. While voting is open the tally is live, and a grey line
      over it reads "Voting is open until Thu 8 Jan, 5:00 PM." No votes: "No votes yet."
    - *Winners* (after voting closes): card "Winners", one row per prize place: "1st · 100 points" 13/600 + a
      `SearchSelect` of the entrants, **prefilled from the tally** (ties share a place: both prefilled, and "+ Add a tie"
      under a place adds another person). Every place needs someone (or the BA lets a place stay empty). Primary
      **"Publish results…"** (off until each place has a winner) → `ConfirmDialog` "Publish the results?" · "Mei gets
      100 points and Ali gets 50. Staff see the results on the notice board, and the winners are told." · **Publish**.
      Toast "Results published". Points go through the normal grant (the rule "Competition prize", the competition's
      core values) and never count toward a rule's monthly limit.
    - *Take back results…* → `ConfirmDialog` (destructive) "Take back the results?" · "The 150 points are removed, and the
      results notice comes off the board." + a required **Reason** (textarea, ≤ 500) · **Take back**. The competition
      returns to Voting closed, so the winners can be picked and published again.
  - **Staff: Rewards home section** "Competitions" (between the balance card and Waiting to receive, 24 apart): only
    while one is **announced or voting**, else left out (results live on the screen and the board). Up to 2 rows, newest
    first, each a link row (min 56): tile 36 `faFlagCheckered` (`#7c3aed` on `#f5f3ff`) · name 15/700 · status 13
    `#64748b` ("Vote by Thu 8 Jan" / "Voting opens Mon 5 Jan" / "You voted") · `›`. "See all" (as Received's) opens the
    Competitions screen.
  - **Staff: Competitions screen** (`RewardsFrame`, title "Competitions", top bar "Competitions"): the same rows in groups
    with eyebrows — **Voting now** · **Coming up** · **Results** (newest first, 10 then "Show more"); a group with none is
    left out. Empty: `EmptyCard` "No competitions yet." + "Competitions your school runs show here." Loading / error:
    `LoadState` ("Couldn’t load the competitions." + Retry).
  - **Staff: one competition** (`RewardsFrame`, one column, top bar "Competition"):
    cover photo (full width, 16:9, radius 16, `object-fit: cover`; none → nothing, no placeholder) → title 30/800 →
    facts 15 `#475569` "Fri 9 Jan · Vote by Thu 8 Jan, 5:00 PM" → description 15 `#334155` (wraps) → **Prizes** card:
    "1st place · 100 points" rows (15/600 · 15/800 tabular right) and the values line (`CoreValuesLine`) → the
    **vote section**, by state:
    - *Coming up*: "Voting opens Mon 5 Jan, 9:00 AM." 15 `#475569`; the entrants listed read-only (no radios).
    - *Voting, not voted*: eyebrow "Your vote" · a list (`role="radiogroup"`, "Your vote") of entrants, rows ≥ 56:
      avatar 40 · name 15/600 · position 13 `#64748b` · a radio at the right (✓ circle, not colour alone). Yourself is
      last, off, "You can’t vote for yourself" as its hint. Over 12 entrants: a search box "Search staff" above
      (`No staff match “ai”.` + "Clear search"). Under the list a full-width primary **"Vote for Mei"** ("Vote" until one
      is picked, off) — "Voting…" while busy; toast "Vote saved".
    - *Voted*: a card instead of the list: avatar 40 · "You voted for Mei." 15/700 · "You can change it until Thu 8 Jan,
      5:00 PM." 13 `#64748b` · **"Change vote"** (secondary, 44) → the list again with Mei picked, the button "Vote for
      Mei". **Votes are secret: staff never see counts or who leads**, only their own vote.
    - *Voting closed*: "Voting has closed. The results come soon." (+ "You voted for Mei." if they did).
    - *Results*: eyebrow "Results" · one row per winner: place pill ("1st" 12/700 `#5b21b6` on `#f5f3ff`) · avatar 40 ·
      name 15/600 · "+100 pts" 15/800 tabular right. The viewer's own win: the row's name reads "You" and a line above
      the list, 15/700 `#0f172a`: "You won 1st place." No vote counts, ever.
    - *Taken back*: "The results were taken back." 15 `#475569`, no winners shown.
    - A viewer (manager / HR on someone's app) and the preview: the list read-only, the button off, "Only Amelia can
      vote." (as Nominate's viewers).
  - **Notice board and bells** (no Home banner): Announce posts a notice (kind **Competitions**, §5 "Notice kinds"; on the board only while Settings → Staff notices has it on), title "Best costume",
    body the description + "Vote by Thu 8 Jan, 5:00 PM.", the cover photo, and a link button "Open competition".
    Publishing results posts a second notice "Best costume: the winners" — "1st Mei · 2nd Ali" — linking the same
    page; taking back removes it. Bells: everyone "New competition: Best costume" (body "Vote by Thu 8 Jan") at
    announcing; each winner "You won 1st place in Best costume" (body "+100 points"). No reminder bell unless the BA adds
    one. Notification words only, no icons (BR-PTS-7).
- **Nominate — points requests for a colleague or for yourself** (user, 2026-12-20: "allow user to set whether other staff can request to grant points
  to other staff … it needs to be approved by its superivosr"; BR-PTS-164 to 182, 205, 206, ADR 0045; for yourself 2026-12-23,
  BR-PTS-243 to 260, ADR 0055 — the layout and words here are the designer's). A nomination is a suggestion; Approve is an ordinary grant. *Piece 5, asking (the rule switch, How to earn,
  the form, My requests): built in 1.261.0, not released; what the 2026-12-21 review changed is marked (review) and still to
  build. Piece 6, deciding (To approve, Review, after approval, bells): built in 1.263.0, not released.*
  **The name on screen is "Nominate"** (user, 2026-12-23, asked which name; BR-PTS-227, 256; *agreed, not built*): what staff
  send is a **nomination**, the verb is **nominate**, for a colleague or for themselves — on the staff app **and** the admin
  screens (rule form, To approve, Review, history, bells), so one act has one word. **Screen words only**: code, routes,
  query keys, API codes and data keep "request" (`rewards/requests/new`, `POINTS_REQUESTED`, `['points-hr', 'requests']`…).
  Never "request points", "points request" or "suggest" on screen any more; the words below are already the new ones.
  The server's sentences that reach the screen (the limit refusal, "any other refusal") must say "nominate" too — a backend copy change.
  - *Rule form* (*the two switches agreed 2026-12-23, not built*; ADR 0055 `staffCanRequestSelf`, `selfRequestLimit`; the user
    asked where the "nominate yourself" setting is): the **Nominations** group after "Active" — its layout, and **each limit
    shown only while its switch is on**, are in "The earning rule and reward form, redesigned" (2026-12-23; replaces the
    earlier "limit never hidden, greyed with 'Turn on to set a limit.'"). Both switches off at first, both limits start on
    "A set number", 1. The unit follows the number: "time a month" at 1, "times a month" otherwise; the colleague one ends
    "for each colleague". **No hint lines under the switches or the limit** (§7 "No advice lines on form fields"; BR-PTS-261):
    "Someone who can grant that person points approves each one.", "Only those who grant points can give it." and the
    limit's "The most times one person may ask…" go. What stays: Active off → one line under the "Nominations" label,
    12 `#64748b`: "No one can nominate for this rule while it’s inactive." (the switches still work).
    *List*: the last line under the rule's name, 12 `#64748b`, phone rows and desktop table, inactive ones too, one line:
    "Nominate a colleague (3 a month) · Themselves (once a month)"; one on → just that part ("Nominate a colleague (no
    limit)" / "Nominate themselves (once a month)"); none → nothing.
  - **Evidence: Optional / Required per activity** (the user, 2026-12-30: "some action require attachment right?" — per
    activity, every existing one Optional; *designed 2026-12-30, not built*). Only nominations ask for it; HR's Grant points
    pop-up is unchanged.
    - *Rule form*: the **last row of the Nominations group**, after the two switches, label-left like "Limit per person":
      **"Evidence"** + `Segmented` **"Optional · Required"** (the limit's `Segmented`, same size; 44 on a phone, the label
      above it). New rule: Optional. Shown only while either nomination switch is on — as each limit is — and the saved
      choice stays stored while both are off. No hint line. Adds one 36 px row (+16): the form still fits 1280 × 800 with
      Save showing (checked 2026-12-30: Save ends at y 507 today).
    - *List*: the nominations line gains " · Evidence needed" at its end when Required ("Nominate a colleague (3 a month) ·
      Evidence needed"); nothing when Optional or when no one can nominate.
    - *Nominate step 1*: a Required activity's row gets a second line, 13 `#64748b`, `faPaperclip` 11 + **"Evidence
      needed"** (the same slot and look as a row's `why`; when a row is off, its `why` shows instead — it can't be picked
      anyway). Words, not an icon alone; nothing on Optional rows.
    - *Nominate step 2* (`NominationDetailsPage`): the heading reads **"Evidence"** + " Required" (13/600 `#475569`, in place
      of the grey 400 "Optional"). With no file ready, Send is off (`offStyle`) and the reason sits **under the picker**, as
      the note's reason sits under its box: grey `faCircleInfo` 12 + **"Add a photo, video or document of what Alicia
      Tan did."** (Myself: "… of what you did."). The name as in the note's reason above it ("Write what Alicia Tan
      did.") and the kinds as on the add button — a video counts (BR-PTS-229) (review 2026-12-30; built first as "Add a
      photo or document of what Alicia did."). It goes once a file is **ready**; a file still getting
      ready or refused doesn't count; removing the last one brings it back. Both reasons may show at once (the note's and
      this), each under its own field. The red file refusals replace it while there is one. The server's refusal (the
      activity became Required meanwhile) → its words in red under the picker, focus on the add button; Send stays off
      until a file is added.
  - *The limit* (BR-PTS-220 to 226, user 2026-12-21; replaces once a month; ADR 0049; *built in 1.262.0, not released; review 2026-12-21*;
    the self limit, BR-PTS-244, behaves the same; *renamed 2026-12-23*: the label "Request limit" becomes **"Limit"**, its hint
    goes; *2026-12-23*: the "Turn on to set a limit." reason goes too — the limit now shows only while its switch is on).
    Layout and sizes: "The earning rule and reward form, redesigned". Behaviour: starts at 1. Problem line as "Points granted":
    empty → grey "Enter the limit."; not whole → red "Use a whole number."; outside → red "Use 1 to 31." — what's typed stays,
    Save off. A switch off → its limit isn't checked, sent or holding Save off, and the **saved** limit is what stays stored
    (`withSavedLimit`); switching on again in the same form brings back what was typed. Rule inactive: the field still works,
    as the switch does.
    *List*: see the rule form's *List* above ("once a month" / "3 a month" / "no limit").
    *No limit* (Q39, the user 2026-12-21: "Allow no limit"): a `Segmented` **"A set number · No limit"** (the Planner's "Any
    number / A set number" pattern). A new rule starts on **"A set number", 1**; a saved no-limit rule opens on "No limit".
    "No limit" → the number isn't checked or sent, so it never holds Save off, and what was typed is kept for "A set number"
    (its problem line back with it). Nothing typed is cleared while the form is open. Saved with No limit → no number is
    kept (reopened and switched to "A set number", the box shows 1).
    No limit elsewhere: the list says "(no limit)"; the Nominate form shows no count line, no at-limit line, and no
    rule is ever off for the limit; the approver's "How often" row stays.
  - *How to earn*: one `card` of two rows between the title and the rules, 24 above and below; min 56, tile 36 · label 15/700 · `›`:
    **"Nominate"** `faHandHoldingHeart` · **"My nominations"** `faListCheck`, with "2 waiting" 13 `#64748b`
    before the `›` (none at 0). Always there. No rule allows either kind, loading or failed → the first row stays white: its tile takes
    `offStyle`'s grey, its label `#64748b`, no `›`, `role="link"` `aria-disabled`, and under its label 13 `#64748b`, tied by `aria-describedby`: "No earning rule allows nominations yet." /
    "Loading…" / "Couldn’t load the earning rules." My nominations stays on. **The rule rows show nothing about nominations** (the
    form's rule list offers only those that allow it). The form is also a Home tile ("Nominate", Around school, §5
    "Home's shortcut tiles"; *agreed 2026-12-23, not built*). My nominations is reached only from here (and later from its
    bells, and after sending), not from the Rewards hub. Viewers and the preview: both rows off, "Only Amelia can use this." in each, and no request call is
    made (the server answers only the owner); opening `rewards/requests/new` or `rewards/requests` directly gives one
    `EmptyCard` "Only Amelia can use this." / "Only Amelia can see this.". Desktop: the same, inside `RewardsFrame`.
  - *The form in two steps* (user, 2026-12-30, a mock-up: "a good ui for the nomination page"; *designed 2026-12-30; built 2026-12-30, not released; reviewed in the browser 2026-12-30*). **Replaces the one-card layout below** (Who segments, Colleague box, For list). What *The form* says about
    behaviour still holds unless this says otherwise: the limit and at-limit words, the files' rules and refusal table,
    the consent line, the in-memory draft (in the shared store, §5 "Half-written staff forms"), `useWarnOnUnload`, "Sending…" / "Uploading 42%…", the refusal codes.
    Step 1 picks **who and what**. Step 2 says **what they did** and sends. Same layout on desktop, inside
    `RewardsFrame`'s 640 column.
    ```
    ‹                                              (top bar "Nominate" once the title scrolls away)
    Nominate                              [≡ My nominations (1)]
    Who
    ┌──────────────────────────────────────────────┐
    │  (👤)    (Ja)    ((Al))✓   (🔍)              │
    │ Myself  Jasmine  Alicia    Find              │
    └──────────────────────────────────────────────┘
    Core values
    ┌ [♥] Loving & patient ┐ ┌ [☺] Children first  ┐
    ┌ [🤝] Collaborative ✓ ┐ ┌ [🌱] Growth-minded   ┐
    Activities (4)                                    🔍   (only once a value is picked)
    ┌ Offer a colleague help              +10 pts  › ┐
    └ Guide a new teacher                 +15 pts  › ┘
    ```
    - **Step 1, the top: redesigned 2026-12-30** (the user, on the built page: "i think the title is too big, same for the
      who, you can redesign it"; *to build*). The old title wrapped onto two lines at 30 px, and the My nominations row,
      the "Who?" heading, the "Find a colleague" link and 64 avatars made the top feel heavy.
      - **Title "Nominate"** (`rewards/requests/new`; top bar "Nominate"). It keeps the staff app's large title, 30/800
        `#334155` (24 desktop), like Rewards, My training and Onboarding, but is **one word on one line**. It is the
        word on Home's tile and How to earn's row. The page names no points in words; "+10 pts" counts do that.
        ("Nominate for happiness points" was BR-PTS-350's example; the BA should change it to "Nominate".)
      - **My nominations moves onto the title's line**, at its right, centred on the title. The separate card row goes
        (`MyNominationsRow` is removed from the page).
        - It is a text button: `faListCheck` 15 + "My nominations" 15/700 accent, min 44, `padding: 0 8px`,
          `margin-right: -8px`.
        - With any waiting, an amber count badge 6 after the words: min 20 × 20, radius 999, `#fffbeb` / `#b45309`,
          12/700, tabular, the number only. `aria-label` "My nominations, 1 waiting".
        - It fits 390: about 145 + 170 of 358. If it can't fit (`flex-wrap`), it drops under the title, left.
        - `RewardsFrame` gains `action?: ReactNode`. The h1 and the action sit in one flex row (`align-items: center`,
          `justify-content: space-between`, gap 12), 16 above the content as before.
      - **Section labels are lighter everywhere on step 1**: **"Who"** (no "?"), **"Core values"**, **"Activities"**,
        15/700 `#334155`, 8 above their content, sections 24 apart. They replace the 17/800 headings. The Activities
        count pill and search button stay on its line.
      - **Who: one white `card`**, padding 12 16, holding a `radiogroup` "Who" of **5 equal columns**: **Myself**, the
        **up to 3** recent colleagues, then **Find**.
        - **Find is always the last slot, and the only way in.** The "Find a colleague" link at the heading's right is
          removed. The slot is a dashed 52 circle (`1px dashed #cbd5e1`, white, `faMagnifyingGlass` 18 accent) with
          "Find" under it (12 `#475569`); its `aria-label` is "Find a colleague". With fewer than 3 recent colleagues,
          the empty slots fill with other colleagues A–Z (pickable ones only; user 2026-12-30: "show a few most recent in the
          Who card"; `requestForm.ts` `colleagueSlots`), so the card is full from the first visit; Find stays last.
        - **Avatars 52** (56 desktop). Myself: `faUser` 20 accent on `RC.accentSoft`, which shows on the white card.
          Colleague avatars: as before (photo, else their initial on their colour).
        - **Names: the first name only**, 12 `#475569` (picked: 700 `#0f172a`), **one line**, "…" if still too long, 6
          under the circle. "Jasmine (demo)" shows "Jasmine". If two shown colleagues share a first name, both show their
          full names (cut with "…"). The full name stays the radio's `aria-label`, in the Find sheet and on step 2.
        - **Picked**: a 2 px accent ring with a 2 px white gap (`box-shadow: 0 0 0 2px #fff, 0 0 0 4px #7c3aed`), and a ✓
          badge 18 (accent, `faCheck` 9 white, 2 px white border) on the bottom-right. Never the colour alone.
        - Columns at 390: 326 ÷ 5 ≈ 65, so a 52 circle and its name fit. The row's height is fixed: 52 + 6 + 16 = 74.
        - Picking, the arrow keys and focus behave as before. A colleague picked from Find who isn't among the three
          takes the first colleague slot.
        - Reasons for a choice that can't be used, and the canGrant line, sit 8 under the card, as before.
        - Desktop: the same card in the 640 column, with columns capped at 96 and left-aligned so the avatars don't
          spread across the width.
      - Removed: the "Who?" heading, the "Find a colleague" link, the My nominations card, 64 avatars, two-line names, the
        3 px ring.
      - *Who, as first built (superseded by the redesign above where they differ)*: a `radiogroup` "Who", arrow keys move between avatars.
        - At the heading's right, a text button `faMagnifyingGlass` **"Find a colleague"** (15/700 accent, 44).
        - Then one row of **up to 4 avatars**, equal columns: **Myself**, then the colleagues from `recentColleagueIds`
          (at most 3, pickable only).
          - A colleague picked from Find who isn't among them takes the first colleague slot; the third recent one drops
            off. This only happens after the sheet closes, never under the finger.
          - Fewer than 3 colleagues shown: the next slot is a **"Find"** tile, a 64 dashed circle (`1px dashed
            #cbd5e1`) with `faMagnifyingGlass` 20 accent and **"Find"** under it (13 `#64748b`, where a name would be). It opens the same sheet.
          - The row's height is fixed, so recent avatars arriving late shift nothing.
        - Avatar: 64 (72 desktop), with the name under it, 13 `#475569`, centred, 2 lines then "…". The full name is the
          radio's `aria-label`.
          - Myself: `faUser` 24 accent on **white with `1px RC.border`** — not `RC.accentSoft`, which vanishes on the phone's
            page wash ("never a tint on a tint"; *to fix*: built on `RC.accentSoft`).
          - A colleague: `StaffAvatar` — their photo (every colleague's, the user 2026-12-30: "Everyone's photo"; BR-PTS-345,
            346), else their initial on their colour, or on the stable hashed colour (`staffAvatarColor`) when they have none.
          - Picked: a 3 px accent ring with a 2 px white gap (`box-shadow: 0 0 0 2px #fff, 0 0 0 5px #7c3aed`), a ✓ badge
            (20 accent circle, `faCheck` 10 white, 2 px white border) on its bottom-right, and the name 13/700 `#0f172a`.
            Never the colour alone.
        - Nothing is picked at first. The exceptions: a draft, or Myself only (the only choice usable). Picking keeps
          everything else picked.
        - A choice that can't be used stays, off: grey circle (`offStyle`), name `#64748b`, `aria-disabled`.
          - Its reason sits under the row, 13 `#64748b`, tied by `aria-describedby`, with the words in *The form* ("No
            earning rule allows nominating yourself yet." and the others).
          - Colleagues can't be nominated: Find and the colleague slots are off too, and only the colleague reason shows.
        - **canGrant** colleague picked: under the row, the info line from *The form* ("You can grant Aisyah points
          yourself. **Grant points**"). The activities are then off.
      - **Find a colleague** (the sheet): `FormModal`, a full-height sheet on a phone, a 440 pop-up on desktop. Title
        "Find a colleague", **Cancel**, no main button.
        - A search box at the top, focused on open: `faMagnifyingGlass`, placeholder "Search by name", matching as
          `SearchSelect` does.
        - Then the rows in `colleagueOptions` order: **Recent** and **Everyone** headings (12/600 `#64748b`) while the
          box is empty; no headings while typing. Each row (min 52) is a 36 avatar, the name 15/600, then the twin hint
          or `why` 13 `#64748b`.
        - No-approver colleagues come last, greyed, with "No one can approve points for them yet". They can't be picked
          (the arrow keys skip them).
        - A tap or Return picks and closes. "No colleagues match." when the search finds no one. Focus returns to the
          picked avatar.
      - **Core values**: tiles that **filter the activities**. A **two-column grid**, 12 apart, on a phone and on desktop.
        - Tile: min 72, radius 14, padding 12 14. **White with the cards' hairline**, because the tiles sit straight on
          the page wash ("Never a tint on a tint": a lilac tile vanishes on the wash). Inside: the value's 36 tile
          (radius 10, icon 16) in its colour, then the name 14/700 `#0f172a`, 2 lines (sized for two tiles across 358).
        - Colour: `valueTile(i)`, *i* being the value's place in Settings → Company's list. A value keeps its colour
          when others come and go.
        - Picked: a 2 px border in the value's icon colour, a ✓ badge (20 circle in that colour, `faCheck` 10 white) on
          the top-right, `aria-pressed`. Tapping a picked tile again unpicks it.
        - **No "All" tile and no "Show all"** (user, 2026-12-30: "only show activities when a core value is selected"):
          with no value picked there is **no Activities section**. Picking a tile shows its activities; tapping it again
          hides them (and clears the search). With fewer than 2 tiles the activities show at once.
        - Values shown: those with at least one activity open to the current Who, in the company's order. Rules with no
          value add a last tile **"Other activities"** (`faStar`, `#f1f5f9` / `#475569`, as How to earn).
        - A rule with several values shows under each. A value with no such rule isn't shown.
        - Fewer than 2 tiles: no Core values section (a filter with one choice does nothing).
        - Changing Who can remove the picked value's tile. The activities then go until another is picked.
      - **Activities** (only with a value picked, or with fewer than 2 tiles): the heading, then its count in a pill
        (`#ede9fe` / accent, 13/700, tabular — *to fix*: built on `RC.accentSoft`, which vanishes on the wash), then at the
        right a 44 `faMagnifyingGlass` button (`aria-label` "Search activities").
        - The button opens a search box under the heading: focused, "Search activities", ✕ / Escape clears and closes
          it. The search reads the activity's **name** only (its description isn't shown here), within the picked value.
        - One `card` of rows, hairlines, min 52 (desktop: hover tint). Each row: the rule's name 15/600 `#1e293b`
          (wraps), "+10 pts" 15/800 accent tabular, then `›`. They are ordered by most points (`byMostPoints`). Only
          rules open to the current Who are listed.
        - A tap goes to step 2 with that rule.
        - **Until someone is picked**, the rows are off (`#64748b`, no `›`, `aria-disabled`). One line under the
          heading, 13 `#64748b`: "Choose who first." The same applies while a canGrant colleague is picked; the line
          under Who already says why, so no line here.
        - **At a limit** for the picked person, a row stays, off, with `ruleOptions`' reason under its name, 13
          `#64748b`: "Nominated this month" / "Nominated 10 of 10 this month" / "Nominated 5, limit 3" / "Ali can’t
          receive it this month". The at-limit sentence in full is for step 2 only.
        - Empty states:
          - Searched to nothing: "No activities match “paint”." + **"Clear search"**.
          - No rule open to this Who: Who's reason line says it, and the section shows "No activities yet."
      - Loading: the options' `LoadState` ("the colleagues and rules"), as today. My nominations' count and the recent
        colleagues don't wait (Myself and the Find tile until they arrive).
    - **Step 2** (`rewards/requests/new/details`, title **"Nomination details"**, top bar "Nomination Details").
      - Opening it with no person or rule in the draft (a reload, a link) **replaces** it with step 1. Back and
        **Change** both return to step 1, with the picks shown.
      - Sections 24 apart.
      ```
      ┌ ((Ni))  Nikki                          Change ┐
      │         Nominee                               │
      │ ┌ [🤝] Collaborative                        ┐ │
      │ │ Offer a colleague help          (+10 pts) │ │
      │ └───────────────────────────────────────────┘ │
      └ You can nominate Nikki 2 more times this month under this rule. ┘
      What did Nikki do?
      [textarea                                       ]
      Evidence  Optional
      ┌ [thumb]  Art setup.jpg                     🗑 ┐
      📎 Add another
      (i) Only show or name children if parents’ consent allows it.
      [            Send nomination            ]
      ```
      - **The nominee card** (`card`, padding 16):
        - The avatar 64, the name 20/800, "Nominee" 13 `#64748b` under it. **"Change"** at the right is a text button,
          15/700 accent, 44.
        - Myself: the `faUser` circle, **"You"**, and "Self-nomination".
        - 12 below, the **rule panel**, radius 12, padding 12 14, in the colours of the value picked on step 1 (else the
          rule's first value): `valueTile` background. Line 1: the value's icon 16 + its name 13/700 in the value's
          colour. Line 2: the rule's name 15/700 `#0f172a`, line height 1.4 (a sentence-long activity wraps tidily; user 2026-12-30). At the right, "+10 pts" 13/800 in the value's colour, on
          `#fff` at 70 %.
        - A rule with no value: `#f1f5f9`, no line 1.
        - Under the panel, 8 below, 13 `#64748b`: the limit-left line, when there is one.
        - At the limit (reached meanwhile): the info line **replaces** that line, and Send is off.
        - Opened from a draft whose colleague is no longer offered: red under the card, "This colleague can’t be nominated now.
          Choose another colleague.", Send off; **Change** is the way out.
        - The person's refusals go under the card: CAN_GRANT, NO_DECIDER, COLLEAGUE_GONE, and Myself's "Nobody can
          decide points for you at the moment.".
        - The rule's refusals go under the panel: RULE_OFF and the two limit codes.
        - In each case **Change** is the way out. Focus goes to Change.
      - **"What did Nikki Tan do?"** — the full name, as listed, so two Nikkis never read alike (Myself: **"What did you do?"**): a heading-style label, 17/800, 8 above the
        textarea. The textarea is as today (4 rows, grows; the too-long line only). It replaces "What you saw" / "What
        you did".
        - **"Nikki will see what you write."** (*designed 2026-12-30, not built*; the moment's sheet now shows the note to
          the person nominated, "A moment opens"): a must-know caveat, so it is allowed under the field (§7). It goes
          **between the label and the textarea**, 13 `#64748b`, `faEye` 12 before it, 4 below the label and 8 above the box,
          tied to the textarea with `aria-describedby`. It is always there, before typing, so it is never news after Send.
          The nominee's first name as on the card; Myself: no line (it's their own words). It is never replaced by an
          error: the red too-long line (built between the label and the box) goes under the caveat, still above the box.
      - **"Evidence"** + " Optional" 13/400 `#64748b`, 17/800. It is not "Photo evidence": a video and PDFs still count
        (BR-PTS-229).
        - **No line under it.** The mock-up's "Add a photo showing how Nikki helped." is an advice line, which the user
          ruled out on 2026-12-23.
        - Files as **rows**, `AttachmentPicker` `layout="rows"` (new). Row min 72, hairlines, inside one `card`: a 56
          thumbnail (radius 10; video: first frame + "0:24" chip; PDF: `faFilePdf` on `#f1f5f9`), the file's name
          15/600 (1 line, middle "…"), then a bin, `faTrashCan` 44 (`aria-label` "Remove photo 1"). A tap on the
          thumbnail opens `PrivateFileViewer`. Getting ready: a spinner in the thumbnail after 250 ms.
        - Under the rows, a text button `faPaperclip` **"Add a photo, video or document"** (no files) / **"Add another"**
          (15/700 accent, 44). At 3 it goes, with nothing said.
        - Refusal lines and the consent line: as *The form*.
        - A Required activity: "Evidence Required" and Send off until a file is ready — "Evidence: Optional / Required
          per activity" above.
      - **"Send nomination"** (not the mock-up's "Submit": one act, one word). Filled, 48 full width (desktop 36, its
        own width, left), 24 below.
        - While it's off, a grey `faCircleInfo` line says what's missing, **under the field it belongs to** (changed
          2026-12-30, as built): **"Write what Nikki Tan did."** / "Write what you did." under the textarea (8 below,
          `aria-describedby` from both the box and Send); the evidence line under the picker; anything else ("Getting the
          photos ready…") above Send.
        - Off look (`components/common/staffButtons.ts` `offStyle`, darkened 2026-12-30 — the user couldn't see the disabled Send):
          `#e2e8f0` fill, `#64748b` text, `#cbd5e1` border, `cursor: default`.
        - Other refusals and the "We couldn’t confirm" line: above it, as today.
      - **Sent**: the toast "Nomination sent", then **back one step and replace step 1 with My nominations**. Step 2
        sets a per-person "just sent" flag and calls `navigate(-1)`. Step 1 sees the flag and replaces itself. Back from
        My nominations then goes where Nominate was opened from.
    - **The draft** gains nothing new. The value picked lives in step 1's URL (`?value=Collaborative`, `replace`), so
      Back restores it with its activities. Words and files survive Change and Back.
    - **Viewers and the preview**: one `EmptyCard`, as today. Both routes.
  - *The form* (*layout superseded 2026-12-30 by "The form in two steps" above; its behaviour and words still apply where that doesn't change them*; `rewards/requests/new`, `RewardsFrame` **"Nominate for points"**, top bar **"Nominate for Points"** (the top bar's Title Case), back = `useGoBack`, else
    How to earn): one `card`, padding 16, fields 24 apart, label 13/600 `#334155` 8 above its box, boxes 44 / 16 (desktop 40 / 14, as `SearchSelect`; review).
    0. **Who** (*agreed 2026-12-23, not built*; BR-PTS-246, ADR 0055), first: a `Segmented` **"Myself · A colleague"** (max 280,
       36; phone full width, 44), label "Who". Starts on **A colleague** when both can be used; only one usable → that one is
       chosen. A choice that can't be used stays there, off (`cursor: default`), with its reason under the control, 13
       `#64748b`, tied by `aria-describedby`: "No earning rule allows nominating yourself yet." · "Nobody can decide points for
       you at the moment." · "No earning rule allows nominating a colleague yet." Neither usable → both off, the colleague
       reason shown, Send off. **Myself** removes the Colleague field (not greyed: it doesn't apply) and the rule list becomes
       the rules that allow it; **What you saw** becomes **What you did**. Changing Who keeps everything typed (the colleague
       comes back when A colleague is chosen again). **A picked rule the new choice can't use is dropped** (user, 2026-12-29:
       "if can't be useed by myself, then shouldnt show as option"; built 1.268.7, `RequestPointsPage.tsx` `pickWho`): the box
       goes back to "Choose an earning rule", and For only ever offers rules that fit; switching back brings that rule back
       unless another was picked meanwhile. The red "“Love children” can’t be used to nominate yourself. Choose another
       rule." (/ "… to nominate a colleague."), with Send off, is left only for a saved draft whose rules changed meanwhile.
       Myself has no canGrant line (nobody grants themselves; BR-PTS-248).
    1. **Colleague**: `SearchSelect` "Choose a colleague", "No colleagues match.", A–Z. **Names only**; the hint is used just for two
       people with the same name (their branch, or branch and position). `blocked: 'noDecider'` → listed after the pickable ones,
       off, hint "No one can approve points for them yet" ("Bangsar · No one …" with a same-name hint) — `SearchSelect` needs
       `disabled` options, as `MultiSearchSelect` has (greyed, `cursor: default`, arrows skip them, Return doesn't pick).
       The reason is shown in the list only, never in the closed box after a pick (`SearchOption.why`, not searched; review).
       `blocked: 'canGrant'` → pickable, hint "You can grant them points yourself"; once picked, under the box, `faCircleInfo`
       13 `#475569`: "You can grant Aisyah points yourself." + link **"Grant points"** (`/hr/points/:teacherId`, only for those who
       can open Staff points; else "You can grant Aisyah points yourself, in Staff points."), and Send stays off. Nobody to pick:
       the box is off, "No colleagues yet."
    2. **For** (the earning rule): native `<select>` (`SearchSelect` past 15) "Choose an earning rule", only those that allow the Who choice, A–Z, "Love children (20)";
       a single one is not picked for them. Under it 13 `#64748b`: "20 points, set by the rule." then the values line.
       *The limit* (from the options: each rule's `limit` and this month's count per colleague and rule; replaces "already
       requested"): with a colleague and rule picked, a limit above 1 and some used, a third line 13 `#64748b`: "You can nominate
       Ali 7 more times this month under this rule." ("1 more time"; none at 0 used, none for a limit of 1). At the limit,
       the info line **takes the place of** the points and values lines (the rule can't be used now; review), `faCircleInfo` 13 `#475569` (a limit, not a mistake — not red), and Send off with no second line: limit 1 "You’ve
       already nominated Ali under “Help a colleague” in December. You can nominate again in January." · higher "You’ve nominated Ali
       under “Help a colleague” 10 times in December, the most this rule allows. You can nominate again in January." (Malaysia's
       month). Over the limit (it was lowered after they asked, BR-PTS-224): "You’ve nominated Ali under “Help a colleague” 5
       times in December; this rule now allows 3. You can nominate again in January." (the real count, never the limit as the
       count). Myself: the same lines with "yourself" for "Ali" ("You can nominate yourself 1 more time this month under this
       rule.", "You’ve already nominated yourself under “Wrote a reflection” in December. …"), counted on the self limit.
       With a colleague picked (or Myself), a rule at its limit stays in the list, `disabled`, its label ending " · nominated
       this month" (limit 1) / " · nominated 10 of 10 this month" / over it " · nominated 5, limit 3"; never hidden. Picking the colleague after the rule keeps the rule
       picked and shows the at-limit line.
    3. **What you saw** (Myself: **What you did**, BR-PTS-255; the same box): textarea, 4 rows, grows; **no hint** (§7 "No advice lines on form fields"). Past 500 the text stays and
       a red line under the label reads "Use 500 characters or fewer. This has 512." — the only line it ever has.
    *Removed (user, 2026-12-23; on dev, not released):* "remove this" — the two 13 px lines under What you saw, "If it’s
    approved, ⟨name⟩ will see that you suggested it." and "About a child’s safety? Use the Incident Log."; then "please don't
    use this kind of description" — the hint "Describe what your colleague did. Having no incidents, complaints or sick days
    isn’t a reason. Don’t name a child." Don't add any of them back. The self-request form's **What you did** (BR-PTS-255) has
    no hint either.
    4. **Attachments** (*agreed 2026-12-23, not built*; ADR 0054, BR-PTS-228 to 232; **documents** added 2026-12-23, the user
       "allow attach document as well", BR-PTS-229), 24 below What you saw: label **"Attachments"** (was "Photos or video":
       a PDF isn't either) 13/600 `#334155` + " Optional" 13/400 `#64748b`; `AttachmentPicker` (§4) labelled by it, with `REQUEST_FILE_RULES`
       (`requestForm.ts`, mirrored from the server's `pointsRequestFiles.logic.ts` by a parity test): up to 3, 1 of them a video;
       photos shrunk to 2048 px JPEGs as they're picked (a GIF as it is); a video under 30 s (its length read in the browser; one
       that can't be read goes on to the size check) and at most 50 MB; **a PDF** at most 10 MB, sent as it is, counted within
       the 3 (photos and PDFs in any mix). Never more than 3 tiles in a row (3 × 84 + 16 fits 296 at
       360). **No hint** (user, 2026-12-23): the limits show only as a red line when someone breaks them; at 3 the Add tile goes
       with nothing said. Refused before sending (the file isn't added; the others and the words stay):
       | Problem | Words |
       |---|---|
       | Wrong kind (Word, Excel, anything else) | "“Notes.docx” isn’t a photo, video or PDF. Use JPG, PNG, WebP, GIF, MP4, MOV, WebM or PDF." |
       | PDF over 10 MB | "“Report.pdf” is 14 MB. Use one under 10 MB." |
       | A 4th file | "A nomination takes up to 3 files. “IMG_2203” wasn’t added." |
       | A 2nd video | "A nomination takes 1 video. “IMG_2201” wasn’t added." |
       | Video too long | "“IMG_2201” is 45 seconds. Use a clip under 30 seconds." |
       | Video too big | "“IMG_2201” is 62 MB. Use a clip under 50 MB: shorter, and not 4K." |
       | Photo can't be opened (a HEIC on desktop Chrome) | "“IMG_2201” couldn’t be opened here. Try a JPG or PNG." |
       | GIF over 10 MB | "“party.gif” is 14 MB. Use one under 10 MB." |

       **The consent line** (BR-PTS-232 — the one exception to "no advice lines", because the user agreed to it, Q41: "Yes, if
       consent covers it"), only once a file is added, 8 under the tiles (under any red lines), `faCircleInfo` 12 + 13 `#475569`
       (a fact, not amber): **"Only show or name children if parents’ consent allows it."** (was "Only show children if
       parents’ photo consent allows it." — a PDF reflection names children rather than shows them, BR-PTS-257; one line for
       every mix, not one per kind) — nothing more. Add nothing else to this field.
       While a file is being got ready, Send is off and its grey line (once the fields are filled) reads "Getting the photos
       ready…" ("the video"; a PDF needs no getting ready).
    Then, 16 below the last field, **"Send nomination"**, filled, 48 full width (desktop 36, its own width, left). While it's off, one grey `faCircleInfo`
    line above it says the first thing missing: "Choose a colleague." → "Choose an earning rule." → "Write what you saw." (Myself: "Write what you did."); nothing
    when a line in a field already says why. "Sending…" locks the form; with files it reads "Uploading 42%…" then "Saving…"
    (`sendingLabel(sending, progress, 'Send nomination')`, `sendForm`'s progress) and the ⊗s go. Sent → My nominations (replace, so Back goes where the form was opened from — How to earn or Home),
    toast "Nomination sent", the new row on top, focus on the title (if the form has been left meanwhile, no navigation — the lists
    just refresh). **Nothing typed is lost on leaving** (review; the app has no in-app route blocker, so no "Leave without sending?"): the
    colleague, rule, words **and picked files** are kept as a draft **in memory**, per person (`requestForm.ts` keeps it in the shared `utils/formDrafts.ts`,
    `myDraftKey(teacherId, 'nominate', 'new')` — ADR 0091, §5 "Half-written staff forms" — never
    the browser's storage: the words or photos may show a child, and signing out, a full reload, leaves nothing on a shared
    tablet; files kept: the main session, 2026-12-23) and are back when the form opens
    again; a colleague or rule no longer listed is dropped (Send's line then says what to choose). Sending clears it. Closing or
    reloading the tab with words typed or files picked gets the browser's own question (`useWarnOnUnload`).
    *Files refused when sent* (all or nothing — no request made, words and files kept): the server's file codes (type, size,
    count, one video) give the matching line from the table above, red under the tiles; a 413 with no JSON (the host's cap):
    "The files are too big to send. Use a shorter video." under the tiles; no answer or a 5xx: the "We couldn’t confirm" line below.
    *Refused* — everything typed stays, the options load fresh, a red line is tied to its box and clears when that field changes.
    A line under Colleague is scrolled into view, but the box isn't focused: focusing a `SearchSelect` opens its list over the
    line (and the keyboard on a phone). Focus waits until its target is on screen (review):
    | Code | Where | Words, then |
    |---|---|---|
    | CAN_GRANT | under Colleague, info | the canGrant line above, shown at once (not only after the reload); Send off; focus the link, if there is one |
    | NO_DECIDER | under Colleague, red | "No one can approve points for Aisyah yet. Choose someone else."; Send off |
    | COLLEAGUE_GONE | under Colleague, red | "Aisyah has left. Choose another colleague."; the box empty |
    | RULE_OFF | under For, red | "“Love children” no longer allows nominations. Choose another rule."; For empty (none left: off, "No earning rule allows nominations now."); focus For |
    | the limit code (replaces ONCE_A_MONTH) | under For, red | the at-limit words above (the server's must say the same — a backend copy change); Send off; focus For |
    | any other refusal | above Send, red 13, `role="alert"` | the server's words |
    | no answer or a 5xx | above Send, red 13, `role="alert"` | "We couldn’t confirm the nomination. Check **My nominations** before you send it again."; Send on; My nominations loads fresh |
  - *My nominations* (`rewards/requests`, `RewardsFrame` and top bar **"My nominations"** / "My Nominations", owner only): newest first, 20 then `LoadMoreSentinel`. One `card` of
    rows, hairlines, `16px 0`: colleague 15/700 (a nomination for yourself: **"Myself"**, the word picked in Who), pill right (under the name on a phone) → rule · "3 Dec" 13 `#64748b` → what they
    wrote 13 `#475569`, 3 lines, then "Show more" / "Show less". Rows don't open. Points only on an approved row (a waiting one
    could still change).
    | State | Pill | Extra line |
    |---|---|---|
    | Waiting | amber `faClock` "Waiting" | **Withdraw**, `textButton`, 44 (28 desktop) |
    | Approved | green `faCircleCheck` "Approved" | "Aisyah got 20 points on 5 Dec." (Myself: "You got 20 points on 5 Dec.") |
    | Declined | grey `faCircleXmark` "Declined" | "Why: ⟨reason⟩", in full |
    | Withdrawn | grey `faRotateLeft` "Withdrawn" | — |
    | Closed | grey `faUserSlash` "Closed" | "Aisyah has left." |

    Grey = `#f1f5f9` / `#475569`: a no is not an error. **Never who decided.** Withdraw: `ConfirmDialog` "Withdraw this nomination?" ·
    "It won’t be decided. You can send it again." · "Keep nomination" / **"Withdraw"** ("Withdrawing…"), toast "Nomination withdrawn",
    focus on the title (the button has gone; review).
    Already withdrawn (a second tap) → the same toast; decided meanwhile → the dialog closes, info toast "Already decided", the list
    loads fresh; gone → info toast "Nomination not found", the list loads fresh; no answer → the dialog stays, red "Couldn’t withdraw
    the nomination. Try again." Loading (after 200 ms) / "Couldn’t load your nominations." + Retry. Empty: "No nominations yet." +
    "Nominations you send show here." + "Nominate ›"; no rule allows either kind → "Nominate" stays there, off (`#64748b`, no `›`, `aria-disabled`), with
    "No earning rule allows nominations yet." under it (review; never hidden). "Show more" only when the words are really cut
    (measured), not by their length. A decline with no reason has no "Why" line.
    *Files on a row* (*agreed 2026-12-23, not built*; BR-PTS-233, 242): `PrivateAttachments` (cache key
    `['points-request-file', requestId]`, `allowDownload` false) 8 under the words / "Show more", before the outcome line — on
    Waiting, Declined and Closed rows while the request holds them; a gone one is the "No longer available" tile in its slot.
    **Approved and Withdrawn rows show no files** (after approval they belong to the moment; withdrawn ones the server sends
    none — the requester removed them themselves). **Myself rows follow the same rule** (Q43 answered (b), 2026-12-23: an approved
    self-nomination is a moment, so its files move there, BR-PTS-258; it was "keep them on the row", under (a)). With files, the Withdraw message reads "It won’t be decided, and its photos
    are deleted. You can send it again." (`filesNoun`, below).
    **The file words** (`filesNoun` / `filesLabel` / `goneText`; *documents added 2026-12-23*): **one kind → its noun**
    (photo / photos / video / document / documents); **photos and a video → "photos and video"** (as before; one photo:
    "photo and video"); **any other mix (a document with a photo or video) → "files"**. So "its document", "its files",
    label "Document" / "Documents" / "Files", "Document no longer available" / "Files no longer available". `filesSummary`
    counts each kind: "2 photos, 1 document", "1 video, 1 document" (photos, then video, then documents). The word on screen
    is **document** (the user's word); "PDF" only where the format matters (the refusal line, the tile's "PDF · 1.2 MB").
  - *Staff points gets two views* (piece 6, built in 1.263.0, not released): `SegmentedControl` **Staff · To approve (3)** under the title
    (max 280, 36; phone full width, 44), on both `/hr/points` and `/hr/points/requests` (replace). Anyone who can open Staff
    points sees it. The count is the rows **this reader** can decide (`canDecide`); none at 0. Title and "+ Grant points" stay;
    search, the leaver toggle and the scope line belong to Staff.
  - *To approve* (`GET /points/requests`: waiting ones only, each with `rule {amount, active}` or `rule: null` when deleted,
    `othersWaiting`, `approvedThisYear {toThem, fromThem}`, `canDecide`, `why`): one table card, oldest first. **Sent** 112 (was "Requested")
    ("1 Dec" over "17 days ago") · Staff 200 (name 13/600, position 12 `#64748b` under it; phone: " · Teacher" 13/400 muted after the name) · For (rule 13 "Love children", then the words 12
    `#64748b`, 2 lines) · Points 80, right · **Nominated by** 160 (was "Suggested by"; a nomination for yourself: **"Self-nominated"**
    13 `#475569` — words, not colour, mark it; BR-PTS-251) · **"Review"** 88, outline as "Deliver", 28. A rule made inactive
    or deleted meanwhile → under the rule 12 `#64748b` "Rule inactive. Only Decline is possible." (deleted: "Rule deleted. Only
    Decline is possible."). Whole-school HR also gets the ones they can't decide, under a 36 px `#f1f5f9` band **"Others
    decide · 12"**, oldest first, their button **"View"**; a line manager sees only their own. Phone: a card of rows: staff
    15/700 + "20 pts" right → rule 13 → "Nominated by Mei · 1 Dec · 17 days ago" (self: "Self-nominated · 1 Dec · 17 days ago") 13 `#64748b` → words, 2 lines → Review / View, outline,
    full width, 44. Empty: "Nothing to approve." (above the band when there is one). Loading 200 px; "Couldn’t load the
    nominations." + Retry. **Never any sign of a nomination about the reader** (their own self-nomination included, BR-PTS-248): no "1 hidden", no different count.
    *A nomination with files* (*agreed 2026-12-23, not built*): in the For cell (phone: after the words) one more line, `faPaperclip` 11 (was `faImage`: a PDF isn't an image) +
    "2 photos, 1 document" 12 `#64748b` (`filesSummary`; gone files aren't counted; none left → no line). The files themselves
    only in Review.
    *The bell's link* `?r=⟨id⟩`: listed → To approve chosen, the row tinted (as Rewards to deliver), scrolled to, focus on its
    Review; the pop-up doesn't open by itself. Not listed (decided, withdrawn, closed or not theirs — the page can't tell) → one
    line above the list, `faCircleInfo` 13 `#475569`: "That nomination is no longer waiting." Gone once another segment is chosen.
  - *Review* (`FormModal` 520 **"Review nomination"**, subtitle "Aisyah · Love children"; sheet on a phone). Read-only rows, label 12 `#64748b` over the value
    13 (phone 13 over 15): Points "20 points" + the values line → **What Mei saw**, the words in full, `pre-wrap` → **Nominated by** "Mei · 1
    Dec" → Also waiting "2 others nominated the same." ("None") → Approved this year "Mei for Aisyah: 2 · Aisyah for Mei: 1" ("None
    between them") → How often "Mei’s 4th nomination of Aisyah under this rule in December." ("Mei’s first …", then
    2nd, 3rd, 4th … 21st, 22nd … 31st; the month it was sent, never "this month"; request limit, BR-PTS-226). The last three are plain facts: always drawn, never amber. Then 12 `faCircleInfo`: "If this describes an
    incident, check that it’s in the Incident Log." Notice `faBell` "**Aisyah gets 20 points** and is told Mei nominated
    them." (no gender is recorded).
    *A self-nomination* (*agreed 2026-12-23, not built*; BR-PTS-251): **What Aisyah did** · Nominated by "Self-nominated · 1 Dec"
    · Also waiting "2 waiting for Aisyah under this rule, 1 of them self-nominated." ("None") · **Given this month** (in place of
    Approved this year) "Points under this rule 2 times in December." ("None in December") · How often "Aisyah’s 2nd
    self-nomination under this rule in December." · the same reminder · Notice "**Aisyah gets 20 points.**"
    Foot: Cancel · **"Decline…"** (`secondary`) · **"Approve"** (filled, "Approving…"). Approve sends `{amount}`, the points shown
    (not editable). Toast "Points granted"; the list and count load fresh; focus goes to the next row's Review, or to the
    "To approve" segment when none is left.
    - *Decline* is a second step in the same pop-up: title **"Decline nomination"**, the same subtitle; **Reason** (required, textarea, 3 rows,
      focused, ≤ 500; past it the text stays and the hint turns red "Use 500 characters or fewer. This has 512."), hint "Mei sees
      this, not who declined. Aisyah isn’t told." (self: "Aisyah sees this, not who declined."); while it's empty one grey line above the button, "Write a reason."; Back
      (`secondary`; what's typed stays) · **"Decline"** red (`tone`, "Declining…"). Toast "Nomination declined". Return never approves
      or declines from a textarea.
    - *Off, with the reason* in `problemText` (info): `rule.active` false "This earning rule is inactive, so it can’t be approved.";
      `rule: null` "This earning rule was deleted, so it can’t be approved." — Decline still works. View only (`canDecide`
      false): both buttons there and off, the server's `why` words.
    - *Refused or changed meanwhile* (the server's sentences are never shown for these):
      | Answer | On screen | Then |
      |---|---|---|
      | 409 `RULE_CHANGED` `{rule}` | the new points; red "The points changed to 30. Check before you approve." | Approve stays on |
      | 409 `RULE_OFF` | the "Off, with the reason" words, inactive or deleted picked from the reloaded row (`rule: null` = deleted) | Approve off; focus Decline… |
      | 409 `ALREADY_DECIDED`, `byYou` | nothing extra: the success toast, the pop-up closes | as done |
      | 409 `ALREADY_DECIDED` | one line + Close: "Priya already approved this on 5 Dec." · "Priya already declined this on 5 Dec." · "Mei withdrew this nomination." · "Aisyah has left, so this closed." (`decidedByName`, `endedAt`) | the list loads fresh |
      | no answer or a 5xx | red, `role="alert"`, above the foot: "We couldn’t confirm this. Try again. It won’t be granted twice." (Decline: "… It won’t be declined twice.") | buttons on again |

      Trying again is safe: a repeat approve or decline answers `ALREADY_DECIDED` and never grants twice. Focus after a
      one-line answer goes back to the row's button, or to the "To approve" segment when the row has gone.
    - *With files* (*agreed 2026-12-23, not built*; BR-PTS-235): a row right after **What Mei saw**, labelled by `filesLabel`
      ("Photo" · "Photos" · "Video" · "Photos and video" · "Document" · "Documents" · "Files"), value `PrivateAttachments` (64, `allowDownload` false; a gone one as
      its tile). A thumbnail opens `PrivateFileViewer` **above** the pop-up (Review and View alike), caption "Aisyah · Love
      children" over "Nominated by Mei · 1 Dec" (self: "Self-nominated · 1 Dec"); its Escape closes only the viewer. The reminder becomes "If the words or photos
      show an incident, check that it’s in the Incident Log." (`filesNoun` without "the": "the words or document", "the words or files"). The notice, **only when the rule has a
      core value** (no core value → no moment → nobody sees them; a self-nomination keeps "**Aisyah gets 20 points.**" alone — the files are their own): "**Aisyah gets 20 points**, is told Mei nominated
      them, and can see the photos."
  - *Taking a file down* (*agreed 2026-12-23, not built*; BR-PTS-237; ADR 0054): **only inside the viewer**, so HR always looks
    before removing — from Review / View on To approve, the staff record's Strengths section, and the view-only My strengths and
    Moments pages. Shown only when the reply says `canRemoveFiles` (whole-school HR, admins); off on a gone file. Desktop: a
    glass button `faTrashCan` 12 + "Remove…" 13/600 white, 36, left of ×; phone: `faTrashCan` alone, 44, top-right,
    `aria-label` "Remove this photo" ("… video" / "… document"). `ConfirmDialog` above the viewer: "Remove this photo?" / "Remove this video?" / "Remove this document?" · from To
    approve "It’s deleted for everyone and can’t be undone. The nomination stays." · from a moment "… The moment stays." · "Cancel"
    / **"Remove"** red, not the default, "Removing…". Done → toast "Photo removed" / "Video removed" / "Document removed"; the viewer stays on the
    same slot, now "This photo is no longer available." ("This document …"); refresh the moments, My nominations and `['points-hr', 'requests']`.
    Already gone → done, same toast. Refused or no answer → the dialog stays, red "Couldn’t remove the photo. Try again." ("the document")
    Never who removed it or why, anywhere.
  - *After approval*: receiver's Point history (`ActivityRow`) — the date line becomes "5 Dec · Nominated by Mei", 13 `RC.muted`;
    viewers and the preview see the same. Staff points' history — By cell: the approver 13, "Nominated by Mei" 12 `HR.muted` under
    it (phone: " · Nominated by Mei" after the By name); Mei's words as the locked note (`RowDetails`, `faLock`). The receiver never
    sees the words or the approver: the server leaves the request note out of Point history and out of Staff points rows about
    the reader. A nominator who has left keeps their name. **"Nominated by", not "Suggested by"** (decided 2026-12-23): the
    sender pressed "Nominate" and "Send nomination", so the history names the same act with the same word — two words would
    read as two different things; "suggested" was only ever the designer's word for it. A self-nomination (BR-PTS-250, 252,
    253): Point history "5 Dec · Your nomination" (never "Nominated by ⟨own name⟩", never the approver); Staff points' By cell
    the approver over "Self-nominated", its words as the locked note (they're the person's own, BR-PTS-249).
  - *Bells* (`faHandHoldingHeart`, `#a16207` on `#fefce8` as MY_POINTS; **never what was written, never who decided**). Titles
    are "⟨what⟩: ⟨subject⟩" so a group lists the names (`subjectOf`):
    | Kind | To | Title | Body | Link | Group (one / many) |
    |---|---|---|---|---|---|
    | POINTS_REQUESTED | the nearest decider (an admin when none) | "Nomination: Aisyah" | "Love children · nominated by Mei" (self: "Wrote a reflection · self-nominated") | `/hr/points/requests?r=⟨id⟩` | "nomination to decide" / "nominations to decide" |
    | MY_POINTS_REQUEST | the requester | "Nomination approved: Aisyah" · "Nomination declined: Aisyah" · "Nomination closed: Aisyah" (self: only "Nomination declined: yourself" — approval is the MY_POINTS bell alone, BR-PTS-253) | "Love children · 20 points" · "Why: ⟨reason⟩" · "Aisyah has left." | `/teachers/:id/rewards/requests` | "update on your nominations" / "updates on your nominations" |
    | MY_POINTS (as today) | the receiver | "You received 20 points" | "Love children · Kindness. Nominated by Mei." (self: "Wrote a reflection · Teamwork. Your nomination.") | as today | as today |

    `api/refresh.ts`: POINTS_REQUESTED → the To approve list and its count; MY_POINTS_REQUEST → My nominations and its waiting count.
  - *320 and 200% text*: names, rules and reasons wrap (`overflow-wrap: anywhere`), pills drop under the name, the facts stay one under another.
- **The Settings home** (`settings/SettingsHomePage.tsx` `GroupCards`, `settingsColumns.ts`; user, 2026-12-15: "always
  ensure the settings can be arrange such white space can be less" — built 2026-12-15): group cards in columns
  (≥ 300 px each, 16 apart), packed by their **measured** heights (`useCardHeights`: a `ResizeObserver` on an inner
  wrapper, so a stretched card still counts at its own height; measured before paint) so the tallest column is as short
  as it can be — `settingsColumns.ts` `packColumns` tries every arrangement; ties → the smaller second-tallest column,
  then the in-order split. Any card may go in any column. Inside a column, cards keep their `settingsNav` order; columns
  run left to right by their first card's place in that order. **The last card in each column stretches to the bottom**,
  so every column ends on one line (user, 2026-12-15: "the white space to span to the end of the container" — not bare
  background under short columns); the packing keeps that stretch small. A run that is a single group (Organisation)
  lays its items out across the card (`grid`, `repeat(auto-fill, minmax(300px, 1fr))`) instead of one full-width list. Phone: one column, in order. A new setting just goes into `settingsNav.ts`; the
  packing keeps the page compact. Don't hand-place cards or pad descriptions to even out the columns.
- **A number-of-days setting** (built: Settings → Staff notices "Show new notices for", Settings → School news "Show school
  news for" (`SchoolNewsSettingsPage.tsx` `ShowDaysRow` — the full pattern below), `staff-noticeboard.md` §16; *the school-news
  row becomes "Pin for [3] days" under the New enrolments switch on Settings → Staff notices — designed 2026-12-30, not
  built, §5 "Settings → Staff notices"*): a text input (`inputMode="numeric"`, 72 wide (96 for 3 digits),
  36 high — 44 and 16 px text on a phone), "days" after it (13 px `#64748b`), and **its own Save right beside it** (filled,
  36 / 44) — even on a page whose switches save at once: a number typed digit by digit must never save half-typed, and the
  Save next to it says what it covers. Return in the field saves. Save is on whenever the value is valid — **never off just
  because nothing changed** (unchanged: no request, toast "Saved"); saving "Saving…", disabled; done toast "Saved"; failed:
  the server's words in red 13 px on its own line under the whole row (never a flex item beside the field). What's typed is
  never stripped or clamped; only digits count as a number ("0x5", "1e1" are wrong). Its problem (`aria-describedby`):
  empty → grey `faCircleInfo` "Enter a number of days."; not a whole number → red `faCircleExclamation` "Use a whole number
  of days."; out of range → red "Use 1 to 30 days.". `aria-invalid` (the red border) only for red — an empty field isn't
  wrong yet. Desktop: the problem takes the hint's place under the label (one line each, nothing moves). Phone: the hint
  stays and the problem goes under the field row, so the field never jumps under the thumb. A failed load shows
  "Couldn’t load these settings." + Retry, the two in one wrapper `div` (a bare button directly in the page wrapper misses
  `.settings-frame`'s centred column and sits 40 px left of the title), never the default as if saved. *Staff notices still
  turns Save off when unchanged and has no grey / red split — fix when touched.*
- **A money (RM) input** (built 2026-12-17, not yet released — FB-102 B9: a reward's RM value, `settings/points/PointsItemForm.tsx`;
  checks `api/points.ts` `rmValueProblem` + `rmValueUnfinished`): `type="text"`, `inputMode="decimal"`, `placeholder="0.00"`,
  value left-aligned, `tabular-nums`; **"RM" inside the field** on the left (`aria-hidden`, 13 px 600 `#64748b`,
  `position: absolute; left: 12`, `pointer-events: none`; input `paddingLeft: 40`) — never a separate box before it. Phone:
  44 high, 16 px text. Kept and sent **as typed** (never stripped, rounded or reformatted while editing; a saved value
  prefills with two decimals, "15.50"). One line under the field (`aria-describedby`), checked in this order — **grey while
  still being typed** (12 px `#64748b`, no `aria-invalid`, Save off): empty → "Enter the RM value." · "15." → "Add the
  cents, e.g. 15.50." — **red for a real problem** (12 px 600 `#b91c1c`, `role="alert"`, `aria-invalid`): a "-" → "The RM
  value can’t be below 0." · 3+ decimals → "Use at most 2 decimal places." · anything but digits and one "." ("1,200",
  "RM15") → "Use numbers only, e.g. 15.00." · over the cap → "Use RM 99,999,999.99 or less.". Grey or red comes from the
  state (`rmValueUnfinished`), never from matching the message text. A **server refusal** of the value shows the server's
  words in that same red line and clears on the next keystroke; any other save failure is the toast. Saving: the button
  reads "Saving…" with no tick, disabled. A figure staff must never
  see says so in its hint ("Staff never see this."); its neighbour says who does ("Staff see this under the name, …").
  Shown anywhere else: one formatter, `utils/money.ts` `formatMoney` → "RM 1,200.00" (two decimals, thousands commas,
  tabular). Older RM fields (`purchases/BoughtDetailsModal`, `PackagesPage`, `operating-costs/ExpenseRow`,
  `CandidatesPage`) and the per-page `fmtRM` copies align when touched.
  **A required value older items lack** (the same piece; BR-PTS-26): a new item can't save without it and a set one can't be
  cleared, but an item made before it was asked for **still saves for other changes** — amber `faCircleExclamation` 12 px
  600 `#b45309` "No RM value yet. Other changes still save." in the problem slot, Save on, the field left out of the save
  (never pushing people to type a false 0.00); typing a value replaces the amber line with the normal grey / red one. On
  the Settings list (`settings/points/RewardsSettingsPage.tsx`; the rows are in "Settings → Earning rules and Settings →
  Rewards" above) it's the right-aligned **RM value** column: "RM 15.00", or `faCircleExclamation` + "Not set" (600 `#b45309`,
  `title` "No RM value yet. Edit the reward to add one."), a link to that reward's form; phone: "No RM value" in the facts
  line. Never dimmed, also on an inactive row. Read-only places show "—". The amber `SettingsNote` above the list: one —
  "**Coffee voucher** has no RM value. Its redemptions are recorded without one." + "Set value" (its form); several — "**8
  rewards** have no RM value. Their redemptions are recorded without one.", no link. Links in a note: 13 px 600 `#92400e`,
  underlined, after the sentence.
- **An on / off per item, over a list that can grow** — the list *is* the form, so never a closed "7 selected" dropdown
  (it would hide what people come to check: what's off). Example: the Planner's **Staff to plan** pop-up (§5 "Planner
  resource tray" → Staff to plan; agreed 2026-12-18 — it replaces the Settings page that ticked positions). What carries
  over to any such list: a count line ("12 of 15 planned", 13 px `#64748b`, tabular, `aria-live`); rows split by
  hairlines, each a `<label>` — checkbox 16 (20 phone, accent) · 12 · name 13 px 600 (15 phone) with a 12 px `#64748b`
  hint under it; A–Z, **never re-sorted or hidden by a tick**; row hover `#f8fafc` only under `@media (hover: hover)`;
  **no "Select all"** when the default is all on and unticking everything empties something; **Save always on**
  (unchanged → just closes, no request); saving "Saving…" with the whole `fieldset` disabled, so no tick is lost; **only
  this person's changes are kept, over the latest saved copy** (a map of id → on / off, dropping any that come back to
  the saved value) — a refetch still shows a colleague's save on every row not touched here, and a refused save
  refetches and drops only changes on items that are gone.
- **Open to all or some positions** (*designed, not built*: How-to guide categories' "Who can see it", 2026-12-30, in
  "An ordered settings list saved item by item" below; an earning rule's "Who can receive it", 2027-01-01, FB-165). One pattern wherever something is opened by
  position — the school picks positions, never a job title in code:
  - A `Segmented` **"All positions · Some positions"** (`fit`, 32 on desktop; full width, 44 on a phone). *All
    positions* saves as its own value, so positions added later are in; nothing under it. *Some positions*: 8 below, a
    `MultiSearchSelect` (`compact` on desktop; 44 / 16 px on a phone), placeholder "Choose positions", positions in the
    Settings → Positions order with the department as the hint; closed it reads "Teacher and 2 others"; 3 or more picked
    → every name on one line under it, 12 `#475569`. A new position is never ticked by itself.
  - Where staff with no position can matter, **"No position"** is the last choice in the list, off unless ticked, and
    counts as a pick.
  - Switching to All positions and back keeps the picks. Loading → the select disabled, "Loading…"; failed → disabled +
    red 12 "Couldn’t load the positions." + Retry; no positions at all → the list holds only "No position" (or, without
    it, disabled "No positions yet.").
  - **None picked** is the owner's call: *allowed* where it means "hidden" (guide categories: the `faEyeSlash` line, Save
    on); *refused* where it means "nobody" (earning rules: grey "Choose at least one position." under the select, Save off).
  - *List row*: one 12 `#64748b` line naming them — "Teacher and Assistant Teacher" · "Teacher, Assistant Teacher and 3
    more" (with a `title` holding all), prefixed by what it governs where the row has other facts ("Open to Teacher and
    Assistant Teacher"); All positions → nothing where that's the default (earning rules), "All positions" where the line
    is the point (guide categories). Picks that were all deleted → amber `faCircleExclamation` "Open to no one: its
    position was deleted." ("… its positions were deleted.").
- **A figure that follows another until typed over** (built: the pools' "Suggested RM 2,424.00 · Use …", §5 "Publishing a
  month's pools"; *designed 2027-01-01*: a reward's cost from its RM value, FB-165). The box is filled from the source as
  the person types the source, **never after they've typed in the box** and never on opening a saved item. The fact
  sits in the box's own line (or at the right of its label where there's room): following → grey "Suggested from the
  RM value."; typed over → "Set by hand · **Use 300**" (the button 12/600 accent, 28 tall, 44 on a phone), which puts the
  suggestion back and makes it follow again. Typing exactly the suggestion counts as following. No suggestion possible
  (a setting not set, the source half typed) → no line, nothing filled.
- **A settings detail page** (an item of a settings list — Appraisal forms, Rating scales, Talent matrix forms): routed
  under the list's path, so the sidebar highlight and access follow (`itemForPath` prefix) — no `settingsNav` item. Above
  the title the parent's name as a link (13 px `#64748b`), after a `.back-btn` `faChevronLeft` on a phone (hidden on desktop by
  `main.tsx`; `useGoBack(parentPath)`); no `SettingsBreadcrumb`. Title = the item's name + its status pill. On a phone
  the back button and the parent's name are **one 44 px button** ("‹ Talent matrix", 15 px 600 `#475569`; built in
  `TalentMatrixFormPage` and `AppraisalFormEditPage` — the latter in the accent today, align when touched). While the item loads, no title (never the parent's name standing in for it).
  An unsaved new item's status line reads **"Not saved yet"**; a copy reads **"Not saved yet — a copy of “X”"** — with no
  save state after it (no "· Unsaved changes"; agreed 2026-12-17). Its red
  button reads "Discard" — nothing to delete yet (`AppraisalFormEditPage` says "Discard copy" on a copy). Built in `RatingScalePage`,
  `ScoringFormPage` and `AppraisalFormEditPage`.
- **A short list edited in place, saved as one** (built 1.268.0: Settings → Training & qualification — courses, and
  qualification tiers; `pages/payIncentives/payIncentivesUi.tsx` `FormCard`, `IconButton`, `SaveRow`; reviewed
  2026-12-25). Use it when the items are a few short fields and only mean something together (a tier table, a course list
  with "At least N optional") — the item-by-item list below is for items with their own pop-up. One card per list, its own
  title (16 / 700) and its own **Save** at the foot. Each row is its boxes, then `faArrowUp` / `faArrowDown` / `faTrash`
  icon buttons (32 desktop, 44 phone, `title` + `aria-label` "Move up" / "Remove tier"; an arrow that can't move stays in
  place, `#cbd5e1`, `aria-disabled`, `cursor: default`). Desktop: one line, a tier table gets 12 / 600 `#64748b` column
  heads; phone: the boxes stack, the buttons on their own line, a hairline between rows. "+ Add course" accent text
  button under the rows. Nothing leaves until Save, so a remove needs no dialog. Save reads the reason beside it
  (`SaveRow`: grey while something's still to fill in, red when what's typed is wrong) — **anything the server would refuse
  is a reason before the press**, e.g. removing a tier someone holds (*open 2026-12-25:* `tiersProblem` doesn't check
  `holders` yet). A save that changes other people's pay says so above Save (`faCircleInfo` + "Saving changes the
  Qualification Allowance of 3 staff members.").
  *Designed 2026-12-31 (FB-163), not built:* when a row has four or more values (the External training course list:
  For · How often · Kind · Allowance), its fixed short sets are **compact native selects** (36, radius 8), not
  `Segmented` — ten rows each showing both options is noise, and one shape per value reads as a table. The card then
  goes up to 960; below 1024 a row stacks (name · For · How often + Kind side by side · the tick as a 44 label row ·
  ↑ ↓ 🗑). Fields some holders may not change stay in place, read-only, with one 12 px line under the card's title
  saying why — never hidden.
- **An ordered settings list saved item by item** (built: Settings → Operations → Task categories, Settings → Employee
  Relations → Notice categories (*that page goes — notice kinds are fixed, designed 2026-12-30, not built*); shared parts in `pages/settings/orderedList/` — `useListReorder`, `DragHandle`,
  `ReorderArrows`, `ListLoading`, `ReorderAnnouncer`, `openRowProps`, `listRow` / `listCard`; How-to guide categories
  adopt it with "who can see it" — designed 2026-12-30, not built, below; Mission categories when next touched): title → `SettingsNote` only if a caveat is
  needed → a row with the count ("5 categories", `#64748b`) left and the one filled button ("Add category") right → **one card,
  rows split by hairlines** (never a bordered box per row). Row (52 px): drag handle (`faGripVertical`, `#64748b`, desktop
  only) · the item's mark (task categories: 10 px colour dot; notice categories: 24 px tile) · name (14 px 500), an optional
  badge ("Default" / "Built in", 11 px 700 `#475569` on `#f1f5f9`) and an optional 12 px `#64748b` second line · right: the use
  count ("2 tasks" / "No tasks", tabular) · pencil (desktop) / chevron (phone). **The whole row opens the edit pop-up at every
  width** (hover tint `#f8fafc`; the handle and pencil stop the click). Keyboard: on desktop the pencil is the way in (the row
  is not a second tab stop, never a button around buttons); on a phone the row itself is the button (`openRowProps`: `role`
  button, `tabIndex` 0, "Edit Break", Enter / Space). **Delete lives in the edit pop-up's footer**,
  not a red trash on every row. Reorder: desktop drag, and the focused handle moves with ↑ / ↓ (announced "Break moved to 1 of
  5"); phone: a "Reorder" text button beside Add turns on reorder mode — each row shows 44 px ↑ / ↓ buttons instead of the
  chevron, rows don't open, Add hides, the button reads "Done". Each move saves at once; on failure the order goes back with the toast
  "Couldn't save the order." No "drag to reorder" caption — the handle's tooltip says it ("Drag to reorder"). Loading: one
  200 px card with the spinner (`ListLoading`), so the page barely moves when the list arrives.
  **An item that other things sit on** (task categories → tasks, event stages → events): deleting it moves them in the same
  step — `DeleteDialog` with `actionLabel` "Move and delete" and an `extra` "Move them to [▾]" on one line (a framed select
  **that hugs the chosen text**, §4 — the target's mark, its name, `faChevronDown`, the real select invisible on top; never
  a native select as wide as its longest option, which drops to its own line with the arrow far right — *today both
  `MoveTasksTo` and `MoveEventsTo` are native, fix pending*) + one 12 px `#64748b` line on what the move does. The last
  item can't go: the blocked state with `blockedHint` ("It’s the only …, and every … needs one. Add another … first."). A
  409 (the page was out of date) → toast the server's words, refetch, close.
  **Event stages** (agreed with the user 2026-12-04 — built: `settings/EventStagesPage.tsx`, `EventStageModal`;
  BR-EV-39..42, 56; server `/api/school-event-stages`): this pattern, as Task categories.
  - Count row "4 stages" + "+ Add stage". The mark is the stage's **bars** as on the events pages — `StageBars({ at, of })`
    exported from `schoolEvents/StageMeter.tsx` (10×4 segments, gap 2, filled to `at` in `stageColour(at)`, rest `#e2e8f0`,
    `aria-hidden`; more than six stages → "7/8" 12 px `#64748b`) in a fixed 70 px slot; reordering recolours them as you drag
    (colour follows position). Count "3 events" / "1 event" / "No events" (`eventCount`, live events only).
  - Under the card one 12 px `#64748b` line (user's choice — not a greyed "Completed" row): "After the last stage, an event
    shows Completed on its own once it has ended."
  - 24 below, a card (white, `1px #e2e8f0`, radius 12, padding 16) with a `FormSwitch` "The person in charge may move the
    stage" · "From the staff app, once the event is confirmed and they're in its audience." (`trailing` on a phone). Saves at
    once (`patchSetting(IN_CHARGE_MOVES_STAGE_SETTING, …)`; on unless `false`), disabled while saving, toast "Saved"; a failure
    puts it back with a 13 px red line "Couldn’t save the setting. Try again."; settings that didn't load → "Couldn’t load this
    setting. Retry", never the default shown as saved.
  - Pop-up "New stage" / "Edit stage", `FormModal` 480: Name (`FormRow`; 60 max, unique, and "“Completed” is shown on its own
    once an event has ended — pick another name.") and, editing, "Used by" ("3 events"). Primary "Add stage" / "Save" — on
    whenever valid; unchanged just closes. `destructive` "Delete stage". Toasts "Stage added", "Saved", "Stage deleted".
  - Delete: the only stage → blocked ("It’s the only stage, and every event is on one. Add another stage first."); none on it →
    "Delete “Venue preparation”?" · "No event is on it now." · "Delete"; events on it → "2 events are on it." + "Move them to
    [bars + name ▾]", **suggesting the stage just before it** (the next one for the first stage; user's choice) + "Each
    event’s history records the move. Staff aren’t told." · "Move and delete" (`DELETE …/:id?moveTo=`).
  - States: `ListLoading` "Loading stages"; "Couldn’t load the stages. Retry". Phone: rows bars · name · count · chevron,
    "Reorder" mode, the pop-up a sheet.
  **How-to guide categories — who can see each** (*built 2026-12-30, not released; reviewed 2026-12-30* — `SopCategoriesPage.tsx`, `SopCategoryModal.tsx`, `sopCategories.ts`; the user: "select which position can
  access the category; those who can't should not see it in suggest and view guide"). Settings → How-to guides →
  Categories (`settings/SopCategoriesPage.tsx`, embedded in `HowToGuideSettingsPage.tsx`) moves to this pattern, as Task
  categories: the inline form (swatches + hex box) and the red trash per row go. Rules: a category open to no position is
  hidden from staff (the default for new ones **and** the existing ones at release); guide managers and admins see
  everything; a guide shows if **any** of its categories is open to the person's position; assigned training still shows.
  - *Page:* the tab's "about" line ("What guides are filed under in the library.") goes (no taglines — Sections' too).
    Count row "3 categories" + the filled "Add category"; phone "Reorder". **No banner for the release state** — every
    hidden row says so, and the library tells guide managers where they work (below); a note beside rows that already
    say it would only repeat them.
  - *Row:* handle · 10 px dot · name 14 / 500 over a 12 px `#64748b` line saying who sees it, one line, "…" past the
    width — "All positions" · "Junior EI" · "Junior EI and Senior EI" · "Junior EI, Senior EI and 3 more" (positions in
    the Settings → Positions order) · hidden: `faEyeSlash` 11 + "Hidden from staff" (icon + words, same grey — a choice,
    not a fault, so no amber). Right: "4 guides" / "No guides" (13 px `#64748b`, tabular) · pencil (desktop) / chevron
    (phone). The line always shows here (who sees it is the setting people come to check).
  - *Pop-up* `FormModal` 480, "New category" / "Edit category", `FormRow`s (label left 120 px; above on a phone):
    **Name** (autofocus on new; problems as Task categories: "Add a name." grey, "There’s already a category called
    “Safety”." red) · **Colour** `ItemColorField` ("Change colour"; group = guide categories) · **Who can see it** — a
    `Segmented` "All positions · Some positions" (`fit` on desktop; full width, `height={44}` on a phone). *All positions*:
    nothing under it; saved as its own value, so positions added later are in. *Some positions*: under it (8 below) a
    `MultiSearchSelect` (`compact` on desktop, 44 / 16 px on a phone), placeholder "Choose positions", one row per
    position with its **department as the hint** (typing "Academic" then "Select all shown (4)" picks a department in
    two steps), closed it reads "Junior EI and 3 others". With none picked, one line under it: `faEyeSlash` 12 +
    "Hidden from staff until you choose a position." (12 px `#64748b`) — zero positions is allowed (it *is* hidden), so
    Save stays on. New categories open on Some positions, none picked. Switching to All positions and back keeps the
    picks. Editing adds **Used by** "4 guides" / "No guides". Primary "Add category" / "Save" (off only for a name
    problem; unchanged just closes); `destructive` "Delete category". Toasts "Category added", "Saved", "Category
    deleted". Positions failed to load: the select disabled + red 12 px "Couldn’t load the positions." + Retry; Save
    stays on (keeps what was saved). No positions at all: the select disabled + "No positions yet." (0-choices rule).
  - *Delete:* `Delete “Safety”?` · none filed → "No guide is filed under it." · some → "4 guides lose this category."
    + "Any left with no category show to every staff member." Not blocked.
  - *Staff side — no new UI:* the server leaves hidden categories and their guides out of the library (Favourites, All
    guides, Categories, search) and the suggestion form's "Add category" menu (none open → its existing "No categories
    yet." — the button stays, §6 0-choices). A guide opened by link that the person can't see → the existing "How-To
    Guide not found" + "Back to How-To Guides" (never "you can't see this" — it would say the guide exists). A stale
    `?label=` they can't see → the Categories list (`replace`), as an unknown view. Improving a guide keeps the categories
    the suggester can't see, unshown. Nothing-yet copy, since "the first" is no longer true when guides are only hidden:
    "No guides yet." + "Suggest a guide" (staff), the tagline paragraph goes; managers keep "Add the first How-To Guide".
  - *Guide managers' library* (they see everything): in the Categories view a hidden category's meta reads "2 guides ·
    `faEyeSlash` Hidden from staff" — only the exception, never the open ones' positions.
  - *Settled 2026-12-30 (user):* a guide with **no category** shows to every staff member; guide managers = "Approve
    How-To Guide changes" + admins (they edit this page); the picker reads a pay-free positions list (id, name, department).
- **A settings list whose items have more than a name** (e.g. Company → Branches: name, address, opening hours) *(new, BR-BRANCH build)*:
  rows are read-only summaries with a pencil; "Add branch" (card header) and the pencil open a `FormModal` ("New branch" ·
  "Add" / "Edit branch" · "Done"). The pop-up only changes the list on screen; the list still saves as one with the card's
  Cancel / Save. No inline multi-field row edits (they can't hold days and times, and leave a half edit open when Save is pressed).
- **A function that brings another with it** (Settings → Access roles, `settings/AuthRoleEditPage.tsx` `ModuleBlock`; the
  catalog's `functionIncludes`, e.g. Plan school events → Track upcoming school events; agreed 2026-12-04 — built; `functionLines` in `accessRoleForm.ts` for the summaries):
  shown = what's ticked + everything that brings in; **saved = only what's ticked** (the server adds the rest). The included
  row keeps full opacity (it is on), its checkbox ticked and disabled (`cursor: default`), an **"Included"** badge after the
  label (11 px 700 `#475569` on `#f1f5f9`, radius 999, `2px 8px`) and under the description a 12 px `#64748b` line "Comes
  with Plan school events." (`aria-describedby`) — the badge and line carry it, never the grey tick alone. Unticking the
  bringer puts the included one back to its own state. Helper `includedBy(chosen, includes)` in `accessRoleForm.ts`.
  **Wherever a role's functions are summed up** (`AuthRolesPage` "Extra functions", `AccessSummary`; user's choice) an
  included function is listed once, right after its bringer: "Track upcoming school events · with Plan school events" (the
  suffix `#64748b`) — a role never reads as granting less than it does.
- **One field only a higher role may change** (Settings → Positions → Access role, `settings/PositionEditPage.tsx`
  `canSetRole = isAdminRole(storedRole())` — a display hint, the server decides; built 2026-12-31): the control stays,
  showing the value, `disabled` with the read-only fill (`ROLE_LOCKED`: `#f1f5f9`, text `#475569`, border `#e2e8f0`,
  `cursor: default`, `opacity: 1`), never hidden. Under it, `aria-describedby`: `faLock` 11 + "Only an admin can change
  the access role." (12 `#64748b`). A consequence they can't fix themselves is amber `#92400e` with
  `faTriangleExclamation`, not red ("Staff in this position can sign in but open nothing until an admin sets an access
  role."); red is kept for the admin, who can fix it. Save leaves the field out of the request for them (no change), so a
  refusal can't come from a value they never touched; a 403 still toasts the server's words. Links to a page they can't
  open are not shown (`useCanOpenSettingsPath`).
- **A pop-up of an item's settings plus what grows with the school** (Planner Details → Subjects and → Teachers,
  `planner/PlanningDetailsModal.tsx` `TwoColumn`; user's choice 2026-12-24, built 2026-12-24, not released, reviewed):
  `FormModal` **880** on desktop — a **240 px left column** (the item's own settings or read-only facts, 24 apart, labels
  above, every control the column's full width, segmented controls not `fit`), 32 gap, then the right column for what grows
  (a per-class table; the subject and class lists, side by side). Both columns' first labels share one line. About 12
  rows fit at 1280×800; past that the body scrolls with the table head sticky. Class (two fields) and "nothing at this
  branch yet" stay 480. Phone: one column, left column first (short and fixed before what grows).
- **A settings pop-up made of one-control rows** (the Planner's task pop-up; Details → Classes when next touched):
  **label-left on desktop** — a 120 px label column (13 px, 500, `#475569`, left-aligned, centred on the first 36 px control
  line), 16 px to the control; rows 16 apart, 24 before a switch. Text inputs fill the control column; selects take their
  natural width (`width: auto`, min 120). A switch sits in the control column with its own title + caption, no left label. A
  sentence of fields ("[2] times a day, on [all its days ▾] / for [each teacher ▾] — that's 10 a week.") sits in the control
  column on deliberate lines, never left to wrap. An icon that belongs to a name goes inside the name's field (`.frame`: icon
  button · hairline · input), not beside it. Pop-up width 560. Phone: labels above (6 px), every field full width, 44 px / 16 px.
- **A pop-up too long for one view** (more than ~2 groups of fields, e.g. the Planner's task pop-up `planner/EditTaskModal.tsx`:
  Basics · When · Planning): split it into **2–4 panes with underline tabs** in `FormModal`'s `tabs` slot — under the title,
  outside the scrolling body, so they never scroll away. Tabs: sentence-case nouns, selected = accent text + `2px` accent underline,
  others `#475569`; desktop left-aligned, ≥ 32 px high; phone equal-width, 44 px, and the sheet opens full height. Left / Right /
  Home / End move between tabs. **Desktop stays centred (user's choice) and never changes height on a tab switch**: the panes
  are stacked in one grid cell (inactive ones `visibility: hidden`), so the body is as tall as the tallest pane — no magic
  height, no empty reserved strip. Not `SegmentedControl` — a pop-up's panes
  often hold segmented choices, and the two must not look alike. One form, one Save for every pane (Return saves from any pane);
  values persist across panes; it opens on the first pane, whose fields alone make a valid new item (smart defaults for the rest).
  A setting that does nothing in the current state is hidden, not shown dead — one caption says what happens instead.
  **A setting that depends on another lives right under it, on the same pane** — never on another tab, where it would sit
  dead or change unseen (e.g. "Include in Auto-plan" sits under "A set number" on Planning, not in Basics — decided
  2026-11-30). Name the pane for everything on it, so the setting's home is obvious from the tab.
- **Planner resource tray** (`planner/ResourceBar.tsx`): only
  "what's left to plan — drag it from here". Chips drag; they carry no pencil and there's no "+ New" chip. Setting things up
  lives in the menu bar's **Details** pop-ups (tasks: Details → Tasks… / New task…). An empty tab shows the empty state with its
  action ("No tasks yet." + "Add a task", which opens New task); a non-empty tab has no setup link (user's choice). A chip with
  nothing left to plan shows only a green `faCheck` (no "Done" word, user's choice) — its meaning is the accessible name and the
  first line of the chip's breakdown card ("All planned this week"), never a second native tooltip. A teacher over their working
  time is a problem, not finished: a red `faTriangleExclamation` in place of "N left", normal chip look, sorted with the
  unfinished ones, not draggable ("Over their working time this week").
  The Teachers tab ends with one add chip, **"+ Placeholder"** (a stand-in teacher, `AddButton`) — the exception to "no
  + New chip"; *open question for the user: keep it, or move it to Details.*
  **Who's listed** (FB-106, built 2026-12-17): planned staff only (not left, and planned) plus placeholders — one list for
  the tray, the filters and Details → Teachers (`plannerStaff.ts` `plannedTeachers`). Anyone else is simply not listed: no
  counter, no banner. "Where did Mei go?" is answered in the Teachers tab's tooltip, a 12 px `#64748b` line in Details →
  Teachers (the last line of the pop-up), and the empty tab — all leading to Staff to plan.
  **Error** (who's planned didn't load): the tab reads "Teachers" with no count, the placeholders and "+ Placeholder" stay,
  then "Couldn’t load who’s planned. Retry" — never everyone instead; Details → Teachers… is disabled with that reason.
  Text after the chips is `inline-flex`, `minHeight: 28`, so it sits on the chips' line.
  **Staff to plan** (user 2026-12-18: "staff to plan should be in the planner, not in the settings" and "they choose the
  staff to plan, not the position"; built 2026-12-18 — `planner/StaffToPlanModal.tsx`, `staffToPlan.ts`; *as built,
  pending the user: no leavers are listed at all — the server sends none — and the empty state's button also turns
  "Not planned" off*). A pop-up of the editor, one at a time like the Details ones:
  - *Ways in:* **Details → Staff to plan…** (`faUserCheck`, after Subjects…, before Teachers…, never disabled) — the one
    way in from a non-empty tray. **No button in the tray** (user, 2026-12-22: "remove the staff to plan button"; it was
    pinned at the tray's right end); on a phone the tray still wraps — the tabs on the first line, the chips on their own
    full-width line — so nothing widens the page. Also: the empty tab, "No staff to plan here." + "Choose who’s planned";
    the tab's tooltip "Staff who have left or aren’t planned aren’t listed". Never a new tab. (Details → Teachers' line
    "Only planned staff who haven’t left are listed. Choose who’s planned" went on 2026-12-24 — a hint line, and the menu
    item sits right beside Teachers….)
    `/settings/staff-to-plan` redirects to `/tools/operations-planner/edit?open=staff-to-plan`, which opens it once.
  - *Pop-up:* `FormModal` 560, plain title "Staff to plan". Top of the body, sticky: `SearchBar` "Search name, position
    or branch" (flex 1) + toggle pill "Not planned · 3" (the "Show cancelled" look, `aria-pressed`; 0 → disabled, `title`
    "Everyone is planned."). Under it the count line, "12 of 15 planned". Then the list: **every current staff member, at
    every branch** — one tick per person, applying wherever they work (user, 2026-12-18) *(now only the editor's branch — FB-127, below)*; placeholders aren't listed
    (always planned). The on / off pattern (§5 "An on / off per item"), flat A–Z: **no position filter or grouping** — the
    search covers "cook" or "Taman Jaya" (user: keep it minimal). Hint = position ("No position") + " · " + their branches
    ("Bukit Indah, Taman Jaya"; "No branch"; left out when the school has one branch) + " · Last day 31 Dec"
    (`lastDayText`). Position is display only — never pay or other HR fields. Leavers show only while a search matches,
    after the others, as unpickable rows (blank tick slot, "Left 30 Nov", §4 "A person who can't be picked"). The "Not
    planned" set is taken when the pill or the search changes — ticking a row never makes it vanish.
  - *Per branch* (FB-127; BR-PLAN-107 to 110; user, 2026-12-22: "we are planning for bukit indah, should only show bukit
    indah staff"; *built 2026-12-22, not released; reviewed* — `staffToPlan.ts` `staffAtBranch` / `noBranchLine`): the list, the count, the pill and the search hold **only current staff
    at the editor's branch**. With 2+ branches the pop-up names it: `FormModal` `subtitle` **"Bukit Indah"** (title stays
    "Staff to plan"; one branch: no subtitle). Search placeholder "Search name or position". Row hint: position, then —
    **only for someone at more than one branch** — their branches and what the tick does: "Assistant EI · Bukit Indah,
    Skudai · applies at both" (3+: "· applies at all 3"); someone only here shows just "Assistant EI" (the branch is
    the subtitle). **Staff with no branch** are counted, never listed: one 12 px `#64748b` line at the end of the list
    area, 12 below the last row — also under "No staff match …" and the empty state, not while loading or failed —
    "Mei and Ali have no branch, so they aren’t listed. HR sets it on their staff record." (one: "Mei has no branch, …";
    4+: "5 staff have no branch, …") + " Open staff records" (HR module, as "No staff yet." has; inside the sentence, so
    no tap-height padding). Someone HR moved to
    another branch just isn't listed (their blocks here turn red, as today). None at this branch: "No staff at Bukit
    Indah yet." + "Open staff records" (HR). The Save notice is unchanged. **One branch too:** staff with no branch are
    listed apart (the same line), never with a tick — they can't be planned anywhere (BR-PLAN-109; built 2026-12-22, the
    server sends `branchIds` and the list filters by id).
    The sticky top covers the body's top padding (`top` = minus the padding, with matching negative margin / padding),
    so no row shows above the search. Phone: the search takes the whole line; under it the pill (left) and the count
    (right) share one line. **The pop-up keeps the height it opened at** while filtering (the list's area holds its
    first height as a minimum), so the pill and search never jump under the pointer. In the search, **Return never
    saves** and Escape clears the text first (a second Escape closes). Empty after filtering: "No staff match “zzz”." +
    "Clear search" (search only) / "Clear filters" (search + pill); pill only, nothing left: "Everyone is planned." +
    "Show everyone".
  - *What Save will do* (`notice`, quiet line): blocks in the open timetable on people being unticked first (the
    only blocks the editor holds, so it says so) — "6 blocks on Kamal in this timetable will need another teacher." / "9
    blocks on Kamal and Siti in this timetable will need other teachers."; else "Kamal won’t be planned." /
    "Mei will be planned." / "Kamal won’t be planned; Mei will." (more than three names → "4 staff"); everyone unticked →
    "Nobody will be planned — only placeholders." Never blocks Save.
  - *Save:* always on once the list has loaded; unchanged → closes. "Saving…" + list and search disabled; on success wait
    for `['planner-staff']` to refetch (so a block never flashes "isn’t available any more"), then toast "Saved" and
    close. The board then follows by itself: chips come and go, blocks on the newly unplanned turn red and the "N break a
    rule" chip appears, Teacher-view filters drop anyone no longer listed. Not part of Undo (it's a setting, not the week).
    Failed → stays open, the server's words as `problemText` ("Couldn’t save who’s planned. Try again." if none).
  - *States:* `ListLoading` "Loading staff" (search and pill drawn, disabled; Save off, `hint` "Wait for the list to
    load"); "Couldn’t load the staff. Retry" (Save off); no current staff → "No staff yet." + "Open staff records" (HR
    only); searched to nothing → "No staff match “ais”." + "Clear search". Phone: full-height sheet,
    search 44 (`size="phone"`) and the pill on one row (wrapping), rows 56, Cancel / Save in the sheet's top bar.
  **"Last day"** (a planned person leaving soon, BR-PLAN-71): the chip's last segment after a 1 × 12 hairline,
  "Last day 31 Dec" 11 px 600 `#475569` ("Last day today"; the year only outside this one — `lastDayText`) — neutral,
  never amber: nothing is wrong yet. The same fact in full is the first line of the chip's breakdown and at the top of
  their Details, "Last day: Wed 31 Dec" (`lastDayLine`).
- **Staff-app page:** `TEACHER_CONTENT_TOP` padding under the top bar, 16 px gutters, cards stacked in one column,
  the main "add" is the floating `TeacherFab`; content clears the bottom nav (`ProtectedLayout` adds `TEACHER_NAV_SPACE`).
  **Below 768 the page itself scrolls** (built on dev 2027-01-01, not released — so iOS Safari's toolbar can shrink; user:
  "usually in safari when i scroll down, it will become small"), every page but the full-screen ones (`FULL_SCREEN`,
  `utils/themeColour.ts`); **768 and up, the page scrolls inside `ProtectedLayout`'s scroll box**. Either way, to bring
  something into view use `element.scrollIntoView(…)` (with `scroll-margin-top: TEACHER_CONTENT_TOP` + 8 px so the top bar
  doesn't cover it), and find the scroller with `scrollParent()` (`utils/scrollParent.ts` — the box, or `<html>` on a
  phone), never a hard-coded `window.scrollTo`. At phone width:
  - **The bounce shows the view's own colour:** `html` and `body` get `TEACHER_WASH` `#ede9fe` in the staff view (the
    colour at the top of every staff page, where pull-to-refresh opens; the bottom bounce shows it one shade deeper than
    `TEACHER_PALE` behind the tab bar — accepted) and `PAGE_BG` `#f8fafc` everywhere else (admin and the Manager view),
    set by `ProtectedLayout` (`usePhonePageChrome`, `App.tsx`) from `isTeacherSurface`, from `teacherPageBg.ts` (no new hex),
    and cleared at 768 and up. Never white, never
    `overscroll-behavior: none` (it kills the bounce and pull-to-refresh).
  - **Chrome:** the staff top bar is sticky (transparent at rest; past 4 px its solid `TEACHER_PALE` backdrop fades
    in — §8 "Materials", solid since 2027-01-02); the
    admin `Navbar` and `ManagerTopBar` sit in a `position: sticky; top: 0` wrapper (`STICKY_BAR_Z` 100, `App.tsx` — above
    pages' own fixed bars at 50; the drawer, the bell's phone list and the bar's pop-ups are held to it) so they stay on screen. The tab
    capsule stays `position: fixed` at `BAR_BOTTOM` — never moved by script (`visualViewport`), never a transition on
    `bottom`: Safari moves fixed chrome with its own toolbar.
  - **Heights:** `100vh` for page `minHeight`, never `dvh` (it changes while the toolbar animates and the page jumps).
  - **Nothing hides under the chrome:** `usePhonePageChrome` (`hooks/usePhonePageChrome.ts`, from `ProtectedLayout`) sets
    `html { scroll-padding-top }` to the bar stuck to the top — `TEACHER_TOPBAR_SPACE` (staff), `calc(NAVBAR_HEIGHT 50 px +
    env(safe-area-inset-top))` (`components/common/navbarHeight.ts`, admin — its sticky wrapper fills the status-bar
    strip with `ADMIN_BAR_BLUE`), `calc(MANAGER_TOPBAR_HEIGHT px + env(safe-area-inset-top))` (Manager view) — plus `scroll-padding-bottom: TEACHER_NAV_SPACE` in the staff view, so a focused field or `scrollIntoView` target
    never lands under a bar (WCAG 2.4.11). The same height is `--sticky-top` on `html`: **anything else sticky near the top
    of a page uses `top: calc(var(--sticky-top, 0px) + 8px)`** (e.g. `BulkCancelBar`; `RunScoreSummary` at
    `var(--sticky-top, 0px)`), never a bare `top: 8` — at phone width that slides under the bar. Sticky heads inside their
    own scroll box (a table, a pop-up's list) keep `top: 0`.
  - **Safe areas** (user, 2027-01-02: on iPhone the top bar sat below the status bar and the tab bar above Safari's
    toolbar, with the page showing through): the viewport is **`viewport-fit=cover`** (`index.html`), so the page runs
    under the status bar and the home indicator, and **anything fixed or sticky at a screen edge pads
    `env(safe-area-inset-*)` on that side** — a top bar `paddingTop: env(safe-area-inset-top)` in its own colour; a
    bottom bar `calc(Npx + env(safe-area-inset-bottom))`; a side edge `max(Npx, env(safe-area-inset-left / right))`.
    - *Below the top bar* — side panels and floating bars fixed near the top use **`BELOW_TOP_BAR`**
      (`navbarHeight.ts`: `var(--sticky-top, 50px)` — the phone's bar incl. the status bar, else the computer's
      Navbar), never `NAVBAR_HEIGHT` alone (e.g. `SopProposePage`, `HrSopRevisionReviewPage` drawers).
    - *Pages outside the signed-in shell* (login, setup, privacy, terms, apply, join, the enquiry pages): the root
      spreads **`safeTopPage(topPx)`** (`components/common/safeArea.ts`: border-box + `paddingTop: calc(topPx +
      env(safe-area-inset-top))`, `topPx` = the page's own top padding), so the page's own background fills the
      status-bar strip; a one-screen box inside it uses `minHeight: SCREEN_BELOW_STATUS_BAR`, not `100vh`. The public
      home page's sticky bar pads itself instead.
    - *Tall pop-ups and full-screen viewers* on a phone use `PHONE_POPUP_PADDING` / `PHONE_POPUP_MAX_HEIGHT`
      (`phonePopup.ts`, all four insets); the bell's panel, `PrivateFileViewer` and `Toast` pad their own.
    - Landscape: a phone on its side is ≥ 768, so it gets the computer layout, which keeps clear of the notch's sides —
      the `Navbar`'s side padding `navSidePadding()` (`max(Npx, env(safe-area-inset-left / right))`), `ProtectedLayout`'s
      scroll box `paddingLeft / paddingRight: env(safe-area-inset-left / right)` (`App.tsx`), `Toast` left / right
      `max(16px, env(…))`.
  - **Pop-ups lock the window without moving it:** `useScrollLock(open)` (`hooks/useScrollLock.ts`) puts `overflow: hidden`
    on `html` while any pop-up is open (counted, so one over another is fine); the page behind keeps its spot and is exactly
    there on close (no `position: fixed` body trick — it jumps and re-opens the toolbar). Built into `FormModal`,
    `ConfirmDialog`, `DeleteDialog`, `PrivateFileViewer`, `RowMenu` (phone), the phone bell panel, the Navbar's phone
    drawer, `MissionDetailPopup` and the career badge sheets; **a hand-rolled overlay calls it too** (`useScrollLock(open)`
    on the component that renders the backdrop).
  - **Browser bar colour (`theme-color`) = whatever is at the very top of the screen** (user, 2027-01-01: "match each
    page"; replaces the fixed `#7c3aed`). It follows the top bar when the bar is opaque, the page when the bar is clear:
    staff chrome on a phone (clear bar) `TEACHER_WASH` `#ede9fe`; anywhere the admin `Navbar` shows (admin at every
    width, the staff view from 768) its `#5a79c8`; the Manager view (`ManagerTopBar`) `#ffffff`, one value on every
    manager page; the Planner (`FULL_SCREEN`, white header) `#ffffff`; login `#ffffff` on a phone, `#f8fafc` wider;
    anything else outside the layout, the static default `#ffffff` (also `index.html` and the manifest's `theme_color` —
    the installed app starts on login). A pop-up's backdrop leaves it alone (no dimmed value). One value per colour, no
    dark variant (light only — say so with `<meta name="color-scheme" content="light">`).
    Built (dev, 2027-01-01): **one pure function** `themeColourFor` and **one effect** `useThemeColour`
    (`utils/themeColour.ts`, mounted once as `<ThemeColour />` at the router's top in `App.tsx`) that updates the one
    `<meta>`'s `content` in place, only when the hex changes, in a layout effect — never per page, never remove / re-add
    the tag, never reset on unmount (each of those flashes on route changes). The Navbar's blue is `ADMIN_BAR_BLUE` there
    (one copy). iOS 26 Safari ignores `theme-color` and can't let the page draw behind the clock: it paints the
    status-bar strip one flat colour, taken from a **solid fixed element at the top edge**, else from the page. So the
    staff top bar carries **`SafariEdgeTint`** (`components/common/SafariEdgeTint.tsx`; user's decision 2027-01-02):
    **top only**, a 12 px fixed strip, **frontmost**, `aria-hidden`, **invisible** (its background clipped to text it
    doesn't have — `background-clip: text` — so Safari reads the colour but nothing paints), in the colour at the top:
    `TEACHER_WASH` at rest, `TEACHER_PALE` while the bar is collapsed (the solid bar's), `#f8fafc` collapsed under Reduce
    Transparency / Increase Contrast. **Hidden while a pop-up is open**, so the status bar follows the backdrop.
    **No bottom strip** (user, 2027-01-02): Safari shows the page behind its floating address bar, as on the Manager
    view; the tab bar stays glass. Never a strip in a colour that isn't already at that edge.
  Page title: `STAFF_H1` (30 / 800 plum on a phone, 24 wider).
  **Background on a phone: the violet wash** (user, 2026-12-01: "all the page should have this kind of color design … for
  mobile view", pointing at Guides) — built: every page under the staff top bar at phone width (tabs, spokes,
  forms, detail pages, Guides and appraisals opened with `?app=teacher`) gets it **from the layout, with no per-page code**:
  `ProtectedLayout` (`App.tsx`) puts `.teacher-wash` on the page wrapper while the staff chrome shows, and paints
  `teacherWash('title')` on the page's root element (so it scrolls with the page). A page with a taller hero marks its root
  `data-own-wash` and sets `teacherPageBg(isMobile, 'hero')` itself (Home, My Pay; the Mission board did until its 2026-12-31 redesign — now the layout's wash, under `RewardsFrame`). A new staff page must
  render **one root element** (not a fragment whose first child is a `<style>`), or the wash lands on the wrong element.
  One copy, `components/common/teacherPageBg.ts` (`PAGE_BG`, `TEACHER_WASH`, `TEACHER_PALE`, `teacherWash`,
  `TEACHER_WASH_FULL`, `teacherPageBg`): `#ede9fe` held to 120 px (+ safe top), easing to the pale violet `#f5f3ff` by
  310 px and **pale violet all the way down**, under the tab bar too — never grey on a phone (user, 2026-12-27 and
  2026-12-30); never two stops at one point (that reads as a hard line). `depth: 'hero'` (Home, My Pay, the Mission
  board — a big card under the title): held to 220, pale by 410. `TEACHER_WASH_FULL` (a page that marks `data-own-wash`
  and fills the screen — the Leaderboard, Timetable): held to 120, pale by 420. One colour, violet, on every page — My Pay and the Mission board lose their blue (gold stays
  inside Pay's cards). Desktop width: flat `#f8fafc`, unchanged. The wash is fixed to the top of the page, never sized from the
  title, so a page whose heading is its content (a notice) gets the same depth. Never inside a sheet, card or pop-up.
  **At computer width the staff view has the same wash** (ADR 0094, built on dev 2026-12-31, not released; it replaces
  "desktop stays grey"): a staff page is a view of its own, so "never grey" holds at every width. The manager view stays
  flat `#f8fafc`.
- **The staff look (v4)** (decided 2026-12-31 — Home's pass b, then the Timetable, Notices, Ranking and Guides tabs and
  the Rewards pages; designed with the `frontend-design` skill, feel from apple-design). Every staff page follows it;
  older staff pages move to it when touched (the Pay & growth pages next). Tokens: §2 "The staff app's colours", §3
  type and radius.
  - **Cards:** white on the wash, **no border, no shadow** (`STAFF_CARD`); radius 24 for a card of rows, 28 for the page's
    hero, 20 for a single item or banner. Rows inside a card are split by a 1 px `STAFF.hairline`, **inset to where the
    text starts** (drawn on the text column or as a positioned line, never `borderTop` across the row); admin looks keep
    their bordered cards. Shadows only on what floats (the tab bar, the top-bar circles, the "+", menus, pop-ups, the
    "New notices" pill).
  - **Icon tiles are circles** with a pale fill in the item's colour and the glyph in its deeper tone (`categoryTone`, or
    `lilac` + `violet` when the item has no colour): 40 in a list row, 44–48 in a card's header or a guide card, 52 on
    Home's tiles, 56 in a state card, 28 for a small leading mark (a bullseye, a step number in lilac with `violetText`
    13 / 800).
  - **Headings:** a page's sections are `STAFF_H2`, a list's groups `STAFF_H3`, both real `<h2>`s, sentence case — no
    ALL-CAPS eyebrows. 12 between a heading and its card, 24 between sections.
  - **Buttons** (all radius 999, ≥ 44 high on a phone, `kc-press`; a full-width one `kc-press-row`):
    - *Primary*: violet fill, white 15 / 800; a page's main action is full width and 48 high (`components/common/staffButtons.ts`
      `primaryButton`); on desktop it hugs its words, 40 high, `padding: 0 16px`.
    - *Secondary*: lilac fill, `violetText` 15 / 800.
    - *Outline* (the create action in "nothing yet"): 1.5 px violet edge on white, `violetText` 15 / 800.
    - *Text link*: `violetText` 14 / 800 in a 44 box.
    - *Off* (a viewer who isn't the owner, a rule that blocks it — `staffButtons.ts` `offStyle`): `#E6E2EE` fill, `dusk`
      text (5.96:1), `#CFC8DD` edge where it has one, `cursor: default`; greyed, never faded, still the same size and
      place, the reason in words under it. Shows on the lilac wash as well as on white (user, 2026-12-30: a paler grey
      "all but disappeared").
  - **Fields and pickers:** a search field is a white capsule, 48 high, no border, `faMagnifyingGlass` 16 dusk at 16 from
    the left, text 16 plum (no iOS zoom). The magnifier is what makes it findable without an edge (never drop it).
    The input takes `in-frame`, or the staff field rule puts its `#8B84A0` edge back (it did, until 2026-12-31). Focus:
    2 px `#7C3AED` outline, offset 2, as the pill selects. Placeholder dusk (7.6:1). Inside a white card or pop-up, the
    capsule is `lilacSoft`, 44 high, still no edge (user's question, designer 2026-12-31). *Agreed, not built:* one
    `StaffSearchField` (× clear while there is text, Escape clears) for Guides, How to earn, Nominate's activity search, the
    Read list and Find a colleague. Today only Guides has the look. A pill select (Timetable's whose pill, a guide's section
    picker) is a white capsule, 44–48 high, its value 15 / 700–800, `faChevronDown` 11 dusk, `kc-select-pill` for its focus;
    chosen, a filter takes the lilac fill and `violetText`. An icon-only filter button is a 48 white circle (lilac when a
    filter is on).
  - **Signing out** (My profile, built on dev 2026-12-31): the last thing on the page, one row in a `STAFF_CARD` of its
    own (16 below the settings card), `faRightFromBracket` + the words in `STAFF.errorText` (6.5:1), no fill, no
    confirm, as iOS Settings. The words should be "Sign out" (as the sign-in page's "Sign out"); "Logout" is a noun
    (to fix there and in the admin account menu, `Navbar.tsx:998`).
  - **Chips and status pills:** radius 999, 12 / 700–800, 20–24 high, `padding: 0 8–10px`, colours from `categoryTone`
    or a status pair (amber `amberText` on `amberBg`, green `#166534` on `#DCFCE7`); with a word or an icon, never colour
    alone.
  - **A progress track** (Home's goal track; any "how far to the next …" bar): 12 high, radius 999, the empty part
    `STAFF.track`, the fill violet (gold `GOLD.ring` on a High Performer's card); any progress shows at least a round
    12 px nub, **none shows an empty track** (`IdentityHero` `GoalTrack`); the words beside or under it say the number —
    the bar is `aria-hidden`. A ring is the same: `track` stroke, violet arc. **Inside a list row** (a quest, a
    benefit's requirement, the onboarding row) it is **8** high, with the count or a status pill after it — never text
    inside the bar. Done is green `#16A34A`, in review amber `#D97706`, and the pill says it in words (*Pay & growth v5,
    decided 2026-12-31, being built*).
  - **A view-only note** (`rewardsUi` `ViewOnlyBand`, someone who isn't the owner): a white card, radius 20, padding
    `12px 16px`, no border; `faEye` 13 dusk, then 13 / 600 ink.
  - **States:** `StaffStateCard` for empty and failed (§4), `LoadingSpinner delay={250}` or the page's skeleton (bars
    `STAFF.hairline`, radius 999, no shimmer), a failed refresh as one line under the rows (§6).
  - **Copy:** new words never join two facts with "·" and never end with "→" (the user's own mock-up copy — Action
    required's "Announcement · Posted 1 Dec" and "Review notice →" — stays as it is; meta lines that already use "·"
    aren't rewritten).
  - **Desktop:** the same tokens and cards in the page's existing column on the grey page; titles 24 / 800.
  - Builds, specs and mock-ups: the v4 SPECs (Timetable, Notices, Ranking, Guides) and `SHARED-TOKENS.md` — the
    designer's working files, not kept in the repo; this section is what stays.
- **A staff list of what you've filed** (built 2026-12-31 — Home → Around school: Requests `purchases/TeacherPurchasesPage.tsx`,
  Facilities `facilities/TeacherFacilitiesPage.tsx`, Incident log `TeacherIncidentsPage.tsx`, My guide ideas
  `operations/MySuggestionsPage.tsx` with `?app=teacher` — its admin look is unchanged). One job: see what's still open,
  file a new one in one tap.
  - *Frame*: `RewardsFrame` (title, 640, `StaffCreateAction` in `action`; `OthersAppBand` in someone else's app). No
    heading over the list — the title says it (the old "MY REPORTS" eyebrow is gone).
  - *Filter*: `SegmentedControl tone="staff"` with counts — "Ongoing / Resolved" (Facilities: Ongoing = Open + In
    progress; one control, as Incident log — the old multi-select status chips are gone), "Waiting / Approved / Done",
    "In progress / Done".
  - *List*: `StaffRowList` rows (§4), a staff status per row (`StaffStatusLine` for a sequence, a tone pill otherwise).
    Requests: a ⋯ `RowMenu` on every row (Show record · Edit · Cost & receipt · separator · Withdraw → `ConfirmDialog`),
    the row's own to-do as one lilac pill in it ("Mark as bought", "Add cost & receipt"), Approved split into two
    `STAFF_H3` groups with their counts. Incident rows open nothing (the office's follow-up stays with the office).
  - *States*: `LoadingSpinner delay={250}`; failed → `StaffStateCard tone="error"` "Couldn’t load your reports." (your
    requests / your guide ideas) + Retry (`useFailedLoad`); nothing yet → `StaffStateCard` with the page's glyph, a line, and the create action as the outline pill; filtered to
    nothing → the title alone ("Nothing ongoing.", "Nothing resolved yet.").
  - *One item's page* (*designed 2026-12-31, not built* — first: one guide idea, `operations/MySuggestionPage.tsx`
    `?app=teacher`; the user: "this also need redesign"): `RewardsFrame` with the item's name as the H1; under it, 12
    below, one row: the status pill + its facts in 13 / 600 dusk ("Sent 13 Nov 2026", "Sent back by Rina · 14 Nov 2026",
    "By Rina · 5 Nov 2026"). No eyebrow above the title, no paragraph explaining the status. Then sections as `STAFF_H3`
    on the wash, each over one `STAFF_CARD`, 24 apart, in the order of what needs the person first (feedback → its one
    primary action → the content). Text the person wrote keeps its own case (never caps). The way out to a linked record
    is a `StaffRowList` row with a chevron, never a bare link. States: `LoadingSpinner delay={250}`; failed →
    `StaffStateCard tone="error"` + Retry; gone → `StaffStateCard` + an outline pill back to the list.
- **A staff report form** (*built 2026-12-31* — Report an incident, Report a facility issue, Request an item /
  Edit request; the field components are shared with the admin pop-ups, which keep their look through their themes):
  - *Frame*: `RewardsFrame` with the title only — **no line under it** ("Your name is added automatically." and Request
    item's "It goes on the shopping list…" are gone: nothing is lost without them). One column, 640; **from 1200 px two
    columns, 960 wide** (48 apart, the button under both), so the form fits a 13-inch laptop (§3).
  - *Fields*: 24 apart, label 15 / 700 plum 8 above; "Optional" 13 / 400 dusk or "Required" 13 / 700 `amberText` after
    a label (never a red asterisk); inputs 48 high on a phone (40 wider), 16 px text on a phone, radius 14, the staff
    field rule (§4 "Staff fields"); short placeholders. A choice of a few fixed options is a grid of tiles like
    Nominate's value tiles (white, radius 14, 2 px violet edge + `PickedBadge` — `components/common/PickedBadge.tsx` — when chosen). An option's own second line
    stays when it changes the pick ("After approval — keep the receipt", Urgent's "Unsafe for the children, or stops a
    class running").
  - *Send*: **off until the form is valid**, with Nominate's reason line above it (`faCircleInfo` + the first missing
    thing, 13 dusk, the button's `aria-describedby`) — never a red line after pressing. Words: "Send report",
    "Send request", "Save changes"; toasts "Report sent", "Request sent", "Changes saved". A failed send is a red line
    above the button with everything kept, not a toast. `useWarnOnUnload` while anything is filled in (the browser's
    own prompt on reload / close, as Nominate; no in-app Back guard yet). Reason lines are short sentences ending in a
    full stop, in the label's words ("Add at least one student.", not "child" under "Students involved").
  - *Code*: `components/common/staffForm.tsx` — `useStaffFormLook` / `staffFormLook(phone)`, `OptionalMark`,
    `RequiredMark`, `FormColumns` (`split`), `StaffChoiceTile`, `StaffSendArea` (`why`, `failed`, `sending`),
    `STAFF_FIELD_GAP` 24, `SEND_FAILED`; `hooks/useIsWide.ts` (1200 px) sets `split`. The shared field components
    (`IncidentFormFields`, `FacilityIssueFields`, `PurchaseRequestFields`) take the staff look from `theme.staff`.
  - *Date and time*: stacked one above the other, 24 apart, at every width — three time dropdowns need the whole
    column ("AM/PM" must not clip at 1280).
- **Half-written staff forms (kept in memory)** (*built 2026-12-31, not released* — ADR 0091, `staff-form-drafts.md`
  BR-DRAFT-1 to 11; the user: "keep it until refresh", "Every staff app form", "Cancel clears it", "Start from the new
  version + one line"). Every staff app form keeps what was typed when left by any in-app way, until a reload or sign-out.
  - *Code*: `utils/formDrafts.ts` (one store, memory only; `myDraftKey(teacherId, form, id)`; `readDraft(key, base)` gives
    the value back, or `{ changed }` when the record moved on) + `hooks/useKeptDraft.ts` `useKeptDraft(key, value, unsaved, base?)`,
    `unsaved` = the boolean the page gives `useWarnOnUnload`; `settled()` on a send, a save, a delete and a discarding Cancel.
  - *Restored*: **no cue** — no "Kept from before" line, tint, toast or motion; the form is simply as they left it (step,
    files, scroll). Its check lines show afresh.
  - *Not restored because the record changed* (an edit form only): one band, first thing under the title —
    **"This was changed since you left it, so your changes weren’t kept."** (`DRAFT_CHANGED` in `useKeptDraft.ts`, one
    copy), in the staff note band `components/common/StaffNoteBand.tsx` (`StaffNoteBand({ icon = faCircleInfo, children })`:
    `lilacSoft`, icon 12 `dusk`, `ink` 14 / 1.45, radius `STAFF_RADIUS.block`, padding 12 × 16, `role="status"`, its words
    set one frame after mount so they're announced once). Not dismissable, stays while they type, gone when the form is
    left; never stacked with the notice form's 409 / deleted band (those replace it). Placed: Request an item (first in
    `RewardsFrame`), the staff notice form (above Title), Suggest a guide (under the H1 / progress, above the sent-back
    note), the personal task pop-up (above Title). Request an item opened locked: its lock band (`StaffNoteBand` with
    `faLock`) reads "This request has been approved, so it can’t be changed and your changes weren’t kept. Ask your
    supervisor if something needs to change." **An inline editor inside a card** (My Profile's display name — *agreed
    2026-12-31, not built*): the band never goes in the card's narrow column (about 220 px at 360). It sits above the
    card (the `ViewOnlyBand` slot, 16 above the card), full column width, worded for what changed — "Your display name was
    changed since you left it, so your changes weren’t kept." — and goes when the pencil is pressed again or the page is
    left.
  - *Cancel* (only forms that have one — personal task, Use a reward, Suggest a guide, the notice form on desktop, the
    display name): nothing typed → closes at once; something typed → `ConfirmDialog` (destructive, `sm`, violet)
    **"Discard what you typed?"** · "This can’t be undone." — or, editing a saved record, **"Discard your changes?"** ·
    "“Mark workbooks” stays as it was." (the saved name) — **Discard** (red) / **Keep editing** (never "Cancel", the
    cancel-twin exception, §4). One copy: `hooks/useDiscardConfirm.tsx` `useDiscardConfirm()` → `{ askDiscard({ unsaved,
    savedName, onDiscard }), dialog }`; render `dialog` beside the form, not inside a `FormModal`'s body. Back, the tab
    bar, Escape and tapping outside a pop-up keep the draft and never ask. Forms with no Cancel gain none (no "Start
    over").
- **Staff Home order** (built 2026-12-15; `NextUpCard` removed at the user's request 2026-12-31 — what's next lives on
  the Timetable). `TeacherHomePage.tsx`, the same at every width:
  "Home" title + `IdentityHero` → `SchoolNewsCard` → `MyAppraisalTasksCard` → "Around school" tiles → "Pay &
  growth" tiles (its two cards, 2026-12-30) → Current focus → `ComingUpCard` (*leaves Home — the next 2 events sit at the
  top of the Notices board instead, user 2026-12-30; designed, not built*) → the pool previews (behind `SHOW_TEACHER_POOLS`)
  (as the code stands, checked 2026-12-30 — the user's mock-up of 2026-12-24 put what's next above the shortcuts). Every card still hides when it has nothing. **24 between sections**: the hero's `marginBottom` 24, every Home card's bottom
  margin 24 (not 26), each `QuickActions` section `margin: 0 0 24px` and no top margin.
  **Current focus** (`teacherHome/CurrentFocus.tsx`, as built): one card, a full-width button — a 48 target tile
  (`faBullseye`, violet on `STAFF.lilac`), the next step's title, an amber **"Required"** pill when it's required; no
  role name (user, 2026-12-24). **It opens the step's details in `MissionDetailPopup` over Home** (user, 2026-12-31:
  "click on this on home page should show a pop up of the mission"; *built 2026-12-31*), with no Pin (pinning is the
  Mission Board's); focus returns to the card on close. **No chevron** (review 2026-12-31, *to fix*: a › means "goes to
  another page" in the staff app — Notices rows — while rows that open a pop-up, like Moments, have none). Hidden when there's no next step. Its look: "Staff Home tidy-ups" below.
  **Staff Home tidy-ups** — *its colours, radii, card borders and tile shapes below are superseded by "The staff look
  (v4)" above (Home's pass b, built 2026-12-31: plum / ink text, borderless cards, circle tiles, the hero 28); its
  order, spacing, press, motion and states still stand; the glass values under "Chrome" are superseded by §8
  "Materials".* (user, 2026-12-30: "redesign the home page using the new ui skill" — *built
  2026-12-30 and reviewed (page and top bar; the tab bar has its own spec below), not released*; **kept** when the user
  dropped apple-design for looks the same day — this is now simply the house look of Home, §3 / §8). **What's on the page doesn't change** — the order above, the identity
  card (*its look is now §5 "Home identity card", 2026-12-31 — the sketch's card below is superseded*), the news banner (newest post of the last 3 days, ×, no start date), Appraisals (own Home
  only), Around school, Pay & growth as built ([My career · My pay · My benefits · My rewards] then [My appraisal · My
  training], one card, no lines between tiles or rows), Current focus; no Next class, Upcoming events or onboarding card.
  Only the look and behaviour change. Phone 390 first; the same at desktop width in the 760 column.
  ```
  Phone 390                                       (glass bar appears once scrolled — see Chrome)
                                     (bell)(⋯)
  Home                                            30/800 −0.02em, lh 1.1
  ┌──────────────────────────────────────────┐    identity card, radius 20, no shadow
  │ ((photo))  Aisyah                    ~icon │  name 26/800 −0.02em lh 1.1
  │  [badge]   Supervisor ★★                   │  15/700 lh 1.3, 4 below
  │            11% to Shadow Principal         │  13/700 #6d28d9 lh 1.35, 4 below
  │──────────────────────────────────────────── │
  │ ♥ Recognised 12 times for Kindness       › │  (only with a top value; fades in)
  └──────────────────────────────────────────┘
        24
  ┌ [tile♥] New student joined K2 …        × ┐    news banner (fades in; × fades it out)
        24
  Around school                                   h2 20/800 −0.01em lh 1.25 · 12 to the card
  ┌──────────────────────────────────────────┐    radius 16, 1px #eceef2, no shadow
  │  [■]        [■]        [■]        [■]    │    44 icon squares, radius 12
  │ Incident   Facilities  Request   Nominate │    13/700 lh 1.25
  │  [■]        [■]                           │
  │ Our culture Guide ideas                   │
  └──────────────────────────────────────────┘
        24
  Pay & growth   (same card)          24   Current focus   ┌ [◎] Lead a Lesson  (Required)   ┐
  ```
  - **Type** (the §3 house scale): page title "Home" 30 / 800 `#334155`, −0.02em, line-height 1.1. Section headings
    (`SectionHeader.tsx` `HOME_HEADING`) 20 / 800 `#1e293b`, **−0.01em** (was −0.02), line-height **1.25** (was 1.2).
    Identity name 26 / 800 `#1e293b`, −0.02em, 1.1 (as built); role 15 / 700 `#475569`, line-height 1.3, **4** below the
    name (was 3); progress 13 / 700 `#6d28d9`, 1.35, 4 below. Tile labels 13 / 700 `#1e293b`, line-height **1.25** (was
    1.2), tracking 0. Current focus title 15 / 800 `#1e293b`, 1.3, tracking **0** (was −0.01em — body size). News: title
    14 / 800 `#0f172a` 1.3, text 13 `#334155` **1.4** (was 1.35). The staff system font (§1). The title "Home" shows at desktop width too, 24 / 800 (§1).
  - **Spacing:** 24 between sections everywhere — the identity card's `marginBottom` **24** (built 20), the news
    banner's **24** (built 16). A heading sits **12** above its card (closer to its card than to the card above —
    grouping): `HOME_HEADING` `margin: 0 2px 12px`; `SectionHeader` keeps its 44 row **only when it has a right-hand link**
    (none on Home today), otherwise it's the bare `<h2>` — built, every heading had a 44 row + 4, so the gap read ≈ 36
    above a heading and ≈ 16 below it. Tile card as built: padding 12 top and bottom, rows 16 apart, each tile's own 4.
  - **Surfaces:** cards sit on the wash with their hairline only — **no shadow** (`HOME_CARD` loses
    `0 1px 3px rgba(15,23,42,.05)`, so do the identity card and Appraisals' card; §3: shadows are for things that float).
    `HOME_CARD` radius **16** (built 18 — the staff card radius, §3); the identity card keeps 20 (the hero). The High
    Performer card keeps its gold wash, border and glow — that's meaning, not depth.
  - **Press** (§3 "Press"; nothing on Home has one today but the strengths row):
    - *A tile* (`ActionTile`): the button gets radius 12 and a class (e.g. `home-tile`): `:active` →
      `transform: scale(0.97)` on the tile and `filter: brightness(0.95)` on its 44 square, at once; back in 100 ms
      ease-out. Hover (`@media (hover: hover)`): background `#f8fafc` behind the tile (radius 12) — no lift, no shadow.
      Focus: `2px solid #7c3aed`, offset **−2** (the card clips outside). Icon squares radius **12** (built 13).
    - *A card that is one link* (Current focus, Appraisals' rows, the news text): `:active` → `filter: brightness(0.97)`
      (full width: no scale); focus `2px solid #7c3aed`, offset 2 (rows: −2). The news banner's ×: a 36 circle
      `rgba(15,23,42,.06)` behind the glyph on press, inside its 44 box.
    - "Required" (Current focus) as built in colour (`#92400e` on `#fef3c7`) but **12 / 700, 24 high, `padding: 0 8px`**
      (the pill family of §5 "Action required"; built 13 px).
  - **Motion** (§8): nothing on Home moves today except the tab bar; the only additions —
    - *Late arrivals fade in*: the strengths row and the news banner (they come after the page) appear with opacity
      0 → 1, 200 ms ease-out. They still push what's below down (no reserved slot — the user's earlier rule); no slide.
    - *The news banner's ×*: the banner fades out (opacity, 150 ms), then leaves the layout; focus goes to the next
      section's `<h2>` (`tabIndex={-1}`), never lost to the page. Built: **every** Home `<h2>` has `tabIndex={-1}` (so
      whichever section follows can take focus); no `:focus` outline style of its own — the browser shows a ring only
      for keyboard focus.
    - Reduced motion: both instant (the global rule in `main.tsx` already does it).
  - **Inline states** (each card its own; no page spinner, no error card on Home):
    - *Identity card loading* (`HeroLoading`, the card's height via `heroLayout.ts`, so the tiles below never jump;
      *built 2027-01-01, not released*; §6 "A look decided by a slower read"). **Colour-neutral**: a white card
      (`heroFrame(false)`, whose `1px solid transparent` border means turning gold never makes it taller), no violet cover
      and no toys; after 250 ms (`useDelayedFlag`) a `STAFF.hairline` cover (`StaffCoverColour colour=…`, the same fade,
      `COLOUR_HEIGHT` 156), the ring's track and two bars, 70 % × 22 and 50 % × 14, 12 apart, all `STAFF.hairline`, no
      shimmer. Never "Welcome back" or a "?" avatar. It stays until the career is in **and** gold is decided
      (`TeacherHomePage` `goldPending`: the appraisals have settled, and, if there is a latest score, the settings too),
      at most `GOLD_WAIT_MS` 1 s past the career; then the everyday violet card. Gold is judged only on the school's own
      score bands (`useIsHighPerformer` returns null until the settings are in — never the usual 80). Once shown, the card
      stays through later refreshes. **Gold landing late:** the cover's colour cross-fades (`background-color 300ms`), the
      frame's border and glow ease (`border-color 300ms, box-shadow 300ms`); the gold wash (a gradient, which can't
      transition), the ring, the toys and the pill switch change at once. Reduce Motion: the global rule makes it instant.
    - *Career failed* (no data): the name and ring stay (no %); in place of the role and progress lines one line,
      13 / 600 `#64748b`: "Couldn’t load your progress." + **"Retry"** text button 13 / 700 `#6d28d9`, 44 high, `role="status"`.
    - Strengths, news, Appraisals, Current focus: as built — no data, loading or failed → simply not there.
  - **Chrome** (shared — `TeacherTopBar` and `TeacherMobileNav`; built first for Home, it changes every staff page):
    - *Top bar once scrolled* (`collapsesOnScroll` backdrop): *since 2027-01-02 solid `TEACHER_PALE`, no blur* (§8
      "Materials"; since the same day a straight edge + hairline, no fade — the glass and mask values here are history); **no `borderBottom`, no `boxShadow`** —
      instead the layer is 16 px taller than the bar and fades out over its last 16 px:
      `mask-image: linear-gradient(to bottom, #000 calc(100% - 16px), transparent)` (+ `-webkit-`), so its lower edge fades
      into the page. It fades in with opacity 180 ms when the page passes 4 px (built: a background / shadow transition).
    - *Its glass circles* (back, bell, ⋯) keep their fill, border and shadow and have **no `backdrop-filter` in any
      state** (user, 2027-01-02: iOS 26 Safari crops blurred fixed elements at the top — only their lower part showed;
      §8 "Materials").
    - *Tab bar*: taken out of this build — its own redesign, §5 "The tab bar, redesigned" (under
      "Staff tab bar"), supersedes what was here.
    - *Fallbacks* for the top bar's glass — the backdrop and the circles — in one block after their own rules:
      `@media (prefers-reduced-transparency: reduce)` → `background: #f8fafc` (circles `#ffffff`), `backdrop-filter: none`;
      `@media (prefers-contrast: more)` → the same solid backgrounds, `backdrop-filter: none`, `border: 1px solid #cbd5e1`
      (the bar: `border-bottom`, no mask).
  - **The board's heart pop** (`main.tsx` `kc-welcome-pop`, `WelcomeTile` on an unread board row — not shown on Home):
    `scale .6 → 1` with opacity 0 → 1, 240 ms `cubic-bezier(0.2, 0.8, 0.2, 1)` — **no 1.15 overshoot**.
  - **Desktop** (≥ 768): the same cards in the 760 column, the same press, hover and focus; no top bar or tab bar.
  - *Build, smallest first:* (1) the tab bar — moved to its own spec ("Staff tab bar"); (2) `main.tsx`
    heart pop; (3) `SectionHeader.tsx` — `HOME_HEADING`, the 44 row only with `right`, `HOME_CARD` radius 16 and no shadow;
    (4) `QuickActions` `ActionTile` — class, press / hover / focus, radius 12, label 1.25; (5) `CurrentFocus` and
    `MyAppraisalTasksCard` — press / focus, no shadow, Appraisals' heading through `SectionHeader`, "Required" 12 px;
    (6) `IdentityHero` — 24 below, no shadow, 4 / line heights; (7) `SchoolNewsCard` — 24 below, fade in / out, focus
    after ×, × press; (8) `IdentityHero` + `TeacherHomePage` — the loading and failed states, strengths row fade-in;
    (9) `TeacherTopBar` — the faded lower edge of the glass backdrop, circles without blur while collapsed, fallbacks (check Home, Notices
    and a spoke page after it).
  **The staff tab pages: the shared feel kit** (user, 2026-12-30: "can you rebuild these 5 nav page using new skill as
  well?"; then, the same day: "I found that using apple design skill, the ui not nice" — apple-design now governs feel
  only). **What stays:** the shared kit, the delayed spinner, the SegmentedControl thumb and the staff focus colour
  below — *built 2026-12-30, in the working tree* — for every staff page to use. **What's dropped:** the per-page
  "merged style" steps for Timetable, Notices, Ranking and Guides further down (see the note there). Glass is only in
  the shared chrome (top bar above, tab bar under "Staff tab bar"); no page adds its own `backdrop-filter`.
  - **The shared kit** (`main.tsx`; pages use only these names):

    | Class | What it does | Use on |
    |---|---|---|
    | `kc-press` | `:active` → `scale(0.97)`, back in 100 ms ease-out; only under `prefers-reduced-motion: no-preference`; never on `:disabled` / `[aria-disabled="true"]` | buttons, pills, tiles, chips, compact cards |
    | `kc-press-icon` | inside a `kc-press`: on press `filter: brightness(0.95)`, instant (also under Reduce Motion) | a tile's icon square |
    | `kc-press-row` | `:active` → `filter: brightness(0.97)`, instant; back in 100 ms | full-width rows and cards, calendar blocks |
    | `kc-press-text` | `:active` → `opacity: .6`, instant; back in 100 ms | text buttons (Retry, Add task, Clear filters), segments |
    | `kc-press-circle` + `kc-press-circle-dot` | on press, the `-dot` child (a circle behind the glyph, inside its 44 box) turns `rgba(15,23,42,0.06)`, instant; back in 100 ms | a glyph-only button — Home's news × |
    | `kc-hover-tint` | `@media (hover: hover)` `:hover:not(:disabled)` → `background: #f8fafc !important` (admin); **on staff pages `STAFF.lilacSoft` `#F5F3FF`** — *decided 2026-12-31: one rule `body.kc-staff .kc-hover-tint:hover…` in `main.tsx` beside :152, being built* | tiles and rows on white |
    | `kc-focus-in` | `:focus-visible` `outline-offset: -2px !important` | anything inside a card that clips |
    | `kc-fade-in` | as built (opacity, 200 ms, no slide) | content that arrives after the page |
    | `kc-select-pill` | `:focus-within:has(:focus-visible)` → `outline: 2px solid #7c3aed; outline-offset: 2px` (the pill shows the invisible select's keyboard focus) | a pill with a native select laid over it (Timetable's whose pill — replaces `PTASK_CSS`'s `.kc-whose` rule) |

    **Hover on a staff row or tile is a lilac tint, never slate** (decided 2026-12-31): `STAFF.lilacSoft` `#F5F3FF`, inside
    `@media (hover: hover)`, through `kc-hover-tint` (which turns lilac under `body.kc-staff`), not a hand-written
    `:hover`. The slate `#f8fafc` is for admin rows only — on a white staff card it hardly shows and brings in a second
    hue. Tint only: no lift, no shadow.

    **An open (expanded) row keeps its card's own colour** (user, 2026-12-31: an open My benefits row "looked cut out"
    of its card): never fill an open row or its details with `lilacSoft` — it is the page wash's colour, so the row reads
    as a hole in a white card, worst when it's the card's last row. Open is shown by the turned chevron and the details
    themselves (`aria-expanded`). The gold card keeps its wash the same way. Built: `teacherPay/benefits/BenefitTierList.tsx`.

    A **full-width button** (e.g. "I’ve read this") counts as a row: `kc-press-row`, never a 0.97 shrink of the whole
    width.

    All set `-webkit-tap-highlight-color: transparent`. **Home moves onto them** (same build): `.home-tile` →
    `kc-press kc-hover-tint kc-focus-in`, `.home-tile-icon` → `kc-press-icon`, `.home-link` → `kc-press-row`
    (`.is-row` → `+ kc-focus-in`); then delete `.home-tile` / `.home-link`. `.action-card` and `.card-link` keep their
    own (their press tint is coloured). **Focus colour**: `kc-staff` goes on `<body>` (`useBodyClass('kc-staff',
    isTeacherSurface(…))`, `App.tsx:302`) on every staff page at every width, so pop-ups, menus in portals and the top bar
    get it too; and `main.tsx` adds `.kc-staff :focus-visible { outline-color: #7c3aed !important }`
    — the global ring is indigo `#6366f1`, the admin's.
  - **Delayed loading** (shared): `LoadingSpinner` gains `delay?: number` (ms). With it, until `useDelayedFlag(true,
    delay)` flips it renders the same box (same `minHeight`, `role="status"`, `aria-label`) with nothing in it — so
    nothing flashes on a fast load and nothing jumps when it shows. New staff loading spots pass `delay={250}`.
  - **SegmentedControl, a sliding thumb** (shared `components/common/SegmentedControl.tsx` — so the Schedule / Planner
    switch, the guide reader's view control and every other use get it): the buttons lose their own white / shadow
    (always `background: transparent`, `position: relative`, `zIndex: 1`, colour 150 ms, class `kc-press-text`); the
    container gets `position: relative` and one `aria-hidden` thumb: `position: absolute; top: 2; bottom: 2; left: 2`,
    `width: calc((100% - 4px - ${(n − 1) × 2}px) / n)`, `transform: translateX(calc(${i} * (100% + 2px)))`, `#fff`,
    radius 8, `0 1px 3px rgba(15,23,42,0.12)`, `transition: transform 240ms cubic-bezier(0.2, 0.8, 0.2, 1)`. A CSS
    transition starts from where the thumb is, so a second tap mid-slide turns it round (interruptible); no overshoot;
    no transition on first paint; Reduce Motion → instant (the global rule). The content below swaps at once — no fade,
    no slide.
  - **DROPPED — the per-page steps below** (Timetable 1–9, Notices 1–9, Ranking 1–5, Guides 1–7; user, 2026-12-30:
    "I found that using apple design skill, the ui not nice" → stop using it for looks). Don't build what isn't built.
    **Superseded 2026-12-31 by "The staff look (v4)" above**, which the four tabs are built to; the Guides fixes owed
    below are built with it (hover tint only, the card a `role="link"` that opens on Enter / Space, failed + Retry, the
    three "filtered to nothing" ways back — `libraryStates.ts`, `SopLabelFilter`'s hover inside `@media (hover: hover)`).
    *As the code stands (checked 2026-12-30, uncommitted):* the Timetable steps and Ranking's `LoadState` Retry are
    already in the working tree — they're press / delayed-spinner feel, which is still allowed, so keeping them is the
    main session's call; Notices and Guides have none. **Still owed under our own rules** (not apple-design — book them
    as fixes): Guides 1's hover `box-shadow` on `.sop-tpl-row:hover` (`SopLibraryPage.tsx:306`, breaks "no growing
    shadow on hover"); Guides 2, a guide card can't be opened from the keyboard; Guides 4, no error + Retry and no "clear
    filters" way back; Guides 5, `SopLabelFilter`'s hover rules outside `@media (hover: hover)`. Kept below only as the
    record.
  - ~~**Timetable**~~ (dropped) (`timetable/*`; builder: Builder). Keeps: the whose pill and its Shadowing group, the day strip, the
    Schedule / Planner switch on your own Mine, the phone's calendar card, the desktop's 560 grid, the now line, the
    off-hours band, the short-block pop-up card, every empty / failed line and its words.
    1. `TeacherTimetablePage.tsx` `h1`: add `lineHeight: 1.1` (30 phone / 24 desktop, −0.02em as built).
    2. `DayStrip`: each day button gets `kc-press` (the 44 cell gives a little, pill and dot with it); the pill's
       `background-color` / `color` change over **150 ms ease-out** (a cross-fade from day to day — the pills differ in
       width, so no sliding thumb here, as Apple Calendar).
    3. Schedule / Planner: nothing on the page — it gets the thumb from `SegmentedControl`.
    4. `WhoseSelect`: `PTASK_CSS`'s own `.kc-whose-pill` scale goes; the pill gets `kc-press` (keeps its `#ede9fe`
       pressed tint in `PTASK_CSS`). Still not pressable while `busy`.
    5. Blocks: `PTASK_CSS` drops `.kc-ptask:active` and `.kc-shortblock:active`; both buttons add `kc-press-row`
       (`Tappable`, `DayCalendar.tsx:143`, `DayList.tsx:180`, `ShortBlockButton.tsx:38`). Their inside focus rings stay.
    6. The short-block card (`ShortBlockButton.tsx`): it **grows from the block** — on open `opacity 0 → 1` and
       `scale(.96) → 1`, 150 ms ease-out, `transformOrigin` `top left` when below the block, `bottom left` when above;
       closing is instant (it closes on a scroll or a tap elsewhere, where a lingering card would be in the way).
    7. Buttons: desktop "Add task" (`.kc-addtask`) and `Empty`'s action → `kc-press`; `AddLink` (`DayCard.tsx`),
       `LoadFailed`'s and `ErrorState`'s Retry → `kc-press-text`. `ErrorState` takes `busy` like `LoadFailed`: while
       retrying "Trying again…", `aria-disabled`, `#64748b`, `cursor: default`.
    8. Loading: every `<LoadingSpinner />` in `TeacherTimetablePage.tsx` (the shadow view, `PersonDay`, `ShadowDay`,
       `ClassDay`, `ClassPicker`) → `delay={250}`.
    9. `DayCard.tsx`: padding `12px 16px 4px` (14 isn't on the scale); the day `h2` adds `lineHeight: 1.25`.
    - *Fits*: at 360 the title row is 328 wide: "Timetable" (~150) · 12 · the pill, whose name then ellipses at ~115 px
      ("Shadowing" while loading fits whole). The day strip's five 44 cells fit at 360 (≈ 62 each).
    - *Not changed, on purpose*: the empty states (a timetable has no filters, so there's no "filtered to nothing");
      the day change is instant (no slide); no motion on the blocks or the now line.
  - ~~**Notices**~~ (dropped) (`staffNotices/*`, `schoolEvents/EventRow.tsx`; builder: Builder3, **after** the Effective from work —
    staff-noticeboard.md §23 — which owns `ActionCard`'s Effective line, the reading view's time line and the forms;
    nothing here touches those). Keeps: the group order (Action required › New students › Pinned › Upcoming events ›
    School visits › Latest), Action required's heading, pill and cards (`.action-card` press as built), the pinned
    upcoming events and "See all N events", the welcome-dressed school news and its heart pop, "Ended 8 Dec", the 15-row
    paging, the "New notices" pill, the hidden-confirmation banner, every word. `NoticeParts.tsx` is shared with HRMS →
    Staff notices: the press classes are fine there too; only the focus colour is staff-only (`kc-staff`).
    1. `TeacherNoticesPage.tsx` `h1` (and `TeacherNoticeSubPages.tsx:29`'s): add `lineHeight: 1.1`.
    2. `CategoryFilter`: the `<label>` gets `kc-press kc-select-pill`, plus `kc-hover-tint` while on All notices (white
       pill); padding `0 16px` (chosen: `0 16px 0 12px`) — 14 isn't on the scale.
    3. Desktop "New notice": `kc-press`; the staff desktop's primary shape, as Timetable's Add task — `minHeight` 40,
       `padding: '0 16px'`, radius 999, 14 / 800 (built: 36 high, radius 10, 700).
    4. Rows — `NoticeRow`, `PoolRow`, `SeeAllEventsRow` (`NoticeParts.tsx`), `EventRow` (`schoolEvents/EventRow.tsx:37`),
       `NoticeFiles`' PDF rows and the Drafts rows (`TeacherNoticeSubPages.tsx:99`): `kc-press-row kc-hover-tint
       kc-focus-in` (`.tap` stays). Their right padding 14 → **16** (`'12px 16px 12px 6px'`; See all `'0 16px 0 78px'`).
       `VisitRow` and `SchoolNewsRow` aren't buttons: no press.
    5. Small buttons: `SchoolNewsRow`'s hide (44 box) and `TextLink` (Drafts, Past notices, the end-of-list Retry) and
       the banner's "Show all" → `kc-press-text`. `StateCard`'s action → `kc-press`, padding `0 16px`.
    6. `StateCard` takes `busy?: boolean` on its action: "Trying again…", `aria-disabled`, `#64748b`, `cursor:
       default` — used by every Retry (board, Past notices, Drafts).
    7. The "New notices" pill: `kc-press` (drop `.notice-new-pill:active`); its hover goes inside `@media (hover:
       hover)`. Its entry stays (opacity + 8 px down, 200 ms — it comes from the top it points to); leaving, it **fades
       out** 150 ms (keep it mounted until `animationend`), the same path back. Reduce Motion: as built.
    8. `NoticeDetailPage.tsx`: `<LoadingSpinner delay={250} />`; "I’ve read this" (full width) → `kc-press-row`.
    9. Eyebrow labels (`eyebrow()`): add `lineHeight: 1.3` (the eyebrow set, §3).
    - *States, as built and kept*: skeleton after 250 ms; "Couldn’t load notices." + Retry; nothing yet — "No notices
      yet." (+ New notice for posters); a one-kind view with nothing — the kind's empty card (§5 "Notice kinds" →
      One-kind views); a failed refresh keeps the rows with "Couldn’t refresh notices. Retry".
    - *Fits at 360*: "Notices" alone on its title row (the filter pill is gone, 2026-12-31); rows as built.
  - ~~**Ranking**~~ (dropped) (`TeacherLeaderboardPage.tsx`, `rewards/rewardsUi.tsx`; builder: Builder5). Keeps: the podium (2-1-3,
    the ornaments, crown, sparkles, static glow), the 4th plaque with its disc in front of the photo (reviewed as built
    2026-12-30), the rows, the place card, the climber, the team card, the This month / All time switch and its
    re-tap reset — and **no motion on the board** (the user's podium is static). Nothing on the board is tappable, so
    the only press is the switch's (from `SegmentedControl`).
    1. `RewardsFrame` `h1` (`rewardsUi.tsx:129`): add `lineHeight: 1.1` — every Rewards-frame page gets it, as wanted.
    2. **Switching period**: the old board stays (as built, `keepPreviousData`); once the new one has taken over 250 ms
       (`useDelayedFlag(board.isPlaceholderData)`), the board's wrapper (the `aria-busy` div) goes to `opacity: .6`
       over 150 ms; the new board arrives at full opacity at once. No spinner, no layout change.
    3. `LoadState` (`rewardsUi.tsx:167`, shared): its Retry gets `kc-press-text` and an optional `busy` — "Trying
       again…", `aria-disabled`, `#64748b`, `cursor: default`; the Leaderboard passes `busy={board.isFetching}`.
    4. `TeamCard`'s total (28 / 800 −0.02em): add `lineHeight: 1.1`.
    5. `ViewOnlyBand` (`rewardsUi.tsx:227`): `gap` 10 → **8** (the scale).
    - *States, as built and kept*: delayed spinner in a card, "Couldn’t load the leaderboard." + Retry, "No happiness
      points granted yet this month." (the period has no filter, so no "filtered to nothing").
  - ~~**Guides**~~ (dropped; the own-rule fixes in the note above still owed) (`operations/SopLibraryPage.tsx`, `SopLabelsView.tsx`, `SopLabelFilter.tsx`, `guideView/*`; builder:
    Builder5, after Ranking). The staff look only (`themeIsTeacher`, and the phone reader) — the admin library keeps
    its own, except the two fixes marked *both*. Keeps: the library cards (tile in the first category's colour, 15/700
    title, one-line purpose, up to 3 category chips, the star), Favourites / All guides / Categories, the search, the
    icon-only category filter, the count line with the quiet sort, category access by position, and in the reader the
    title, the Full / Steps only switch with the section dropdown in their wrapping row, Purpose, Watch video, the dense
    steps, folding sections, "Last updated", and no category labels on the phone.
    1. **Card hover — *both*** (`SopLibraryPage.tsx:306`): `.sop-tpl-row:hover` keeps only `border-color`; **its
       `box-shadow` goes** (a growing shadow on hover breaks the user's rule). `T.card` drops its resting shadow (cards
       sit on the wash with their hairline only, as Home) and its radius 14 → **16**; the list gap 10 → **12**
       (`SopLibraryPage.tsx` list wrapper; `SopLabelsView.tsx:47`).
    2. **A guide card opens from the keyboard — *both***: the card `<div>` (`SopLibraryPage.tsx:448`) gets
       `role="link"`, `tabIndex={0}`, `aria-label={t.title}` and Enter / Space → open — as `LabelRow` already does. The
       global ring shows on it (violet in the staff app, `kc-staff`).
    3. **Press**: in the page's `<style>`, `.sop-tpl-row:active:not(:has(button:active)) { filter: brightness(.97) }`
       (instant; back in 100 ms) — guide cards and category rows dim; pressing the star doesn't dim its card. The star
       (`T.star`), the filter button, `T.ghost` buttons → `kc-press`.
    4. **States** (staff look): the templates query's `isError` gets a state it doesn't have today — in
       `emptyBoxStyle`, "Couldn’t load guides." + **Retry** (`T.ghost`, `kc-press`; "Trying again…" + `aria-disabled`
       while fetching). Loading: `<LoadingSpinner delay={250} />`. *Filtered to nothing* gets its way back: search —
       "No guides match “{search}”." + **Clear search**; the category filter — "No guides in {category}." + **Show all
       guides** (clears it); both → "No guides match “{search}” in {category}." + **Clear search and filter**.
       *Nothing yet* stays ("No guides yet." + Suggest a guide; an open category with none: "No guides in this
       category yet.", no action). The admin's own words stay.
    5. `SopLabelFilter`: its hover rules go inside `@media (hover: hover)` (sticky on a touch screen today); the
       listbox **grows from the button** — `opacity 0 → 1`, `scale(.96) → 1`, 150 ms ease-out, `transformOrigin: top
       right` (it opens under the icon at the right); closing instant. Its trigger `kc-press`.
    6. The staff `h1` (`SopLibraryPage.tsx:317`): add `lineHeight: 1.1`. Search field (`T.search`): padding `0 16px 0
       40px` (14 off the scale). `T.ghost` padding `0 16px`.
    7. **Reader** (`guideView/*`):
       - `h1` 22 / 800 / 1.25: add `letterSpacing: '-0.01em'` (the heading set).
       - Section headers (`ReaderSection.tsx:34`) and a step's show / hide row (`:113`) → `kc-press-row kc-focus-in`;
         `StepOpenButton` → `kc-press-text`; the top-bar star and ⋯ (`BOX`) → `kc-press`; Watch video →
         `kc-press-text`; Retry and Suggest an improvement → `kc-press`.
       - Retry gets `retryingSteps` (a new `GuideReader` prop from the page): "Trying again…", `aria-disabled`,
         `#64748b`, `cursor: default`.
       - Folding: the chevron's `200ms ease` → `200ms cubic-bezier(0.2, 0.8, 0.2, 1)` (a CSS transition, so a quick
         second tap turns it back from where it is); the opened body keeps its 150 ms fade-in; closing instant — never a
         height animation (as built). The Full / Steps only switch slides via `SegmentedControl`.
       - The loading (`slowSteps`, 250 ms) and the empty / failed cards: as built.
    - *Fits*: 360 — the reader's controls row wraps (the switch at its own width, the dropdown `1 1 160px`, as fixed);
      the library's search + 44 filter button share a row.
  On the staff day grid (`timetable/TeacherTimetablePage.tsx` `DayGrid`), time outside someone's working hours or a class's
  hours is a plain grey band (`#f1f5f9`) with **no visible label** (user, 2026-12-01). The words go to screen-reader text
  only; a whole day off is still said in words above the grid ("You don’t work on Fridays.").
  *Now* (built: `useFocusNow`, `focusMinute()`): the now-line (accent, 10 px dot in the gutter + 2 px line) **crosses over the
  blocks**, dot and line both above them (`zIndex: 2`, as Apple Calendar) — drawn under them it was hidden behind a block
  (user-reported, 2026-12-02); screen-reader text "Now, 3:07 PM".
  **The grid opens at now** (user, 2026-12-01: "it should focus on the current time"): when the day shown is today and now is
  inside the grid's hours, the page scrolls so **the now-line is centred** (`scrollIntoView({ block: 'center' })`); late in the
  day it simply stops at the end of the timetable — no added space (user: "it just need to scroll to the end of the
  timetable"). It runs **only when the page opens (also by Back) or the Timetable tab is tapped** (including re-tapping it
  while on it, `state.focusNow`) — never on changing the day, view (Mine / By class / My team), class or person (user:
  "changing the filter shouldn't"), a refetch or the minute tick. It runs one frame after mount, because `ProtectedLayout`
  resets the scroll to the top on a new page. Opening = instant; a re-tap while on the page = smooth (instant under
  `prefers-reduced-motion`). Before the first hour, after
  the last, or a day off: no scroll.
  **Your own blocks on the grid** (personal tasks, the third look in §2; *built 2026-12-09, not yet released* —
  `TeacherTimetablePage.tsx` `PersonDay` / `ClashMark` / `TasksFailed`, the sheet `PersonalTaskSheet.tsx`, its copy and rules
  `personalTaskForm.ts`; a task sits on a weekday and shows every week, like a lesson; user, 2026-12-09: "no need the date"):
  **Add** (Mine, your own only, every day): desktop a filled "+ Add task" pill in the title row **before** the whose pill,
  so the whose pill never moves when Add goes away in By class / My team; phone the `TeacherFab` "Add task". Personal tasks
  that fail to load leave the day on screen with one line above it, "Couldn’t load your tasks. Retry" (a 403 — someone who
  may see the timetable but not the tasks — means none, never an error). Yours are put after the school blocks, so
  `sideBySide` puts them to the right. **A clash is side by side plus a mark on yours only** (the school's
  blocks never change): amber `faCircleExclamation` 12 px `#b45309` at the right end of the title line — `flex: none`, never
  cut by the ellipsis — and screen-reader text "Clashes with Science · N1" (the same mark with "Outside your working hours"
  on one left outside them after the hours changed). Yours on Mine open the edit sheet; on My team a read-only sheet
  ("Close" only); school blocks stay inert. The day tabs stay plain Mon–Fri (no dates, no off-day mark — a day off is said
  above the grid). The empty day becomes one card only when there are **no school blocks and none of yours**: "Nothing
  planned on Wednesday." + an outline "Add task" (your own Mine, a day you work).
  *The sheet* (`FormModal` 480, a bottom sheet on a phone): "New task" / "Edit task", the subtitle says who sees it ("Your
  managers can see your tasks." / "Only you can see your tasks.", BR-PTASK-22); Title (with the always-on note "Don’t
  include a child’s full name or health details.") · Day · Starts | Ends (native time fields, side by side) · the amber
  clash box last (it grows as the times change, so nothing below jumps; a note, never a block). Under a field its problem
  (grey `faCircleInfo` = still to fill in, red `faCircleExclamation` = wrong) replaces its hint; a field's always-on note is
  its own line under that. Primary "Add task" ("Add" in the phone sheet's title bar) / "Save"; `destructive` "Delete task" →
  `DeleteDialog` after the sheet closes. A team member's task: the same sheet read-only, "Close" only.
  **Shadowing: the lessons of the people you shadow** (ADR 0079; the user: set by HR or the planner, until removed,
  **lessons only**; at most 3 people). The read gives each person's lessons (no tasks, breaks or working hours).
  - **The people you shadow are choices in the "Whose timetable" dropdown** (*designed 2026-12-30, not built*; the user,
    on the built Shadowing cards: "instead of showing here, add a filter for shadowing is better I think"). **This
    replaces the columns and cards below** (struck): Mine is your day alone again, at every width.
    - *The dropdown* (`WhoseSelect`, the same pill: 44 high, radius 999, 15/800 accent, `faChevronDown` 11): options
      **Mine · By class**, then **`<optgroup label="My team">`** (one option per team member, A–Z, value `team:<id>`;
      *agreed 2026-12-31, not built* — the user asked to merge the separate "Team member" picker into this dropdown, so
      that picker goes; the trigger shows the person's name alone; someone in both groups is listed in both, as the two
      views differ; `view=team` with no or a stale `who` opens the first member, replaced; while the team loads the pill
      reads "My team" busy, as Shadowing does), then, only when you shadow someone, an `<optgroup label="Shadowing">` with
      each person's `name` in the read's order (A–Z). Native `<select>`, so the phone's own picker opens (iOS and Android
      show the group heading) — never a sheet. The closed pill **hugs the chosen name** (§4 "A select that must hug the
      chosen text" — the name as text + the chevron 8 after it, the real select laid invisibly over the pill; review
      2026-12-30: a bare select took the width of "Test Supervisor" and left "Mine" adrift); the text at most 200 wide on a
      phone, 260 on a computer, then "…" (the full name is in the picker). **While the people are loading** with a person in
      the address, the pill reads "Shadowing" in `#64748b` 600, `aria-busy`, not pressable, and the select holds that value
      as a real option (never an option it doesn't hold, §6) — then the name. `aria-label` "Whose timetable" stays. The group is never a dropdown inside the dropdown: the
      server caps it at 3.
    - *Address*: `?view=shadow&who=<teacherId>` (the same `who` as My team), so Back returns to it. **Not remembered**:
      the Timetable tab's bare address opens Mine, today, as for By class and My team.
    - *What shows*: the page title stays "Timetable". Under the title row, where "Shadowed by" sits on Mine, one quiet
      line: `faUserGroup` 12 + **"You shadow Alicia · lessons only"** (13/600 `#64748b`, the name as in the dropdown) —
      the must-know reason there are no tasks. Then the day strip, then **their day in the day card**: the header is
      the weekday as on Mine (22/800), no "+ Add task"; the body is the **Schedule** (`DayCalendar`) with their
      lessons only, in full colour like your own (nothing of yours to compare with here, so not the quieter shadow
      look), the class chip, "· Skudai" when their lessons span branches, the now line on today. **No Schedule /
      Planner switch** (it's for your own tasks — Schedule only, as My team). Rows aren't tappable (lessons never are);
      under 30 min keeps `ShortBlockButton`. No off-hours shading (their hours aren't sent).
    - *A lesson you teach together*: its time line **starts** with `faUserGroup` 11 `#475569` + "With you" + " · ", then
      the time ("With you · 8:30–9:30 AM"; `withYou` on the item). First, not after (review 2026-12-30, built so): in a
      half-width lane the line ends in "…", and the time is what may be cut — the hour scale and the block's edges
      show it anyway — never the words. Words, never colour alone (BR-PLAN-148).
      **A block too short for a time line** (under 40 px, about 38 min — review 2026-12-30) shows it **on the name
      line**, after the class chip and before any `beside` text: `faUserGroup` 11 `#475569` + 4 + "With you" 12 / 700
      `#475569`, `flex: none`, `whiteSpace: nowrap`, the row's 6 gap before it. It is **never cut**: when the line is
      tight, `beside` gives way first (`flexShrink: 3`, "…"), then the lesson name ("…", `minWidth: 28`); the chip and
      "With you" stay whole. Screen readers then hear it from the line itself, so the hidden time text drops its ", with
      you". The same on the desktop grid's one-line blocks.
    - *Desktop*: the same choice shows their day in the single 560 grid (`DayGrid`, `hours` `[NO_HOURS]`, the span from
      their lessons only — never the default 7 AM–7 PM — no off band), "With you" **first** in the block's time line, the
      same order as the phone ("With you · 8:30 AM–9:30 AM · N1"; built with it last — to change, so both views read
      alike and a narrow window's half lane cuts the time, not the mark).
    - *Empty*: the `Empty` card, no action — "Alicia has no lessons on Tuesday." / never any: "Alicia has no published
      lessons yet." (16/800 `#334155`, `faCalendarXmark` 24). Never why (leave, days off aren't known).
    - *States*: loading — one spinner after the delay, as Mine. The shadowing read fails while a person is chosen →
      Mine, with the existing line above the day "Couldn’t load who you shadow. Retry"; a 403 → Mine, silently.
    - *The link is removed* (or the person leaves) while chosen: on the next read the `who` isn't in `people` → **back to
      Mine** (`replace`, no history entry, no toast — the pill visibly changes). While the read is still loading the
      choice waits; it never flashes Mine first.
    - *Who sees it*: your own Timetable and an admin's View Staff App of it (BR-PLAN-146), as before; never in My team or
      By class lists.
    - *Build*: `TeacherTimetablePage.tsx` — `View` gains `'shadow'`; `views` gains the group (`WhoseSelect` renders
      `<optgroup>`; the value `shadow:<id>` maps to `view=shadow&who=<id>`); `PersonDay` loses its `shadow` prop, the
      `below` / `others` parts and `shadowPageWidth` (Mine back to 560); a `ShadowDay` renders the chosen person's
      lessons from the cached `fetchMyShadowing` read. `ShadowCards.tsx` and the desktop shadow columns are deleted
      (`shadowColumn`, `shadowItem`'s quiet look, `others` in `DayGrid`, `GridItem.shadowOf`).
  - ~~*Desktop: columns on one hour ruler*~~ (*replaced by the dropdown above; never released*), so lessons line up by time. The page's column widens from 560 to
    `min(560 + 320 × n, 1200)` (one person 880, two or three 1200); the day strip keeps 560, left-aligned. One card, one
    ruler (`GUTTER` 56), the columns equal, a 1 px `#eceef2` line between them. Above the columns a **header row**, 44 high,
    sticky at the top of the scroll area (white, under a hairline): **"You"** (`MyAvatar` 24 + 13/700 `#334155`), then each
    person A–Z (`StaffAvatar` 24 with their `color` and `photo` from `people[]` + name 13/700, one line, ellipsis, full name
    in `title`). The now line and its dot cross
    every column. Grey off-hours band in **your column only** (their hours aren't sent). The span (`hourSpan`) takes in their
    lessons too. Max 3 people means max 4 columns, so this is never a dropdown (the "could grow to many" rule doesn't apply:
    the server caps it).
  - ~~*Phone: one under the other.*~~ (*replaced by the dropdown above; never released*) Your day card is unchanged (Schedule or Planner, the switch included). Under it, 24 below,
    the eyebrow **"Shadowing"** (11/800 caps `#64748b`), then **one white card per person** (radius 20, as the day card,
    8 apart): a 44 px header (`StaffAvatar` 28, photo as on desktop, + name 17/800 `#1e293b`, ellipsis) and their day's lessons as hairline rows —
    not a second hour grid. A row (≥ 56, padding `10px 12px`): a 3 px bar in the lesson's colour at the left (radius 2),
    the subject 16/800 `#1e293b` + the class chip (as the Schedule's), under it the time 14 `#475569` tabular ("8:30–9:30 AM",
    `shortRange`), "· N1" not repeated, "· Skudai" when their lessons span more than one branch. On today the lesson under
    way gets **"Now"** at the row's right (12/800 accent; screen readers "Now, "). Rows are not tappable, no chevron.
    Shown in **both** Schedule and Planner: the switch changes your card only.
  - ~~*A shadowed lesson is quieter than yours and read-only:*~~ (*gone with the columns — nothing of yours sits beside it now*) fill `color-mix(in srgb, C 8%, white)` (yours: 16 %), a 3 px
    bar (yours 4), title 700 (yours 800), text `#334155` / `#475569` (≥ 4.5:1). Inert, as school blocks are; under 30 min it
    keeps `ShortBlockButton` (name and time one tap away, BR-PLAN-116). No clash marks on them. Screen readers: "Aisyah:
    Malay, N1, 8:30 to 9:30 AM".
  - *A lesson you teach together* (the rule stands, shown as in the dropdown spec above; the struck layout follows) (same day, start, length, class and subject as one of yours) shows in both places; in
    theirs it adds **"With you"** to the time line (desktop "8:30–9:30 AM · N1 · With you", phone "8:30–9:30 AM · With you")
    with `faUserGroup` 11 `#475569` before it. Yours is unchanged. Words, never colour alone. (Desktop blocks write the
    time as your column does, "8:30 AM–9:30 AM · N1" — built 2026-12-30; the phone rows keep `shortRange`.)
  - ~~*States* (per person, never hiding the person)~~ (*replaced by the dropdown's states above*): nothing that day — desktop the column stays, with "No lessons on
    Tuesday." (13/600 `#64748b`, centred, 16 from the column's top); phone the card's one row in the same words. No lessons on
    any day: "No published lessons yet." Leave and days off aren't known to this read, so the line never says why. **Your**
    empty day with someone to shadow: desktop keeps the column grid, your column saying "Nothing planned on Tuesday." (the
    title row's "+ Add task" stays the way to add); phone keeps today's empty card, the Shadowing cards under it. Loading:
    the page waits for the shadowing read with the timetable and tasks (one spinner, after the delay), so the page never
    widens under the reader. Failed: your day stays, with one line above it as `TasksFailed`: "Couldn’t load who you
    shadow. Retry". A 403 or nobody shadowed: nothing at all.
  - **"Shadowed by"** (the person being shadowed; user 2026-12-30): one quiet line under the title row, above the day strip,
    on their own Mine at every width — **kept with the dropdown** (it's the other side: who sees your lessons) — `faUserGroup` 12 + "Shadowed by Mei" / "… Mei and Siti" / "… Mei, Siti and Aisyah"
    (13/600 `#64748b`; every name, wrapping, never "and 2 others"). Not tappable; left out at 0 (it's a fact, not a control).
  - *Setting it — one shared field, `ShadowingField`* (planners in the Planner, whole-school HR on the staff record): label
    **"Shadowing"**, `MultiSearchSelect` (`accent` per surface), placeholder "Choose staff", closed "Aisyah" / "Aisyah and
    Siti" / "Aisyah and 2 others"; rows: current staff A–Z, position as the hint, the person themselves left out, leavers
    `searchOnly` disabled ("Left 30 Nov"). **At 3 picked** the unpicked rows turn disabled and the last disabled row reads
    "Up to 3 people"; no "Select all shown" (a new `max` / `maxNote` on `MultiSearchSelect` does both). No advice line
    under the field — one **fact** line only: **"Shadowed by Mei and Siti"** (BR-PLAN-132; *built 2026-12-30, review
    ruling*), read-only, 6 under the field, `faUserGroup` 11 + 12 `#64748b`, every name (as the Timetable's line), left
    out at 0 — on the record's Edit page and in Planner Details alike. **No "Added by ⟨name⟩ on ⟨date⟩"** (review
    ruling 2026-12-30): the closed field reads "Aisyah and 2 others", so a per-link line has nowhere to sit without
    turning the field into a list; who added each link and when is kept on the server, not shown (BR-PLAN-145 to be
    aligned by the BA). A
    refusal shows the server's words where the form puts its errors. Placed: Planner → Details → Teachers, left column, 24
    under "Plan lunch as" (not on placeholders); staff record Edit → Schedule, after Branches (only for whoever may set it —
    others see no trace, as ADR 0079 keeps it from managers). The record's one Save sends **the record first, then
    shadowing only when changed** (ADR 0079); the toast stays "Aisyah updated". The Edit page must still show Save at
    1280 × 800 for the tallest record.
    - *The record saved, shadowing refused:* the page stays open, the field keeps what was picked, and the footer's error
      place (red, 12 px, where the first reason goes) reads **"Aisyah’s details were saved. Shadowing wasn’t: ⟨the
      server's words⟩"** — no toast yet; the line says what was kept. Save stays on, still "Save" ("Saving…"), and now
      **resends only shadowing**: the saved record is the new starting point, so nothing else goes again. Success → the
      toast "Aisyah updated" and back, as a normal Save. Changing another field meanwhile makes it a full Save again (record,
      then shadowing). Cancel / Back leave as always; the record part is already kept. No answer on the second request:
      "Aisyah’s details were saved. Shadowing wasn’t: no answer from the server. Try again."
- **A weekday picker in a form where some days can't be chosen** (the personal-task form's Day — *built 2026-12-09, not
  yet released*): `Segmented` "Mon · Tue · Wed · Thu · Fri", full width (44 on a phone). A day ruled out (they don't work it)
  stays **in place, disabled** — text `#94a3b8`, `aria-disabled`, `cursor: default`, never picked — with one 12 px
  `#64748b` line under the control naming it ("You don’t work on Fridays." / "… on Wednesdays or Fridays."). Prefill the
  day shown only if it can be chosen; otherwise nothing is chosen and the grey "Choose a day." waits (`Segmented`'s
  per-option `disabled`, §4). A saved choice that's now ruled out (HR took the day away) stays chosen, greyed, with the
  red reason in place of the plain line — never both saying the same thing. A limit that follows from the choice is said **before** typing, as a 12 px `#64748b` hint under
  the fields it limits ("Your hours: 8 AM–5 PM."), and becomes the red reason only when a value breaks it.
- **A staff-app reading list in groups** (the Notices board — built: `staffNotices/NoticeParts.tsx` `NoticeGroups`): groups in a fixed order, each
  under the Home eyebrow (11 px 800 uppercase `#64748b`; *staff look since 2026-12-31: a sentence-case `STAFF_H3` `<h2>`, borderless radius-24 cards, inset `STAFF.hairline` rows, 40 circle tiles, plum / ink / dusk — `NoticeParts` `STAFF_THEME`, "The staff look (v4)" above; the admin look (`ADMIN_THEME`) keeps what is written here*) and in **one card with hairline rows** — never a card per item
  (one exception: **Action required**, a card per notice with its own heading — below); a
  group with nothing is left out, and the last group's heading ("Latest") shows only when another group is above it. A row
  (≥ 56 px, whole row one link, `faChevronRight` 13 px `#94a3b8`): an 8 px accent **unread dot** in a 16 px left gutter *and*
  a heavier title (800 `#0f172a` unread, 600 `#334155` read) — never the dot alone; screen-reader text "Unread". Under the
  title one line of the text (13 px `#64748b`, ellipsis), then the meta line (12 px `#64748b`: category · when — staff never
  see who posted, user 2026-12-01: "no need to show who publish"; HRMS still does). A row with nothing
  more to open (school news) shows its whole text, no chevron.
  **School news is a welcome, not a notice** ("Tinted + heart", the user's choice — *built 2026-12-09, not yet released*:
  `staffNotices/WelcomeTile.tsx` (tile + heart, `ON_TINT` `#475569`), `CategoryTile` `size={44}` + `strong`,
  `categoryTone()` `strongBg` / `tint` / `tintBorder`; user: "they should be special … better
  color? or design?"; enrolments feed the profit-sharing pool, `DOMAIN.md`) — one look on the board (`SchoolNewsRow`) and
  Home (`SchoolNewsCard`), in the **New students category's colour C** (school-set, so it follows a recolour): the row /
  card is tinted `color-mix(in srgb, C 8%, white)` (the board: the whole row inside the Latest card, hairlines kept; Home:
  the card itself, `1px solid color-mix(in srgb, C 30%, white)`, radius 16, no shadow); the tile is stronger than other
  tiles (`C 24%`, icon `categoryTone().fg`) and wears a **heart badge** ("a warm welcome") — an 18 px white circle (16 on the board) at its top
  right, offset −4, `0 1px 2px rgba(15,23,42,.12)`, `faHeart` 9 px in the tile's icon tone (never red — red is a problem; not `faStar`, the Events icon), `aria-hidden`. Secondary text on
  the tint is `#475569`, never `#64748b`. The words carry the meaning (the title, the category name); colour and heart only
  dress it. Tile 36 on the board, 44 on Home. **Home's card is compact** (built 2026-12-15): title 15 px 800 / 1.35
  (the board's row unchanged), body 14 px / 1.45 at 4 below it, "Today" 12 px 700 `ON_TINT` at 4, row padding `16px 8px
  16px 16px` (the 44 px hide button carries its own room), 24 below the card; with the shorter new-post wording a post is
  about 150 px at 390 (older posts keep their words). **Home shows only the newest post** (user, 2026-12-15: "always show the latest
  only. no need show the past"; server `NEWS_LIST_LIMIT` 1) — the older ones are on the board, through the card's "See
  all", which opens the board filtered to New students (`?category=`). The
  only motion: on an **unread** post, the badge pops once (`scale .6 → 1` with no overshoot, 240 ms — revised 2026-12-30, was `.6 → 1.15 → 1` 400 ms, transform + opacity; none under
  reduced motion) — on the board only, as Home doesn't know what's been read. No confetti, no gradient, no gold (gold is
  Pay's), no hover lift. Checked on all 14 palette hues: the icon on the `C 24%` tile is ≥ 3:1 (lime the lowest, 3.0),
  `#475569` on the tint ≥ 6.8:1 — `#64748b` there drops to 4.3:1, so never use it on the tint.
  **The month's count in the text** (`staffNotices/NewsBody.tsx`, `noticeDisplay.ts` `splitMonthTotal`, BR-NB-87; user,
  2026-12-15: "the 2 should be emphasized"): the whole count phrase is emphasised — "That's **3 new enrolments** in
  December so far!", "Our **first new enrolment** in December!" — in `<strong>`, 800, the surface's **strong text colour**
  (`#0f172a`), never a hue: the category colour on text is under 4.5:1 for several palette hues and reads as a link. A
  bare digit in bold is too small a mark to carry it. The last two words are joined by a non-breaking space ("so far!",
  "December!"), so the last word never sits alone on a line. Built 2026-12-15.
  **Length (built — `staff-noticeboard.md` §15; `useShownRows.ts`, `noticeDisplay.ts` `visibleBoard`):** the groups that ask
  something of the person (Action required, Pinned) always show in full; the last group (Latest) shows **15 rows**, and 15 more as
  its end comes near (`LoadMoreSentinel`, §4) — no button, no spinner, no "end of list" card. A filter or a fresh entry (the
  tab, Home, a bell) starts again at 15, at the top; the count rides in the address (`?shown=`, replace) and the scroll
  position in the history entry, so Back from a row returns to the same rows and place. A refresh never pulls a drawn row
  off the screen. Only rows drawn count as seen (school news). Past notices: the same, 15 at a time.
  **"New notices" prompt** (built 2026-12-15 in `TeacherNoticesPage.tsx`; ARCHITECTURE §8 — the open board never refetches by itself,
  as that clears the school-news dots and moves rows): when a poll of the Notices badge (`summary.unread`) comes back
  **higher than the poll before it** while the board is open, a pill appears — never on a drop (rows being seen). Filled
  accent pill, `faArrowUp` 12 px + "New notices" (14 px 700 white; no count, as the badge mixes kinds), radius 999,
  36 high (44 on a phone), padding `0 16px`, shadow `0 4px 12px rgba(15,23,42,.16)` (it floats). **Centred, sticky** at
  the top of the scroll area — phone `top: TEACHER_CONTENT_TOP + 8`, wider 16 — inside a zero-height wrapper, so it covers
  the rows instead of pushing them down. Enters with opacity + 8 px slide down, 200 ms (none under reduced motion); hover a
  darker accent `#6d28d9`, pressed `brightness(0.97)`, focus the app-wide keyboard ring (`main.tsx`: `2px #6366f1`,
  offset 2) — no lift. **Tap:** the pill goes at
  once; the board refetches and starts again like a re-tapped tab (15 rows, the filter kept, BR-NB-68), scrolling to the
  top (smooth; instant under reduced motion) and focusing the first row. The rows on screen stay while it loads (no
  skeleton). **It also goes** whenever the board refetches for another reason (back in the app, the tab re-tapped), so it
  never points at rows already shown — and never on a timer. **Accessibility:** a `<button>` (`aria-label` "Show new
  notices"); a visually hidden `role="status"` (`aria-live="polite"`) region, always in the page, says "New notices are
  available." once when it appears; focus isn't moved there.
  **Lists kept elsewhere** (Past notices, and Drafts (n) for posters, only above 0) are quiet text links — 13 px 700 accent,
  16 apart, 44 px tall on a phone / 28 wider (`NoticeParts.tsx` `TextLink`) — **at the right of the first group's heading
  line** (`HeadingLine`), so they're reachable without loading every row; on a line of their own above an empty state. Not
  tabs, not rows after the list. A failed refresh with rows on screen keeps them and adds one centred line at the end, 13 px
  `#64748b`: "Couldn’t refresh notices. Retry" — the error card only when there's nothing to show.
  *Categories (built — `staff-noticeboard.md` §14; `TeacherNoticesPage.tsx` `CategoryFilter`, `noticeDisplay.ts`
  `filterBoard`; **the school-kept list becomes fixed kinds — "Notice kinds" below, designed 2026-12-30, not built**):* each row leads with its **36 px category tile** (below) right after the unread-dot gutter — the dot stays
  outside the tile — and the meta line starts with the category name ("Health & safety · Today"); school news shows as New
  students the same way.
  The board's filter is a **pill beside the title** (as Timetable's whose-view): a hug-the-text native select, 44 px, radius
  999 — "All categories" quiet (white, `1px #e2e8f0`, `#475569` 600); a chosen category active (`#f5f3ff`, `1px #7c3aed`,
  `#7c3aed` 700, its tile at 20 px before the name, max 60 % of the row, ellipsis). Kept in the address (`?category=`, replace),
  so Back from a notice keeps it and entering the tab (bare address) resets it. Hidden while the board is empty
  (*breaks the 0–1 choices rule, §6; fix when touched*). Opened with
  `?category=`, the board shows its skeleton until the category list is in — never a flash of the unfiltered board; if the
  list can't load, the filter is dropped and the whole board shows (never a skeleton that doesn't end).
  **A filter never hides a confirmation silently:** notices waiting for this person in other categories → an amber banner under
  the title (`#fffbeb`, `1px #fcd34d`, `faCircleExclamation` `#b45309`, radius 12): "2 notices are waiting for your
  confirmation in other categories." + "Show all". Filtered to nothing → "No notices in Events." (New students: "No new
  students in the last 14 days." — *once §16 is built, the setting's days: "… in the last 4 days.", 1: "… in the last
  day."*) + "Show all categories" — one way back on screen, not two (with the banner showing, the
  banner's "Show all" is it). HRMS → Staff notices has the same filter as a quieter 36 px pill after the segments (on a
  phone, 44 px beside the views pill, both wrapping) — state only, not in the address.
  *School events on the board (built — `schoolEvents/EventRow.tsx`, BR-EV-22, user 2026-12-02: "should look like Home's
  Coming up card"):* an event is a row **as itself**, in the Latest group only (never Action required or Pinned, no "I've read
  this"; *the next 2 move to their own top group — "Upcoming events on the board" below, designed 2026-12-30, not built*), in the notice row's frame (unread dot gutter, heavier title when unread, chevron) but with **the 36 px date tile**
  (`EventDateTile`, §4) where a notice has its category tile — so an event is told from a notice at a glance. No category
  name, no preview, no place (the place is on the event's page). Under the title one 13 px line, as Home's Coming up: the
  countdown 700 ("In 13 days" `#64748b`; "Today" / "On now · Day 2 of 3" in the accent, with the tile in `today`) · its
  detail `#64748b` ("Sat, 9:00 AM", "3:00 PM", "until Fri", "Thu – Sat" — `eventDisplay.ts` `countdownDetail`), then amber
  `faClockRotateLeft` "Changed" (12 px 700). **Cancelled** replaces the countdown with the word and its icon (red `faBan`,
  700) · the reason (ellipsis), then a line "Was ~~Sat 13 Dec~~" — and the tile turns `off` (outlined, day struck), so it never reads as a date still on.
  **Ended** (Past notices, or an event that ended while the board stayed open past midnight): tile `ended`, the line
  "Ended Sat 13 Dec" (600 `#64748b`), no countdown. Screen readers hear "Event." and the full date. The Events filter shows
  events and Events notices; empty: "No events or notices in Events."
  *Booked school visits on the board* (user, 2026-12-23: "if there's a 'confirmed' enquiry, show it in the notice board" →
  leads at "Appt Confirmed", **date and time only**; BR-NB-88 to 95, ADR 0060; *built 2026-12-23, not released;
  reviewed from code — no booked lead on dev — `staffNotices/VisitRow.tsx`, `noticeDisplay.ts` `boardGroups` / `inLatest`*). A visit tells staff a family is
  coming; it is a calendar fact, not a notice — nothing to open, read or confirm.
  - *Where:* their own group **"School visits"**, after Pinned and before Latest (the board's order: what asks something of
    you, then what's coming, then the feed) — one card, hairline rows, **soonest first**, at **every branch** (BR-NB-91 — leads have no branch yet), from
    the day it's booked until the visit's day has passed (gone the next morning). Always all of them (a few a week; never
    paged). With Action required / Pinned absent it's the first group, so the Drafts / Past notices links sit on its heading line.
    Visits never go to Past notices. **Shown only on the unfiltered board** — a category filter leaves them out, and
    "School visits" isn't a filter option; nothing on Home. (BR-NB-93's built-in "School visits" category was never built —
    `StaffNoticeCategory.builtIn` is `DEFAULT | SCHOOL_NEWS | EVENTS`, checked 2026-12-30. *With fixed kinds it becomes a
    filter option — "Notice kinds" below, not built.*)
  - *Row* (the event row's frame — `EventRow` beside it in `NoticeParts.tsx`): the 16 px dot gutter stays **empty** (no
    unread state, nothing in the Notices badge — a visit is looked at, not read), the **36 px date tile** (`EventDateTile`,
    `upcoming`; `today` violet on the day), title **"School visit"** 15 / 600 `#334155`, one 13 px line as an event's:
    countdown 700 ("In 3 days" `#64748b`; "Today" / "Tomorrow" accent / `#64748b`) · "Thu, 10:00 AM" `#64748b`. **No
    chevron, not a link, no ⋯, no ack** (a row with nothing to open, as school news). Two visits at the same day and time:
    one row, "2 school visits". A visit with no time: "Thu" alone. Screen readers: "School visit, Thursday 8 January,
    10:00 AM, in 3 days."
  - Never a child's or parent's name, phone, or the lead's notes — the server sends only the day and time (BA / architect).
    A visit rescheduled shows its new date and time only (no "Was"; staff weren't committed to the old one).
  - *States:* visits load with the board (its skeleton, its error card); a board with only visits shows the group and no
    "No notices yet." card (the board isn't empty); posters keep the "+" for New notice. Same at every width — the board's
    one column on a phone, its centred column on desktop.
  *Action required on the board* (user's mock-up, 2026-12-30: "this is for action required" — *built 2026-12-30, reviewed,
  not released*). Replaces the **To confirm** group: same notices (`boardGroups`
  key `confirm` — every notice with `waiting`, i.e. its own "Ask staff to confirm" switch is on and this person hasn't
  pressed "I've read this"), same place (first group), always all of them (never paged). Only Announcements ask, so it
  shows under All notices and the Announcement filter; any other filter keeps today's amber banner ("2 notices are
  waiting for your confirmation." + "Show all").
  - *Heading* (a real heading, not the eyebrow — this group asks something of the person): `<h2>` **"Action required"**
    17 / 800 `#0f172a`, line-height 1.3, tracking −0.01em · 8 · an **amber count pill** — the number of cards, 12 / 800
    `#b45309` on `#fffbeb`, `1px #fcd34d`, 20 high, `minWidth` 20, `padding: 0 6px`, radius 999, tabular, `aria-hidden`;
    the `<h2>`'s `aria-label` reads "Action required, 2 notices to confirm" (as built; "1 notice"). As the first group, its
    line carries Drafts / Past notices at the right (`HeadingLine`, baseline-aligned). 12 below it the first card.
  - *Card, one per notice* (12 apart; the group ends 24 above the next): white, `1px #eceef2`, radius 16, padding 16, no
    shadow (`cardStyle` look). The whole card is **one `<button>`** (as `NoticeRow`) opening the notice
    (`rows.openKeepingPlace` → `/teachers/:id/notices/:noticeId`, where "I've read this" ends the reading). Inside:
    - top row: the kind's tile (`CategoryTile` 44, icon 18 — Announcement `faBullhorn` teal) · 12 · the meta line,
      centred on the tile: **"Announcement · Posted 1 Dec"** 13 / 600 `#64748b` ("Posted today", "Posted yesterday" —
      `whenLabel`, lower-cased after "Posted"; edited since: "Edited 2 Dec" in place of "Posted …"). No unread dot — every
      card asks the same thing, and reading happens on the way to confirming;
    - 12 below: the **title** 20 / 800 `#0f172a`, line-height 1.25, tracking −0.01em, wraps, at most 3 lines then "…"
      (`-webkit-line-clamp: 3`; the full title is on the notice);
    - *(the "Effective 5 Jan" line from the mock-up is left out — whether notices get an "Effective from" date is open
      with the user. If yes: 4 below the title, `faCalendarCheck` 13 `#64748b` + "Effective 5 Jan" 14 / 700 `#334155`
      ("Effective today" on the day); the same date joins the reading view's time line, and the form gets the field
      after "Ask staff to confirm".)*
    - 16 below: **"Review notice"** + `faArrowRight` 13 (8 apart), 15 / 700 `#7c3aed` on `#f5f3ff`, radius 12 — a
      `<span>` that looks like a button (the card is the button; never a button in a button). Phone: full width, 44 high,
      centred. Wider: hugs its text, 36 high, `padding: 0 16px`, at the left edge under the title. Tinted, never filled: the
      page's one filled action stays New notice (posters), and three cards mustn't make three filled buttons.
    - No preview line, no attachment count, no poster counts — the reading view has them.
  - *Press / hover:* on pointer-down the card tints `#faf5ff` and the button-look `#ede9fe` (a full-width card: tint, no
    scale — §3 "Press"); hover (`@media (hover: hover)`) changes only the button-look to `#ede9fe` — the card itself never
    changes on hover (user's rule). Focus: `2px solid #7c3aed`, offset 2, on the card.
  - *Accessibility:* the card's name "Review notice: New pick-up procedure from 5 January" (`aria-label`), the meta
    line as its `aria-describedby`.
  - *States:* loads and fails with the board (its skeleton, its error card). None waiting → the group is left out, no
    placeholder. Confirmed and back → the board refetches and the card is simply gone (no exit animation). Same at every
    width (the 640 column on desktop).
  - *Build:* `noticeDisplay.ts` `boardGroups` label "To confirm" → "Action required"; `NoticeParts.tsx` `NoticeGroups`
    draws group `confirm` with the heading and an `ActionCard` per item instead of `cardStyle` + `NoticeRow`.
  ```
  Phone 390
  Notices  [All notices ▾]
  Action required (2)                         Past notices
  ┌──────────────────────────────────────────────┐
  │ [tile]  Announcement · Posted 1 Dec          │
  │                                              │
  │ New pick-up procedure from 5 January         │   20 / 800, up to 3 lines
  │                                              │
  │ ┌──────────────────────────────────────────┐ │
  │ │           Review notice  →               │ │   tinted, 44, full width
  │ └──────────────────────────────────────────┘ │
  └──────────────────────────────────────────────┘
  ┌──────────────────────────────────────────────┐   12 apart
  │ [tile]  Announcement · Edited 2 Dec          │
  │ Fire drill moved to Thursday                 │
  │ ┌──────────────────────────────────────────┐ │
  │ │           Review notice  →               │ │
  │ └──────────────────────────────────────────┘ │
  └──────────────────────────────────────────────┘
  NEW STUDENTS · PINNED · UPCOMING EVENTS · SCHOOL VISITS · LATEST
  ```
  *Upcoming events on the board* (user, 2026-12-30: "move this upcoming event to notice … always pin on the board for the
  upcoming 2 events. so everyone knows" — *designed 2026-12-30, not built*; rules: BA). Home's Upcoming events card
  (`ComingUpCard`) leaves Home; the board holds them.
  - *Where:* their own group **"Upcoming events"**. Board order (user, 2026-12-30: "Waiting confirm > New enrolment > HR
    pinned > Event > School visits > Latest"): **Action required → New students → Pinned → Upcoming events → School visits →
    Latest**. Never more than 2 rows (≈ 140 px). Not inside Pinned: HR pins and unpins, an event can't be unpinned, and
    "Pinned" is a notice's status pill.
  - *Which:* the **2 soonest Confirmed events** this person is in that haven't ended (on now counts), soonest first — from
    the board's own events (`BoardEvent`, `status` CONFIRMED, `lastDay` ≥ today, by `firstDay` then `startMinute`), no
    query of its own. **Events never show in Latest** (user, 2026-12-30: "The upcoming 2 events always show in its own
    category, so in the latest no need to show the event") — on the unfiltered board an event is only ever one of these
    two; the rest are under the Events filter and, once ended or cancelled, in Past notices. The group holds **only the
    next 2 Confirmed** events, as the server builds it; a cancelled event is told by its cancellation bell and shows under
    the Events filter (tile `off`, "Cancelled" line) — never on the unfiltered board (settled 2026-12-30).
  - *Row:* `EventRow` as it is (dot gutter, 36 px tile, title, countdown line, "Changed", chevron, opens the event page)
    with the tile in **`accent`** (`today` on the day) — the look the user knew from Home, telling these two from Latest's.
  - *"See all":* only with 3 or more upcoming, a last row in the card — "See all 5 events" 14 / 700 accent, left edge on the
    titles' (`padding: 0 14px 0 78px` — 6 + gutter 16 + 8 + tile 36 + 4 + 8), `faChevronRight` 13 `#94a3b8` at the right as a row's, ≥ 44 high, hairline above,
    a `<button>`. It **pushes** the Events view (Back, or "Show all notices", returns to the whole board). In the Events
    view the group shows **every** upcoming event, no "See all" row. Not on the heading
    line: when it's the first group that line carries Drafts / Past notices, and three links don't fit at 390.
  - *None:* the group is left out, no placeholder. The Events view with none: "No upcoming events." (cancelled ones not
    yet past, if any, show under it as `EventRow`s with the `off` tile instead). **Upcoming events switched off in
    Settings → the group goes and the events show in Latest** at their posting time (user, 2026-12-31 — replaces
    "only the pinned group goes"), still as `EventRow`s with the group's lilac `accent` date tile (never the grey `upcoming` one); then Past notices. Loads and fails with the board.
  - Same at every width (the 640 column on desktop). HRMS → Staff notices (HR's own list) never shows it — events are
    managed in Operation → Upcoming Events.
  ```
  Phone 390                   (Action required, New students, Pinned above, when there are any)
  UPCOMING EVENTS                       Past notices
  ┌────────────────────────────────────────────┐
  │ • [JAN] Parents Briefing (N2, P1 & P2)   › │
  │   [ 2 ] In 3 days · Saturday               │
  │──────────────────────────────────────────── │
  │   [JAN] Chinese New Year celebration     › │
  │   [31 ] In 32 days · Sunday                │
  │──────────────────────────────────────────── │
  │         See all 5 events                 › │   only with 3+
  └────────────────────────────────────────────┘
  SCHOOL VISITS · LATEST …
  ```
  *New enrolments pinned* (user, 2026-12-30: "new enrolment should disappear after 3 days, but still show in the latest
  (follow the timestamp)" — *designed 2026-12-30, not built*; rules: BA). A group **"New students"** right after Action required:
  the school-news posts still in their pin period (Settings → Staff notices "Pin for", default 3 days), newest first, all
  of them (a few a week; never paged). Rows are today's `SchoolNewsRow` unchanged (tint, heart tile, whole text, Hide, the
  badge pop, seen when drawn). When the pin period ends a post becomes an ordinary **Latest** row at its posting time —
  same row look, never in both groups — until "Keep in Latest for" has passed, then it goes to Past notices. Heading: the eyebrow "New students" (11 px 800 uppercase `#64748b`), as every group;
  as the first group its line carries Drafts / Past notices. None pinned → no group. The New students view: this group headed **"Pinned"** (never
  the view's own name again), then the older posts under "Latest"; nothing → the empty card "No new students yet.". New enrolments switched off →
  no group and no posts (hide existing — BA). Same at every width.
  ```
  Phone 390
  Action required (2)                   (when any)
  NEW STUDENTS                          Past notices
  ┌────────────────────────────────────────────┐
  │ ▓ [tile♥] Welcome to K2 Bumblebee!          │  tinted rows, as today
  │ ▓         That's 3 new enrolments in …      │
  └────────────────────────────────────────────┘
  PINNED · UPCOMING EVENTS · SCHOOL VISITS · LATEST
  ```
  *Notice kinds* (user, 2026-12-30: categories are the system's only; HR notices get one, "Announcement" — *designed
  2026-12-30, not built*; rules: BA). The school no longer keeps a list: **Settings → Notice categories goes** (its address
  redirects to Settings → Staff notices), with its pop-up, icon picker and colour field. The kinds are fixed in the app —
  name, icon, colour — and keep today's look (`CategoryTile`, its sizes; meta line "Announcement · Today"). Ids (in
  `?category=`): the key column.

  | Kind | Key | What | Icon | Colour |
  |---|---|---|---|---|
  | Announcement | `ANNOUNCEMENT` | every HR notice (was General — same look) | `faBullhorn` | teal `#14b8a6` |
  | Events | `EVENTS` | school events | `faStar` | pink `#ec4899` |
  | School visits | `SCHOOL_VISITS` | booked visits (date-tile rows; no kind tile on the row) | `faDoorOpen` | blue `#3b82f6` |
  | New students | `NEW_STUDENTS` | school news | `faChildren` | lime `#84cc16` |
  | Team pool | `TEAM_POOL` | a month's team pool published | `faSackDollar` (Home's My pay tile) | amber `#f59e0b` |
  | Annual bonus | `ANNUAL_BONUS` | a month's annual bonus published (2026-12-31; Settings switch "Annual bonus published", after Team pool's; the row "July’s annual bonus is published" → the staff Annual Bonus page, `?from=notices`) | `faAward` — not `faGift` (My rewards), `faTrophy` (Ranking tab) or `faStar` (Events) | emerald `#10b981` — not `#a855f7` (Competitions') |
  | Competitions | *later* | new competition, winners | `faFlagCheckered` (§5 Staff competitions) | purple `#a855f7` |

  - *No filter — one-kind views* (user, 2026-12-31: "remove the filter"; *built on dev; reviewed 2026-12-31, its five fixes
    re-checked and passed the same day* — `TeacherNoticesPage.tsx`
    `ViewLine`, `noticeDisplay.ts`). The board has **no filter pill**. A one-kind view opens only
    from "See all N events" (pushes; Back returns) and Home's School news card (`?category=`); nothing else filters.
    - *View line* (under the "Notices" title): `CategoryTile` 28 round + the kind's name 20/800 plum, −0.01em, wraps;
      at the right **"Show all notices"** 14/800 `violetText`, `kc-press-text`, 44 high on a phone (28 desktop) — back to
      the whole board (a Back when the view came from it). Screen readers hear "Showing only Events". 24 below (12 when
      the banner follows).
    - *Waiting banner* (a confirmation never hides silently, BR-NB-58): amber (`#fffbeb`, `1px #fcd34d`, text
      `#78350f`, icon `faCircleExclamation` `#b45309`), radius 12, padding 12, 24 below. "1 notice is waiting for your
      confirmation." + **"Show it"** / "2 notices are waiting for your confirmation." + **"Show them"** (44 high) — the
      whole board, focus on the first Action required card.
    - *Empty view:* one `StaffStateCard` with the **kind's own tile** in `iconSlot` (`CategoryTile` 56 round, the kind's
      colours, as the view line's) and its line — "No announcements." · "No upcoming events." · "No school visits booked." · "No new
      students yet." · "No team pool news." — with **"Past notices"** as the card's secondary action (no heading row with a
      lone link above it). No second "Show all notices" (the view line has it).
    - *In a view, a group never repeats the view's name*: the New students view heads its pinned posts "Pinned".
  - *The notice form* (HRMS and the staff app): the Category field, "Manage categories" and the starting-values caption go.
    Title → Text → Photos and PDFs → Who it’s for → Pin to the top / Ask staff to confirm → Show until. The reading view keeps
    its top row (Announcement tile 28 + name, then the pills).
  - *HRMS → Staff notices:* the "All categories" pill goes, and the rows' 24 px tile and "General ·" — every row is an
    Announcement, so the attribute is gone (not a filter with one choice; the 0–1 rule doesn't apply). Meta "Everyone · 9 of
    12 read".
  *A team pool published* (on the board, Latest; *designed 2026-12-30, not built*; month only, never an amount — user):
  `NoticeRow`'s frame — the dot gutter kept but **always empty** (never unread, nothing in the Notices badge: the bell
  already tells staff — user, 2026-12-30), title 600 `#334155`, Team pool tile 36, title **"July’s team pool is published"**
  (the month in full; *built 2026-12-31 (ADR 0092, BR-NB-119 / 153):* the year added whenever the month isn't in the
  reader's current Malaysian year, worked out by the server on each read (`publishedText`) — "December 2026’s annual bonus is published" seen in 2027; the Annual bonus row the
  same), the line under it **"See My Pay."**, meta "Team pool · Today", chevron. **The title wraps, never ellipsised**
  (`PoolRow`, unlike `NoticeRow`): the longest, "September 2026’s annual bonus is published", is 2 lines at 320–390
  (measured 2026-12-31). Past notices keeps both kinds' rows of any year (built 2026-12-31); an older row opens its
  own period (`boardPoolLink`: Annual bonus `…/annual-bonus?year=2026&from=notices`; the bells link the same period). The whole row opens
  `/teachers/:id/my-compensation/pools?quarter=2026-Q3&from=notices` (the month's quarter; `from=notices` keeps the Notices
  tab lit, Back returns to the board). **Only the latest published month**, one row in Latest at its publishing time
  (a newer month replaces it), for "Keep in Latest for", then Past notices; its month taken back → the row goes.
  *Latest and Past notices* (user, 2026-12-30: "allow user to set how long to show in latest, default it to 1 week unless
  it's pinned, then the rest go into past notice" — *designed 2026-12-30, not built*): **one setting for all of Latest**
  (Settings → Staff notices "Keep in Latest for", default 7 days) — HR notices that aren't pinned, enrolment news after its
  pin period, the Team pool row. HR-pinned notices stay in Pinned until unpinned; notices waiting for this person's
  confirmation stay in Action required until confirmed. Older items go to **Past notices**, which now also lists enrolment
  news and Team pool rows: the board's own rows, read-only — no unread dot, no heavier title, no badge pop, no Hide; a
  Team pool row still opens My Pay (it's a link, not an action). **Every Past row reads the same way** (review
  2026-12-30): no row is unread there (events and HR notices too — an archive has nothing waiting), and every row's
  meta line ends in **"Ended 23 Dec"** — the day it left the board, which is the list's order (most recently ended
  first) — so the dates down the list always run newest to oldest ("New students · Ended 23 Dec", "Team pool · Ended
  23 Dec", "Announcement · Ended 13 Dec", events "Ended Fri 18 Dec"). The notice form **keeps "Show until"**: a new notice's
  date starts at today + "Keep in Latest for" and the poster may make it longer or shorter (settled 2026-12-30).
- **Settings → Staff notices** (*designed 2026-12-30, not built* — the one place for what goes on the board; Employee
  Relations; Notice categories and the Students group's School news item go, their addresses redirect here — the hub loses
  two items). Title "Staff notices" → `SettingsNote`: "Pinned notices, and notices waiting for confirmation, stay on
  the board. New student posts show the class and start date, never the child’s name." → card 1: "Keep in Latest for [7]
  days [Save]" (the number-of-days pattern; Save on whenever valid; older items move to Past notices) → 24 → "On the board" (13 px 700 `#334155`, 8 below) → card 2, rows
  split by hairlines, each ≥ 52 px (44 tap on a phone), `padding: 12px 8px 12px 16px`: the kind's tile 24 · label 14 / 600
  `#0f172a`, one line, **no hint** · `RowSwitch` (indigo; `aria-label` = the label). Rows: **New enrolments** · **Team pool
  published** · **Booked school visits** · **Upcoming events** · (*later* **Competitions and winners** — no row until it's
  built). Under New enrolments, only while it's on, its "Pin for [3] days [Save]" row (the New students group's pin
  period), indented to the label (52 px) — the old hint goes. Every switch is the page's people's (notice posters +
  admins, user 2026-12-30), so none is ever disabled here. A switch saves at once, no toast, no question (off is undone
  by on); failed → it goes back + toast "Couldn’t switch off Team pool published." Upcoming events off takes away only
  the pinned group.
  ```
  Staff notices
  (i) Pinned notices, and notices waiting for confirmation, stay on the board. New student posts show …
  ┌───────────────────────────────────────────────────────────┐
  │ Keep in Latest for   [ 7 ] days  [Save]                    │
  └───────────────────────────────────────────────────────────┘
  On the board
  ┌───────────────────────────────────────────────────────────┐
  │ [tile] New enrolments                              (●  )   │
  │        Pin for [ 3 ] days [Save]                           │
  │─────────────────────────────────────────────────────────── │
  │ [tile] Team pool published                         (●  )   │
  │ [tile] Booked school visits                        (●  )   │
  │ [tile] Upcoming events                             (●  )   │
  └───────────────────────────────────────────────────────────┘
  ```
- **"Was" — what something was before** (built — school events; reuse for any change staff must not miss): the new value in
  full, and under it, 13 px `#64748b`, "Was ~~old value~~" (`<del>`), **one line per fact that changed** (date, time, place) —
  never a separate box. "Was" is a visible word, so it is never strike-through alone, and it is read once (no second
  screen-reader-only "Was"). Only the latest change is shown; earlier ones live in the managers' history.
- **A Home card that lists a few dated things** (*leaves Home — its events go to the board's Upcoming events group, designed
  2026-12-30, not built; the pattern stays for the next dated list on Home*) (built — "Upcoming events" in the code, "Coming up" here, `teacherHome/ComingUpCard.tsx`, BR-EV-26/27; after
  School news): the Home `SectionHeader` with "See all" (`SectionLink`, 14 px 700, 44 px) at its right, opening the board
  filtered to Events; one card (`HOME_CARD`: white, `1px #eceef2`, radius 18, a faint `0 1px 3px` shadow) with hairline rows; each row one `Link` (≥ 64 px,
  chevron) to the item with `?from=home`, so Home stays the lit tab. A **date tile** leads (`EventDateTile` at 44 — §4; the
  board's event rows use the same tile at 36): `accent`, or `today` (violet) on the event's own day(s), with the countdown
  word beside it (never colour alone). Title 15 px 800; then the countdown 13 px (400; 700 accent on the day) ("In 13 days" `#64748b`;
  "Today" / "On now · Day 2 of 3" accent) · detail (`countdownDetail`: "Mon, 9:00 AM" / "Saturday" / "Sat – Mon") and an amber "Changed".
  Nothing while loading, on an error, or with none — the card simply isn't there.
- **A category's look** (notice categories; the shape to reuse for any item that has an icon *and* a colour) — built in
  (`staffNotices/CategoryTile.tsx`, `categoryTone`; used in Settings, the board, the notice, the form and HRMS — not the read list, whose title already names the notice):
  a **tile**, never a dot or a pill: rounded square (radius ≈ 28 % of its size), background `color-mix(in srgb, C 14%, white)`,
  icon `color-mix(in srgb, C 70%, #0f172a)` (≥ 3:1 on the tile for every palette hue — the raw 500-shade isn't). Sizes: 44 / 18
  on Home's school news (with `strong`, school news only), 36 px / icon 15 in a board row, 28 / 13 on a reading card, 24 / 12 in a settings row, table, form field or menu, 20 / 11 in a
  filter pill. Always
  with the name beside it, in text colours (never the category colour) — the colour alone never says the category. It is
  never shaped like a status pill, so a red "Health & safety" can't read as a problem. *With fixed notice kinds (designed
  2026-12-30, not built) the colours come from the kinds table in §5 "Notice kinds", not from Settings; the tile, its sizes
  and `categoryTone` stay.*
- **A staff-app reading view** (one notice, `staffNotices/NoticeDetailPage.tsx` — built; `StatusPill`,
  `NoticeText`, `NoticeFiles` in `NoticeParts.tsx`): the
  item is **one white card** (radius 16, `1px #eceef2`, padding 20 phone / 24 wider) on the page's violet wash, never text
  straight on the grey. Inside, in order: the top row — the category (28 px tile + name 14 px 700 `#334155`)
  then the status pills (only those that apply: "To confirm" amber `#fffbeb` / `#b45309` +
  `faCircleExclamation`; "Confirmed" green `#ecfdf5` / `#047857` + `faCircleCheck`; "Pinned" `#f1f5f9` / `#475569` +
  `faThumbtack`; "Ended 31 Dec" neutral — 12 px 700, 24 px high, radius 999), wrapping → title 22 px 800 `#0f172a` → the
  time line ("1 Dec, 3:27 PM · Edited 2 Dec", 13 px `#64748b`, 6 below the title; no poster — user, 2026-12-01)
  → hairline → body 17 px / 1.55 `#334155` (15 px wider), paragraphs on blank lines 12 apart → photos → PDF rows
  → hairline → the one action ("I've read this", full width, 48 px) **inline at the end**, after the reading — never a sticky
  bar that invites confirming unread. Done = that footer becomes "You confirmed this on 1 Dec, 3:40 PM." (green, check).
  Links stay inline but read as their address without "https://" or "www." (cut at ~32 characters with "…"), accent, 1 px
  underline, `faArrowUpRightFromSquare` at 0.75 em after them; the full address is the `title`. A PDF is a row: 36 px
  `#f1f5f9` tile with `faFilePdf` `#475569` (not red — red means a problem), name 15 px 600, "PDF · 1.2 MB" 12 px, the open
  icon at the right. What only the manager sees (the "9 of 12 confirmed" summary) sits **above** the card as one tappable row. At desktop
  width the ⋯ sits at the card's top right: in the top row (category and pills), or in the title row when that row is
  empty — never in a row of its own.
  *A school event's reading view* (built — `schoolEvents/TeacherEventPage.tsx`, `/teachers/:id/notices/events/:eventId`): the
  same one card. Top row: Events tile (28) + name, then the pill that applies (Changed amber `faClockRotateLeft` · Cancelled
  red `faBan` · "Ended 14 Dec" neutral `faClock`) → title 22 px 800 → for Cancelled a tinted band with no border (radius 12,
  `#fef2f2`, red `faBan`): bold "Cancelled." + the reason → the facts, icon-led (`faCalendarDays`, `faClock`, `faLocationDot`, `faUser`
  "Ask Aisyah"; 14 px `#64748b` icons, 8 apart), at the reading size (17 px phone, 15 wider), each with its "Was" line when it
  changed; under the date its countdown (13 px 700, accent on the day). A stopped event shows only its struck-out date. A
  fact with no value is left out. Then a hairline and the details (`NoticeText`). No footer, no ⋯ — managing is on the
  desktop.
- **How-To Guide page — reading one guide** (*designed 2026-12-30, not built*; the user's mock-up: "this is a good new
  ui"; `operations/SopTemplateStepsPage.tsx` + `guideView/*`, `guidePhotos/StepPhoto.tsx`; rules `how-to-guides.md`).
  Opened from the Guides tab (`/operations/sops/:id?app=teacher`). The reading view only — a manager's edit mode (pencils,
  Add step, drag, the step panel) is unchanged.
  - *What the data has:* the guide's `title`, `goal` (shown as **Purpose**; may be empty), `videoUrl` (may be empty),
    `currentVersion`, `updatedAt`; its steps — `section` (a name; order from Settings → Sections), `title`, `detail`
    (lines; a line starting "-" is a bullet), one `imageId` at most, `linkedTemplateId`. Nothing in the mock-up lacks data.
    Names show **as typed** ("Pre-shift Preparation"), never re-cased.
  - *Phone (staff app), top to bottom* — 16 px gutters (not 12), on the violet wash, `TEACHER_CONTENT_TOP` above:
    ```
    ‹                                  (☆)(⋯)   ← top bar: back · star · ⋯ (glass circles)
    Picking                                     ← h1
    [  Full  | Steps only ] [ All sections  ⌄ ]
    ┌ ◎ Purpose  Pick the correct items and   ┐ ← Full only; left out when empty
    └ quantities for each task.               ┘
    ▶ Watch video                               ← only when there is one
    Pre-shift Preparation  3               ⌃    ← section header = a button
    ┌──────────────────────────────────────────┐
    │ (1) Tool Preparation                      │
    │     PDA, picking cart, pen, marker…       │
    │ ──────────────────────────────────────── │
    │ (2) Equipment Preparation  …              │
    └──────────────────────────────────────────┘
    Main Process  6                        ⌃
    …
            Last updated 25 Sept 2026 · v1
    ```
    - **Top bar:** back (as built) · the **star** and the ⋯ as two glass circles in `#teacher-topbar-right-slot`, each
      in its own 44 × 44 box (32 px circle, the back chevron's glass), star left of ⋯, no overlap. Star `faStar` 16,
      `#d97706` on / `#64748b` off (not `#94a3b8` — an icon button needs 3:1), `aria-pressed`, label from
      `FavoriteStarButton`; toast "Added to favourites" / "Removed from favourites" as today. A guide open only through
      training has **no star** (BR-GUIDE-9) — the ⋯ alone. Collapsed on scroll, the centred title stays "Picking - Main
      Process" (as built).
    - **Title:** h1 22 px 800 `#0f172a`, line-height 1.25, wraps (never "…"), 16 below it. The identity card goes: no
      card, no gradient, no icon tile, **no category dots** on the phone (the user, 2026-12-30: "Remove on phone"; they
      stay in the library and on desktop — finding guides by category is the library's job).
    - **Controls row** (*revised 2026-12-30* — half-and-half cut the bold "Steps only" to "Steps o…" at 390): 8 apart,
      44 high, `flexWrap: 'wrap'`, 8 between wrapped rows. The segmented control takes **its own width** — its labels'
      widest bold width (`flex: '1 0 auto'`, ≈ 180 at 390) — and the dropdown the rest (`flex: '1 1 160px'`,
      `minWidth: 0`; a long section name takes the "…", its full name is in the native list). Under 160 left for the
      dropdown (a 320 phone) it drops to a full-width row of its own and the control fills the first. Never cut a
      segment label. Left: the shared
      `SegmentedControl` (`components/common`, `accent="#7c3aed"`, `ariaLabel` "How much to show") with **Full** · **Steps
      only** — text only (the `faBars` / `faListUl` icons go; `StepsViewToggle` is replaced). Right: the section
      dropdown (below). 16 under the row. The choice is **remembered per device** (`useStepsCollapsed`,
      `kc-guide-steps-only` — as built); switching resets opened steps (as built) and never scrolls the page.
    - **Section dropdown** (`SectionSelect`, restyled; a filter, so a dropdown — sections can be many): the "select that
      hugs its text" frame — white, `1px #e2e8f0`, radius 10, 44 high, padding `0 12px 0 14px`; the chosen name 15 px 700
      (`#0f172a` for "All sections", `#7c3aed` when one section is picked — the words say it too), "…" when long, then
      `faChevronDown` 10 `#64748b`; the real `<select>` invisible over the frame (`font-size: 16px`), so the phone's own
      picker opens (system UI — not one of ours, so the no-bottom-sheet rule isn't touched). Options: "All sections · 13",
      then each section "Main Process · 6" in Settings order. **Always shown** (never hidden, §6): one section → still
      pickable, plus a last disabled option "Only one section in this guide"; no steps → disabled (`#f8fafc`, text
      `#64748b`, `cursor: default`), `aria-describedby` the empty state's line. Picking a section shows only that
      section's header and card; "All sections" brings the rest back.
    - **Purpose callout** (Full only — Steps only is the compact view for someone mid-task): white `#ffffff`, `1px solid
      #ddd6fe`, radius 12, padding `12px 16px` (revised after the build: the wash now settles to `#f5f3ff`
      (`TEACHER_PALE`), so a `#f5f3ff` panel vanished into the page); `faBullseye` 14 `#7c3aed` + "Purpose" 15 px 800 `#6d28d9`, then the goal run in on
      the same line, 15 px / 1.5 `#334155`, wrapping under the label. **No goal → no callout** (the italic "No purpose
      statement yet." goes for readers). 24 under it.
    - **Video:** only when `videoUrl` is set, under Purpose (Full only): a text link `faCirclePlay` + "Watch video" 15 px
      700 `#7c3aed`, 44 high, opens in a new tab. The "No video" line never shows to readers. 24 under it.
    - **Section header:** a `<button>` the full width, 44 high, `aria-expanded`, `aria-controls` its card: name 17 px 800
      `#0f172a` · 8 · count 13 px 700 `#64748b` tabular · chevron `faChevronUp` (open) 12 `#64748b` at the right in a
      44 box. Tap = collapse / expand that section's card. 24 above each header (the first sits 0 under what's above it,
      which already gives 16 or 24), 8 under it. Open on arrival; not remembered (a visit's state). Collapsed: the header
      stays, the card goes. Scroll-spy refs stay on the header.
    - **Section card:** white, radius 16, `1px #eceef2`, no shadow, overflow hidden. **No rotating section colours** —
      `SECTION_ACCENTS` goes on every width; one accent.
    - **A step, Full — dense** (*revised 2026-12-30, not built*; the user, on Picking › Main Process at 390: "like this
      is wasting some space, got better ui design" — the body hung 52 in under the number, ~290 px of text in a 358
      card). **No hanging indent: the number sits inline with the title, the body runs the card's full inner width
      under both** (334 px at 390, +15 %).
      - Step padding **12** all round (was 16). Hairline between steps `1px #f1f5f9`, inset **12** both sides.
      - Title row: `display: flex; alignItems: flex-start; gap: 8` — chip 24 × 24 (`#f5f3ff`, 12 px 800 `#7c3aed`,
        tabular), `marginTop: -1` so it centres on the title's first line; title 16 px 700 `#0f172a` / 1.35, wraps.
      - Detail **under the row, from the card's padding edge** (not the title's): 15 px / **1.45** `#475569`, 4 under
        the title row; paragraphs **4** apart (was 8); a bullet list `paddingLeft: 18`, disc markers, items 2 apart, 4
        before / after a paragraph (`renderDetailLines` look `{ list: { margin: '0 0 4px', paddingLeft: 18 }, para:
        { margin: '0 0 4px' } }`, list items `marginTop: 2` from the second). `.guide-detail > :last-child` keeps 0.
      - Section header, card and the 24 between sections unchanged.
      - In `ReaderSection.tsx` `ReaderStep` (the `!collapsed` branch): the outer `div` becomes `padding: 12` with no
        flex; inside it a flex row `{chip}{title}`, then `{body}`.
    - **A step, Steps only:** the row is a `<button>` (title + chevron only — never the whole card, so links inside stay
      their own targets): min 52 high, padding `14px 4px 14px 12px` (left 12 to match Full), chip + title 16 px 700, `faChevronDown` / `faChevronUp` 12
      `#64748b` in a 44 box at the right (`StepOpenButton` folds into the row button), `aria-expanded`, label "Show details
      of “Tool Preparation”". Open → the same body as Full under the row, **full width too: padding `0 12px 12px`**
      (was `0 16px 16px 52px`), `marginTop: -8`, so the body sits 6 under the title as in Full. Several may be
      open at once. A step with nothing more (no detail, photo or link) has no chevron and isn't a button. Hairline inset 12.
    - **Step photo** (*revised 2026-12-30, not built* — the 4 : 3 violet panel letterboxed portrait photos into wide empty
      bands): **the photo at its own shape, no panel, no band.** 8 under the text (was 12).
      - `<img>` `display: block; width: auto; height: auto; maxWidth: 100%; maxHeight: 220` (phone; desktop
        `maxWidth: 360; maxHeight: 270`), radius 10, never cropped, never upscaled, **left-aligned** (the text's edge).
        So a landscape photo fills the width (16 : 9 → 334 × 188; 4 : 3 → 293 × 220) and a portrait one is a 220-high
        picture at the left (3 : 4 → 165 × 220) with plain card white beside it — no coloured band.
      - A hairline so white photos keep an edge: `boxShadow: inset 0 0 0 1px rgba(15,23,42,0.06)` on the button.
      - The `<button>` hugs the image (`display: block; width: fit-content; padding: 0; border: none; background:
        none; borderRadius: 10; overflow: hidden; position: relative; cursor: zoom-in`), label "Open photo: Tool
        Preparation" → `PrivateFileViewer` full screen (as built). **Tap hint**: a 28 circle `rgba(15,23,42,0.55)` with
        `faExpand` 12 `#fff`, 8 in from the bottom-right corner, `aria-hidden` — the photo reads as tappable, and full
        screen is where detail is read.
      - Loading / failed keep a box (the size isn't known yet): width 100% (`maxWidth` as above), **height 160**,
        `#f8fafc`, radius 10 — nothing for 250 ms, then `faSpinner` + "Loading photo…" 13 `#64748b` centred; failed:
        `faCircleExclamation` + "Couldn’t load the photo." + a "Retry" text button (44) — the `usePrivateFileUrl`
        pattern (§4). The 160 box gives way to the photo when it loads (a reading view; accepted).
      - One component for every place it shows: `guidePhotos/StepPhoto.tsx` `StepPhotoPanel({ imageId, alt, maxWidth?,
        maxHeight? })` — the reader (`ReaderSection.tsx:72`, defaults 100% / 220) and the manager view
        (`ManagerSteps.tsx:158` phone, `:215` desktop with `maxWidth={360} maxHeight={270}`).
    - **Linked guide:** 12 **visible** under the text (after the photo) — the gap you see between the last line and the
      link's letters, not the box's margin: the 44 box already holds ≈ 12 above its 15 px line, so `marginTop: -8`
      (with the text's own 4 bottom margin), `marginBottom: -12` (cancels the box's space below). A link "Open “Packing”" 15 px 700 `#7c3aed` +
      `faChevronRight` 10, 44 high, to the guide with `?app=teacher` kept. Only when the reader may open it (BR-GUIDE-18 —
      as built, via the reader's own guide list).
    - **Foot:** 24 under the last card, "Last updated 25 Sept 2026 · v1", 12 px `#64748b`, centred (11.5 today). Then the
      nav space.
  - *⋯ menu* (as built: a popover under the ⋯, **never a bottom sheet**): Copy link · Download PDF · Poster · separator ·
    **Suggest an improvement** (one name at every width — "Suggest an edit" goes). Icons take the text colour `#475569`
    (not violet), 14 wide, 8 to the verb; items 48 high. Closes on outside tap and Escape. Training-only guide: no
    Suggest — and no "Suggest an improvement" in the no-steps state either (the user, 2026-12-30: "No, keep it hidden";
    BR-GUIDE-16 needs the business-analyst to match).
  - *States:* guide loading → `LoadingSpinner` after 250 ms (`useDelayedFlag`; today at once). Guide failed → "Couldn’t
    load this guide." + Retry; hidden or gone → "How-To Guide not found" + "Back to How-To Guides" (both as built — keep).
    Steps loading → the title, controls and Purpose show; the spinner (after 250 ms) where the sections go. **Steps
    failed** (*today shows "No steps configured…" — wrong*) → a white card radius 16, padding 24, centred:
    `faCircleExclamation` 20 `#64748b`, "Couldn’t load the steps." 15 px 700 `#0f172a`, Retry (outline, 44). **No steps**
    → the same card: "No steps yet." 15 px 600 `#475569`; under it, for someone who may suggest, "Suggest an
    improvement" (outline, accent, 44). No "filtered to nothing" case: the dropdown lists only sections with steps.
  - *Motion:* chevrons rotate 180° (transform, 200 ms ease); an opened body / section card fades in (opacity 0 → 1,
    150 ms) — no height animation. `prefers-reduced-motion`: no rotation or fade, the icon swaps.
  - *Desktop* (≥ 768, admin chrome — indigo `#5a67d8`, system-ui 13, macOS rules): keep the one document card and the
    two-column table (Step · Operation details & standard — it mirrors the printed SOP). Changes:
    - Title row: icon tile · title · v1 · star (28 box) · then at the right **[Suggest an improvement]** (outline, 32) +
      **⋯** (32, `title` "More actions") holding Copy link · Download PDF · Poster — and for managers, after a
      separator, Edit · Duplicate this guide… · separator · Delete (red). Four buttons in a row become one + ⋯.
    - Purpose: the same callout (`#eef2ff`, no left bar), left out for readers when empty; video link only when set
      (managers in edit mode keep the add / edit row).
    - The "Steps · 13 steps across 3 sections" heading goes for readers (edit mode keeps its Add step row).
    - The **section pills go** (sections can be many): the controls row is `SegmentedControl` (36, 240 wide) + 8 + the
      section dropdown in the filter-bar look (§4 "A filter bar": prefix "Section", value "All" / the name, 36).
    - Section header rows: name 14 px 700 `#0f172a` + count 12 px 700 `#64748b`, no coloured bar, no capitals; the row is
      a button (chevron 12 in a 28 box at the right) that collapses its steps. Number chips `#eef2ff` / `#5a67d8`.
  - *Build order* (each piece shippable): 1. Steps-failed state + delayed spinners. 2. One accent: `SECTION_ACCENTS`
    out, chips and headers neutral, both widths. 3. Controls row: `SegmentedControl` for Full / Steps only, the
    restyled always-shown section dropdown (phone 44, desktop filter pill); desktop pills out. 4. Phone header: identity
    card out, h1 on the wash, star into the top-bar slot, Purpose callout, video row, empty lines out. 5. Phone sections:
    collapsible headers, one card per section with hairline rows, Steps-only row buttons, photo panel, linked-guide link,
    motion. 6. ⋯ menus: phone icons neutral + "Suggest an improvement"; desktop's three buttons into the ⋯. 7. Empty
    state copy + Suggest button. Check at 390 and 1440 with a guide that has a step photo and a linked step (none on dev
    today — add one).
- **Pick an item that has an icon from a fixed set** (notice categories — built: `settings/NoticeCategoryModal.tsx`, set and
  groups in `staffNotices/noticeIcons.ts` `pickableIconGroups`; *its only user goes with Settings → Notice categories —
  designed 2026-12-30, not built; keep the pattern for the next icon picker*): tiles of 40 px (44 on a phone), never a dropdown, **one
  wrapping row per meaning group, no headings** — 8 px between tiles, 12 px between groups; at most 7 a group, so a group
  fits one phone line (7 × 44 + 6 × 8 = 356 px). Groups, in order: **Notices** (Announcement, Policy, Procedure, Rules,
  Checklist, Idea, Reminder) · **Safety & health** (Safety, First aid, Fire drill, Hygiene, Illness, Haze, Weather) ·
  **Dates** (Date, Holiday, Closure, Closed) · **Events** (Event, Concert, Graduation, Sports day, Celebration, Art, Games) ·
  **People** (Meeting, Training, Partnership, New staff) · **Day to day** (Transport, Meals, Cleaning, Repairs). Only icons
  the server accepts show; one it adds that no group lists goes in a last row. Off: white, `1px #e2e8f0`, icon `#475569`;
  chosen: the item's tile tint + `2px` border in the icon tone. `role="radiogroup"` / `role="radio"` + `aria-checked`, each
  with a `title` + `aria-label` naming it ("Fire drill"); **one tab stop** (the chosen icon), arrows / Home / End move the
  choice (wrapping). A new item starts on the first icon no other item has (`firstFreeIcon`), as its colour does. An icon
  another item has → one quiet line under the grid, 12 px `#64748b` ("Events has this icon too."), Save on. A fixed icon
  (New students) shows its tile + "Fixed for school news." instead of the grid.
- **Back goes where the person came from** (phone): real history via `useGoBack(fallback)` (`src/hooks/useGoBack.ts`) or
  `GO_BACK` in `teacherTopBar()` — a fixed fallback only when the page was opened directly. Never `navigate('/fixed/path')` for
  Back / Cancel. Exception: in a multi-step form, Back on step 2 goes to step 1.
- **The bottom-tab highlight follows where a screen is opened from** (e.g. a page opened from Home highlights Home) — set it in
  `TeacherMobileNav` (`activeSeg`) for every new staff-app route. A link to a tab's own page (e.g. a Home card → Timetable) switches to
  that tab, as on iOS.
- **Staff tab bar** (`TeacherMobileNav` `TABS`; built 2026-12-01): **Home · Timetable · Notices · Ranking · Guides**
  (`kindercore-backend/docs/requirements/staff-noticeboard.md` BR-NB-25: Notices took Career's place, for every staff member;
  the Leaderboard tab: user, 2026-12-16, *agreed, not built* — label below). The daily things first; **a tab that depends on
  a module goes last** (Guides, Operation only), so every other tab keeps its place for everyone — four tabs without
  Operation, five with it (the most iOS allows). A tab page has no back chevron (`TeacherTopBar.tsx`: Home, Timetable,
  Notices and the Leaderboard return `showBack: false`; the Guides list), only the bell and ⋮; a spoke has only the back
  chevron. Tapping a tab opens its root (Timetable: Mine, today; the Leaderboard: This month, scrolled to the top).
  **Labels are one word naming the page — the page title, or its one-word short form when the title doesn't fit a fifth
  of the bar at 360 px** (measured 2026-12-16 at 11 px 700 in the bar's real stack — an iPhone falls to Arial: "Leaderboard"
  67.8 px against a tab 69.2 wide at 390, 66.2 at 375, 63.2 at 360; "Timetable" 52.1). So the Leaderboard's tab reads
  **"Ranking"** (44 px; *the designer's recommendation, the user may choose another one-word label* — never "Board",
  beside Notices, or "Leaders", which reads as team leads) while its page and top bar keep "Leaderboard". Never a smaller
  font, clipped text or "…" in the tab bar. Its redesign: "The tab bar, redesigned" below (*built 2026-12-30, kept by the user, not released*). Icon `faTrophy` in the tabs' own colours (not the old tile's orange). Nothing is
  both a tab and a Home tile. The desktop Navbar's staff links mirror the tabs in the same order (`Navbar.tsx`
  `STAFF_LINKS`: Home · Timetable · Notices · Ranking · Guides — the tab's label too, because with every admin menu
  plus the staff links the compact "Leaderboard" (100 px) tipped a 1440 window into ☰, checked 2026-12-16). Every staff
  link adds to the Navbar's measured fit (`fit`: full → compact → ☰) — check a new link against the real accounts that
  have both. *Agreed 2026-12-31, not built (BR-VIEW-17):* the staff links show **only in the staff view** (on a staff page)
  and the admin menus only in the manager view, never both; a linked person switches with the "Staff view ▾ /
  Manager view ▾" dropdown before the bell — §1 "Two views on one bar".
  *Someone else's Leaderboard* (a viewer or `?preview=1`, §5 "A staff-app page seen by someone who isn't its owner") is
  not their tab root: it keeps the back chevron (`GO_BACK`) and lights no tab.
  Pay is a Home tile ("My pay"), not a tab: it's looked at monthly, not daily; the Pay hub and its pages are spokes that
  highlight Home. One way in per place: My appraisal is a Home tile, so the Pay hub has no "My Appraisal" row (user,
  2026-12-01). **Career opens from Home's "My career" tile** (Pay & growth, `teacherHome/QuickActions.tsx`) — the identity card
  is no longer a link (2026-12-31, §5 "Home identity card"); Career and its pages are spokes (back chevron, Home
  highlighted).
  **My Pay hub** (user, 2026-12-24: "can the breakdown be a link in the your pay card", "link to the benefit", the
  user's mock-up; *built in 1.268.0, not released; reviewed 2026-12-25* — `TeacherPayPage.tsx`). **Changed 2026-12-30** (user: "in my pay then no need show this, directly show the breakdown"; built): Title →
  **Monthly pay** card (**not a link** any more) → **the breakdown rows**, straight under it (`MonthlySalaryBreakdown`
  `embedded` in `TeacherCompensationPage.tsx`: Guaranteed / Subject to criteria in one white card, no title and no total —
  the card above has the total) → the **"Ways your earnings can grow"** link → **Team pools** (`teacherPay/PoolPreviews.tsx`).
  The Performance score card is gone from My Pay (Benefits & Perks keeps `TierCard`, reached by Home's My benefits).
  `/my-compensation/breakdown` stays for old links. No "+RM … /mo within reach".
  - *A card that is one link* (the pattern, `teacherPay/CardCue.tsx`): the whole card is one `Link` with class
    `card-link` (`main.tsx`: pressed `#f8fafc`, gold `#fffbeb`; hover border `#cbd5e1`, gold `#eab308`; focus 2px
    `#5a67d8` offset 2; no lift, no shadow change). The cue is a `faChevronRight` 13 `#64748b` at the top right; the
    words go to screen readers only, the visible text `aria-hidden` — the name says the figure and the cue (My Pay no longer
    uses it since 2026-12-30; kept for other cards).
  - *Monthly pay:* label 14/700 `#64748b`, the amount the page's one big figure, "Senior EI · 1 mo" under it, the
    position badge at the right.
  - ~~*Performance score*~~ (off My Pay 2026-12-30): "Performance score" 14/700 muted · the score **24/800** + "/100" 14/700 muted (pay stays the only
    big figure) · the tier chip 13/800 · an 8 px track with a gold tick at High Performer · "**60 more points** to reach
    Performer" 13 muted (`#6d28d9` for the number) / "Top tier reached". Benefits & Perks keeps `TierCard` (not a link).
  - *Team pools:* heading 20/800 → one card of two rows (icon 40, name 15/800, "Q2 2026 · Quarter ended" 13 muted, the
    team total 15/800 tabular or "Not published yet", chevron); the row's `aria-label` says it all. Profit sharing
    shows its latest published quarter. Loading / failed: `LoadState` ("Couldn’t load the pools." + Retry).
  *Notices tab:* seg `notices`, label "Notices", icon `faThumbtack` (not `faBullhorn` — that's Marketing's, right beside it in
  the desktop Navbar); every `/teachers/:id/notices/…` page highlights it. Its **unread badge** (unread notices + unread school
  news, BR-NB-12/39; `fetchUnread`, polled every 60 s) is the bell's badge (red `#dc2626`, `badgeText` → "9+"), on the icon's
  top-right with a 2 px white ring; hidden at 0; the tab's `aria-label` carries it ("Notices, 3 unread"). The desktop staff
  link reads "Notices" with the same count as a pill after the label.
  **The tab bar, redesigned** (user, 2026-12-30: "the navbar for the mobile also redesign using the new
  skills" — *built 2026-12-30 (in the working tree, checked against `TeacherMobileNav.tsx`), not released*; **kept**
  when the user dropped apple-design for looks the same day — its glass is the house look of the staff tab bar now, not
  a pattern for other surfaces, §8). Same five tabs,
  labels, icons, destinations, badge and "lit tab" rules as above — the look and behaviour change. Phone only (as built).
  ```
  Phone 390 — content scrolls under; the bottom of the screen softens behind the bar (edge layer)
  ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░   ← edge layer: blur, masked to clear at its top
   ╭────────────────────────────────────────────╮   capsule 64 high, 16 from each side (max 480, centred)
   │ ╭────────╮                                 │   one violet pill behind the active tab — slides
   │ │ [home] │ [cal]     [pin]●3  [cup]   [book]│   icons 20, labels 11/700
   │ │  Home  │ Timetable  Notices  Ranking Guides│
   │ ╰────────╯                                 │
   ╰────────────────────────────────────────────╯
            ▔▔▔▔▔ home indicator ▔▔▔▔▔             bottom: max(12, safe area + 8)
  ```
  - *Shape and place:* a floating capsule (iOS's own tab bar today; kept — it matches the top bar's glass circles).
    `height` **64** (built 60), `padding` 4, `border-radius: 999px` (a true capsule; built 28 on 60). **Width
    `clamp(300px, 78vw, 480px)`, centred** (user, 2027-01-02; was `left` / `right` 16, ≈ 92 % of the screen): iOS 26
    Safari takes a fixed element that nearly spans the width at the foot as the page's bottom bar, paints it solid white
    and fills the gap under it; narrower ones it leaves floating. The 300 floor keeps every tab ≥ 58 wide on a 375 phone
    (80 %; the smallest iPhone width on iOS 26) so "Timetable" (11 / 700, ≈ 55 in SF) fits without shrinking the
    label; 304 at 390. **`bottom: max(12px, calc(env(safe-area-inset-bottom) + 8px))`** — 8 above the bottom safe area,
    ≈ 42 above the screen's edge on a Face ID phone (user, 2027-01-02; was `− 8`, 26 above): dipping into the safe area
    put the capsule in Safari's toolbar zone, and Safari drew its edge effect for it (a full-width pale wash behind the
    capsule with a hard line under it). **Never inside the bottom safe area.** Each tab `flex: 1`, `padding: 0`, 56 high (≥ 44), ≈ 59
    wide at 390.
  - *Material* (glass): `background: rgba(255,255,255,.72)` (built .60 — the labels need a steadier
    ground), `backdrop-filter: blur(24px) saturate(180%)` (+ `-webkit-`), `border: 1px solid rgba(255,255,255,.6)` (the
    lit edge), `box-shadow: 0 10px 30px rgba(15,23,42,.14), 0 1px 3px rgba(15,23,42,.08), 0 0 0 .5px rgba(15,23,42,.06)`
    — the last a hairline so the white capsule still has an edge over white cards. Never another glass layer inside it
    (the active pill is a tint, not glass).
  - ~~*Edge layer*~~ — **removed** (user, 2027-01-02): the blurred fade layer behind the capsule reached the screen's
    foot, and iPhone Safari painted a flat band from it round its address bar. **Nothing is fixed at the bottom edge**:
    the glass capsule floats straight over the page, as the Manager view has nothing there; content shows sharp in the
    gap under it.
  - *Icons and labels* (the §3 caption level, on glass a step darker): icon **20** (built 18), label **11 / 700**,
    tracking +0.01em, line-height 1.1, `nowrap`, 4 between. **Inactive `#475569`** icon and label (built `#94a3b8`, 2.6 : 1;
    the Home spec's `#64748b` is superseded — on glass, darker). **Active `#6d28d9`** (7 : 1 on white, ≈ 5.6 : 1 on its pill)
    + the pill + `aria-current="page"` — never colour alone. Same weight active or not (no width jump).
  - *The active pill — one element that moves:* an absolutely placed pill inside the capsule (`top` / `bottom` / `left`
    4, `width: calc((100% - 8px) / 5)`, radius 999, `background: rgba(124,58,237,.14)`, `aria-hidden`), placed by
    `transform: translateX(calc(<active index> * 100%))`. A change of tab **slides it from where it is**:
    `transition: transform 320ms cubic-bezier(0.2, 0.8, 0.2, 1)` — no overshoot; a CSS transition re-targets from its
    current position if another tab is tapped mid-slide, so it's interruptible (a tap, not a drag — CSS is enough, §8).
    No slide on first paint (turn the transition on after the first frame). No lit tab (someone else's Leaderboard) → the
    pill fades out (opacity, 150 ms) where it is; back → it fades in at the new tab. The per-tab background and the
    `tnav-pop` keyframes go.
  - *Reduced motion:* the moving pill is hidden; each tab draws its own tint as built (`rgba(124,58,237,.14)`, radius
    999) with `transition: background-color 150ms !important` — a cross-fade between the old tab and the new (the
    `!important` on the class beats `main.tsx`'s global instant rule).
  - *Press:* on pointer-down the tab's icon and label dim to **opacity .6** at once; back in 150 ms on release
    (`.tnav-tab:active .tnav-c { opacity: .6; transition: none }`, `.tnav-c { transition: opacity 150ms }`). No scale
    (built `scale(0.86)`), no background on press. Hover: none (phone only). Focus: `2px solid #7c3aed`, offset −2, radius
    999 on the tab.
  - *Badge:* as built (red `#dc2626`, 11 / 700 white, 18 high, `minWidth` 18, `padding: 0 5px`, "9+"), placed `top: -6px;
    right: -10px` on the 20 px icon, its ring `box-shadow: 0 0 0 2px #fff` (built a 2 px border — same look, no layout).
    Appearing (0 → a count): opacity 0 → 1 with `scale .6 → 1`, 200 ms `cubic-bezier(0.2, 0.8, 0.2, 1)`, no overshoot;
    a count changing: no motion; reduced motion: none.
  - *Fallbacks* (one block after the rules above): `prefers-reduced-transparency: reduce` → capsule `#ffffff`,
    `backdrop-filter: none`, `border: 1px solid #e2e8f0`; edge layer `background: linear-gradient(to top, #f8fafc 45%,
    rgba(248,250,252,0))`, no blur. `prefers-contrast: more` → the same, plus capsule `border: 1px solid #64748b`, inactive
    `#334155`, the pill solid `#ede9fe` with `1px solid #6d28d9`.
  - *Content clears it:* one source for the capsule's top — export `TEACHER_NAV_TOP = calc(64px + max(12px,
    env(safe-area-inset-bottom) + 8px))`; `TEACHER_NAV_SPACE = calc(<that> + 16px)` (the shell's bottom padding:
    the last content ends 16 above the bar); `TeacherFab` `bottom: calc(<TEACHER_NAV_TOP> + 16px)` (built: its own sum of
    the old constants); `ViewOnlyPill` keeps `TEACHER_NAV_SPACE + 8`. `TEACHER_NAV_HEIGHT` / `TEACHER_NAV_BOTTOM` stay
    exported only if still used.
  - *Top bar:* solid `TEACHER_PALE` with a straight edge and hairline once collapsed, since 2027-01-02 (§8
    "Materials"); the tab bar stays glass.
  - *Build, smallest first:* (1) colours (`#475569` / `#6d28d9`), icon 20, label line-height, remove `tnav-pop` and
    `scale(0.86)`, the press dim; (2) the capsule's height, radius, max-width, bottom and material; (3) `TEACHER_NAV_TOP` /
    `TEACHER_NAV_SPACE` and `TeacherFab` from it; (4) the moving pill, then its reduced-motion tint; (5) the badge ring and
    its appearing; (6) the edge layer; (7) the fallbacks. Check at 390 and 360 on Home, Timetable (content under
    the bar), Notices (the "+"), a spoke page, Guides (`?app=teacher`) and a View Staff App window (the pill).
- **Team pools on Pay** (profit sharing, annual bonus — *built 2026-12-23, not yet released*; the user's decisions
  2026-12-23): staff see **the team's published pool and one eligibility line — never their own share** in RM or % (it
  isn't final: months not worked yet, admin can leave people out, HR corrections; payout is by weight only). Only months
  Finance published count; the server sends nothing else (no share, no weight).
  - *Where:* My Pay's foot (above, "My Pay hub"; user, 2026-12-24: "should be under my pay, not pay breakdown"). Pay
    Breakdown no longer shows them; it ends at "Ways your earnings can grow". The pool pages' Back goes where they came from.
  - *The old Pay Breakdown card (before 1.268.0)* (one `Link`, chevron, padding 16, radius 16): eyebrow "PROFIT SHARING POOL · Q4 2026" / "ANNUAL BONUS POOL ·
    2026" (12/700 caps `#64748b`) · the pool (`formatMoney`, 20/800 `#5b21b6`, tabular) · "Team pool so far · 1 of 1
    published month hit target" (12/600) · `MilestoneTrack` in `#7c3aed` only (no streak green), with its `label` prop
    (`role="img"`; the words from `profitSharing/publishState.ts` `poolTrackLabel`). No share row, no "months left" line.
  - *Pages* (`TeacherMyCompensationPoolsPage`, `TeacherMyAnnualBonusPage` — one shape): a card with the eyebrow "Team pool so
    far · Q4 2026" / "· 2026" → the pool (30/800) → "1 of 1 published month hit target" → month chips (3 across; the year 4
    across, `minmax(0, 1fr)`) → under the card one line from `eligibilityLine`: "You’re eligible this quarter" / "Not
    eligible this quarter" ("this year"); left out on the staff record: "Not part of profit sharing".
  - *Quarter switcher on the Profit Sharing Pool page* (user, 2026-12-24: "should allow user to switch between quarter",
    "last 4 quarter"; **designed, not built**; option A recommended, the user to confirm). The last four quarters, the
    current one and the three before it, rolling across years. It opens on the current quarter. The Annual Bonus page
    gets no switcher. *Built 2026-12-31 (ADR 0092, BR-POOL-53):* it reads `?year=2026` (from a bell or
    board line) and shows that year — the H1 stays "Annual bonus", the year is named in the hero ("2026 · Year ended") and
    the lines ("You were eligible in 2026", "In 2026", "No appraisal yet in 2026"). **"This year" is the server's**: the
    year of the reply's last `quarters` entry (`useAnnualBonusSummary`'s `thisYear`), never the phone's clock
    (`new Date()`). Both pool pages: a period that isn't the current one says "You were eligible in …" (`PoolDetail`'s
    `past`, `eligibilityLine(…, past)`).
    ```
    Profit Sharing Pool
    [ Q1 2026 | Q2 | Q3 | Q4 ]          <- SegmentedControl, oldest left, current right
    TEAM POOL · Q3 2026                 <- "so far" only while the quarter is open or has an unpublished month
    RM 4,200.00
    2 of 3 published months hit target
    [ JUL ✓ ] [ AUG ✗ ] [ SEP Waiting ]
    You were eligible in Q3 2026
    ```
    - *Control:* the shared `SegmentedControl` (violet `#7c3aed`, 44 tall on a phone, 36 on a computer, 13 px), right
      under the title (title margin 16, then 16 to the card), `ariaLabel` "Quarter".
      - Labels *as built*: "Q1 · Q2 · Q3 · Q4" when the four are one year (the card names it), else every segment
        "Q2 ’26 … Q1 ’27"; `tone="staff"`, 14 px. With years shown, each segment's screen-reader name is the full
        "Q3 2026" (`srLabel`, built 2026-12-31).
      - **An older quarter** (*built 2026-12-31* — ADR 0092, BR-POOL-53: opened from a bell or board
        line outside the last four): **five equal segments, oldest left** — the extra one is simply the first, every label
        with its year ("Q2 ’25 · Q1 ’26 · Q2 ’26 · Q3 ’26 · Q4 ’26"), no separator or mark. **It stays for the visit**
        (the page remembers it once a reply showed it), so picking another quarter never shrinks the control. Five
        segments take 4 px side padding instead of 8 (fits at 320, measured). Never more than five.
      - It never hides and is never off: the four quarters are worked out from today in Malaysia time, so it shows
        while the page loads and when the load fails.
    - *The address:* `?quarter=2026-Q3`, set with `replace` (keeping `state`), so Back leaves the page instead of
      stepping back through quarters. No parameter → the server's default (*as built*: the latest of the four with a
      published month). Any quarter from the first published year opens (ADR 0092, built 2026-12-31); before it, or a
      future one, the server refuses and the page shows `LoadState`'s "Couldn’t load the profit sharing pool." + Retry
      (only a hand-typed address gets there — bells and board lines send published months).
    - *Per quarter:* the card as now, for that quarter.
      - Eyebrow: "Team pool so far · Q4 2026" while the quarter is still running or any of its months isn't published;
        "Team pool · Q3 2026" once all three are.
      - Month chips: a past quarter never shows "Upcoming". An ended month still waiting for Finance stays "Waiting".
      - Months are the team's results and carry nothing about the person; joining part-way shows only in the
        eligibility line.
      - Eligibility line: current quarter "You’re eligible this quarter" / "Not eligible this quarter"; a past quarter
        "You were eligible in Q3 2026" / "Not eligible in Q3 2026" (a quarter before they joined is "Not eligible");
        left out: "Not part of profit sharing". These come from the server's answer for that quarter, via one helper
        (`eligibilityLine` with the period).
      - Nothing published: "Nothing published yet" for any quarter, never "RM 0".
    - *Data (for the architect):* the best fit is one pools answer that carries all four quarters, so switching is
      instant and has no per-switch state. Then only the first load shows `LoadState` under the switcher. If it's
      fetched per quarter instead, the switcher stays, and the card's place shows `LoadState` for that quarter (spinner
      after 250 ms, "Couldn’t load Q3 2026." + Retry 44) with no eligibility line. No old quarter's figure shows under
      the new label.
    - *Option B, not chosen:* `‹ Q3 2026 ›` arrows, 44 × 44, the end arrows off. Rejected because it hides how many
      quarters there are, takes three taps to reach the oldest, and an off arrow needs a reason. Four fixed choices are
      what a segmented control is for (HIG).
  - *Month chips* (`profitSharing/StaffMonthChip.tsx`, state from `staffMonthState`): published hit = `#ecfdf5` + green
    `faCheck`; missed = `#fef2f2` + red `faXmark` (titles "Hit target" / "Missed target"); ended but not published =
    **"Waiting"**, not yet ended = **"Upcoming"** (`STAFF_MONTH_CHIP_WORD`) — both neutral (`#f8fafc`, `1px #e2e8f0`,
    11/700 `#64748b`), never amber: staff can't act on it.
  - *States:* nothing published → "Nothing published yet" (both pages, as built) in place of the
    figure, no count line — **never "RM 0"**; loading / failed → `rewards/rewardsUi.tsx` `LoadState` (spinner after the
    delay; "Couldn’t load the pools." on Pay, one card for both · "Couldn’t load the profit sharing pool." · "Couldn’t load
    the annual bonus." + Retry), no figure or chips.
  - *The top bar's info sheet* (`TeacherTopBar.tsx` `POOL_INFO`, both pages): "This is the team’s pool, not your payout." ·
    "A month shows here once Finance publishes it." · "Your share is worked out at payout." Nothing else — no "How to grow
    the pool" chips (they looked tappable and named nothing staff can act on; removal agreed 2026-12-23).
- **Publishing a month's pools** (user, 2026-12-29: "there should show a suggested amount, but user can enter their own
  amount, and select target hit or miss"; **split 2026-12-31** — "publishing profit sharing and publishing annual bonus"
  separate, each on its own page with its own target and its own staff notice; *built on dev 2026-12-31, reviewed, not
  released*). One panel and one dialog, `profitSharing/PublishMonthsPanel.tsx` / `PublishMonthDialog.tsx`, with
  **`kind: 'pool' | 'bonus'`** — Analysis → Profit Sharing (`kind="pool"`) and Analysis → Annual Bonus (`kind="bonus"`),
  "Published to staff · 2026" directly under the page header, following its year picker. Each publishes **one amount**:
  the pool page never mentions the bonus, and the bonus page never mentions the pool. Words by kind: "Team pool" / "pool"
  and "Annual bonus" / "bonus".
  - *Dialog*: `FormModal` 480 (phone: the centred pop-up, Cancel / **Publish** in its header), title **"Publish team pool
    for July 2026"** / **"Publish annual bonus for July 2026"**, no subtitle. **Phone title** (the header truncates past
    55vw): **"Jul 2026 team pool"** / **"Jul 2026 bonus"** — the short month, never cut with "…".
    Fields stacked, 16 apart. Each label row: the label 13/600 `#334155` at the left, **the suggestion at the right** — 12
    `#64748b`, tabular: "Suggested: Hit" · "Suggested RM 2,424.00". It's a value, not advice. When the field differs, the
    right side is a text button instead, "Use RM 2,424.00" / "Use Hit" (12/600 `#5a67d8`, 28 tall, 44 on a phone), which
    puts the suggestion back.
    1. **Target**: `Segmented` "Hit target | Missed target" (`fit` desktop; full width, 44, on a phone), preset from the
       suggestion.
    2. **Team pool** or **Annual bonus** (by `kind`): `MoneyBox` (`medicalClaims/claimUi.tsx`; 160 wide desktop, full
       width phone), prefilled with the suggestion. Blank → "Enter the team pool." / "Enter the annual bonus.";
       not a number of RM with up to 2 decimals, or below 0 → "Enter an amount like 1500.00." (red box); over the cap
       "Up to RM 1,000,000.00.". **Missed** shows it as RM 0.00 read-only (`#f1f5f9`, text `#64748b`, `aria-readonly`, `cursor: default`), the suggestion side
       empty. **What was typed is kept**: Hit again brings back the amounts as they were before Missed.
    4. **Reason for the change**: only while the target or an amount differs from the suggestion (Missed counts as
       differing only when the suggestion is Hit). Textarea, 3 rows, required, ≤ 500 — no `maxLength`; over it "Keep the
       reason to 500 characters (512 now)."; the text is kept if it hides and shows again. Not focused by itself.
  - *Publish* (primary): off while anything is wrong, the reason in `problemText`: "Give a reason for the change." / the
    field's message. Busy "Publishing…". `notice` beside it: "Staff see it on Pay and get a notification." Toast
    "Published to staff". Return publishes when valid; Escape cancels.
  - *Row, ready*: amber pill "Not published" + "RM 1,500.00 pool" / "RM 920.00 bonus" (+ " · target missed") + **Publish**
    (primary, 32 / 44 phone). Not finished: muted "Month not finished", no button. Buttons only with the kind's publish
    function. *Take back* (secondary on a published row): `ConfirmDialog` destructive, "Take back July 2026 team pool?" /
    "… annual bonus?", "Staff stop seeing this month’s team pool until it’s published again.", a required "Reason" box
    ("e.g. Operating costs were entered twice"), "Take back"; toast "Taken back".
  - *Row, published*: the green pill "Published · RM 1,500.00 pool" / "Published · RM 920.00 bonus" (" · target missed" added when missed)
    · "by Aisyah, 29 Dec 2026". When it differs from the suggestion, a second line 12 `#64748b`: `faPenToSquare` 11 +
    "Changed from the suggestion: “Two teachers left mid-month.”" (one line with "…" on desktop, the whole text in
    `title`; up to 2 lines on a phone). The amber "figures have changed since" line compares **today's suggestion with
    the suggestion at publishing**, never with the published amounts (they differ on purpose).
  - *History* (one kind's rows only; rows from before the split keep their "· RM y bonus" part): "**July** — published RM 1,500.00 pool · target hit · suggested RM 2,424.00 pool:
    “Two teachers left mid-month.” · Aisyah, 29 Dec 2026". The "suggested …" part only when something differed, and it
    names only what differed ("suggested target hit", "suggested RM 2,424.00 pool").
- **Medical claims** (user, 2026-12-23: "record their medical claim, there should be a limit set in setting, either monthly,
  quarterly or yearly"; rules `medical-claims.md` BR-MED-1 to 31 — HR records only, one school limit with an own limit per
  person, approved **up to what's left**, paid outside payroll, receipt optional, held with **See pay & salaries**;
  *built 2026-12-23, not released; reviewed 2026-12-24 on desktop 1280 and phone* — `pages/medicalClaims/`: `MedicalClaimsSettingsPage`,
  `MedicalClaimsPage`, `ClaimsList` (`ClaimsTable` / `ClaimCards` / `useClaimActions`), `ClaimDialogs`,
  `StaffMedicalClaimsSection`, `TeacherMyMedicalClaimsPage`; words in `claimWords.ts`). Money is `formatMoney` ("RM 40.00"), tabular, right-aligned in columns. A period is
  named as BR-MED-22 does: "December 2026" · "October to December 2026" · "2026"; in a short summary "this month / this
  quarter / this year". **The capped words, everywhere** (BR-MED-12): "RM 40.00 of RM 120.00 approved: limit reached."
  (RM 120.00 = what was claimed). Statuses (BR-MED-15), 12 / 700 pills, 24 high, icon + word: **To pay** amber `#fffbeb` /
  `#b45309` `faClock` (HR has something to do) · **Paid 10 Oct** green `#ecfdf5` / `#047857` `faCircleCheck` · **Nothing
  to pay** `#f1f5f9` / `#475569` `faMinus`.
  - *Settings → Compensation & Benefits → **Medical claims*** (`/settings/medical-claims`, `faNotesMedical`, after Payroll,
    `SETTINGS_ACCESS` as Payroll; Settings home line "Limit per person, by month, quarter or year."). Title only; one 680
    card: label "Limit" → `[RM 200.00]` (§5 money input, 160 wide) · label "Period" → `Segmented` **"Monthly · Quarterly
    · Yearly"** (`fit`; phone full width, 44) — stacked, 16 apart. **No on / off switch**: there are no claims without a
    limit (BR-MED-4). Never set: the field empty, no period chosen; Save off with the reason in words, grey ("Enter the
    limit." · "Choose a period."). Save at the card's foot, on whenever valid (unchanged → no request, toast "Saved");
    "Saving…". A saved change to a limit already in use → `notice`-style quiet line above Save, `faCircleInfo` 12
    `#64748b`: "Applies to claims recorded from now on. Approved amounts already recorded don’t change." (BR-MED-6 — a
    must-know consequence, not advice). Load failed: "Couldn’t load this setting." + Retry, never a blank shown as saved.
  - *HRMS → Compensation & Benefits → **Medical Claims*** (`/hr/medical-claims`, `faNotesMedical`, after Rewards to Deliver;
    the same tile in `managerAreas.ts`; with `HR_SEE_PAY`; BR-MED-24 — where claims are paid from). Admin list page:
    ```
    Medical Claims                                                         [+ Record claim]
    Status  To pay ▾   Period  All ▾   ·   Branch  All ▾   Staff  All ▾
    3 claims · Claimed RM 240.00 · Approved RM 200.00 · To pay RM 200.00
    Staff         Date of visit  Clinic             Claimed    Approved             Status      Receipt  ⋯
    Aisyah        12 Dec 2026    Klinik Mediviron   RM 60.00   RM 40.00             (o) To pay  [clip]   ⋯
                                                               Limit reached
    ```
    Filter bar (§4 "A filter bar"): **Status** a *choice* ("To pay" default · "Paid" · "Nothing to pay" · "All") ·
    **Period** of visit (`PillSelect`, "All" + the periods that have claims, newest first) · then the *filters* Branch and
    **Staff** (*built, re-reviewed 2026-12-24*: `FilterMultiPill` — "Staff  All" / "Staff  Aisyah" / "Staff  2 selected",
    search, an "All staff" row, clearable; current staff A–Z, then only leavers who have a claim, hint "Left 30 Nov"
    (`MedicalClaimsPage.tsx` `staffFilterOptions`); the staff list failed → "Couldn’t load the staff." + Retry under the
    title, the pill off with the same words, Record claim off). Totals line 13 `#64748b`, figures 600 `#0f172a`, tabular —
    for exactly what's shown. Table (rows 44, hairlines): Staff (name, 600) · Date of visit · Clinic (ellipsis, full in
    `title`; the note as a 12 `#64748b` second line, one line then "…") · Claimed · Approved — capped: 12 `#64748b` "Limit
    reached" under it · Status pill · Receipt (`faPaperclip` 13 `#64748b`, + "2" when more than one; 28 × 28 button
    `aria-label` "Open receipts for Aisyah, 12 Dec" → `PrivateFileViewer`; none → empty; built with the column's heading
    visually hidden — "Receipt" for screen readers only, so a list with no receipts shows no empty heading) · `RowMenu`
    (heading "Actions", hidden). Newest visit first.
    Phone: one card, rows two lines — "Aisyah · Klinik Mediviron" 15 / 600 + Approved right; "12 Dec · Claimed RM 60.00 ·
    Limit reached" 12 `#64748b` + the pill right; ⋯ 44.
    - *⋯ menu* (every row): **"Mark as paid…"** (`faCircleCheck`; To pay only) · **"Mark as not paid…"** (Paid only) ·
      "Edit…" · "History…" (`faClockRotateLeft`) · separator · "Delete…" (red). Items that don't apply stay, disabled,
      one foot line: paid → "A paid claim can’t change. Mark it as not paid first."; Nothing to pay → "Nothing to pay on
      this claim." (for Mark as paid). *Built:* Mark as paid / Mark as not paid are one slot that swaps with the status (the
      one that can't apply is left out, not shown off — a toggle pair, fine); on your own claim every item but History is
      off, "You can’t record or change your own medical claims." (BR-MED-20).
    - *Mark as paid* (`FormModal` 400, "Mark as paid", subtitle "Aisyah · RM 40.00"): Date paid (`type="date"`, today,
      not after today) · Reference (text, 60, placeholder "e.g. a transfer number"). Primary "Mark as paid" ("Saving…");
      toast "Marked as paid".
    - *Mark as not paid* (`ConfirmDialog`, the reason pattern of §4 Delete's "A removal that needs a reason"): "Mark
      Aisyah’s claim from 12 Dec as not paid?" · "It goes back to To pay." · labelled reason textarea, required, focused
      · button "Mark as not paid" (not red — nothing is destroyed); toast "Marked as not paid".
    - *History* (`FormModal` 480, read-only, "Close" only): one line per step, newest first, 13 `#334155` + 12 `#64748b`
      time — "Recorded by Siti on 12 Dec, 10:42 AM" · "Amount changed by Siti: RM 50.00 → RM 60.00" · "Marked paid by
      Siti on 20 Dec · paid 20 Dec · ref 88213" · "Marked not paid by Siti: wrong person". §7 "Who did something".
    - *Delete* → `DeleteDialog` "Delete Aisyah’s claim from 12 Dec?" · "RM 60.00 claimed, RM 40.00 approved. Its receipts
      are removed." · "Delete"; toast "Claim deleted".
    - *No limit set yet* (BR-MED-4): an amber `SettingsNote`-style banner under the title, "Set the medical claim limit
      in Settings first." + "Open Settings" (only for those who may); "Record claim" off (`aria-disabled`, `title` the same
      words) — never hidden.
    - *States:* loading → `LoadingSpinner` in the table area after 250 ms, the filter bar drawn; failed → "Couldn’t load
      the claims." + Retry; **nothing yet** → "No claims yet." + "Record claim"; **filtered to nothing** → "Nothing to
      pay." (Status To pay alone) or "No claims match these filters." + "Clear filters".
  - *The staff record* — section **"Medical claims"** (`EditTeacherPage.tsx` `Tab` `medical`, `?tab=medical`,
    `teachers/ActionMenu.tsx` after Salary, `faNotesMedical`, only with `showPay`; breadcrumb "Staff / Aisyah / Medical
    claims"). Top card: the period's figures in one row (label 12 `#64748b` over 15 / 700 `#0f172a`, tabular, 32 apart;
    phone 2 × 2): **Limit** "RM 200.00 a quarter" · **Used** · **Left** ("None left" `#b45309` 700 at RM 0.00) · **To pay**,
    the eyebrow above them naming the period ("OCTOBER TO DECEMBER 2026"). **Under the Limit figure**, 2 below, 12
    `#64748b`: whose limit it is — **"Own limit"** or **"School’s limit"** — then " · " **"Change"** (12 / 600 accent, no
    underline; its hit area grows past the text by negative margin to 28 tall, 44 on a phone) → the merged Edit page
    `/teachers/:id?focus=medical-limit`, which focuses the limit (a phone scrolls to its group). On your own record the
    words stay and "Change" is left out (Edit says why: "You can’t change your own limit."). *The own limit itself moved
    to Edit* (ADR 0061; changed 2026-12-24 — was a `FormSwitch` "Own limit" with its own Save here): `settings/MedicalLimitField.tsx`,
    last in Edit → Pay, "Medical claim limit" `[RM ____]` "a quarter (the school’s)" + tick "Use a different limit for
    Aisyah", saved with the record's one Save; no school limit → "Set the school’s limit first. Open Settings ↗" and the
    tick off. Then "Claims" with "Record claim" (outline) and the HR list's table without the Staff column, all periods,
    newest first, the same ⋯. Empty: "No claims yet." + "Record claim". No limit set: the figures read "No limit set" +
    "Open Settings"; Record claim off as above.
  - *Record claim pop-up* (`FormModal` 560, "Record claim" / "Edit claim"; phone full-height sheet; BR-MED-8, 9). From the
    HR list the first field is **Staff** (`SearchSelect`, the staff the holder can see; leavers while searched, BR-MED-29);
    from a record it's fixed and the pop-up's `subtitle` names them. Then Date of visit (`type="date"`) and Amount claimed
    (§5 money input) as a pair on one line on desktop (gap 16) · Clinic (text, 120, placeholder "e.g. Klinik Mediviron")
    · Receipt (`AttachmentPicker`, photos and PDFs, `max` 3, Add tile "Add a photo or PDF"; optional — no asterisk, no
    "(optional)") · **"Note to Aisyah"** (textarea, 3 rows, 500; the label says who reads it — BR-MED-8). No hint lines,
    no diagnosis field. Primary **"Record claim"** ("Recording…") / "Save", off until valid; the reason as `problemText`,
    grey while missing ("Choose who it’s for." · "Add the date of visit." · "Add the clinic." · "Enter the amount."), red
    when wrong ("The date of visit can’t be in the future." · "The visit is before Aisyah’s join date, 3 Mar 2025." · "The
    visit is after Aisyah’s last working day, 31 Dec 2026."). **What it approves** is the `notice` beside the primary,
    quiet (`faCircleInfo` `#64748b`, 12), for the visit date's period, once person, date and amount are valid: "RM 60.00
    will be approved." · "RM 40.00 of RM 60.00 will be approved: limit reached." · "RM 0.00 of RM 60.00 will be approved:
    limit reached. Nothing to pay." Never blocks. Done: closes, toast "Claim recorded" / "Saved"; the server's approved
    figure is what the row shows (BR-MED-14).
  - *Staff app — none* (user, 2026-12-24: "the medical claim record is for hr used only"; built 2026-12-24, not released,
    reviewed). Medical claims appear nowhere in the staff app (the one exception, designed 2026-12-24: the Benefits card's
    own used / left figures, below; never a claim, a date or a receipt): nothing on the Pay hub (`TeacherPayPage.tsx`: Your
    pay, the tier card, the pools), no page, no bell — `MEDICAL_CLAIM_RECORDED` / `MEDICAL_CLAIM_PAID` are retired kinds
    (`notifications.logic.ts` `RETIRED_NOTIFICATION_KINDS`), gone from the bell's icons, groups and the staff's
    notification settings. The old address `/teachers/:id/my-compensation/medical` redirects to My Pay with
    `FIRST_ENTRY_STATE`, so Back falls back to Home on a bookmark.
  - *Benefits & Perks "Medical benefit" card* (user's choice 2026-12-24: the card uses the school's limit; built, browser
    review 2026-12-24). `useMedicalBenefit()` (`GET /api/medical-claims/benefit`, `['medical-benefit']`) →
    `benefitsCatalog.ts` `medicalValue`: "Up to RM 200.00 a quarter" / "a month" / "a year" · "Not covered" (RM 0) · "Not
    set up yet" (none saved) · "Loading…" · "Couldn’t load the amount." Status is always available; the one requirement
    is "Active employment". The note "The school’s limit. Ask HR if yours is different." shows only when a limit was read
    (a figure or "Not covered"); the non-figure values ("Not set up yet", "Loading…", "Couldn’t load the amount.") are
    muted `#64748b` (`valueMuted`; figures stay body `#334155`); "Loading…" waits 250 ms (a no-break space holds the
    line). Staff app (`BenefitTierList.tsx`): on failure a 44-tall accent "Try again" sits under the value, outside the
    row's button. The admin `TeacherCompensationPage` (`BenefitCard amountMuted`) shows the same value and note, no Try
    again. While a Try again runs, the error stays and the link reads "Trying again…" (muted, disabled); it fails back
    to the error with Try again, or shows the figure (the §6 "failed + Retry" rule; browser-checked 2026-12-24).
    - **Next: their own usage** (user, 2026-12-24: "here should show their utilization. e.g. this quarter already use how
      much"; chose "Used + left, their limit"; **designed, not built**). This replaces the school's-limit line above on
      the staff app only. **Their** limit: their own limit if HR set one, else the school's. "Used" means approved claims
      whose visit date falls in the current period (the HR record's Used / Left, `ClaimRoom`). Server (architect,
      ADR 0063 to amend): `GET /api/medical-claims/benefit` answers for the signed-in person with `{ limitSen,
      period, usedSen, leftSen, renewsOn }`, or a no-limit / RM 0 answer. It never lists claims.
      ```
      [+] Medical benefit                                 ˅
          RM 120.00 used of RM 500.00
          ▓▓▓▓░░░░░░░░░░░░   RM 380.00 left this quarter
      ```
      - *Collapsed row:*
        - The value line is "RM 120.00 used of RM 500.00" (13.5 `#334155`, tabular). That's the user's chosen words,
          split over two lines so neither wraps at 390.
        - Under it, 6 below, a bar line: the bar takes the room left over (6 high, radius 999, track `#e2e8f0`,
          `aria-hidden`), then 8, then 12.5/600 `#64748b` tabular "RM 380.00 left this quarter" ("this month" /
          "this year").
        - The words carry the state; the bar only echoes it.
      - *States:*
        - Nothing used: an empty bar, "RM 0.00 used of RM 500.00" · "RM 500.00 left this quarter".
        - Some used: the fill is accent `#7c3aed`.
        - All used: a full bar, and the fill and the right text turn amber `#b45309` 600: "None left this quarter".
        - Over the limit (HR lowered it after approving): "RM 620.00 used of RM 500.00" · "None left this quarter",
          the bar full and amber, never a negative figure.
        - RM 0 limit: "Not covered", no bar. No limit set: "Not set up yet" (muted), no bar.
        - Loading and failed: as now ("Loading…" after 250 ms; "Couldn’t load the amount." + Try again), no bar.
      - *Opened:* the description and "Active employment" ✓ as now. **The note "The school’s limit. Ask HR if yours is
        different." goes** (it's now their own limit). In its place, only with a figure: 13 `#64748b` "Your limit: RM
        500.00 a quarter · renews on 1 January" (`perPeriod`; the date `dayText`, the year only when it isn't this
        year). It says when the left amount comes back; it isn't advice.
      - *Admin `TeacherCompensationPage`:* **keeps the school's figure** ("Up to RM 500.00 a quarter") and has no usage
        or bar. The people who see a person's limit and claims use the staff record's Medical claims section. Its note
        becomes "The school’s limit." (the viewer is HR, so "Ask HR" goes). The shared `benefitTiers` takes the school
        figure there and the person's usage in the staff app.
  - *Money words* (built, `claimWords.ts:80-90`): "Enter the amount." · "Add the sen, e.g. 15.50." · "Use at most 2
    decimal places." · "Use numbers only, e.g. 15.00." · "Use more than RM 0.00." — **"sen", the Malaysian word**, is the
    one to keep; Rewards' "Add the cents, e.g. 15.50." (`api/points.ts:295`) moves to it when touched.
  - *Built details (re-reviewed 2026-12-24):* the staff record's cards pad 24 on desktop, 16 on a phone
    (`StaffMedicalClaimsSection.tsx` `edgeOf`), and `ClaimsTable`'s `edge` gives its first and last cells the card's
    padding, so "Date of visit" lines up with "CLAIMS" and the figures. The phone sheet's trailing button reads "Record"
    (the title says "Record claim"); the Staff field's placeholder is "Choose staff". Mark as paid: the date paid can't be
    before the visit — "The date paid can’t be before the visit date.", button off. History times carry the year when it
    isn't this one ("12 Dec 2025, 10:42 AM").
- **A Home card that opens a page** (Appraisals): the whole card is one `Link`, with an
  `faChevronRight` (13 px, `#94a3b8`, `aria-hidden`) centred at the right; nothing tappable inside it. Pressed:
  `filter: brightness(0.97)` (no lift, no scale); keyboard focus: `2px solid #7c3aed`, offset 2. Its `aria-label` names the
  destination first. **The identity card is not a link** (My career is the first Pay & growth tile); its only link is the
  "Known for" chip (below).
- **Home identity card** (user, 2026-12-31, many rounds; *built on dev 2026-12-31, reviewed, not released* —
  `teacherHome/IdentityHero.tsx`, `CardCover.tsx`, `ToyShelf.tsx`, `heroLayout.ts`, `StrengthsRow.tsx`; `HeroLoading.tsx`
  uses the same layout so nothing jumps). Phone 390 / 360; the same in the desktop column.
  ```
  ┌──────────────────────────────────────────┐  radius 28, white, a clear 1px border, no shadow (gold: GOLD.border edge + glow)
  │ ▓▓▓▓▓ cover ▓▓▓ [trophy High performer] │  gold card only: top-right corner, over the cover (absolute, so no height)
  │                 /\    ╭───╮   o          │  the toys: house, rainbow arch (open middle), ball, on a soft shadow
  │  ((photo))      Good morning,             │  15/600 dusk, line 20
  │  ((ring  ))     Alicia                    │  26/800 plum, line 30, one line "…"
  │  ((   [b]))     Senior EI ★★              │  15/700 ink, line 20, wraps; ends level with the photo's foot
  │ [=====--------------------------(flag)]  │  the track (16 under the rank row, as on a plain card)
  │ 11% of the way to Shadow Principal        │
  │ (♥ Known for Integrity ›)                 │  only with a top value
  └──────────────────────────────────────────┘
  ```
  - *Cover* (`CardCover`): 108 high, `#D4C5FC` (gold `#FDE08A`) fading to nothing — no line, no edge; the colour layer
    runs 156 behind the photo and greeting, masked by an S-curve (solid to 16, then .94 / .77 / .56 / .33 / .14 / .02 at
    32 / 52 / 72 / 92 / 116 / 140, transparent at 156) — never a straight ramp, never a line. Decoration, `aria-hidden`. No icon or pattern on it (the user's "Favourite icon" is gone).
  - *Toys* (`ToyShelf`): start at `HERO_PAD + RING + PHOTO_GAP` (140), stand 16 above the cover's foot (`FLOOR`) — **8 on
    a gold card** (`GOLD_DROP`, user 2027-01-01: "add some spacing between the high performer badge and the shapes"), so
    the pill has room; the toys then end ~14 above the greeting's letters — don't drop them further. They sit on a contact
    shadow centred on the baseline (`bottom: floor − 6`, 12 high; `rgba(76,29,149,.12)`, gold `rgba(161,98,7,.14)`); the
    arch's middle is transparent, so it always matches the cover.
    Toys keep their colours on the gold card. Last toy ends at 322 — fits a 328 card at 360.
  - *Photo*: `RING` 104, stroke 5, a 3 white edge; `BADGE` 34 on its corner; reaches 28 (`OVERLAP`) up into the cover.
    Gold: a full gold ring + glow (progress is in the track).
  - *Text beside it* (`HERO_TEXT`): starts at a fixed spot (`RING − 74`, + 20 with no greeting) just under the cover, so a
    one-line rank ends level with the photo's foot; **a long rank wraps and the column grows down**, never up into the
    cover. The stars are glued to the rank's last word (never alone on a line). Line heights are fixed px (`TEXT_LINES`).
  - *The "High performer" pill* (user, 2027-01-01: "can put at the top right corner"; *built on dev 2027-01-01, reviewed,
    not released* — it used to sit first in the body): sentence case, `faTrophy` 11 + 6 gap, 12/800 white on `GOLD.deep`
    (4.9:1), padding 3 × 10, radius 999 (22 high). `position: absolute; top: 8; right: 12; z-index: 1` in the card
    (`heroFrame` is already `relative`), over the cover, never wrapping (`white-space: nowrap`). With the gold card's
    lower toys it is 12 clear of the house roof's tip at a 288 card (320 phone) and 18 clear of the arch at 358 (390) —
    checked on screen 2027-01-01. Only on a High
    Performer's card — nothing in its place otherwise. In the DOM right after `CardCover`, so it's read first.
  - *Body*: the track, the violet label, then the chip — all left-aligned, one group (track → label 10, label → chip ≈ 11).
- **Favourite icon — removed** (user, 2026-12-31: "remove the select favourite icon function, and no need this icon").
  No picker on My Profile, no icon on the Home card (the top-right circle went too). Don't reintroduce it as decoration
  elsewhere.
- **My career** (user, 2026-12-31: "more gamify… preserve the ui i want, e.g. calm"; *built on dev 2026-12-31, reviewed,
  not released* — `TeacherMyCareerPage.tsx`, `career/RingTile.tsx`, `career/AchievementStrip.tsx` compact,
  `common/StaffCoverColour.tsx`). The next step only; the full ladder is the career map. Order: title → hero → Skill
  badges → Active quests. The only excitement is the stones, the rings and one pulse — no confetti, XP or streaks.
  **Hero: the badge in the centre** (user, 2026-12-31: "showing the badge in the center… i want the user feel proud
  with the title"; *built on dev, reviewed 2026-12-31* — replaces the 1.271.0 trail across the cover). Every width.
  **Split into two cards** (user, 2026-12-31: "the badge, title, stars and level can be in its own card"; *agreed, not
  built* — the sketch below is today's): **card 1** = cover, spotlight, badge, title, stars, level, padding bottom 24;
  **card 2**, 12 below = the Next block as a white `STAFF_CARD` of its own (radius 24, padding 16, no lilac inset; all met
  → it stays white, only the stones, run, bar and line go green), then "View career map" under the stones, auto width,
  left-aligned. No next step → card 1 alone. Skill badges stay 32 below the last card.
  ```
  ┌──────────────────────────────────────────┐  STAFF_CARD, radius 28, overflow hidden, padding 0 0 20
  │ ▓▓▓▓▓▓▓▓▓▓▓  StaffCoverColour 184  ▓▓▓▓▓▓ │
  │               ((  spotlight  ))           │  200 round, white solid to 56 %, then fades
  │                 [ BADGE 120 ]             │  top 24, centred = Link to the career journey
  │                   ‿‿shadow‿‿              │  88 × 14 contact shadow
  │               Assistant EI                │  26/800 plum centred, balanced; 22 past 22 chars; never cut
  │            ★★☆☆  Level 2                  │  stars 15, 8 below
  │ ┌──────────────────────────────────────┐ │  20 below, margin 0 16; lilacSoft (all met #DCFCE7), radius 20
  │ │ [next 44]  Next                       │ │  12/600 dusk; next badge faded (.55, grayscale .5) until all met
  │ │            Junior EI                  │ │  16/800 plum, 2 lines
  │ │            4 missions to go           │ │  13/700 violetText
  │ │ (✓)━(✓)━(✓)┄( )┄( )┄( )┄( )           │ │  14 below; role="img"
  │ └──────────────────────────────────────┘ │
  │           (road  View career map)         │  lilac pill 44, 16 below
  └──────────────────────────────────────────┘
  ```
  - *Badge*: `BadgeArt` 120 with **`mix-blend-mode: multiply`** (`blend`), so a badge uploaded on a white square melts into
    the spotlight; the fallback is the lilac circle with the shield. The page's one moment: on first mount the artwork
    rises in (scale .92 → 1, opacity 0 → 1, 360 ms `cubic-bezier(.2,.8,.2,1)`), no-preference only, never on a refetch.
    **Motion stays on the artwork, never on the link** — a transform on the link isolates the blend and shows the square.
  - *Stones*: a stone per promotion mission up to 7 (`STONE_LIMIT`), in a straight row (`space-between`, centred when 1)
    on a 2 px dotted `track`; a 3 px solid run joins the done ones. Done 16 violet with a white tick 8, to do 14 white
    with a 2 px `track` ring; **all met → stones, run and strip green** (`#16A34A`, strip `#DCFCE7`), the next badge lit.
    Over 7: a 6 px bar, done / total. One `role="img"` label: "Assistant EI to Junior EI: 3 of 7 promotion missions done".
  - *Pulse*: stones done since my last visit scale 1 → 1.25 → 1 once (400 ms, 80 ms stagger), no-preference only. The
    count is kept per teacher (`kc-career-seen-<id>`); an admin's View Staff App never moves it.
  - *Strip words*: "4 missions to go" / "1 mission to go" · all met: `faCircleCheck` + "All 7 missions done" `#047857` · none
    set: "No missions set yet" (dusk 600, no stones). **No next step** (top role, not on the ladder, no position): the
    badge, spotlight, title and level only — no strip, no "View career map".
  - *Skill badges*: up to 3 medals (`RingTile` 64; earned = green ring + tick pip, locked = grey tile + lock pip), a
    contact shadow, name, "2 of 14". "View all" only when there are more than 3. **One tile everywhere:**
    `SkillBadgeTile` (`career/AchievementStrip.tsx`) — the teaser (button → the badge's sheet, `width` 104 / 116) and the
    Skill badges page (`TeacherSkillBadgesPage.tsx`: one white card, 3 across on a phone, 4 wider, `size` 72, `fullName`,
    a Link to the Mission board on that category). Earned = "Earned" with a tick in `#047857` (never colour alone).
  - *Active quests*: the top pinned mission on its own card (`RingTile` 64, category chip 24, title 17/800 up to 3
    lines, "1 of 1 step" / "0 of 3 steps"), the rest as rows in one card (`RingTile` 48, title 15/700, "1 of 2"; a
    hairline from x 78). Arc violet; in review `#D97706` + "In review"; done green. Tap → the read-only quest pop-up.
    "View all missions" only when there are quests; none → `StaffStateCard` "Pick your next focus" + "Browse missions".
- **My strengths** (user, 2026-12-20: "motivate the staff by showing their most core value demonstrated"; *built
  2026-12-22, not released; reviewed* — `strengths/MyStrengthsPage.tsx`, `strengths/StaffStrengthsSection.tsx`; BR-PTS-183 to 199; needs Core values on earning rules). Counts times recognised per core value — never points, never a ranking of
  staff. **Every school value is listed, with its count or "Not yet"** (user, 2026-12-31: "All school values, with
  counts"; *built 2026-12-31, not released* — BR-PTS-372 to 377). The page's title is **"My values in action"**.
  - **Not a third progress system.** Rank = my role (shield, violet ring, stars, %). Skill badge = what I can do (round
    medal in the category's colour, lock, 1 / 12). Strength = what others recognise me for: a flat round tile with the value's icon, a count, plain words. So
    never a ring, medal, star, lock, bar, % or "x / y" on a strength, and no level words on the page. **Each value's tile
    is in its own Settings colours** (`valueColours(s)` in `utils/companyProfile.ts`: `valueTile(place)`, grey `#f1f5f9` /
    `#475569` once removed — one copy, also Nominate's) — since 2026-12-31, replacing "one violet for every value", as
    every value now shows and the colour tells them apart. Home's chip stays pink (the user's choice).
  - *Home chip* (`StrengthsRow`, the user's pick C, 2026-12-31 — replaces the hairline row): last in the identity card's
    body, a `Link` 44 high (`margin: 6px 0 -6px`, `kc-press-text`) round a 34-high pink chip — `#fce7f3`, text `#9d174d`
    14/700 (7.4:1), radius 999, padding `0 12 0 4` — holding the value's icon 13 `#be185d` in a 26 white circle, **"Known
    for Integrity"** (one line; the value and its Chinese name shorten with "…") and a chevron 11. Pink on the gold card
    too. No count on the chip — it's in the link's `aria-label`, "Known for ⟨value⟩: recognised ⟨n times⟩, my values in
    action" ("Known for Integrity: recognised 12 times, my values in action" — it starts with the visible words), and on
    My strengths. **Only with a top value** (user, 2026-12-23: "if not strength, then shouldn't show the text"): none yet,
    loading or failed → no chip, no placeholder words, no error on Home. `TeacherHomePage` fetches
    `strengthsKey` and passes `top` to `StrengthsRow`; the chip fades in (`kc-fade-in`) a moment after the card — never reserve its height
    (most people have no top value, so a held slot would collapse for them instead). Home is then the only way in, so
    someone below Starter reaches My strengths when their first value reaches 3.
  - *Page* `/teachers/:id/my-strengths` on `RewardsFrame` (one column everywhere): title **"My values in action"**,
    `GO_BACK`, Home lit; not inside Rewards. Order: (view-only band) → Known for card → "Other values" → Moments (as
    built 2026-12-31).
    - **Known for card** (no visible heading, padding 20): tile 44 round in the value's own colours, icon 18 · the value
      20/800, wraps · "Recognised 12 times" 13 — and nothing else: no level, no bar, never how far to the next level.
    - **"Other values"** (`SectionLabel`; left out when there's no Known for value — the list then comes first, holding
      every value): one `card` `<ul>`, padding `4px 0`. A row: min height 60, padding `10px 16px`, gap 12; from the
      second row a hairline from x 64 (past the tile). Tile 36 round in the value's colours, icon 14 · the name 15/700
      `RC.heading`, wraps (`overflow-wrap: anywhere`); a removed value adds "No longer a core value" 13 `RC.muted` under
      it · at the right, never wrapping: **"3 times" / "1 time"** 14/700 `RC.body` tabular, or **"Not yet"** 14/500
      `RC.muted` (`NOT_YET`, `api/strengths.ts`; never "0 times"). Screen readers: "Recognised 3 times" / "Not yet
      recognised". **A "Not yet" row looks calm, not failed**: same tile colour, name and weight as a recognised row —
      only the word at the right changes. The Known for value isn't listed again. Rows don't open anything: no chevron,
      no hover. No "Show more" (a school's list is short).
    - *Order* (the server's, `strengths.logic.ts` `strengthsOf`): the Known for value, then the current values by count,
      ties and every "Not yet" in the Settings order, then removed values they were recognised for (a removed value never
      recognised doesn't show).
    - *States*: no core values set up → `EmptyCard` "Nothing here yet." + "Your school hasn’t added its core values.";
      set up but nothing known for yet → the list of every value first. Someone else's page: the same under the
      view-only band. The staff record's table (`StaffStrengthsSection`) says "Not yet" for 0 too.
    **MOMENTS** (option B, *built 2026-12-23, not released*): **the latest 5** (`MOMENTS_PREVIEW`), no sentinel. **"See all 23"** on
    the heading row, right — 13/700 `#7c3aed`, 44 tall (28 desktop), its word on the eyebrow's baseline and its extra height
    reaching up into the gap above (the eyebrow stays 24 below the card above it, like every other eyebrow); `aria-label` "See all
    23 moments"; opens the Moments page through `link()` (a preview stays one). **Only past 5** — with 5 or fewer it would show
    nothing new (a link, not a filter, so §6's "never hide" doesn't apply). Loading / error ("Couldn’t load moments." + Retry)
    under the eyebrow; left out at 0.
    **The moments are a timeline** (user, 2026-12-23, "make it like a timestamp" → picked *Timeline*; *agreed, not built* —
    replaces the hairline rows; `strengths/MomentRow.tsx`, both pages). One grant = one row. Never the points, who granted it,
    or what the colleague wrote — on the row; the nominator's words show only in the sheet a row opens ("A moment opens", 2026-12-30). Inside the section's white `card`, padding 16 all round, **no hairlines** (the rail groups).
    ```
    21 Dec   ●  Owned up honestly                [48]
    3:45 PM  │  ♥ Integrity
             │  Nominated by Mei
             │
             ●  Owned up honestly
    10:12 AM │  ♥ Integrity
             │  Your nomination
             │
    17 Dec   ●  Helped a colleague
    2:30 PM     ♥ Kindness
    ```
    - *Columns*: date `4.5em` (in the 13 px font, so it grows with text size) · 12 · rail 8 · 12 · text `1fr` · 12 · the
      48 thumbnail (only with files). Same at every width (`RewardsFrame` is one column); at 320 px with 200% text the text
      column wraps by word, never cut (`overflow-wrap: anywhere`).
    - *Left, the timestamp* (`<time dateTime>`, left-aligned on the card's 16 edge): line 1 the day "21 Dec" 13/700 `#334155`,
      `line-height: 21px` so it shares the rule name's first line. **The timeline shows the day only, no time line** (user,
      2026-12-30, on the timeline: "remove the time, just show the date"; built 2026-12-30; the pop-up's date has no
      time either) — what follows about the time is superseded. Was: line 2 the time "3:45 PM" 12 `#64748b` tabular, 4 below in an 18 px line — on the values line's baseline (review 2026-12-23) —
      Malaysia time, 12-hour, capital AM/PM (`Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kuala_Lumpur', hour:
      'numeric', minute: '2-digit' })`). **Same day: the day once**, on the day's first row; later rows leave line 1 blank and
      keep their time on line 2 (screen readers still get "21 Dec, " as `SR_ONLY` text). The year only when not this
      Malaysian year, and only on My strengths ("21 Dec 2025", "21 Dec" kept together, so it breaks before "2025"); never on the
      Moments page, whose month heading carries it. No time in the reply (`at` missing) → the day alone, no time line.
    - *Rail*: a dot 8 × 8 `#7c3aed` per row, centred on line 1 (the page's one accent — it means nothing else, same on
      every row); the line 2 px `#e2e8f0`, rounded, from a dot's centre to the next one's. It **stops at the last dot**:
      nothing above the first or below the last (the preview's 5th, a month's last on the Moments page).
    - *Right*: line 1 the rule's name 15/600 `#0f172a`, line-height 21. Line 2 its values — `CoreValuesLine` at 13, its own 4 above
      (each value's icon + name, "Core values" below). Line 3, 2 below, 13 `#64748b`, who nominated: "Nominated by Mei";
      their own nomination (BR-PTS-183, 254 — user, 2026-12-23: "nominate themselves calculated as well") **"Your
      nomination"** to the owner, **"Self-nominated"** to anyone viewing; a direct grant → no line 3.
    - *Gaps*: 16 between rows of the same day, 24 between days. Rows themselves aren't tappable — the thumbnail is the only
      control (48, so ≥ 44). Nothing animates (no drawn line, no fade), so nothing to switch off for reduced motion.
    - Helpers in `api/strengths.ts`: `momentTime(at)` "3:45 PM", `momentWho(m, isOwner)`; `momentLine` stays for the staff
      record's phone rows. `fmtDay` decides "this year" by the browser's clock — use the Malaysian year (`malaysiaDay`).
    - **The time** comes from the grant's `createdAt` (kept to the millisecond, never sent yet): the moments reply gains
      `at` (ISO). For a nomination it's when it was **approved** — the moment of recognition, the same day `date` holds.
    **Its files** (*the 48 thumbnail is superseded by "A moment opens" below, 2026-12-30; the viewer, caption, gone words and cache key still apply*; BR-PTS-241, 242; ADR 0054) — the moments reply's `files` (`{ id, kind, size, name }` or
    `{ id, kind, gone: true }`), cache key `['strength-moment-file', teacherId, momentId]`, `allowDownload` false:
    - a **48 × 48 thumbnail** (radius 8) at the right, its top on line 1's top (timeline), 12 from the text — the row's only button: the first file
      still there (a photo cover; a video `#0f172a` + white `faPlay` 14); with 2+ files a "+2" badge bottom-right (11/700 white on
      `rgba(15,23,42,.75)`, 18 high, radius 999), counting gone ones too so it matches "1 of 3"; a document first: `#f1f5f9` + `faFilePdf` 16 `#475569`; loading a plain `#f1f5f9`;
      failed `#f1f5f9` + `faCircleExclamation` 14 `#64748b` (a tap still opens the viewer, which has Retry). `aria-label` "Open the
      photos from “Helped a colleague”, 21 Dec, 3:45 PM" (the time tells two same-day rows apart; `filesNoun`, §5 "Nominate": the photo / photos / video / document / documents / photos and video / photo and video / files);
      focus `2px #7c3aed`, offset 2. Thumbnails load only once on screen (each photo is the full ~1 MB file).
    - opens `PrivateFileViewer` (§4) at that file, caption the rule's name over "21 Dec, 3:45 PM · Nominated by Mei" (or "Your nomination" / "Self-nominated"); Remove for
      `canRemoveFiles` (§5 "Taking a file down").
    - **every file gone** → no thumbnail; a last line, 2 below, 13 `#64748b` (`goneText`): "Photo no longer available" · "Photos no longer
      available" · "Video no longer available" · "Photos and video no longer available" · "Document no longer available" ·
      "Documents no longer available" · "Files no longer available". **Some gone** → the row is unchanged;
      the viewer shows the gone one in its place. Never who or why.
    **A moment opens** (user, 2026-12-30: "if have attachment, allow user to click to view it. this is to encourage their
    postive behavior"; answers: a small photo icon, a sheet with the note and who nominated, files only for those who may
    already see them; *designed 2026-12-30, not built*). **This replaces the 48 thumbnail above**, which loaded every
    row's photo. Both timelines get it: My strengths' latest 5 and the Moments page.
    ```
    21 Dec   ●  Helped a colleague [clip]      <- files: the paperclip after the name, no count, no chevron
             │  ♥ Kindness
             │  Nominated by Mei
    17 Dec   ●  Owned up honestly             <- nominated, no files: no marker (it still opens)
             │  ♥ Integrity
    15 Dec   ●  Strong appraisal              <- a direct grant: plain, doesn't open
    ```
    - **Which rows open** (user, 2026-12-30): **every moment from an approved nomination**, with or without files, a
      note, or anything else for this reader — old ones too, and when every file is gone. A **direct grant** never
      opens: a plain row, no marker, no tap. One rule for every nominated row is easier to learn than "only those with
      photos", and who nominated you is itself the encouraging part. What the pop-up holds is the server's call.
    - **The marker** (user, 2026-12-30: "no need the >, and just the attachment icon next to the action. no need show
      the number"; *built 2026-12-30*): **no chevron and no count** on the staff app's timelines.
      - With files: `faPaperclip` 13 `#64748b`, 6 after the rule's name, inline (it wraps with the name, never pushed to
        the row's edge), `aria-hidden` — one icon for photos, videos and PDFs alike. Files this reader may not see
        don't count; gone ones do.
      - Without files: nothing. A nominated row still opens; its cues are the hover tint, focus ring and pressed state
        (below). The user's call: on a timeline the chevron on every row was noise.
      - The number of files stays in words for screen readers (the `aria-label` below), never colour alone.
      - The **staff record** (admin, below) keeps its marker with the chevron and count: there the marker *is* the
        button in a table column, and on desktop it's the only sign a row opens.
    - **The button**: the row's right column (name, values, who, marker), `<button type="button">`, text-left, min 44,
      `aria-haspopup="dialog"`.
      - `aria-label` "Helped a colleague, 21 Dec, nominated by Mei, 2 files" (`momentFilesWords`: "1 file" / "3 files",
        "1 document" / "2 documents" when all are PDFs — the list reply carries a count, not the kinds; no files: without
        the last part; *built 2026-12-30*).
      - Desktop hover: `#faf8ff` behind the column, radius 8, padding 4 8 with matching negative margin, so the text
        doesn't move.
      - Focus `2px #7c3aed`, offset 2; it returns to the row when the pop-up closes.
      - The date and rail stay outside the button. The timeline's sizes and gaps are unchanged.
      - **All files gone**: it still opens (a nominated row always does); the pop-up shows the gone slots.
    - **The pop-up** (*changed 2026-12-30 — the user, on the built sheet: "don't use this kind of design in the mobile
      view, use popup in center or new page instead"*): `FormModal` `phone="popup"` — on a phone a **centred card**
      (16 from the sides, max 420, radius 20, its height = its content up to the screen less 32, the body scrolling
      inside; no grabber, no swipe) with the header row **"Close"** leading · **"Moment"** centred · nothing trailing; on
      desktop the same 440 centred modal as before. No main button; Close, Escape and a tap on the backdrop close it.
      Body, top to bottom:
      ```
      Helped a colleague                  17/700 #0f172a, wraps
      ♥ Kindness                          CoreValuesLine 13, 4 below
      21 Dec 2026                         13 #64748b, 4 below (the year always here)
      ─────────────────────────────────── hairline, 16 above and below
      Nominated by Mei                    13/600 #334155   (own: "Your nomination"; a viewer: "Self-nominated")
      “Ali stayed after class to set up   15 #334155, 1.5, pre-wrap, 4 below, in “ ”
       the hall for the concert.”         (own nomination: their words, labelled "What you did")
      ─────────────────────────────────── only when files follow
      Photos                              13/600 #334155 (filesNoun, capitalised: "Photos and video", "Document")
      [64] [64] [PDF]                     PrivateAttachments 64, 8 apart; a tap → PrivateFileViewer at that file
      ```
      - No note sent — none written, a nomination sent before this release (only those from this release on show the
        nominator's words), or not for this reader: no quote and no placeholder about it, just "Nominated by Mei".
      - No files: no second hairline, no Photos block.
      - Gone files keep their slot ("No longer available"). Never who or why.
      - The viewer's caption and Remove (`canRemoveFiles`) are as above. The viewer sits above the pop-up; its Escape
        closes only the viewer.
      - Loading (the pop-up fetches the moment's note and files when it opens): the header at once from the row (name,
        values, date, who); under the hairline nothing for 250 ms, then `faSpinner` + "Loading…" 13 `#64748b`. Failed:
        "Couldn’t load this moment." + **Retry** (text button, 44). Gone meanwhile (404, no retry): "This moment is no
        longer available." 13 `#64748b`, no Retry (*built 2026-12-30*).
      - *On the staff record* (admin look, *built 2026-12-30*): the Moments table's last column (was Files) has no
        visible heading (screen-reader "Open"); a row that opens has the marker there as a button, right-aligned, min
        28 × 28, `title` "Open this moment"; phone rows: the whole row text is the button, the marker at its right. The
        same pop-up, Close in the admin indigo.
    - **Viewers and the preview** (team view, View Staff App): the same, but only what the server sends them.
      Every nominated row opens for them too; the pop-up holds what they may see.
    - The rule above, "never … what the colleague wrote", no longer holds for this pop-up. The rows themselves still
      show no note and no points.
  - *Moments page* (*built 2026-12-23, not released*) `/teachers/:id/my-strengths/moments`, `strengths/MomentsPage.tsx`:
    `RewardsFrame` "Moments", top bar "Moments" (`TITLES['my-strengths/moments']`; `TeacherTopBar`'s section test is
    `tail.startsWith('my-strengths')` → Home lit), `GO_BACK` (no history → Home, as every spoke). Viewers: `ViewOnlyBand`
    "Viewing Leonie’s moments. From points given. Not an appraisal." (preview "Preview of Leonie’s moments. …"; the name from `strengthsKey`).
    Grouped by month of the moment's Malaysian date, newest first: `SectionLabel` "December" (this year) / "December 2025"
    (earlier), one `card` each holding that month's own timeline (its rail ends at the month's last dot; the next month's
    card starts a new one), days "21 Dec" with no year, 24 between months, no count per month (one grant can be several moments — it would
    clash with the "times"). 20 rows, then `LoadMoreSentinel` (`key={count}`); a month — and a day, its date not repeated — carries on across the break. Loading
    `LoadState` "Loading your moments" (viewers "Loading Leonie’s moments"); "Couldn’t load your moments." / "Couldn’t load
    Leonie’s moments." + Retry; empty "No moments yet." + "When you’re recognised for a core value, it shows here." (viewers
    "When Leonie is recognised …"; no core values: "Your school hasn’t added its core values.").
  - *States*: no value at Starter → no Known for card, the list is "Recognised for" (each row its name and "1 time" / "2 times" only). A tie →
    the one recognised last, unsaid. Nothing → "Nothing here yet." + "When you’re recognised for a core value, it shows
    here." (no core values set up: "Your school hasn’t added its core values."). Failed "Couldn’t load your strengths." +
    Retry. A level lost with a removed grant: just the new count, no message.
  - ~~*Leaderboard* (step two)~~ — **gone** (user, 2026-12-27; BR-PTS-279; built on dev, not released). Was: the top value's name only — its icon (§5 "Core value icons"; `faHeart` by default) 11 `#64748b` + 13 `#475569`, under the name on the podium (2
    lines, then "…"), beside the movement in rows and Your place; not on climbers. No count or level; the order never
    changes; none → nothing. Screen reader "Known for Love".
  - *Staff record*: its own **Strengths** section (⋯ menu, `faHeart`, `?tab=strengths`, after Career History), view-only, admin
    look: `faCircleInfo` "From points given. Not an appraisal." always · table Core value · Level · Recognised · then Moments
    (Date · For · Core values · Nominated by). No bar or "more to". On a phone the Moments are stacked rows, not a sideways
    table: For 13/600 `#1e293b` · core values 13 `#475569` · "4 Dec · Nominated by Mei" 12 `#64748b`, hairlines between.
    **Not a timeline** (*agreed 2026-12-23, not built*): an admin record stays a table to scan. The time joins the date —
    Date cell "21 Dec, 3:45 PM" (nowrap, tabular; "21 Dec 2025, 3:45 PM" other years), phone "21 Dec, 3:45 PM · Nominated by
    Mei". Their own nomination: "Self-nominated" (Nominated by cell 13 `#475569`, not the "—" grey). No value icons here.
    The levels line under the Strengths table, inside its card, 12 `#64748b`, 12 above (*built 2026-12-23, not released*).
    *Agreed 2026-12-23, not built (with the files):* a 5th Moments column
    **Files** — a 40 px thumbnail with "+n", or "No longer available" 12 `#64748b` when every file is gone, empty with none; the
    phone rows become the 2-line moment row (13/600 over 12) with a 44 thumbnail. Remove in the viewer for `canRemoveFiles`.
    The record keeps all moments, 20 then "Show 20 more" (not the 5 + See all).
    Someone above the person who can't open staff records (a Team Lead without HRMS) opens their My strengths page instead,
    under the band "Viewing Amelia’s strengths. From points given. Not an appraisal." (BR-PTS-195). **Way in:** Staff points →
    the person → ⋯ "See Amelia’s strengths" (`faHeart`, after "See Amelia’s Rewards page") — the record's Strengths section
    for those who may open staff records, the My strengths page for anyone else. Colleagues can't open either. Someone else's
    empty page: "When Amelia is recognised for a core value, it shows here."
- **How a reward is used: three switches per reward** (user, 2026-12-30: "we only transfer money when receipt is
  uploaded … half day leave, hr need to approve when user want to use it"; answers: a receipt to use it, paid what was
  spent up to the RM value, HR approves and marks it paid, "Needs HR's OK to use" per reward, "skip deliver" per reward —
  *agreed and built 2026-12-30, not released; reviewed in the browser 2026-12-30*; ADR 0073: no new status, the pay state
  worked out from fields, receipts private to the owner and whole-school HR). **Every refusal is in the server's words**
  (backend `rewardUse.logic.ts`; the browser's copy in `api/rewardReceipts.ts`, kept in step by parity tests).
  - *Settings → Rewards form* (`PointsItemForm.tsx`, the Who column): Stock → **"Using it"** (13/600 `#334155`) → Active.
    ```
    Using it
    (●) Needs HR's OK to use
          (○) Ready to use at once
          (○) Needs a receipt
          Use within  [A set number|No limit]  [90] days
    (●) Active
    ```
    `FormSwitch`es, 16 apart; 2 and 3 indented 48 on desktop (under switch 1's title, as the limits), none on a phone
    (`trailing`, 44). **1 "Needs HR's OK to use"** — on by default, and every existing reward starts on. **2 "Ready to use
    at once"** — redeeming goes straight to Ready to use, no deliver step. **3 "Needs a receipt"**. While 1 is off, 2 and 3
    are `disabled` and **keep the state they had** (a disabled switch that was on shows on, in the pale accent), reason in
    the hint slot "Only when it needs HR’s OK to use." — **nothing switches itself**; turning 1 back on before saving brings
    them back as they were. **They are saved as off** (the server keeps only what applies — its refusal otherwise: "Turn on
    Needs HR’s OK to use first."), so the form opens with them off next time. 3 is also disabled while the RM value is blank
    or 0: "Set an RM value first."; on and the RM value then cleared → red under RM value "A receipt reward needs an RM value
    above RM 0.", Save off. **Use within** stays shown and editable while 1 is off, with the grey reason under it, 12
    `#64748b`: "Doesn’t apply while it needs no OK to use." (value kept). No other lines. Both limit controls in this form run **"A set number | No limit"** (Use within is
    built "No limit | A set number" — to fix).
    **Asked at Save, not at the flip** (as core values): 1 turned off and the server counts N > 0 redeemed, not yet used →
    `ConfirmDialog` "Stop needing your OK for “Coffee voucher”?" · "3 redeemed “Coffee voucher” will no longer need your OK
    to use." · **Save** ("Saving…") / Cancel (not destructive); N = 0 → no dialog; Cancel → back to the form, nothing lost.
    **An ask to use already waiting stays, and is still answered.**
  - *Staff app*:
    - Catalogue card and reward page, receipt rewards only: "Up to RM 15.00" 13 `#475569`, tabular, under the points.
    - **Switch 1 off**: once received, no Use — a grey note `faCheck` "Received on 3 January."; the reward goes to **Past
      rewards** as "Received on 3 Jan", pill "Received"; no "Use by". **Dates only, never times** (user, 2026-12-30:
      "remove the time, just show the date").
    - **Switch 2 on**: redeeming goes straight to Ready to use; the redeem toast "Ready to use"; never in Waiting to receive.
    - **Use sheet** for a receipt reward (`UseRewardSheet.tsx` `ReceiptSheet`; `FormModal` 440, a sheet on a phone, title
      "Use RM15 treat"). Lines under the amount and the date are theirs; the rest goes in the footer line (`problemText`):
      1. **Receipt** — `AttachmentPicker`, photo or PDF, 1–3, required: grey footer "Add a photo or PDF of the receipt." /
         "Getting the receipt ready…" while a file is prepared; the picker's own "Up to 3 files.".
      2. **Amount spent** — `RmBox`, required, kept as typed. Grey while empty or half-typed ("12."): "Enter the amount
         spent." / "Enter the amount spent in ringgit, with at most 2 decimals."; red when wrong: that same line · "The
         amount spent must be more than RM 0.00." · "The amount spent can be at most RM 99,999.99.". While valid, one fact
         line in its place, 13 `#475569`, `role="status"`: "You’ll be paid RM 12.00." / "You’ll be paid RM 15.00, the most
         this reward pays."
      3. **Receipt date** (replaces "When") — required, today by default, the picker held to the day it became theirs …
         today (or the last day, if earlier). Red under it: "Add the date on the receipt." · "The receipt must be dated
         from 3 Dec 2026, when this reward became yours." · "The date on the receipt can’t be in the future." · "The
         receipt must be dated by 31 Jan 2027, this reward’s last day." (`dateText`: "3 Dec 2026", the server's own).
      4. **Note** — optional, ≤ 500: red footer "Keep the note to 500 characters."
      **"Send receipt"** ("Sending…"), off until valid, the reason as its tooltip; toast "Receipt sent". A refusal stays in
      the sheet, red, in the server's words.
    - **The held reward's page** (`UseSection`), one note per state, dates without times: **Receipt sent** — pill "Waiting
      for approval to use" (the same pill as any ask to use: one status, one word) · amber `faHourglassHalf` "Receipt sent ·
      RM 12.50 spent." + the note + the receipt thumbnails (44, open in `PrivateFileViewer`), **Withdraw** under it (owner
      only; toast "Receipt withdrawn" — *to build*, today "Ask withdrawn") · **Approved** — amber "Approved · RM 12.00 to be paid.", pill "Being paid", stays in
      the active section (Waiting to receive); **it can't be cancelled** · **Paid** — grey `faCheckDouble` "Paid · RM 12.00
      on 5 January.", pill "Paid", moves to Past rewards ("Paid on 5 Jan") · **Declined** — red `faBan` "Your receipt was
      declined." + the reason, and **Use** shows again. Viewers: the same notes without amounts or thumbnails, no buttons.
  - *HR — Rewards to Deliver* (`RewardsToDeliverPage.tsx`):
    - **Five views**: To deliver · Asked to use · **To pay** · Delivered · Cancelled, with counts. Desktop
      `SegmentedControl`; **at phone width one full-width `PillSelect`** "View" ("To pay · 4") — five segments don't fit
      360. Approved-but-unpaid rewards count in the Rewards hub's pending number (they're work HR still has to do).
    - **To pay** (`ToPay.tsx`) — a `PillToggle` "Unpaid · Paid". *Unpaid*: oldest approval first, all of it; at the
      toggle's right, 13/600 tabular, "4 to pay · RM 48.00". Desktop: Staff · Reward (tile 24, name, reference) · Receipt
      (thumbnails 40, "+1") · Spent · **To pay** (right, tabular, 700) · Approved (date) · **Mark as paid** (outline, 32) ·
      ⋯ "View receipt…". Phone: rows like Asked to use's — tile + reward 15/600, the person, "Spent RM 12.50 · **Pay RM
      12.50**", "Approved 18 Dec" 12; the first thumbnail (44, "+1") at the right; **Mark as paid** full width (44) + ⋯.
      Nobody marks their own: the button and "Mark as not paid…" stay shown, off, with "You can’t mark your own reward paid
      or not paid." under the name.
    - **Mark as paid** → `FormModal` 400 (`PayDialogs.tsx`), title **"Mark as paid"** (*to build*: today "Mark RM 12.50 as paid", whose header button wraps at 390), subtitle "RM 12.50 · Aisyah binti
      Rahman · RM15 treat" (the amount first: it's what's transferred). The title holds no amount so the phone sheet's
      header button stays on one line. Date paid (today by default; red "Add the date paid." · "The date paid can’t be in
      the future." · "The date paid can’t be before 18 Dec 2026, when it was approved.") · Reference (optional, ≤ 60,
      placeholder "e.g. bank reference"; "Use 60 characters or fewer for the reference.") · **Mark as paid** ("Saving…");
      toast "Marked as paid". Someone else got there first → info toast in the server's words, the list refreshes.
    - *Paid*: newest first, 50 at a time; the row shows "Paid 5 Jan" + the reference. ⋯ **"Payment record…"** · "View
      receipt…" (off, "No receipt files.", once the receipt is cleared away) · separator · **"Mark as not paid…"**
      (`ConfirmDialog` "Mark RM 12.00 as not paid?", "It goes back to Unpaid, and Aisyah is told your reason.", a required
      reason ≤ 500, **Mark as not paid** / Back; back to Unpaid; **the owner gets a bell**, as they were told it was paid).
      **Payment record** (read-only `FormModal` 440, subtitle "RM15 treat · Aisyah binti Rahman"): Spent · Paid · Date
      paid · Reference ("None") · Marked by · Receipt date · Receipt (thumbnails) · **History** — each step oldest first,
      "Paid RM 12.00 · 5 Jan · Siti" (+ the reference) / "Marked as not paid · 6 Jan · Siti" (+ the reason).
    - Empty "Nothing to pay." / "Nothing paid yet."; failed "Couldn’t load payments." + Retry.
    - **Asked to use**, receipt rows: the thumbnails + "Spent RM 12.50 · Pay **RM 12.00**" (13, tabular) under the reward;
      the For column (phone: after the name) reads "Receipt 3 Dec" — the receipt's date, where other asks show the day
      wanted. Approve → toast "Approved · RM 12.00 to pay", the row moves to To pay. **Decline, a receipt row**: "Decline
      Aisyah’s receipt?" · "RM15 treat stays Aisyah’s to use, and she is told your reason." · toast "Receipt declined"
      (staff read "Your receipt was declined." — one act, one word; *to build*: today the ask words).
    - **Delivered**, a reward with switch 1 off: no Approve / Decline, no "ask" words — "Received 3 Jan".
    - Receipts are private: anyone else sees "Receipt sent", no thumbnails.
- **Home's shortcut tiles come in two groups** (user, 2026-12-08: HR and operation kept apart; *built, not yet released* —
  `teacherHome/QuickActions.tsx`): **Around school** (Incident log · Facilities · Request item · Nominate · **Our
  culture** · **Guide ideas** — built; Guide ideas is a tile since 2026-12-30, last, only with the Operation module and
  only in your own app; "Our culture" below), then **Pay & growth** — **one card,
  two rows** (user, 2026-12-30: "arrange in order career > pay > reward, then next card appraisal > training", then
  "combine these card", then no lines between the rows: "remove the horizontla i just mention want to add"; built):
  [My career · My pay · **My benefits** · My rewards] and [My appraisal · My training]. A group is `cards:
  QuickAction[][]`: each list starts a new row of four columns in the group's **one** white card. **Spacing**: card
  padding 12 top and bottom, rows **16 apart** (a grid `rowGap`), each tile's own 4 — so 16 at the card's edges and
  24 between rows (*to fix*: built as 12 + 12 padding per row, about 30 between rows at 390, which splits the card in
  two bands); one `<section
  aria-labelledby>` for the heading. **My benefits** (user, 2026-12-30: "adding a my benefits, and move the benefits page
  to here"): `faShieldHeart`, `#15803d` on `#f0fdf4`, opens `/my-compensation/benefits` (Benefits & Perks; its Back
  returns to Home). **No lines between tiles** (user, 2026-12-30: "the vertical line can be removed in between each
  button") — the tiles' spacing does the grouping. The staff's words, not the admin areas' (user, 2026-12-15: were
  "Operations" / "HR"). A new tile joins the group **for what it's about**: something you do about the school day (report, ask for, put
  forward) → Around school; your own pay, career, benefits, points → Pay & growth's first row; your appraisal and training → its second row. Mostly that's the admin area that
  runs it (Operation / HRMS); Nominate is HRMS-run but about the work done at school (a colleague's, or your own), so it's Around school. **A
  tile that needs a module goes last in its group**, so the others keep their places for everyone (as the tab bar). Each
  group: the Home eyebrow as an `<h2>` (`#475569` here — `#64748b` is only 4:1 on the violet wash) over a 4-column grid, the same columns in every group (no group-level `perRow`), never 5 (at 360 a tile is 76 wide, its label 68); a fifth tile starts a second row at the
  left, same size — never a scrolling row or smaller tiles. A group with no tiles is left out, heading too. Each group is placed on its own (§5
  "Staff Home order" — today side by side, right under the identity card; built 2026-12-15): `QuickActions` takes `group: 'operations' |
  'hr'` and renders that one `<section aria-labelledby>`; the training query is shared by its key (no second fetch).
  **Nominate is a Home tile** (user, 2026-12-23: "a button at the home is required. otherwise it's too hard to
  reqeust" — it was Rewards → How to earn → a row; renamed from "Request points" the same day, the user's pick; *agreed, not built*; layout and words the designer's):
  - *Place*: Around school, **after Request an item**, before My guide ideas: Incident Log · Facilities · Request an item ·
    **Nominate** · My guide ideas. Without Operation that's one row of four; with it, My guide ideas starts the second
    row (+112 px).
  - *Tile*: label **"Nominate"** (one line; one word, so it never wraps at 360), `aria-label` "Nominate someone for
    points", icon `faHandHoldingHeart` (the How to earn row's), colours Rewards' `#be185d` / `#fdf2f8` — the
    points family. Opens `/teachers/:id/rewards/requests/new`, the same form as How to earn.
  - *No badge* — a tile badge means something waits for **you** (My training's trainees). Your own waiting nominations wait on
    someone else; their count stays on How to earn's My nominations row.
  - *When no rule allows nominations* (no active rule has either "Staff can nominate a colleague" or "Staff can nominate
    themselves" on, BR-PTS-256): **the tile is left out**,
    like a module-gated tile — a Home shortcut is not a filter or picker (§6 "0–1 choices"), and a greyed tile has no room for
    its reason. The control itself stays where it lives: How to earn's row, off, with "No earning rule allows nominations
    yet." Decided by the `['points-rules']` query (the key `useAskOff` uses, so How to earn and Home share it): shown while
    it loads and if it fails (the form has its own loading and Retry); left out only once loaded with none on. No
    placeholder, no reserved slot.
  - *Someone else's Home* (an admin opening a staff member's Home): the tile shows as it would for them; the form answers
    "Only Adrian can use this." (its existing `EmptyCard`).
  - *Back*: the form is a Rewards spoke — Home stays lit, the top bar's chevron is `GO_BACK`, so Back from the form returns to
    Home. Sent → My nominations (`replace`), whose Back is then Home too. Nothing new to build for this.
  **Our culture** (user, 2026-12-30: "under around the school, i need 1 button to view our school vision mission and core
  value", with a mock-up; answers: value tiles have no tap and no ›; the banner is a soft gradient + Font Awesome icons —
  no picture files — or a photo uploaded in Settings → Company; *designed 2026-12-30, not built*). Read-only: the
  school's vision, missions and core values from Settings → Company (ADR 0070), in English, or in Chinese with the
  page's own **EN | 中文** switch (below; the only staff page with one).
  - *Tile*: Around school, **last** (after Nominate): label **"Our culture"**, `aria-label` "Our culture: vision, mission
    and values", `faCompass`, `#c2410c` on `#fff7ed` (the free warm pair, once the Leaderboard tile's; ≥ 4.5:1). With
    Nominate shown it starts a second row at the left (+ about 100 px at 390). No badge.
    **Left out when there's nothing to show** (vision blank, no missions, no readable values) — a shortcut to an empty
    page; decided by `['settings']` (`fetchSettings`, the key every page uses): shown while it loads and if it fails,
    left out only once loaded and empty (as Nominate). Someone else's Home / View Staff App: the same tile.
  - *Route*: `/teachers/:id/culture` — add `culture` to `TEACHER_SURFACE` (App.tsx) and `TEACHER_PATH`
    (TeacherMobileNav; it falls to Home lit), and its own branch in `teacherTopBar()` before the section switch (an
    unknown tail returns null): `{ title: 'Our Culture', showBack: true, backTo: GO_BACK }` (the bar's Title Case; the
    page's h1 is "Our culture").
  - *Frame*: `RewardsFrame title="Our culture"` (as My values in action: h1 30/800 `#334155`, 24 wider; 16 gutters, max
    640; the layout's violet wash — no own wash), sections 24 apart, `SectionLabel` headings. Nothing on it is tappable.
    ```
    Our culture                    [ EN | 中文 ]   <- h1 30/800 · the language switch at the title's right
    ┌──────────────────────────────────────┐
    │ [ photo, 2:1, when one is set      ] │       <- banner, deep violet → sky, white words; faded sun / seedling
    │ OUR VISION                     (sun) │
    │ Joyful growth for all, a brighter    │
    │ future together.          (seedling) │
    └──────────────────────────────────────┘
    Our mission                                    <- SectionLabel 20/800
    ┌──────────────────────────────────────┐
    │ [icon] Teachers                      │
    │        Support every teacher with    │
    │        real career growth.           │
    │ ──────────────────────────────────── │
    │ [icon] Children …                    │
    └──────────────────────────────────────┘
    Our core values
    ┌────────────────┐ ┌────────────────┐
    │ [icon]         │ │ [icon]         │       <- 2 columns on a phone, 3 from 504 content width
    │ Kindness       │ │ Integrity      │
    └────────────────┘ └────────────────┘
    ```
  - *Vision banner* (only with a vision): one card, radius 16, **no border**, `overflow: hidden`, no shadow.
    **A deep card, white words** (user, 2026-12-30, at 390: "can't see the vision card too celarly" — the first build's
    `#f5f3ff → #e0f2fe` was lilac on the lilac wash; revised 2026-12-30, built): `linear-gradient(135deg, #6d28d9
    0%, #7c3aed 50%, #0369a1 100%)` — the page's one hero, the gradient a brand moment (design-guidelines §4). White on
    each stop: 7.1 · 5.7 · 5.9 : 1, so every part of the card passes 4.5 : 1, the long-vision size included. No photo:
    padding 20 (24 wider), min height 168 (200 wider). Faded icons, `aria-hidden`, behind the text: `faSun` 56 (72
    wider) `#ffffff` at opacity .22, top 16 right 16; `faSeedling` 48 (64 wider) `#ffffff` at opacity .2, bottom 16
    right 24 (review 2026-12-30: the first build's `#fcd34d` at .5 mixed with the violet into a muddy tan — any
    part-opaque yellow on violet does; white keeps the card one colour). **The words run the card's full width, over the
    faint icons** (user, 2027-01-01 — replaces the 64 / 96 reserve). White on an icon at .2–.22 is about 4.0 : 1: fine for
    the large sizes (22 / 24 bold, the short Chinese 20 / 22 bold — large text needs 3 : 1), **not** for the long-vision
    17 / 18 sizes (need 4.5 : 1) — *review 2027-01-01, to build:* with a long vision (over 160 characters; Chinese over
    60) both icons drop to opacity .12
    (≥ 4.6 : 1 on every stop). Eyebrow
    `<h2>` "Our vision" 13/800, sentence case (the Chinese 13/700, letter-spacing .04em), `#ede9fe` (6.0 : 1 on the top-left
    stop, 4.8 on the middle); 8 below it the vision, a `<p>`, 22/700 (24 wider) `#ffffff`, line height 1.3,
    `white-space: pre-line`, wraps, never cut; **over 160 characters** it drops to
    17/700 (18 wider), line height 1.45, so a long vision reads as a paragraph. **With a photo**: the photo first, full
    width, `aspect-ratio: 2 / 1`, `object-fit: cover`, centred, `alt=""` (the words carry the meaning) — the same crop as
    Settings' preview (358 × 179 at 390; 640 × 320 at the 640 column); then the eyebrow and vision under it on the same
    gradient, padding 20 (24), **no faded icons** (the photo is the picture). Text is never laid over
    the photo, so any photo works without a scrim. The 2 : 1 box is drawn at once (gradient-filled) so nothing jumps;
    the photo fades in over 200 ms (none with reduced motion). **Loading or failed → the no-photo banner** (the box
    collapses to it; no spinner, no error, no Retry — it's decoration). With a photo the gradient is painted on the
    words block itself (and on the empty 2 : 1 box while it loads), so the eyebrow always sits on the darkest stop.
  - *Our mission* (only with 1+ missions, Settings order): `SectionLabel` "Our mission", then one white `card` with
    hairline rows (`RC.hairline`, none after the last); a row: padding 16, tile 40 round `STAFF.lilacSoft`, icon 16
    `STAFF.violet` (`iconFor(m.icon)`; one colour for all, as Settings — violet here, not Settings' indigo) — **no icon →
    its number** (its place among all the missions, `missionNumber(i)`) 17/800 violet tabular, line height 1 (built
    2026-12-31, BR-CO-22; 5.2:1); the tile stays `aria-hidden` (the list already says "1 of 4"), 12 gap, then the title 16/800 `#1e293b` over the mission 15 `#475569` line height 1.45, 2 apart; no title →
    the mission alone, 15 `#334155`. Both wrap, never cut. A `<ul>`, no chevron, no hover.
  - *Our core values* (only with 1+ readable values; `readCoreValues` null = none): `SectionLabel` "Our core values",
    then a `<ul>` grid `repeat(auto-fill, minmax(160px, 1fr))`, gap 12 (2 columns at 390, 3 at 640; an odd last tile
    stays its size at the left). Each tile sits on the page, so **white** with the cards' hairline (`card`, "never a
    tint on a tint"), padding 16, min height 112: the value's tile 44 radius 12 in `valueTile(i)` (*i* = its place in
    Settings' list), icon 20 (`iconFor(v.icon)`) in its colour; 12 below, the name 15/800 `#1e293b`, line height 1.3,
    `overflow-wrap: anywhere`. Not a button: no ›, no hover, no `cursor: pointer` (user, 2026-12-30).
  - *States*: loading → the h1, then `LoadState` (spinner after 250 ms, "Loading the vision and values"); failed →
    "Couldn’t load the vision and values." + Retry; a section with nothing is left out, heading too; **all three
    empty** → `EmptyCard` "Nothing here yet." + "Your school hasn’t added its vision, mission or core values." (an
    admin: "Add them in **Settings → Company**", the link opening in a new tab, `faArrowUpRightFromSquare`).
  - *Phone check at 390 × 844* (from My values in action, the same frame): h1 ends ≈ y 100; a no-photo banner with a
    75-character vision ≈ 200 tall (with a photo + 179); Our mission begins on the first screen either way. Every size above is ≥ 15 for reading text, 12 only for the eyebrow.
  - **EN | 中文 switch** (user, 2026-12-30: "allow to toggle betwen en and chinese"; *designed 2026-12-30, not built*;
    this page only — the rest of the app stays English, Settings → Company "Where staff see the Chinese").
    - *Control*: `Segmented` (`components/common/Segmented.tsx`), `label="Language"`, `fit`, height 32 (44 on a
      phone), options **"EN"** (`aria-label` "English") · **"中文"** (`lang="zh"`, `aria-label` "中文 Chinese") — give
      `Segmented`'s option an optional `ariaLabel` and `lang`. It is `RewardsFrame`'s `action`: at the title's right,
      on the same row at 390 (h1 ≈ 170 + switch ≈ 112 < 358), wrapping under the title only if it must. Shown once
      the settings have loaded, the page has something to show and something has Chinese — not while loading, on the
      error card, on "Nothing here yet." or with no Chinese anywhere (nothing to switch).
    - *Remembered on the device*: `localStorage` `kc.culture.lang` (`'en'` | `'zh'`, read in a `try`, default
      `'en'`). A switch swaps the words at once — no motion, scroll and focus kept.
    - *No Chinese anywhere* (no vision `zh`, no mission `zh`, no value `nameZh`): **no switch at all** — English shown,
      whatever was stored (the stored choice is kept for when there is Chinese). **An exception to §6 "0–1 choices"**
      (user, 2026-12-31: "if no chinese verions, no need show the toggle butotn"): it isn't a filter or a picker of
      the school's data but a reading language, and with one language there's nothing to switch to — so no disabled
      中文 and no "No Chinese version yet." line.
    - *中文 shows*, item by item, the Chinese where it's filled and the English where it isn't (no mark on a
      fallback): the vision `zh`; each mission's `zh` (its **title stays English** — the server stores one title,
      ADR 0070; a "Title in Chinese" is a backend change, ask before adding); each value's `nameZh`. The page's own
      words: h1 **我们的文化** · eyebrow **我们的愿景** · **我们的使命** · **我们的核心价值观**. The empty, loading and error
      copy and the top bar ("Our Culture") stay English — app chrome, like the tab bar.
    - *Chinese type* (every Chinese node `lang="zh"`, every English fallback inside it `lang="en"`): font stack
      `system-ui, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", "Noto Sans CJK SC", sans-serif`;
      **700, never 800** (CJK system fonts have no 800 — the browser fakes it, smeared); `line-break: strict` (no
      line starting with "，" or "。"). Sizes, phone (wider): h1 30/700 (24), line height 1.25 · eyebrow 13/700, no
      uppercase, letter-spacing .04em · vision 20/700 (22), line height 1.5 — **over 60 characters** 17/600 (18),
      line height 1.7 · section headings 20/700, line height 1.35 · mission text 15/400 `#475569`, line height 1.7 ·
      value names 16/700, line height 1.4. At 390 that's ≈ 13 characters a line in the banner and ≈ 8 in a value
      tile — every line fits, nothing cut. English fallbacks keep the English sizes.
  **Rewards is a Home tile** (user, 2026-12-16, FB-102 — *built 2026-12-16, not yet released*): Pay & growth is My pay ·
  My appraisal · My training · **Rewards** (`faGift`, `#be185d` / `#fdf2f8`) — four tiles, one row. No figure or badge on
  it (no points balance — a tile badge means something waits for you). It shows for every staff member, no module gate
  (`points-rewards.md` BR-PTS-28, 47). Rewards and its spokes are Home spokes: `teacherNavMatch` lights Home for
  `rewards`, with no `STICKY_CTA` exception; the top bar shows the back chevron on every one of them (`GO_BACK`, falling
  back to Home on a deep link — the bell). One way in per place: the Rewards page has no Leaderboard row.
  *The Leaderboard tile is gone* — the Leaderboard became a tab (user, 2026-12-16; *agreed, not built*; "Staff tab bar"
  below). It was a fifth Pay & growth tile (`faTrophy`, `#c2410c` / `#fff7ed`), built the same day.
  **The Rewards pages' frame** (*built 2026-12-16, not yet released*; `pages/rewards/rewardsUi.tsx` — Rewards, Reward,
  My reward, How to earn, Rewards catalogue, Past rewards, Point history — *the three lists became screens of their own, built
  2026-12-18, "The Rewards page" below*): `RewardsFrame` (title 30/800 `#334155`, 24 wider; 16 gutters; max 640; the
  staff font stack as one `STAFF_FONT`), `SectionLabel` (Home's eyebrow; `flush` = no margin of its own, inside a row that spaces it), `card` (white, `1px #eceef2`, radius 16, no shadow),
  one card with hairline rows ≥ 56 for every list (the catalogue is cards), 24 between sections, `LoadState` (spinner after 250 ms in a 120 px card;
  "Couldn’t load … Retry"; `bare` = without a card of its own, inside a card that stays drawn), `EmptyCard`, `Tile` 36 (44 on a reward's own card), `StatusPill` (icon + word; staff words
  Requested / Being arranged / Received / Cancelled from `pointsMeta.ts` `STAFF_REWARD_STATUS`). **Someone else's points** (a manager,
  HR, an admin, or Settings' `?preview=1` — `useRewardsViewer`; `link()` keeps `?preview=1` on every rewards link): a grey
  `ViewOnlyBand` under the title ("Viewing Amelia’s rewards. Only Amelia can redeem." / "Preview of …"; on
  one redeemed reward just "Viewing Amelia’s reward.", and no voucher code — the server leaves it out for viewers; on
  a list with nothing to spend, `what` names it: "Viewing Amelia’s past rewards."),
  and Redeem shown off
  (`offStyle`: `#f1f5f9` / `#64748b`, no fade), `aria-disabled` (still focusable) with `aria-describedby` on the band
  (`VIEW_ONLY_BAND_ID`) and `title` "Only Amelia can redeem." (`onlyOwnerCan`), no second reason line. *The goal
  ("Saving for", Set / Replace / Remove goal) was removed, built 2026-12-16 — below.* Point amounts: earned `+n` `#047857`, spent `−n` `#334155` — never red. Points that come back (a
  cancelled reward, a removed deduction) are `+n` in `#334155`: green is for earned only, as "earned" counts grants only
  (BR-PTS-9).
  **The Rewards page — a hub, the three lists on their own screens** (user, 2026-12-18: "the all reward, Pass Reward,
  Points history should be a link in the 200pts card"; *built 2026-12-18, not yet released*; `points-rewards.md`
  BR-PTS-132 to 137). It replaced a `SegmentedControl` of the three lists on one page (built 2026-12-17).
  - *Rewards home* (`/teachers/:id/rewards`, `TeacherRewardsPage.tsx`; user, 2026-12-20; *in build, 1.254.0, not yet
    released*; BR-PTS-148 to 151, 200): title → band (viewers) → **balance card** → 24 → **Waiting to receive** → 24 →
    **Received**. **No filled button on the page** (Redeem lives on a reward's page). **No goal** anywhere (user,
    2026-12-16: "remove the save for, no need the set goal feature") — no "Saving for", no "next reward" line, no bars.
  - *Balance card* (`Balance`) = the figure block, then **four links, 2 × 2** (user, 2026-12-20: "Make this a 2 column card" —
    our reading; *in build, 1.254.0*), read across: **Catalogue** `faGift` · **Past
    rewards** `faBoxArchive` / **Point history** `faClockRotateLeft` · **How to earn** `faAward` (`SPOKES`). Figure block
    `padding: 20px 20px 16px`: the figure alone on its line (36/800 tabular + "pts" 17/700 `#64748b`), the earned line 13
    `#64748b` 4 under ("+250 this month · 830 earned in total" / "None this month · …"). Links: `<nav aria-label="Rewards
    pages">` → `<ul>` `flex-wrap: wrap; gap: 1px` on `#eef0f3` with a `#eef0f3` top border, each `<li>` white — the gaps are the
    hairlines, so they're right however it wraps (card `overflow: hidden`). `<li>` `flex: 1 1 calc(50% - 1px); min-width:
    min-content`: 2 × 2 at every width, one under another when the text is too big, never a cut label. Each `Link` fills its cell:
    min 56 high, padding `8px 8px 8px 12px`, icon 14 on a 32 tile (radius 10, `#7c3aed` on `#f5f3ff`) **beside** the label, 8
    apart, 13/700 `#334155` line height 1.3; pressed `#f1f5f9`, hover (pointer only) `#f8fafc`, focus ring inside
    (`outline-offset: -2px !important`, as the card clips and `main.tsx`'s ring rule is `!important`). No chevrons, counts or badges. All four always show and open, for a new
    person and for viewers (BR-PTS-134); `link()` keeps `?preview=1`.
  - *Card states*: the card is **always drawn**, so the four links never wait on the balance. Loading / failed sit in
    the figure block as `LoadState bare` (delayed spinner "Loading the points"; "Couldn’t load the points." 15
    `#334155` + Retry). **The rule: the links must not move when the balance lands** — every state is the same height.
    How (*built 2026-12-18*): the block is padding only; inside it a wrapper `min-height: 66`, flex column, centred
    (no padding of its own, so the app's global `box-sizing: border-box` can't eat it); the figure `line-height: 44px`,
    the earned line `18px` (44 + 4 + 18 = 66); `LoadState bare` `min-height: 66`. Any inline text of another size on
    a pinned line needs `line-height: 1` — it inherits the 44 px and, sitting on the baseline, makes the line taller
    (the "pts" span has it, *built 2026-12-18*: without it the line measured 52 and the rows dropped 8 px). The
    first hairline sits 103 px under the card's top when loaded, loading and failed, at 390 and 1440 wide. A
    change to the figure block re-measures the first hairline in all three states.
  - *Waiting to receive*: redemptions Requested or Being arranged (`isWaiting`), newest first, eyebrow "Waiting to
    receive · 2", never capped, left out at 0. (Was "In progress" — user, 2026-12-20: "it's not clear".)
  - *Received* (user, 2026-12-20: "by default should also show their redeemd reward"): the latest 3 by the day received
    (`endedAt`), eyebrow "Received", no count, no "Received" pill (`RedemptionRow showPill={false}` — the heading says it);
    left out at 0. **"See all"** on the heading row, right: 13/700 `#7c3aed`, 44 tall (28 desktop; the box
    ends at the card's top edge, so the card never covers part of it), `aria-label` "See all past rewards", opens Past
    rewards. **It always shows with the section**, even with 3 or fewer (never hide a control; it also leads to the
    cancelled ones). Cancelled rewards are only on Past rewards.
  - *Both lists' states* (one query): loading one `LoadState` card; failed "Couldn’t load redeemed rewards." + Retry. Neither
    list: `EmptyCard` "No rewards yet." + "Rewards you redeem show here."; only cancelled ones: "No rewards yet." +
    "Cancelled ones are in Past rewards." Viewers: "Amelia has no rewards yet." + "Rewards Amelia redeems show here."
  - *Three screens*, each `RewardsFrame` with its own title, the band for viewers, then the list — **no waiting
    list, no balance card** (BR-PTS-64). Routes and files: **Rewards catalogue** `/teachers/:id/rewards/catalog`
    (`rewards/RewardsAllPage.tsx`; a reward stays at `catalog/:rewardId` under it) · **Past rewards** `rewards/past`
    (`RewardsPastPage.tsx`) · **Point history** `rewards/history` (`PointHistoryPage.tsx`). Top bar `TITLES`: "Rewards
    Catalogue" · "Past Rewards" · "Point History"; Home spokes with the back chevron (in-app Back returns to Rewards; a
    deep link falls back to Home, as every Rewards spoke).
  - *Rewards catalogue* (titled "All rewards" until 1.253.0; its button says "Catalogue"): **cards in two columns, each with
    its own Redeem** (user, 2026-12-20: "the card should have the redeem button, the button should be disabled if they do not
    have enough point and need to tell them how many points left needed"; the catalogue as those cards is our reading;
    BR-PTS-201 to 203; *in build, 1.254.0* — replaced the one-column rows and the "no per-row button" rule). Still **cheapest
    first**, then A–Z, read across; no groups, chips or bars. Heading row: "REWARDS · 8" (`SectionLabel flush`) left, **"You have
    1,070 pts"** right (viewer "Amelia has 1,070 pts"; 13/600 `#475569`, tabular).
    - *Grid*, the same at every width, desktop too: `<ul>` `flex-wrap: wrap; gap: 12px`, each card `flex: 1 1 calc(50% - 6px); min-width: min-content`, and
      the same `flex` on `ul::after` (empty) so an odd last card stays half wide: two columns at 320 and up, one when the text is too
      big for two. Cards in a row are equally high.
    - *Card*, **a gift card** (user, 2026-12-21: "this card can be improved, make it look nicer"; *in build*): white, `1px #eceef2`, radius 16, padding
      `0 12px 8px` (desktop `0 12px 12px`), flex column, **no `overflow: hidden`** (it would clip the focus ring). Header band edge to edge, 92 high, radius `15px 15px 0 0`,
      `aria-hidden`: soft violet gradient `135deg, #ede9fe → #d6cbfd` with two pale corner circles, the reward's icon 40 `#6d28d9` in the middle → 12 → name 15/700 line
      height 1.3 (3 lines, then "…"; `break-word`, not `anywhere`) → 2 → HR's detail line 13 `#64748b` (2 lines, "…") → 6 → cost: the number 20/800, "pts" 13/700, both
      `#5b21b6`, tabular → **foot pushed down** (`margin-top: auto; padding-top: 12px`): the reason, 8, Redeem — so buttons line up across a row however long
      the names are. **Sold out**: band `#f1f5f9`, icon `#64748b`, cost `#475569`. Too few points keeps the full colour: it's still worth wanting. One violet for
      every reward: tints per kind would borrow amber and green, which mean something here. No progress bar (goals were removed).
    - *Reason*, above the button, 13, the first that applies: `faBan` "Sold out" `#475569` 600 → "70 more points needed"
      (`morePts`) `#475569` 600, with amber `faTriangleExclamation` "Only a few left" under it when low → "Only a few left" alone.
      The button always reads "Redeem": a label that changes is hard to scan and doesn't fit at 320.
    - *Redeem*: a pill the width of the card's content, 14/700, that **looks 36 high but is 44** on a phone (`min-height: 44px`, a 4 px transparent border, `background-clip:
      padding-box`, `margin: 0 -4px`); desktop 36, 13, no border. `nowrap`, **tinted** `#ede9fe` / `#5b21b6`: filled
      violet on every card would leave nothing standing out; the filled one is in the dialog. Off: `#f1f5f9` / `#475569` (`offStyle`'s `#64748b` is 4.3:1 there), `aria-disabled`
      (still focusable), `aria-describedby` the reason (a viewer: the band, `VIEW_ONLY_BAND_ID`). `aria-label` "Redeem Coffee voucher".
    - **A card that opens a page and holds a button**: the name is the `Link`, its `::after` (`position: absolute; inset: 0`)
      covers the card; the button sits above it (`position: relative; z-index: 1`). Never a button inside a link. Pressed: the
      card `#f8fafc`; focus ring on the `::after`, round the whole card. No chevron. **Two app-wide rules in `main.tsx` get in the
      way and must be undone on the link**: the 44 px touch area reuses `a::after`, so on a touch screen only the name opens the card
      unless the link is `position: static` and its `::after` `width: auto; height: auto; transform: none`; and the `!important` focus ring
      draws a second ring round the name unless `outline: none !important`.
    - *Redeeming*: `useRedeem`, the same question as the reward's page ("Redeem Coffee voucher?" · "100 pts will come off your
      balance, leaving 630." · Cancel / **Redeem**, "Redeeming…"). **The open question follows the live price, stock and
      balance**: the figures change with them, and when it can't be redeemed any more the sentence becomes the reason and Redeem goes off —
      "You need 40 more points." · "Sold out — check again later." · "This reward was taken off the list." Done: they **stay on the catalogue**, balance and cards redrawn,
      toast "Reward redeemed" with "View" (opens the redeemed reward). Refused: the server's words, red 13, `role="alert"`, on that
      card in place above the button, and everything redrawn. Cancel or done: focus returns to that card's button.
    - **A refused redeem** (FB-118, BR-PTS-203, 204; *1.259.0, on test, not in production*; replaces "Refused" above): the same on the catalogue and the reward's page, every width.
      The question stays up ("Redeeming…", its sentence as it was at confirm) until the fresh catalogue and balance are in, **5 seconds at most**, then closes and
      shows the reason in that same moment. A new price moves the card (cheapest first), so closing first would lose the message and the focus. A new price
      never stays in the open question: a second tap would spend it.
      - *The server's words*, red 13, `role="alert"`, above the card's Redeem (the reward's page: under it, centred on a phone): "The price changed to 1,300 pts.
        Nothing was spent." · "It has just sold out. Nothing was spent." · "Your balance has changed. Nothing was spent." The card's own reason ("Sold out", "200
        more points needed") stays beside it. Never "try again": Redeem may be off now. It stays until Redeem is pressed on any card, or the page is left.
      - *Taken off the list* (404): no card to say it on → error toast "Couldn’t redeem Coffee voucher. It was taken off the list. Nothing was spent." Focus goes to
        the page's heading, also over "No rewards to redeem yet.". On the reward's page the question stays up over "Reward not found" until the toast shows.
      - *Can't know* (no answer, 5xx, not an `ApiError`): the points may be spent, so never "Unable to connect". Closes at once: "We couldn’t confirm this. Check
        Waiting to receive on Rewards before you try again." Point history and the redeemed rewards are fetched again too.
      - *Left the page while it was sending*: the toast, without waiting: "Couldn’t redeem Coffee voucher. " + the server's words, or "We couldn’t confirm Coffee
        voucher. Check Waiting to receive on Rewards before you try again."
      - *Sent twice* (ADR 0047; *built 2026-12-22, not released; reviewed*; `RedeemProblemLine` in `useRedeem.tsx`): `useRedeem` sends a `requestId` per reward, re-sent after a lost
        answer. 200 `repeated: true` is a success without the success words: the question closes, everything is fetched again, **no
        "Reward redeemed" toast and the reward's page doesn't open the redemption** — in the red line's place, `role="status"`, 13 px
        `RC.sub`, `faCircleCheck` `RC.green` (aria-hidden): "Your earlier redeem went through. Nothing more was spent." + **"View"**
        (`RC.accent` 600, opens that redemption as a new step — Back returns; on a catalogue card it sits above the card's
        link, `position: relative; z-index: 1`, like Redeem); cancelled since: "Your earlier redeem went through and was later cancelled.
        Nothing more was spent." + "View". Left the page: toast "Coffee voucher was already redeemed. Nothing more was spent." /
        "… already redeemed, then cancelled. Nothing more was spent." with "View". `REQUEST_ID_USED`: red "That didn’t go through,
        and nothing was spent." (toast "Couldn’t redeem Coffee voucher. Nothing was spent."). Both stay like the red line, focus
        as above. A second one is Redeem again (a new id). No answer: unchanged in this release; the next one may say "We couldn’t
        confirm this. Redeem again — it won’t be spent twice."
      - *Focus* goes back to that Redeem, also when it's now off; `scroll-margin: 120px 0` keeps it clear of the top and bottom bars. The red line isn't in its
        `aria-describedby`, so it's heard once.
    - *A viewer*: the same cards, every Redeem off; the band on top says why ("Only Amelia can redeem."), not each card. The
      cards still say what Amelia needs. Loading / failed wait on both the catalogue and the balance ("Couldn’t load the
      catalogue.").
  - *Past rewards*: Received and Cancelled, newest first by the day it ended (`endedAt`; a Received row's date is
    `deliveredDay`). *Point history*: the full ledger, newest first, no chevron (rows don't open). Both: no eyebrow (the
    title names it), 20 rows then 20 more by `LoadMoreSentinel` (§4, `PAGE`) — no "Show all"; band "Viewing Amelia’s
    past rewards." / "Viewing Amelia’s point history." (`ViewOnlyBand what`; "Preview of …" in the preview). Failed:
    "Couldn’t load past rewards." / "Couldn’t load the point history." + Retry — the screen's own words.
  - **A redemption row** (`rewards/RedemptionRow.tsx` — Waiting to receive, Received and Past rewards): on a phone the status pill starts
    line 2, before "21 May · 100 pts" (wrapping), so the name never sits squeezed beside it; on desktop the pill stays at
    the right.
  - *Empties*, each one `EmptyCard` (title 15 `#334155`, optional `line` 13 `#64748b` 4 under): "No rewards to redeem
    yet." · "No past rewards yet." + "Rewards you’ve received show here." · "No points yet." + "Points you earn show
    here." (viewers: "Amelia has no past rewards yet." + "Rewards Amelia has received show here." · "Amelia has no points
    yet." + "Points Amelia earns show here."). **Point history's empty has "How to earn ›"** (AC-PTS-151; it's on its
    own screen, with no balance card above it): a `Link` in `textButton` style, inline after the line, for the owner
    and viewers alike (`link()` keeps `?preview=1`). The other empties have none. No "filtered" empties —
    nothing filters these lists.
  - *Addresses*: a points notice opens **`rewards/history`** (BR-PTS-135); a delivered or cancelled reward opens
    `rewards/my/:id`. **Old links keep working** (BR-PTS-136): `rewards?view=history` / `?view=past` → `<Navigate
    replace>` to `rewards/history` / `rewards/past` (`oldViewPath`; `?preview=1` kept, other params dropped); any other
    or no `view` is the hub. A reward's own page falls back to the catalogue (`useGoBack(link(…/rewards/catalog))`,
    BR-PTS-133); a redemption's page falls back to the hub; both keep `?preview=1`. *Not built (optional)*: Back after a
    redirect on a fresh load.
  - *Desktop* (HR, a manager or an admin viewing; the preview): the same column (max 640), the same cards and rows — no
    second layout. Viewers get the same screens; nothing on them is owner-only except Redeem (on a
    reward's page and on the catalogue's cards).
  **A cancelled reward** (*B7 interim built 2026-12-17, not yet released*; BR-PTS-25): `STAFF_REWARD_STATUS.cancelled` = "Cancelled",
  `#b91c1c` / `#fef2f2`, `faBan` (the school events' Cancelled). In Past rewards the row sits by the day it was
  cancelled with that pill, its name in `#64748b` (tile unchanged), line 2 "5 Dec · 100 pts back" — the Malaysian day of
  `cancelledAt` (`malaysiaDay`), neutral, never green — still a link. On its page, between the name block and the
  reference, 16 below the name block, no hairline: **the school events' Cancelled band, same style** (`TeacherEventPage`:
  radius 12, `#fef2f2`, `12px 16px`, 14 px / 1.5 `#991b1b`, inline red `faBan` + 6): bold "Cancelled on 5 Dec." + the
  reason; then, 8 under the band, 13 px `#64748b` tabular "100 pts went back to your balance." (the redeem confirm's
  "pts will come off your balance", reversed; viewer "… to Amelia’s balance.", "their" before the name loads). The
  name stays `#0f172a` on its own page (it's the title). Staff never see who cancelled (as they never see who granted).
  No voucher or instructions sections ("What happens next" has nothing to replace it). The Point history row reads
  "Redemption cancelled: Coffee voucher" `+100` in `#334155` — the amount is green only for kind `earned`, never by sign.
  The bell: "Reward cancelled: Coffee voucher — 100 points back", the reason as its body, opening `rewards/my/:id`
  (a delivered one opens there too); grouped, the kind reads "2 updates on your rewards".
  Primary button (a reward's Redeem — the Rewards page itself has none): full width 48 on a phone, 320 wide on desktop (left-aligned).
  **A page about one item has no page title — the item's name is the title** (Reward, My reward; as the notice reading
  view): `RewardsFrame` without `title`, the card's name is the `<h1>` (22/800), and the top bar names the kind of page
  ("Reward", shown once scrolled). Loading, error and "Reward not found" keep a visible title, as there's no name yet.
  On a phone a figure beside the name (a reward's cost) moves under the subtitle, 8 above, so the name isn't squeezed.
  **The Leaderboard** (*built 2026-12-16 with the podium and All time, photos built 2026-12-20 (ADR 0038); not
  yet released*; *its look since 2026-12-31 is "The staff look (v4)": the Top 4 card radius 28, borderless cards, the 4th plaque `#F7F5FC` (the owner's lilacSoft with an inset `STAFF.track` edge), the bullseye in a 28 lilac circle, the climber as a green pill, the team card's 48 people circle; colours and radii written below are older*; `TeacherLeaderboardPage.tsx` on `rewardsUi.tsx`; rules `points-rewards.md` §6.5, BR-PTS-42 to 49, 57 to 60). Order: title
  "Leaderboard" → the band (viewers: "Viewing the Leaderboard as Amelia sees it." / "Preview of …" — the same in both
  periods) → `SegmentedControl` **This month · All time** (`ariaLabel` "Period"; full width on a phone, 280 wide on
  desktop; 44 high on a phone) → 24 → **Top 4 performers** (`SectionLabel`) + one card: the **podium**, then a hairline (inset 16)
  and 4th on its plaque (the owner 2nd or 3rd: "**121 pts** to reach 3rd place" at the card's foot; at 4th, inside the
  plaque) → **Your place** (viewer: Amelia's place) → **Biggest climber this week** (This month) / **Biggest climber
  this month** (All time) — one row, only when someone rose (ADR 0082, built 2026-12-30) → **team card** (This month only). *No who's-included line* (removed 2026-12-18, user: who is on the board
  is a tick on each staff record, §5 "On the Leaderboard").
  *Refinements* (user, 2026-12-30; *built 2026-12-30*): the section title is **"Top 4 performers"**; the move-up line
  reads **"121 pts to reach 3rd place"** ("1 pt to reach …"; the bold part is the number + "pts") everywhere it shows;
  the Biggest climber row reads **"↑ 10 places"** (`faArrowUp` + "10 places" / "1 place", screen reader "Up 10
  places" — no visible "Up"; podium and rows keep the short "↑ 4", below); **the podium's names and points line up
  across all three columns** — the `<ol>` has `gridTemplateRows: repeat(4, auto)` (picture · names with the owner's
  "You" · points · movement) and each `<li>` `gridRow: 1 / span 4; display: grid; gridTemplateRows: subgrid`, so a
  2-line name in one column pushes every column's points to the same line (empty cells stay empty); **the page's
  bottom padding clears the tab bar**: the bar's height + 24 + `env(safe-area-inset-bottom)`, so the last card scrolls
  fully above it.
  *Podium* (the first three rows in the server's order — rank, then name): an `<ol>` grid, `repeat(3, minmax(0, 1fr))` on a
  phone (gap 8, padding `20px 12px 16px`), `repeat(3, minmax(0, 160px))` centred on desktop (gap 16, padding `24px 16px
  16px`). **DOM order 1st, 2nd, 3rd; laid out 2-1-3** with `gridColumn` 2 / 1 / 3 — screen readers read
  1, 2, 3. Each column centred, padding `12px 4px`, radius 12: the avatar with its ornaments (*Podium look* below) →
  the names (below), centred → the owner's "You" 13/700 accent on its own line → 4 → points 15/800 tabular "740 pts",
  no wrap → movement 13 centred (may wrap). The owner's column: `#f5f3ff`. 1 person → the centre only; 2 → centre and
  left; an empty slot stays empty (no placeholder). Ties: two at 2nd → both sides silver "2"; two at 1st → centre and
  left gold "1"; someone else sharing a podium rank (1, 2, 3, 3) continues in the rows below with their rank disc.
  The number always shows (never the colour alone). Each item starts with a screen-reader rank ("1st", "Joint 2nd");
  avatar and disc `aria-hidden`. Nothing on the podium is tappable; no entrance animation.
  *Podium look* (**built 2026-12-30**; the user's mock-up: "make the 2nd and 3rd look different, so 2 and 3 won't
  feel the same"; replaced the 64 / 48 avatars and the first, pale medal discs). **Ornaments build up by rank, so 2nd and 3rd differ by
  shape, not only colour: 3rd ribbon tails; 2nd ribbon tails + a laurel wreath (silver); 1st tails + wreath in gold +
  crown, sparkles and glow — the crown is 1st's alone** (user, 2026-12-30, on the built podium: "number 1 should
  combine number 2 and 3 design + crown"; "number 2 should have number 3 ribbon, but without the crown like number 1").
  - *Tokens* — one `MEDAL` map for ranks 1–4. **Rank discs** (user, 2026-12-30: "change it back to rounded circle",
    with a picture of round number discs, no star — replaces that day's star badge; *built 2026-12-30*): a round disc
    in the metal, the place number on it; on the podium its centre is on the bottom of the avatar's ring, on 4th's
    plaque it stands **in front of** the photo; green for 4th. **No border on any disc** (user, 2026-12-30: "remove the
    rounded circle border of the number"; built) — the disc may melt into its ring and tails at the edges, which is
    fine: the dark number carries the rank. 4th's 1.5 px white edge is **dropped** (2026-12-30): it only parted dark
    green from a photo, and no 4th disc sits on one any more (remove `edge` from `MEDAL`). The number is checked
    ≥ 4.5:1 on the disc fill (it's 13 px):

    | | avatar ring | disc fill | edge | number | ornament |
    |---|---|---|---|---|---|
    | 1 gold | `#f5b301` | `#fbbf24` | none | `#78350f` (5.4:1) | crown `#f5b301`, sparkles `#fbbf24`, glow `rgba(245,179,1,0.35)`, leaves `#f5b301`, tails `#fcd34d` → `#d99a06` |
    | 2 silver | `#94a3b8` | `#cbd5e1` | none | `#1e293b` (9.9:1) | leaves `#94a3b8`, tails `#cbd5e1` → `#94a3b8` |
    | 3 bronze | `#c8784a` | `#f0b48a` | none | `#7c2d12` (5.2:1) | tails `#e8a072` → `#b8643a` |
    | 4 green | `#22c55e` | `#15803d` | none | `#fff` (5.0:1) | none |

    **Don't darken the bronze fill or lighten the green fill**: a mid bronze like `#e0915f` under `#7c2d12` is 3.7:1,
    and white on `#16a34a` is 3.3:1 — both fail. (A deeper bronze, if wanted: `#e0915f` with `#431407`, 6.3:1.)

    Ring, leaves, tails, glow are decorative (`#94a3b8` is fine there); the number carries the rank.
  - *Avatar* (`StaffAvatar`, photo or initial as now; size by rank): **rank 1: 72**, ring `0 0 0 2px <column bg>, 0 0 0
    5px #f5b301, 0 0 16px 4px rgba(245,179,1,0.35)` (3 px gold + a static glow); **ranks 2 and 3: 56**, ring `0 0 0 2px
    <column bg>, 0 0 0 4px <ring>` (2 px). Wrapper `marginTop` 26 for a 72, 42 for a 56 (bottoms line up: 26 + 72 = 42 +
    56), `marginBottom` 26 (the disc below). `initialLift` 8 as now.
  - *Rank disc* (one `RankDisc({ rank, size })` everywhere): a `<span>` circle, `boxSizing: border-box`, radius 999,
    fill from the table, no border, the number 800, `lineHeight: 1`, tabular, centred. `aria-hidden` (the
    screen-reader rank stays). Sizes (disc / number): **26 / 13 on every podium avatar** (1st's 72 too — 1st stands out
    by its avatar, crown and glow, not a bigger disc); **28 / 13** everywhere else — alone in a row's 28 rank slot and
    in front of 4th's photo (the 24 size is gone: `DISC_NUMBER` keeps 28 and 26). **On the podium, on the ring's
    bottom point**: `position: absolute; left: 50%; top: calc(100% + 3px)` (rank 1 `+ 4px`, the middle of its thicker
    ring), `transform: translate(-50%, -50%)`, `zIndex: 2` (over the ribbon tails, which hang behind it). No extra ring
    round any disc. **4th's number is in front of its photo, not on it** (user, 2026-12-30: "move the number to the
    front of the photo, not bottom" — replaces the on-the-ring 4th disc; *built and reviewed 2026-12-30*): see "4th —
    the plaque". Wrapper
    `marginBottom` **26** on every podium column (the disc ends 16 below the avatar, the tails ~18; the name 8 clear).
  - *1st — crown and sparkles*: `faCrown` `fontSize` 22 `#f5b301`, centred, `top: -28` from the avatar's top (1 px
    clear of the ring); two `faStar` `fontSize` 7 `#fbbf24` at `top: -20`, centres 21.5 left and right of the crown's
    centre. Plus **the 2nd's laurel and the 3rd's ribbon tails, in gold** (leaves `#f5b301`, tails `#fcd34d` →
    `#d99a06`), built exactly as below with `size` 72, but **1 px further out** (`r = size/2 + 8 + 2.5·o`, for its 1 px
    thicker ring — at `+ 7` the inner leaves sink into the gold ring and the wreath reads as two sprigs; checked
    rendered). At 72 the full wreath is ~100 wide, wider than a 360 px phone's column (~88): on rank 1 drop only the
    top leaf (θ −94), so it stops at about 8 o'clock, ~90 wide (`Laurel`'s `offset` 1 on rank 1, 0 on rank 2; corrected and
    built 2026-12-30).
    A tie at 1st: each gold column gets all of it.
  - *2nd — laurel wreath + ribbon tails* (the tails as 3rd's below, in silver `#cbd5e1` → `#94a3b8` — not `#e2e8f0` at
    the top, which all but vanishes on white; no crown). The wreath (CSS leaves, not an icon: Font Awesome's `faLeaf` is a curled leaf that reads as a flame at
    this size, checked): a `Laurel` piece rendered **before** the avatar in its wrapper (so the avatar covers the inner
    leaves), two `aria-hidden` layers `position: absolute; inset: 0`, the second `transform: scaleX(-1)` (the right
    branch is the left mirrored). Each leaf: a square `px × px`, `background: #94a3b8`, `borderRadius: '0 100%'` (a
    pointed lens), centred at `x = sin θ · r`, `y = −cos θ · r` from the avatar's centre, `r = size/2 + 7 + 2.5·o`,
    `transform: rotate(θ − 45 − 32·o deg)`. The nine leaves, θ / px / o (o = +1 outer, −1 inner): −194/7/+1 ·
    −182/8/−1 · −170/9/+1 · −156/9/−1 · −144/9/+1 · −130/8/−1 · −118/8/+1 · −104/7/−1 · −94/6/+1. Lower half only, to
    about 9 o'clock; 84 wide at a 56 avatar — fits a 360 px phone's column (~87). A tie at 2nd: both get the wreath.
  - *3rd — ribbon tails*: two spans in the wrapper after the avatar, before the rank disc: `top: calc(100% − 2px)`, `left:
    50%`, 14 × 20, `marginLeft: -7`, the tail gradient, `clipPath: polygon(0 0, 100% 0, 100% 100%, 50% 75%, 0 100%)`
    (a V-notched end), `transformOrigin: 50% 0`, left `translateX(-6px) rotate(40deg)`, right `translateX(6px)
    rotate(-40deg)`. They end ~18 below the avatar, clear of the name at 22.
  - *Motion*: none — the glow and sparkles are static, nothing pulses or shimmers (so `prefers-reduced-motion` has
    nothing to stop). No hover state (nothing is tappable).
  - *4th — the plaque* (**built 2026-12-30**; user, 2026-12-30: "for number 4, can give a special
    design as well", from their mock-up). **The 4th's mark is the green rank disc in front of the person's
    green-ringed photo** (user, 2026-12-30; "Rank discs" above): 4th's colour is green; violet stays only the owner's
    ("You") signal.
    - *Where*: every rank-4 row in the Top 4 card becomes a plaque, after any plain rows (a podium-rank tie, 1-2-3-3,
      stays a plain row with its disc in the rank slot). Plaque: `margin: 8px 12px 12px`, radius 12, `1px solid #e2e8f0`, `#fff`,
      `overflow: hidden`; **no hairline above it** (its border does the grouping). Joint 4th: one plaque each, 8 apart,
      screen reader "Joint 4th".
    - *Row inside* (padding **`12px`** all round — was 16 on the left; `alignItems: center`, gap 12): the green rank
      disc **28 / 13**, no edge, `flexShrink: 0` (the same disc as a row's rank slot, so the disc lines up in size with
      the rows above) → 12 → avatar **48**, ring `0 0 0 2px <plaque bg>, 0 0 0 4px #22c55e` (the ring reaches 4 past the
      avatar, so the visible gap from disc to ring is 8) — the avatar's wrapper loses `position: relative` and
      `marginBottom: 12` (nothing hangs below it now), so disc, photo and names all centre on the row's middle; the
      disc stays `aria-hidden`, the "4th" / "Joint 4th" sr-only text stays first → the names (display name
      15/**800** one line "…", real name 13/600 under it) → points **17/800** tabular "380 pts", no wrap. Movement
      (both tabs, ADR 0082) on its own line under the names, 13 — beside the name, as in rows, there's no room with
      the chip.
    - *4th elsewhere* (a viewer's place card, any plain rank-4 row): the green disc alone (28 / 13) in the 28 rank slot,
      the screen-reader rank as rows. ~~Winged violet shield~~, ~~star in a disc~~, ~~star badge~~ (all dropped
      2026-12-30, never released).
    - *The owner at 4th* (only the owner — `isMe && isOwner`): plaque `#f5f3ff`, border `#c4b5fd`; "**You**" as a
      chip after the display name — 12/800 `#6d28d9` on `#ede9fe` (6+:1), radius 999, padding `1px 8px`, gap 6 (the
      chip is the plaque's only; podium and plain rows keep the plain "You"); real name `#475569`. **The move-up
      line moves inside the plaque** (not the card's foot): a `1px solid #ddd6fe` top border, padding `10px 12px`,
      `faBullseye` 16 `#7c3aed` · 8 · **"121 pts"** 800 `#6d28d9` + " to reach 3rd place" `#475569`, 15.
    - *Someone else at 4th, or a viewer*: the white plaque, badge, ring and sizes — no chip, no tint, no move-up line
      (that line is the owner's; a viewer reads it in the place card, as now).
    - *The move-up line elsewhere* (owner 2nd or 3rd at the card's foot; the place card): gains the same `faBullseye`
      16 `#7c3aed` + 8, so the line reads the same everywhere; its text stays 13 there.
    - *Fits*: at 360 the row's inner width is ~276 (12 padding each side): disc 28 · 12 · avatar 48 · 12 · names ·
      12 · points (~78 for "1,380 pts" at 17/800) leaves the names **~86** (~116 at 390). The display name ellipses
      first ("…", `minWidth: 0`); the "You" chip, the disc and the points never shrink — so at 360 the owner's own
      name shows about 4–5 letters before "…" beside the chip ("Nikki" fits whole). Accepted: the real name under it
      and the tint still say whose plaque it is. No motion, no hover; nothing tappable.
  *A row* (after the podium, your place): rank slot 28 (a 28 rank disc for ranks 1–4, else the plain number 15/700
  `#475569`) · 12 · avatar 32 · the names with the movement 8 after the display name ("New this month" on its own
line under them) · points right 15/800 tabular "640 pts".
  *The names* (user, 2026-12-16; every podium column, row, place card and climber): the **display name** they set
  (`User.displayName`) 15/700 `#0f172a`, then their **real name** (`Teacher.name`) 13/600 `#64748b`, 2 under it, one
  line "…". Only one name when they haven't set a display name or it matches the real name (trimmed, any case) — no
  second line. In rows each line is one line "…", and "You" sits on the display-name line after it; on the podium the
  display name may take 2 lines (`-webkit-line-clamp: 2`, `overflow-wrap: anywhere`), the real name one. On the owner's
  `#f5f3ff` tint every `#64748b` line (real name, "New this month", the owner's drop) is `#475569` — `#64748b` is 4.4:1 there.
  *Movement* (since last week on This month, since last month on All time — ADR 0082): `faArrowUp` 11 + "2" 13/700
  `#047857` (screen reader "Up 2 places"; the user's mock-up, 2026-12-27) · "New this month" `#64748b` (This month
  only) · the owner's own drop `faArrowDown` "1" `#64748b` (never red); no movement → no line, no dash. The owner in
  the top 4: `#f5f3ff` across the row (or the podium column) + "You" (13/700 accent; on the 4th plaque a chip).
  **Your place** (owner, not in the top 4): the same row in its own card; 0 points → "No happiness points yet this
  month." / All time "No happiness points yet.", no rank, star or movement. A viewer always gets the place card, in or
  out of the top 4 (no "You", no drop; 0 points → "Amelia has no happiness points yet this month." / "… yet."), and
  nothing gets the tint. **Not on the board:** the place card becomes `faCircleInfo` + "**You’re not on the
  Leaderboard.** HR chooses who’s on it. Your happiness points and rewards work as usual."
  (viewer: "**Amelia isn’t on the Leaderboard.** HR chooses who’s on it." — built 2026-12-18, BR-PTS-130; the old
  "first three steps" sentence is gone). **Climbers:** rows avatar ·
  the names (the owner's own with "You", no tint) · "↑ 3 places" `#047857` at the right (`faArrowUp`, no visible "Up" — 2026-12-30). Nobody rose, or nothing to compare
  with yet → no climber section at all (not an empty one).
  **Team card:** "4,080 pts" 28/800 tabular + 13 `#64748b` "earned by the team in December · 1,130 more than November"
  ("… fewer than …" / "Same as November" — words, no colour); no previous month to compare → "earned by the team in
  December". **All time has no team card** (built 2026-12-18 — a total that only grows compares with nothing; user).
  **Avatars** (`components/common/StaffAvatar.tsx`, shared beside `MyAvatar`; *photos built 2026-12-20, not yet
  released*) — podium, rows, your place, climbers: the profile photo, `object-fit: cover` (centred, as My Profile crops
  it), `alt=""` in an `aria-hidden` circle (the name is beside it); with no photo, for someone who has left, until it
  arrives, or if it fails — the white initial
  (800, ~0.42 × size) on their colour (`staffAvatarColor` in `utils/avatarColor.ts`: the colour picked for them, or a
  stable hashed one when it's the unpicked default `#94a3b8` — the same rule everywhere their initial shows, Home
  included), in the same circle, so the photo swaps in with no shift, fade or spinner. **Once
  a photo has loaded, the circle's colour goes** (`background: transparent`) — left behind it, the colour shows as a thin
  ring round the photo's edge (*built 2026-12-20*). Same sizes on phone and desktop. Staff can't opt out (user, 2026-12-16): My Profile says so 4 under the position, 13
  `#64748b`: **"All staff can see your profile photo."** (someone else's profile: "…their profile photo.") — to **every**
  staff member, always, with or without a photo, on the board or not, as photos also show on Nominate (BR-PTS-349; the
  user, 2026-12-30: "just say the proifle picture can be seen by public in the My Profile"; "all staff", as only signed-in
  staff see them; `TeacherMySettingsPage.tsx`, built 2026-12-30).
  **States:** the segmented control always drawn; first load `LoadState` under it; switching period keeps the board on
  screen until the other arrives (no spinner flash), and every period word comes from the board shown
  (`data.period.kind`), not the chosen segment; error "Couldn’t load the leaderboard. Retry"; nobody with points → one
  card "No points granted yet this month." / "No points granted yet." in place of the top-5 card, climbers and team card
  (the place card only when not on the board). Points only — never RM.
- **Editor-style tool (e.g. Operations Planner):** the thing's name as the title (rename in place), save status beside
  it, a text menu bar (File · Edit · Details) for rare / destructive actions, only the 1–2 main actions as buttons top-right,
  one tinted toolbar for what's on screen.
  - *Title row order* (`planner/PlannerHeader.tsx`): name · status chip · where it lives (the quiet `BranchPicker`) · save
    status last — so nothing slides sideways when "Saving…" comes and goes. The alert chips follow.
  - *View switch* (toolbar): **By class · By teacher · By task** — text only. "By …" because it arranges the rows, and the
    chips beside it list the classes / teachers / tasks themselves; it's also the staff app's word ("By class").
    A **segmented control in the toolbar, not tabs** (decided 2026-11-30): it rearranges the same week, like Calendar's
    Day / Week / Month; tabs are for different content. It stays next to the filters, which change with it. Semantics: a
    radio group (`role="radiogroup"` / `role="radio"` + `aria-checked`), not `tablist` — there are no tab panels.
  - *Rename in place* (`planner/TimetableTitle.tsx`): 18 px bold plain text — no box at rest or on hover (user's choice,
    `.bare-input`, §4); while typing, the standard input focus box. Exactly as wide as the name (a hidden copy of the text
    sizes it, up to 420 px — never a width from a character count). Return or clicking away saves, Escape puts the old name
    back, a blank name is never saved.
  - *Menu bar* (`planner/HeaderMenu.tsx` `HeaderMenu` / `MenuItem` / `MenuDivider` / `MenuHeading`): sentence case like the
    rest of the page (Title Case is for the Navbar only); "…" on an item that opens a dialog; commands carry an icon (a ✓ takes
    the same slot in a pick-list such as File → Open); items that don't apply now stay visible, disabled, with the reason as the tooltip; separators group
    them; a destructive item goes last, in red, ending in "…".
    **Create and edit are separate items** (user, 2026-11-30): "Tasks…" edits existing ones (the picker is the title, no
    "+ New" inside it; disabled with "No tasks yet — add one with New task…" when there are none) and "New task…" opens a clean
    "New task" pop-up (no picker, primary "Add task"). Details: Classes… · Subjects… · Teachers… | Tasks… · New task….
  - *Problems on the plan* — exactly two levels, never colour alone:
    | | Incomplete (amber) | Breaks a rule (red) |
    |---|---|---|
    | Means | still needs a subject / teacher — fine to keep working | impossible as it stands (BR-PLAN-39) — blocks Publish |
    | Block | `2px dashed #b45309` outline + `faCircleExclamation` | `2px solid #b91c1c` outline + `faTriangleExclamation` (a double-booking is one of these) |
    | Reason | "Needs a teacher" | the refusal sentence, word for word ("Aisyah works 8 AM–3 PM.") |
    | Header chip | "3 need a subject or teacher" | "4 break a rule" — sits first; red `#fef2f2` / `#fca5a5` / `#b91c1c` |
    A chip click goes to the next one (by day, then time; `PlannerPage.tsx` `goToNextOf`): switches to By class (By task,
    on that task, for a block with no class), clears only the filter that hid it, selects it and scrolls it to the centre.
    It does **not** open the hover card and shows no "2 of 4" (decided 2026-12-17, FB-106) — resting on the block shows why,
    as anywhere else; the card lists its `problems` first (red `faTriangleExclamation` / amber `faCircleExclamation`,
    12 px 600), above Teacher / Class / When. Tooltips and hover cards use FA icons — never "⚠" characters.
    **A block on someone not planned** (left, or unticked in Staff to plan — FB-106, BR-PLAN-62; built 2026-12-17) is the
    red level: kept, never dropped. Cues: the red outline, a leading `faTriangleExclamation` `#b91c1c` (stays when the text
    is cut), the person's name stays on it. One red `#b91c1c` for every red block (clashes included). Selected + red keeps
    the red edge with the selection as a 4 px accent ring inside it (`inset` shadow). Reason (`plannerStaff.ts`, the server's
    words): "Aisyah has left." / "Kamal isn’t planned (Details → Staff to plan)." / "That teacher
    isn’t available any more." + "Give it to another teacher, or delete it." — one problem line in the hover card. The drag
    hint in a lane uses the short form, without the path, "Kamal isn’t planned." (`shortReason`); moving it is refused.
    Summaries say "on Kamal, who isn’t planned". By teacher, their
    blocks sit in the No teacher lane, which then stays even with unassigned blocks hidden. Opening a saved timetable that
    holds them: it opens, and one **info toast** names who ("3 blocks are on Aisyah, who has left." · "5 blocks are on
    staff who aren’t planned: Aisyah and Kamal."), joined with any left-out-tasks sentence — the red chip is the signal
    that stays. Planner home, Working copy card: a red `faTriangleExclamation` line first, "45 blocks on staff who aren’t
    planned"; who's planned didn't load → amber "Couldn’t check who’s planned" and never the green all-clear.
    *As built, the red chip and Publish count only these blocks — a double-booking is red on the block but not in the
    chip, and the home lists it amber ("2 double-booked"). Gap against the table above; fix when touched.*
  - *A setup flag* (something that can't be planned yet: a teacher with no working hours, a class with no hours or lessons):
    an amber `faCircleExclamation` after the name — on the resource chip and the lane name — with the reason as its tooltip;
    clicking it opens where it's fixed — the Details pop-up for a class's hours or lessons; the teacher's staff record
    (Edit teacher) for working days and hours, which the Planner never edits (user's choice). It never stops other planning.
    **A teacher's missing hours, per person** (FB-124; BR-PLAN-98; *built 2026-12-22, not released; reviewed* — `ResourceBar.tsx` `missingHoursOf`, the row's `canEditRecord`): the link goes only to
    someone who may change *that* person's record (HR with them in scope, or an admin — not "has the HR module"). Chip:
    they get **"Set working hours"** (the amber 11/600 text button, tooltip "No working hours yet — set them on their staff
    record", opens `/teachers/:id?focus=hours`); everyone else plain amber text **"No working hours — ask HR"**, no
    tooltip, not focusable. *As built, a teacher's missing hours show on the chip only — the lane name carries no flag.* A placeholder's "Set
    working hours" opens its own pop-up — the Planner keeps setting a placeholder's hours (BR-PLAN-99).
  - *Teacher details — the one place for what a teacher may teach and their lunch break* (FB-123; BR-PLAN-90 to 94; user,
    2026-12-22: HR "only responsible for HR related stuff", lunch "Operation only"; *built 2026-12-22, not released; reviewed*;
    `planner/PlanningDetailsModal.tsx`; **redesigned 2026-12-24** — user's choice of the two-column frame, §5 "A pop-up of an
    item's settings plus what grows"; built, not released, reviewed). Desktop 880:
    ```
    From their staff record     Edit │ Subjects they can teach    │ Classes they can teach
    Works    Mon to Fri, 1 PM to 9 PM│ [Any subject | Only these] │ [Any class | Only these]
    Lunch    60 min (default)        │ [ ] ● Chinese              │ [x] N1
    To plan  7 h a day               │ …                          │ …
    Plan lunch as                    │                            │
    [One break|2 × 30 min|3 × 20 min]│                            │
    ```
    Left column: the staff-record facts (below), then "Plan lunch as". Right: "Subjects they can teach" and "Classes they
    can teach" side by side (`AnyOrSome` + `CheckList`, 32 rows; 32 gap). Phone: facts → Plan lunch as → Subjects → Classes,
    `Segmented` 44, `CheckList` rows 44. Classes read `labelOf` ("N1 · Skudai") when the list spans more than one branch. A
    class still allowed but no longer offered is listed last, ticked, with its reason after the name in 12 px `#64748b` —
    "(not at their branches)" — so it can be unticked; never kept out of sight. "Only these" with nothing ticked: red
    "Tick at least one subject." under the list, Save off. No setup flag for a teacher still on "Any": it's a valid answer.
    No hint lines: "Parts are equal…", "Set by HR on their staff record." and "Only planned staff…" went.
    *Shadowing* (designed 2026-12-30, not built): `ShadowingField`, left column, 24 under "Plan lunch as" — §5 "Shadowing".
    **The staff-record facts, shown not set** (FB-124; BR-PLAN-96 to 98, 100; `StaffRecordFacts`, `planningDetails.ts`
    `workingHoursValue` / `lunchLengthValue` / `daysPhrase`): label 13/600 `#334155` **"From their staff record"** — the label
    says where they're set, so no caption — with **"Edit"** at its right (13/600 accent, 28 hit area / 44 on a phone; only
    for someone who may change that person's record), then a `<dl>` (keys 12 `#64748b` in a 64 px column, values 13
    `#0f172a`, rows 4 apart): **Works** "Mon to Fri, 1 PM to 9 PM" (runs of three or more joined with "to": "Mon to Wed,
    Fri", "Mon, Tue", all seven "Every day"; times `clock()`; none: 13/600 `#b45309` `faCircleExclamation` "No working
    hours yet", and no To plan row) · **Lunch** "60 min" / "60 min (default)" / "None" · **To plan** "7 h 30 min a day"
    (their hours − HR's lunch; one shared `hoursLabel`). "Edit" opens their staff record; **with unsaved changes it asks
    first** (the Close question, `useKeepOpenSave` `requestLeave`), Ctrl / Cmd-click opens a new tab without asking.
    It links `/teachers/:id?focus=hours`. Placeholders keep editing theirs in their own pop-up.
  - *Lunch break: HR's length, the planner's split* (FB-126; ADR 0053; BR-PLAN-100 to 106, 111; user, 2026-12-22: "HR set
    the duration, planner set how to plan the duration …", per teacher, a quiet rest-break warning; *designed 2026-12-22; the editors (L4) built 2026-12-22, not released, reviewed;
    the flags (L5) built 2026-12-22, not released, reviewed — `QuietFlag.tsx`*).
    - *Details → Teachers.* HR's length is the **Lunch** row of "From their staff record" (above). Then, 24 below, label
      **"Plan lunch as"** + `Segmented` of the offered splits only (`lunchParts.ts` `lunchSplitsFor`): "One break" · "2 × 30
      min" · "3 × 20 min" (45 min: "One break" · "3 × 15 min"), the left column's full width (44 on a phone); no line under
      it. Only one offered (e.g. 20 min): no control, 13 `#475569` "One break: 20 min can’t be split into parts of 15 min or
      more." 0 min: no "Plan lunch as". **Saved split no longer fits** (`fellBack`): "One break" shows chosen, and under it
      `faCircleInfo` 12 `#475569` "Planned as one break: HR changed the lunch break to 45 min." — the saved choice is kept
      (nothing sent unless the planner picks); picking another option saves that. **No lunch task marked:** the choice still
      saves; under it 12 `#64748b` `faCircleInfo` "Lunch is kept free but not placed: no task is marked as the lunch break."
      + "Mark one in Tasks…" (closes this, opens Details → Tasks; with unsaved changes it asks first). The server's 400 (HR
      changed the length meanwhile) → `problemText` with its words; the options redraw from the fresh length.
    - *Placeholder pop-up* (`PlaceholderModal.tsx`): its own length stays editable as today (BR-PLAN-99), and "Plan lunch
      as" sits under it, the options following what's typed (a length with a problem → the control off, its reason under
      the field).
    - *Staff record* (Edit → Schedule, `StaffEditGroups.tsx`; §5 "The staff record's Edit page"): the lunch field comes back after Days, 16 below, as
      before FB-123 — label "Lunch break", a 96-wide box showing the default (off, `#f1f5f9`, "minutes (the school’s
      default)") until "Use a different lunch break for this person" is ticked; red reason under it, Save off with the
      reason. Off for anyone who may not change their work terms (shown, `cursor: default`). No split here — HR never sees
      it. The planners' pointer line becomes "Subjects, classes and how lunch is split are set in the Planner. Open the
      Planner ↗".
    - *School default* moves to HR: Settings → Operations → **Working day** becomes Settings → HR Planning → **Lunch break**
      (`/settings/lunch-break`, `faMugHot`, last in the group; `/settings/working-day` redirects; `HR` + `HR_SEE_ALL_STAFF`,
      admins). Title "Lunch break"; field "Default lunch break" · "minutes a day"; the note "Used for anyone whose staff
      record doesn’t set their own." Planners see the default only in Details → Teachers.
    - *Task editor, the marked lunch task* (`EditTaskModal.tsx`): Basics gets a `FormSwitch` **"This is the lunch break"**,
      hint "Each teacher’s lunch is planned as this task, in their own parts." (only one: turning it on where another task
      is marked → `notice` "“Tea Break” stops being the lunch break."). Once on: **Length** reads 13 `#64748b` "Set per
      teacher" in place of the select; "Counts as working time" stays shown, off and disabled, hint "A lunch break never
      counts as working time."; Planning's "How often" reads "Set per teacher — each of their lunch parts, on each working
      day." in place of the counts (the Auto-plan switch stays). When stays as is: Days, **Allowed times** (hint "Lunch
      parts are placed inside these times.") and At once.
    - *As built — decisions where this spec was silent* (review 2026-12-22): **Details** sends a split only when the
      pick differs from the saved one; picking "One break" while a saved split has fallen back saves 1. The fell-back
      line shows only while more than one split is offered (with one, the "can’t be split" line already says it).
      **Task editor:** the "stops being the lunch break" notice shows on a new task and an existing one alike, at both
      widths (`FormModal` must show `notice` beside "Delete task" too — it used to drop it). Turning the switch **off**
      on the marked task → `notice` "No task will be the lunch break: lunch is kept free but not placed."
      **Placeholder:** ticking "Different lunch break from the default" starts the box at the school's default; while
      the length can't be read "Plan lunch as" stays shown, off, never hidden; a new one starts on "One break".
      **Staff record:** "minutes (the school’s default)" is `#64748b` (never `#94a3b8` for text). **Settings home:** HR
      Planning's card "Lunch break" — "Minutes a day, unless a staff record sets its own."
    - *Missing part and the rest-break warning* (quiet, amber, never refused, never a header chip, never stops Publish;
      `lunchParts.ts` `missingLunchParts`, `restBreak.ts`): **teacher chip** — `faCircleExclamation` 11 `#b45309` after the
      name when either applies this week; the chip's breakdown card lists them, one line each: "Lunch not placed on Tue,
      Wed (1 of 2 parts)" · "Mei works 5 h 30 min in a row on Thursday without a 30-minute break." (BR-PLAN-111's words).
      **By teacher lanes** — the same icon after the lane's name for that day, `aria-label` and hover the reason; on a phone a
      tap on the name shows it (as the block hover card). By class and By task: nothing (lunch is a teacher's).
      **Auto-plan** — the banner counts them after the lessons (amber if any part couldn't be placed): "Planned 42 lessons.
      3 lunch parts couldn’t be placed, and 1 day has more than 5 hours without a break." The result pop-up adds sections
      after "Couldn’t place": **"Lunch not placed · 3"** — rows "Mei · Tuesday" 13/600 → "1 of 2 lunch parts placed." →
      the server's reason 12 `#475569` → "Show" (selects that teacher's day) — and **"No break for over 5 hours · 1"** —
      "Mei · Thursday" → "5 h 30 min in a row, 8:30 AM to 2 PM, without a 30-minute break." → "Show". Only lunch parts of
      30 min or more end a stretch (a 3 × 15 split can trigger it — that's the point).
    - *Flags as built — rulings* (review 2026-12-22). **Only where it helps:** no lunch flag for a teacher without
      working hours (the "Set working hours" chip already says it), nor on a day with nothing planned for them; one
      cause, one line per day — lunch that doesn’t fit wins (no "Only 1 of 2" and no rest line that day), then a
      missing part (no rest line that day), then the rest break. **Chip lines,
      grouped** (`daysPhrase`, "Mon to Fri"): "Lunch not placed on Mon to Fri." (nothing placed: no count) · "Only 1 of 2
      lunch parts placed on Tue, Wed." (every line a sentence, full stop) · rest days with the same length together, "Mei works 5 h 30 min in a row without
      a 30-minute break on Tue, Thu." · a lunch that no longer fits names its days: "Lunch on Tue, Wed doesn’t fit:
      Mei’s lunch is now planned as one 45-min break." **Lane** (one day): "Lunch not placed." · "Only 1 of 2 lunch
      parts placed." · the rest line · "Lunch doesn’t fit: Mei’s lunch is now planned as one 45-min break." Lengths
      read "5 h 30 min". **Phone:** the icon itself is the button (the lane name keeps selecting the row), beside the
      row's select button, never inside it; the row's full height (31 lane, 32 chip — taller would overlap the next
      row) and **44 wide**; a tap opens the small card, drawn at page level — the chip's icon too, one shared
      `QuietFlag`; never hover-only. Desktop: the icon with its tooltip (none on the chip — its breakdown lists them). **Auto-plan result:** the
      two lunch sections sit after "Couldn’t place" and before "Not on the preferred day"; "Show" switches to By
      teacher and filters to that teacher, and selects their blocks that day only if any are left (after Undo:
      nothing selected).
  - *Preferred days for a subject* (FB-121; BR-PLAN-78 to 89, ADR 0048; user, 2026-12-21: "for the subject, allow user to
    choose a preffered day …", per class, a quiet marker; *designed, not built*; piece 1 reviewed as a draft 2026-12-21, the rulings below). A wish, never a rule: no red, no amber, no
    chip, never stops Publish, **planners only** (never in Mine, By class, My team, the export).
    - *Piece 1, the editors* — **redesigned 2026-12-24** (user's choice; built, not released, reviewed —
      `planner/ClassLessonsRows.tsx`): one shared component for **both** Details → Subjects (`PlanningDetailsModal.tsx`, the
      880 two-column frame: Lesson length, **"Daily limit per class"** ("1 lesson" … "6 lessons", `perDayLabel`) and Allowed
      times on the left, this on the right) and Settings → Subjects' Edit subject (`settings/TimetableSettingsPage.tsx`,
      **560**, column gap 12, the same daily-limit words). Heading row: **"Each class"** 13/600 `#334155`, and at its right
      the week's total 13 `#475569` tabular "12 lessons · 12 h a week" — no Total row, no hint line.
      **Restyled 2026-12-24 — built, not released, reviewed in the browser 2026-12-24** (`ClassLessonsRows.tsx`, `main.tsx` `.stepper` / `.day-head` / `.day-cell` / `.day-box`, `Segmented.tsx` `DayStrip`; user, on the built table: "is this a Stripe UI?"; the head's "[box] Mon"
      was clipped to "Mc" / "Tue" at every size, twenty empty native boxes read as a form, and a `1fr` name column left a
      wide gap before the stepper). The table now hugs its content; the day names are the head's buttons, with no boxes up
      there. Desktop, a real `<table>` (sr-only caption):
      ```
      Each class                      12 lessons · 12 h a week   ← heading row as wide as the table
      Class   Lessons a week    Mon   Tue   Wed   Thu   Fri      ← day names = buttons, no head boxes
      N1      [ −  3  + ]       [✓]   [ ]   [✓]   [ ]   [ ]
      N2      [ −  3  + ]       [ ]   [ ]   [✓]   [ ]   [ ]
      P2      [ −  0  + ]       [✓]   [ ]   [ ]   [ ]   [ ]      ← off: name #64748b, kept tick grey, the rest pale
      Days can be picked for a class with lessons.
      ```
      - *Width:* a wrapper `width: fit-content; max-width: 100%` holds the heading row and the table (`width: auto`), so
        the total ends where the table ends. Leftover width stays empty **at the right**, never between the name and the
        stepper. Columns: **name** as wide as the longest name, at most 160 (ellipsis + `title` with the full name), then
        the `gap` (24 in Details, 12 in Settings' 560 form) · **lessons** 88 + `gap` · **five days 44 each**. Widest case
        160 + 24 + 88 + 24 + 220 = 516, which fits Details' 560 right column; with gap 12 it fits Settings' 512.
      - *Rows:* 40 tall, a `1px #e2e8f0` hairline above each. Head 32, sticky (`#fff`). Name 13/500 `#0f172a`.
      - *Head:* "Class" and "Lessons a week" are visible, 12/600 `#64748b`, left. Each day is a `<button type="button">`
        inside its `<th scope="col">`: "Mon" … "Fri", 40 × 28 centred in the cell, 12/600 `#64748b`, radius 6, no border.
        Hover (pointer only): `#f1f5f9` background, `#0f172a` text, and that day's cells tint `#f8fafc`, so you see what it
        sets. `:focus-visible`: 2px `#5a67d8` outline, offset 2. **It's an action, not a toggle with its own state** —
        the column under it shows the state. `aria-label` and `title`: "Tick Monday for every class" while any class with
        lessons lacks it, "Untick Monday for every class" when all have it. Pressing it does what the head boxes did
        (`toggleAllClasses`). With no class having lessons: `aria-disabled`, no hover, `cursor: default`, `title` "Give a
        class lessons first".
      - *Cells:* the whole 44 × 40 cell is the `<label>`. The native checkbox stays (focusable, Space toggles) but is
        hidden (`opacity: 0`, absolute, 18 × 18 over the box). Instead it draws an 18 × 18 box with radius 5:
        - off: `#fff` with a `1px #8792a2` border (3:1 against white, the non-text minimum; hover `#64748b`);
        - on: `#5a67d8` fill and border, with a white `faCheck` 10. The tick shape carries the state, not colour alone;
        - class with no lessons: an empty box is `#f8fafc` with a `#e2e8f0` border; a kept day is `#cbd5e1` with a
          `#475569` check; `cursor: default`;
        - `input:focus-visible + .box`: 2px `#5a67d8` outline, offset 2.

        `aria-label` "N1: Monday". The `title` and `aria-describedby` for a class with no lessons are as before. One CSS
        rule in `main.tsx`, next to `.stepper-btn`.
      - *Stepper:* **one bordered control**, so it doesn't compete with the boxes. The group is 88 × 28 with a `1px
        #e2e8f0` border and radius 6 (hover `#cbd5e1`), and holds ghost − / + 26 × 26 (`.stepper-btn`; `faMinus` /
        `faPlus` 9 `#64748b`; off at 0 / 20: `#cbd5e1`, `cursor: default`) around a 34-wide borderless input. The input
        needs a class whose `main.tsx` rule beats the global `input` border: `border-color: transparent !important;
        box-shadow: none !important`. Text is 13, tabular, centred; "0" is `#64748b`. Focus-within: the group gets the
        global input focus (`#93c5fd` border, `0 0 0 3px rgba(59,130,246,.1)`). Invalid: the group border is `#b91c1c`
        (`:has([aria-invalid="true"])`) and the problem line goes under the row as before ("Use a whole number." / "At
        most 20 a week.").
      - "Days can be picked for a class with lessons." stays under the table (12 `#64748b`), only while some class has
        none; it and "No classes at this branch yet." sit outside the `fit-content` wrapper, so they wrap at the column's
        width, not the table's. All five picked stay five.

      *Phone* (layout unchanged): each row is two lines, name + stepper, then `DayStrip` full width. Its buttons flex,
      44 tall, "Mon"…"Fri":
      - off: white, `1px #e2e8f0` border, `#475569` text;
      - on: filled `#5a67d8`, **now with a white `faCheck` 10 before the name**;
      - mixed: `#eef2ff` fill, `1px #5a67d8` border, `#4338ca` text, **with `faMinus` 10**, `aria-pressed="mixed"`;
      - off for no lessons: `#f8fafc`; a kept day `#cbd5e1` with `#334155` 600 text and its `faCheck` (as on a computer),
        `aria-disabled`.

      Rows are `12px 0`. The stepper is the same one-bordered group, 134 × 46: − / number / + 44 each inside the 1px border, so every target
      stays 44. **"All classes"** comes
      first (name + strip, no stepper) and does what the head buttons do. A row's error sits right under its name +
      stepper line, before the strip.
    - *Piece 1, the list* (Settings → Subjects): the class chip adds the days after " · ", only when set: "N1: 2/wk · Mon, Thu";
      all five "Mon–Fri"; none → as today "N2: 2/wk". Never on the Planner's tray chips.
    - *Piece 1, the marker* (`planner/WeekTimeline.tsx`, from one pure helper; By class and By teacher, never By task): a lesson
      whose class has 1–4 preferred days for its subject and sits on another day gets `faCalendarDay` 9 px `#64748b` after
      the lock, before the name — the lock's look, **no outline, no colour, no count**. `aria-label` "Not on a preferred day".
      Hover card (`BlockHoverCard`, new `preferred` field): not a `problems` line — after the rows, 8 above, `faCalendarDay`
      11 `#64748b` + 12 `#475569`: "N1’s preferred day for Music: Friday" · "N1’s preferred days for Music: Monday and
      Thursday". The class name: the block's, else the class list's, else "This class". Locked lessons too. Moved onto a preferred day → gone at once. Dropping off a preferred day: no hint, no question.
    - *Piece 2, the Auto-plan result*. Nothing to report (nothing unplaced, every preference met) → the toast as today. Otherwise
      **no toast**: a banner under the toolbar, full width, min 40, `8px 16px`, 13, until closed (×, 28 / 44), the next run, **any** Undo
      (the undo history can't tell which step was Auto-plan's; review), another branch, New or Open:
      | Has | Look | Words |
      |---|---|---|
      | unplaced (± missed) | amber `#fffbeb` / `#fde68a`, `faCircleExclamation` `#b45309`, text `#0f172a` | "Planned 42 lessons. 2 couldn’t be placed, and 3 aren’t on their preferred day." |
      | missed only | `#f8fafc` / `#e2e8f0`, `faCircleInfo` `#475569` | "Planned 42 lessons. 3 aren’t on their preferred day." |

      Locked ones filled in: "Planned 42 lessons and filled in 3 locked." None planned: "Nothing planned. 2 couldn’t be
      placed." One: "1 isn’t on its preferred day." Counts: lessons only (the server's `lessons`, never lunches or tasks);
      couldn't place = the missing lessons added up; not on the preferred day = each row's lessons added up. The toast, when
      there's nothing to report, uses the same count. Then the text button **"Show details"** (on a phone `12px 0` padding,
      for the tap height). It opens `FormModal` 520 "Auto-plan result" (sheet on a phone), **read-only: no primary, only
      `FormModal`'s own "Close"** (review: a "Done" primary would bring a Cancel; "Close" is what every read-only pop-up says). Section **"Couldn’t place · 2"** first,
      then **"Not on the preferred day · 3"** (13/600; a section only when it has rows); rows hairline, `12px 0`, class order
      then subject A–Z: "N1 · Music" 13/600 → the sentence 13 `#334155` → why 12 `#475569`.
      Couldn’t place: "1 lesson not placed." + the server's reason. Not on the preferred day: "1 lesson on Wednesday, not
      Friday." ("2 lessons on Tuesday and Wednesday, not Monday or Thursday."; "not" names only the preferred days that missed, the
      ones with a reason) + one line per reason, days with the same reason joined: "N1 doesn’t run on Fridays." · "The
      branch is closed on Fridays." · "No teacher who may teach Music works on Fridays." · "No teacher who may teach Music is
      free then on Friday." · "N1’s Friday is already taken by other lessons or tasks." ("N1’s Monday and Thursday are …"; "… is free then on Monday
      or Thursday.") · when keeping the day would have cost a lesson (ADR 0048's second run): "Using Friday would have left
      other lessons unplaced." Each such row has **"Show"** (outline,
      28 / 44, right; under the words on a phone): the pop-up closes and those lessons are selected and scrolled to, as a
      header chip does (`goToNextOf`). Its lessons gone since (Undo, edits): "Show" stays, off (`aria-disabled`, `#f8fafc`,
      `1px #e2e8f0`, `#64748b`, `cursor: default`), and under the row's words 12 `#64748b` "These lessons have changed since."
      (tied by `aria-describedby`). Classes with no preference never appear.
  - *15-minute steps* (user, 2026-12-23: "allow minimum duration to be 15 mins" → "15-min steps everywhere"; FB-134,
    BR-PLAN-112 to 116, ADR 0057; *built 2026-12-23, not released; reviewed 2026-12-24 — the grid and forms in the browser,
    drag, the ghost and the short-block card from code (the screenshot tool can't drag, and dev has no block under 30 min)*).
    Precision lives in the words, never in more lines.
    - *As built:* `timeline.ts` `SNAP_MINUTES` 15, `minuteAt` (a chip: the quarter under the pointer) and `nearestMinuteAt`
      (a moved block: the nearest quarter after its grab offset); `WeekTimeline.tsx` `ghostLabel` (range, or the start alone
      when it doesn't fit, measured at 12 px + 16 px chrome; the range in `title`); `plannerStyle.ts` `LENGTH_CHOICES` /
      `lengthChoicesWith` / `lengthLabel` (the one list and label — Details, the task's Length, Settings → Subjects' Default
      duration and its "1 h" tag, Edit duration); `dropCheck.ts` refuses a block under 15 min ("A block is at least 15 min
      long.", lunch parts excepted); `timetable/ShortBlockButton.tsx` (`SHORT_BLOCK_MINUTES` 30; a portal card, closes on any
      tap, scroll or Escape); `exportTimetable.ts` `rowStep` — half-hour rows while every block is on the half hour (old
      printouts unchanged), quarter-hour rows otherwise. Edit duration and Tasks… Save are on when unchanged.
      *Review:* a 15-min block on the phone day grid is a 16 px tap target — accepted (the grid's scale is the content; the
      card is the fallback), but don't shrink it further. **Edit duration** (`planner/EditDurationDialog.tsx`, *built after
      review*): the new length is checked as a drop is (`dropCheck.ts` `lengthChangeProblem`, blocks left at their length
      skipped) — the first reason red 12 px under the select (`role="alert"`, the select `aria-invalid`), Save off;
      unchanged is never refused.
    - *Grid* (`WeekTimeline.tsx` `gridLines`): unchanged — hour line `#e8edf3`, half-hour `#f1f4f8`, **no quarter lines**
      (at the default 6 h zoom they'd be ~50 px apart and turn the week into graph paper). Hour labels only on top.
    - *Snap* (`timeline.ts` `SNAP_MINUTES` 30 → **15**; `minuteAt`): a chip drops on the quarter under the pointer; a dragged
      block's start rounds to the **nearest** quarter after its grab offset (AC-PLAN-142 — a nudge never jumps 15).
    - *Drop ghost* (the dashed box, `laneHint`): its label is the exact range, "9:15 AM–10:15 AM". When the ghost is too
      narrow for that (measure the text; a 15-min ghost is ~50 px), the label is the start alone, "9:15 AM", the range in
      its `title`. A refused ghost keeps showing the reason, as today.
    - *A 15-min block on the week*: same block, its name cut with "…"; the leading warning icon (red / amber) comes
      **before** the name so it's never cut. The hover card says the rest.
    - *Staff day grid* (`timetable/TeacherTimetablePage.tsx`, `HOUR_PX` 64 → a 15-min block is 16 px; BR-PLAN-116): a
      block under 30 min draws **one line** — the name, 11 / 600, line-height 14, `padding: 1px 6px`, ellipsis, no time —
      with its 4 px colour bar. Because the name may be cut and a phone has no hover, **such a block is a button** (school
      blocks are otherwise inert): pressed `brightness(0.97)`, focus `2px solid #7c3aed` inside (offset −2), and a tap
      opens the small card at page level (the `QuietFlag` card): name 13 / 700, "9:15–9:30 AM" 12 `#475569`, the class or
      "Task". `aria-label` "Snack duty, 9:15 to 9:30 AM".
    - *Lengths* — one list, one label (BR-PLAN-113): every length picker (Details → Subjects "Lesson length", the task's
      "Length", Settings → Subjects "Default duration" — today a hard-coded 30 / 60 / 90 / 120 — and Edit duration) offers
      **15 min to 4 h in 15s**, labelled by one helper in `plannerStyle.ts` (replacing `DURATION_OPTIONS`, `PlannerPage.tsx`
      `durationChoices` / `durationLabel` and `dropCheck.ts` `lengthText`): "15 min" · "45 min" · "1 h" · "1 h 15 min" · "4 h"
      — never "1.5 hours". A saved value off the list stays shown and choosable (BR-PLAN-114).
    - *Times* — `utils/timeChoices.ts` `TIME_CHOICES` (the one list every hours picker uses, HR's included — AC-PLAN-145,
      Q43 (a)) goes to **15-minute steps**, 6 AM–9 PM, 61 options, "8:15 AM"; a native select's type-ahead keeps it quick.
      *Built.* Branch opening hours (`branches/branchHours.ts` `TIME_OPTIONS`) keep their wider **5 AM–11 PM**, in 15-min
      steps (`OPENING_FROM` / `OPENING_TO`); 1440 (midnight at the day’s end) reads "12 AM" (`timeline.ts` `clock`).
    - *Edit duration…* (`PlannerPage.tsx` `ConfirmDialog`): drop `disabled` when unchanged — Save unchanged just closes.
  - *A subject's allowed times* (user, 2026-12-23: "only allowed between 8am–10am" → a **hard rule**, **per subject, for all
    classes**, one window; FB-135, BR-PLAN-117 to 124, ADR 0058; *built 2026-12-23, not released; reviewed 2026-12-24 — the
    forms in the browser; drag, the red level, Publish and the 409 dialog from code (no dev subject has an allowed time)*:
    `planner/SubjectPeriodFields.tsx` (the fields, `useOutsideCount`, `OutsideNotice`), `subjectPeriod.ts` (words, checks),
    `subjectTimeRefusal.ts` (the 409), `plannerRules.ts` `subjectWindow` / `subjectTimeProblem` / `outsideSubjectTimeIn` /
    `outsideSubjectTimeReason`). Built extras: both times unset reads "Set both the start and the end time."; a time
    saved off the list stays choosable (`timeChoicesWith`).
    - *Where it's set:* the subject form in **both** places — Details → Subjects (`PlanningDetailsModal.tsx`) and Settings →
      Timetable → Subjects' Edit subject (`TimetableSettingsPage.tsx`) — after Lesson length and Daily limit per class, 24
      apart (in Details, last in the left column; in Settings, between that row and "Each class"). Label **"Allowed
      times"** (the task's word for the same idea). Control: `Segmented` **"Any time" · "Only between"**. "Only between"
      shows, 8 below, `[8:30 AM ▾] and [2:30 PM ▾]` — the connector is **"and"** (13 `#64748b`), so it reads "Only between
      8:30 AM and 2:30 PM". Selects 36 high (44 on a phone). In Details' left column (`fill`) both lines span the column
      edge to edge (segments equal, selects `flex: 1`); in Settings the control is `fit` and the selects `minWidth` 112;
      a phone is full width. Shown only while it's chosen. Picking "Only between" starts at the branch's earliest class start and latest class end (nothing is refused
      until it's narrowed). Back to "Any time" clears both. No hint line.
    - *Under the times*: the problem, red, Save off (`aria-invalid` on the selects): end not after start → "End after the
      start time." · shorter than a lesson (BR-PLAN-120, also when the length is raised) → "The allowed time is shorter than
      one lesson (1 h)." Then, amber 12 `#b45309` `faCircleExclamation` — a must-know caveat, Save stays on — one line per
      class with no room: "N3 runs 10:30 AM–1 PM, so it can’t have Music then."
    - *Lessons it would put outside* (BR-PLAN-121 (1); **both forms** — Details → Subjects and Settings → Timetable →
      Subjects' Edit subject: the server counts the working copy, published and scheduled timetables, ADR 0058; asked only
      when the window changed and has no problem — while it asks, the primary reads "Checking…", off; Settings' Save
      tooltip "Checking the timetable…"): the
      §6 "save with side effects" `notice` (amber box) — bold "3 Music lessons fall outside 8 AM–10 AM." + "They’ll break a
      rule, and the timetable can’t be published until they’re moved." — and the primary reads **"Save anyway"**. *The BA
      counts published and scheduled timetables too ("… 3 in the working copy, 2 in Published “Term 2”"); the ADR counts
      only the open week. Use the ADR's count until 0011's dry run exists; the wording takes the longer form then.*
      **Where the box sits:** a full-width row above the footer's buttons (as Settings builds it, `padding: 12px 24px 0`) —
      never squeezed into the footer's leading slot beside Close / Save anyway — built: `FormModal` `noticeAbove` (desktop
      `12px 24px` above the footer; phone the strip under the header), used by Details' 480 pop-up; the "Saved" note keeps
      the leading slot. The check
      failed: "Couldn’t check the timetable. Retry" in the same box, and the button still reads "Save anyway".
    - *The list* (Settings → Subjects): after the name, 12 `#64748b` "8 AM–10 AM"; nothing for Any time.
    - *Dragging* a subject chip or a lesson: the time outside its window is greyed in each lane **as closed class hours
      are** (BR-PLAN-118 — the `closed` band, `rgba(100,116,139,.12)`), not the teacher's red stripes, so it reads as "not
      open for Music"; the ghost over it is the refused one with the reason. **The reason, word for word everywhere** (ghost,
      the refused-drop toast, the hover card, Edit duration): **"Music is taught only 8 AM–10 AM."** (`plannerRules.ts`
      `subjectTimeProblem`, the en dash as `classTimeProblem`'s "N1 runs 8 AM–3 PM.").
    - *A lesson already outside it*: it breaks a hard rule, so it takes the **red level** of the problems table above —
      `2px solid #b91c1c` outline, leading `faTriangleExclamation`, the reason as a red line in the hover card, counted in
      the "N break a rule" chip and stepped to by it — **not** the quiet amber flag (amber means "incomplete" on a block;
      the lunch flag is amber because it's never refused). **Publish / Schedule** (BR-PLAN-121 (3)): the §5 "refused main
      action" — `aria-disabled`, reason "3 Music lessons are outside their allowed time — move them to publish"; the
      server's 409 `OUTSIDE_SUBJECT_TIME` → `ConfirmDialog` "Can’t publish “Term 2” yet" · "Cancel" / "Go to the first".
      *Built* (`subjectTimeRefusal.ts` `outsideSubjectTimeDialog`, `PlannerPage.tsx`, `home/PlannerHomePage.tsx`): message "3
      lessons are outside their allowed time. Move them into the allowed time, then publish." (one lesson names its
      subject: "1 Music lesson is outside its allowed time. …"; Schedule: "… then schedule it."); in the editor "Go to the
      first" steps to the lesson the server named; on Planner home the button is **"Open in the editor"** and the message
      ends "Open it in the editor to move them." The Publish-off reason and the dialog share `outsideLessonsText`
      ("1 Malay lesson is outside its allowed time — move it to publish"). *Seen on dev 2026-12-24:* the Thursday P1
      lesson with a red outline and the icon before its name, "1 breaks a rule" chip, Publish off — desktop and phone. A lesson both double-booked and outside shows both red lines in its hover card.
    - *Auto-plan's words* (BR-PLAN-122; the result pop-up's "Couldn’t place" and "Not on the preferred day" rows): "Music
      is taught only 8 AM–10 AM, and no teacher who may teach it is free then." · "N1 runs 10:30 AM–1 PM, outside Music’s
      8 AM–10 AM." · preferred day: "N1’s Friday 8 AM–10 AM is already taken."
    - Planners only (BR-PLAN-123): never on a staff screen or the export.
  - *Edit pop-ups stay open after Save* (user, 2026-12-23: "allow edit multiple times without closing and reopen the popup"
    → "Save stays open"; FB-136, BR-PLAN-125 to 128; *built 2026-12-23, not released; reviewed — `planner/useKeepOpenSave.tsx`,
    `keepOpen.ts`, `TitlePicker.tsx`, `FormModal` `footer`*). Applies to Details → Classes,
    Subjects, Teachers (`PlanningDetailsModal.tsx`), Tasks… (`EditTaskModal.tsx`) and Staff to plan
    (`StaffToPlanModal.tsx`). "New task" still closes on "Add task" (toast "Task added"); the placeholder pop-up and Edit
    duration still close.
    ```
    [Aisyah ▾]  ‹ ›                                 ← clean: picker + previous / next
    [Aisyah]  Unsaved changes · Discard             ← dirty: plain name, the note, "Discard"
    … form …
    ✓ Saved                                    [Close]  [Save]
    Unsaved changes to Aisyah.  [Keep editing] [Don’t save] [Save]   ← Close / ✕ / Escape, while dirty
    ```
    - *Save* — the one filled button, on whenever valid, **never closes**. "Saving…", disabled; on success wait for the
      item's query to refetch (so the form never flashes "Unsaved changes" against stale data), then the `notice` slot shows
      **`faCircleCheck` `#047857` + "Saved"** (12 / 600, `role="status"`) — desktop the footer's leading edge, phone the
      strip under the header. No toast (one confirmation, not two). It stays until the next edit or switch — no timer.
      Unchanged: no request, "Saved" all the same (it is saved). Staff to plan's skipped people: "Saved. Not changed: Kamal
      (has left)." in the same slot. Failed: stays open, the server's words as `problemText`, as today.
    - *Close* — the dismiss button reads **"Close"** (phone: the sheet's top-leading word), always. With nothing unsaved it,
      Escape and a swipe down just close (a click on the backdrop does nothing). **With unsaved changes they ask first, in place** (BR-PLAN-126; never a
      second dialog — one modal at a time): the footer becomes one line — 13 / 600 `#0f172a` "Unsaved changes to Aisyah."
      leading, then "Keep editing" (text button) · **"Don’t save"** (outline, `#b91c1c` text — macOS's word; *built as
      "Discard", which then sits on screen beside the title's "Discard" that does something else — rename*) · "Save" (filled,
      focused, the Return default); Escape = Keep editing. Phone: the same line replaces the strip under the header, buttons
      44, wrapping under the sentence (the sheet's top bar keeps Close = Keep editing and Save = save and close). Don’t save
      closes with nothing saved; Save saves, then closes. Staff to plan names it "Unsaved changes to who’s planned."
    - *Switching item* — the `TitlePicker` is free once saved. Beside it, 4 after the ▾: **‹ ›** — `faChevronLeft` /
      `faChevronRight` 12 `#64748b`, 28 × 28 (44 × 44 on a phone), radius 6, hover `#f1f5f9`, `aria-label` / `title`
      "Previous class" / "Next class" (the noun follows); at an end the arrow stays, off (`#94a3b8`, `cursor: default`).
      They step through the picker's own order. Not on Staff to plan (no picker).
    - *Unsaved changes* — the picker and ‹ › lock (as today), and "Save or cancel to switch class" becomes **"Unsaved
      changes · Discard"** (12 `#64748b`; "Discard" a text button 12 / 600 accent, 28 high, 44 on a phone): it puts the saved
      values back and unlocks, no question (the planner pressed it). Desktop on the title's line, phone under it. **A link
      that leaves this pop-up** (Teachers' "Edit", "Mark one in Tasks…") **is always shown**; with unsaved changes it asks
      the Close question first (`useKeepOpenSave` `requestLeave(then)`) and goes on after "Don’t save" or "Save" (changed
      2026-12-24 — it used to hide, which broke "never hide a control"). A Ctrl / Cmd-click on a real link opens a new tab
      without asking (nothing here is lost).
    - *Opening* — when the picker is the title (`FormModal` `header`), the dialog itself takes focus, so no focus box shows
      round the title; Tab reaches the picker first.
    - *Tasks… after "Delete task"* (BR-PLAN-127): opens on the next task by name, with "Task deleted" in the Saved slot;
      after the last one, it closes with the toast "Task deleted". **Delete task is off while there are unsaved changes**
      (`destructive.disabled`; the title's "Unsaved changes · Discard" is the reason) — the delete closes the pop-up, so it
      would lose them silently. **A delete that doesn't happen** — Cancel on the confirm, or the "Can’t delete" dialog closed
      — **opens Tasks… again on that task**, same tab (the planner never chose to leave); "Show in this week" doesn't.
    - *The saved copy* — after a save the form shows the server's copy, never the draft that was sent: write the save's
      answer into the query cache (`setQueryData`) where the API returns the row, so it shows at once; the refetch is then
      background. Waiting at most 5 s (`untilScreenHasSaved`) is only the fallback: past it, **keep the draft on screen**
      and say "Saved" only once the copy arrives — never show the old values under "Saved".
  - *Who changed a timetable's status* (Planner home, `planner/home/PlannerHomePage.tsx`; BR-PLAN-59 — *agreed
    2026-12-14, not built*): no new line and no new style — it is the **first segment of the row's existing meta line**
    (12 px `#64748b`; 13 px on the Published card), capitalised, then the line as before after " · ". "<Verb> by <name>
    on <day>": Published card "Published by Aisyah on 14 Dec" (went live by itself from a schedule: the scheduler's
    name and the day it went live, `publishedAt`) · Scheduled row "Scheduled by Aisyah" (no date — the pill beside the
    name already says "Publishes on 1 Jan 2027") · Past "Was published by Aisyah on 30 Nov" · Draft, after unpublish
    "Unpublished by Aisyah on 20 Dec", after a cancelled schedule "Schedule cancelled by Aisyah on 20 Dec" (the button's
    and toast's words). The day is Malaysia's (`malaysiaDay`), "14 Dec", the year only outside this year. No
    `lastAction` (or a kind that doesn't fit the status) → no name, the line as before. Same at every width; it wraps,
    never cut. Planners only — never on a staff screen.
  - *A refused main action* (Publish while blocks break a rule; built in `PlannerHeader.tsx`): `aria-disabled` (stays
    focusable), label `#64748b`, icon `#94a3b8`, `cursor: default`; the reason as its `title` **and** a hidden description
    (`aria-describedby`) naming who and how many — "3 blocks are on Aisyah, who has left — give them to another teacher to
    publish" (`publishBlockedReason`; several people: "… on staff who aren’t planned (Aisyah 3 and Kamal 2) — give them to
    other teachers to publish"). The red chip beside the title is the way to fix it. If the server refuses anyway
    (`notPlannedRefusal`): a `ConfirmDialog` "Can’t publish “Term 2” yet" (Schedule: "Can’t schedule …") · "Cancel" /
    "Go to the first" in the editor; on the Planner home "Open in the editor".
- **Charts:** follow the `dataviz` skill — one colour per series, legend for ≥ 2 series, a table view, hover tooltip.
- **A named grid of score bands** (built: Analysis → Talent matrix, `/hr/appraisal-analysis`, `appraisals/analysis/TalentMatrixView.tsx`;
  its settings `settings/TalentMatrixPage.tsx`; helpers `talentMatrix.ts`; `appraisal-analysis.md` Part B):
  - *The page* (user, 2026-12-06 — the "Two sections" X–Y view is removed; built): the matrix is the only appraisal
    analysis, so there is no view switch. Title **"Talent matrix"**; last under Analysis in the Navbar and the Manager view (`faTableCells`; §9).
    **No "Settings ›" link** (user, 2026-12-06: "settings should not show here"; built).
    The setup is reached from Settings → Talent matrix only; the in-context fixes stay — "Check section tags" in the
    not-placed line and the not-set-up card's "Set up Talent matrix". The title row is the title alone; under it, 16,
    the pill toolbar — filters only, no links in it.
  - *Form* (*agreed and built 2026-12-06*; user: tick one or more appraisal forms (families), no "All"; a person
    appraised on two ticked forms has **one place per form**, so they can be in two boxes; box counts count places;
    "not appraised" covers only people on the ticked forms — scheduled for or appraised on them): a `FilterMultiPill`,
    prefix "Form" ("Forms" with 2+ ticked), no ✕ (a choice, not a filter), no "All" row — instead a **"Select all"**
    row at the top (`selectAll`; user, 2026-12-06; built): ticks every form, ticked when all are, and clicking it then
    unticks them all ("Form  None"); only with 2+ forms and not while searching. Options: the set-up forms in
    Settings → Talent matrix's order, retired ones last, labelled "… (retired)" — the same words in the list, the
    closed label and the list's form line; no separate hint. Closed: one ticked → its name; more → **"Forms  3
    selected"**, names as the tooltip. Default: the first set-up form. Address `forms=` familyIds, comma-separated;
    absent, or none of them set up → the default (rewritten, replace).
    **None ticked** (user, 2026-12-06: "allow no appraisal to be checked … then nothing to show"; BR-AA-57/58): every
    tick can come off; the pill reads **"Form  None"**, the address keeps `forms=none` (reload and Back return to it),
    nothing is re-ticked by itself. **The grid stays** (user, 2026-12-06 — built): the nine named boxes with the bands,
    every count 0, no names; under it, in the not-placed line's place, one line (`faCircleInfo` `#64748b` + 13 px
    `#475569`) **"No form is ticked. Tick one or more forms to see staff on the matrix."**; **no people list**. No
    button: the Form pill right above is the action. Branch, Position and Staff are disabled with **no** reason line
    under the bar (the line under the grid says why).
    **Toolbar** (built 2026-12-06): always all five pills, §4 "A filter bar" — hugging, prefixed, one wrapping row in two
    groups (Form · Period | Branch · Position · Staff ≈ 800 px, one row at 900 until a long value wraps it); Branch /
    Position / Staff have the applied look and ✕. **Few choices** (§6, BR-AA-61; `talentMatrix.ts`
    `filterAvailability`; user, 2026-12-06: "if only 1 teacher, it should be enabled as well, just that only 1 teacher
    can be selected"): **one** choice stays enabled and pickable (Position lists "All positions" and the one there is);
    only **none** is disabled. For 0 or 1 the reason goes on one line 8 under the bar (`faCircleInfo` + 12 px
    `#64748b`, wraps; desktop and phone alike), sentences in pill order:
    Form, 1 form — "Only one form is set up for the matrix." · Branch, 1 branch — "The school has one branch."; 0 — "No
    branches are set up." · Staff (and Position with it), 1 person — "Only Test Teacher is on this form."; 0 — "No one is
    on this form yet." ("these forms" with 2+ ticked) — one sentence for both pills · Position alone (2+ people): all
    have the one position — "Everyone’s position is Assistant EI."; none has one — "No one on this form has a position."
    (one position but someone without one is a real choice). Disabled Branch / Position / Staff read "Branch  All",
    "Position  All", "Staff  All". No line when every pill has 2+ choices;
    none while the matrix (or, for Branch, the settings) first loads or has failed; while another period or set of
    forms loads, the last answer's pills and line stay (nothing flickers).
    A form change keeps branch, position, staff and box (the boxes are shared); a month none of the ticked forms
    has → Latest appraisal.
    **Places, with 2+ forms ticked:** a box's count and its names count places — a person twice in one box is written
    once, "Aisyah (2)"; `aria-label` says "3 places" (one form: "people"). The info line under the grid starts with
    "2 staff are placed twice, once per form." when anyone is. The list: one row per place (key person + form), a
    muted 12 px `#64748b` line under the name with the form ("Junior Teacher Appraisal", "… (retired)") on desktop and
    on the phone card (under the name, above the box line); a person's rows stay together (then Settings order); "Open
    appraisal" opens that place's appraisal; "average of 3" stays (per form). One form ticked: no form line.
    **Wording:** a form is never named in running text — the pill shows it. Not placed counts *people* with no place
    at all; the not-appraised reason: one form "**on this form**", several "**on any of these forms**" — "2 haven’t
    been appraised on this form in the last 12 months" / "… on any of these forms in Nov 2026", named "Aisyah — not
    appraised on this form in Nov 2026", alone "Not appraised on any of these forms in Nov 2026."; month empty title
    "No one was appraised on this form in Nov 2026." / "… on these forms …". The "on a form not set up for the matrix"
    reason no longer shows. The staff filter lists the ticked forms' people, each once; a pick shows all their places.
  - *Period* (*agreed and built 2026-12-06*; user: "pick which month's appraisals to see"): **one `PillSelect`**
    (`prefix="Period"`, hugging "Period  Latest appraisal") replaces the `PillToggle` — Stripe's date-range pattern, and with a third choice
    the toggle would push the toolbar to two rows on desktop and cut its labels on a phone. Options: **Latest appraisal**
    (the default) · **12-month average** · then `<optgroup label="One month">` the months with completed appraisals on the
    ticked forms that the viewer may see, newest first, worded **"Nov 2026"** (the list's month format). The pill shows the choice ("Nov 2026").
    The *who* group after it is its own group, so a new value only shifts it sideways. No months → no optgroup. Address: `period` absent = latest
    · `year` · `2026-11`; a month not in the list → Latest appraisal (address rewritten, replace). Box, branch,
    position and staff picks survive a period change. **A month in view:** each person is placed by their appraisal of
    that month only. The list drops the **Appraisal** column (every row would say the same month; a phone card's third
    line drops "· Nov 2026"). The not-appraised reason names the month, after the form words above
    (`talentMatrix.ts` `notAppraisedPhrase`): "2 haven’t been appraised on this form in Nov 2026" / "1 hasn’t …", named
    "Aisyah — not appraised on any of these forms in Nov 2026"; the other reason keeps its words. Nobody placed: if
    everyone left out has the not-appraised reason, the title is **"No one was appraised on this form in Nov 2026."**
    ("… on these forms …") with no not-placed line under it (it would repeat the title); otherwise **"No one is placed
    for Nov 2026."** + the not-placed line; "Clear filters" under either when a filter is on. A staff pick keeps its
    titles ("Aisyah isn’t on the matrix.") — the reason under it carries the month.
  - *Staff filter* (user, 2026-12-06 — built, `analysisUi.tsx` `AnalysisToolbar`): a `FilterMultiPill`,
    "Staff  All" / "Staff  Aisyah" / "Staff  4 selected", applied look + ✕; its list starts with "All staff"; search
    from 8 people; always shown (one person: pickable; none: disabled — toolbar above); options =
    everyone in your scope, placed or not, A–Z, position as the hint (+ "· not placed"); never narrowed by Branch /
    Position, so a pick never vanishes — the filters combine (AND). Address `staff=` ids, comma-separated; picks no longer
    in the data are ignored. Grid and list follow it like any filter; "Clear filters" clears it too. While it's
    on, the not-placed line names the picked people who aren't placed, A–Z, with their reason ("Not placed: Aisyah — not
    appraised in the last 12 months · …") and drops "You aren't included". When no pick is placed, the card's title says
    so ("Aisyah isn’t on the matrix." / "None of these 3 staff are on the matrix.") and the line under it drops what the
    title already said — one person: just the reason ("Not appraised on this form in the last 12 months."); several: the names
    without "Not placed:", A–Z; "Clear filters" on its own line under it (44 px on a phone).
  - *Bands as exact ranges* — never "60 to 80" (which side is 80?): `rowRanges` / `colRanges` give "0–59", "60–79",
    "80–100" — **whole numbers only** (user, 2026-12-06 — built): scores show as whole numbers ("73", never "73.0"),
    cut-offs take whole numbers only (else "Use whole numbers." under the axis's fields), so the range is exact. The word over the range: 12 px 600
    `#334155` / 12 px `#64748b` tabular (11 px on a phone). Settings words cut-offs as "Middle from" / "High from".
  - *Grid*: 3 × 3 neutral boxes (white, `1px #e2e8f0`, radius 8; no colour per box — the names are the school's); axis titles
    11 px 700 uppercase `#334155`, Performance rotated on the left, Values under the columns, no arrows. Columns `16px · 88px
    (48 phone) · 3 × 1fr`, gap 8 (4 phone). Box: name 13 px 700 (2 lines max) + count 20 px 700 tabular (`#64748b` at 0) + up
    to 3 names A–Z and "and 4 more"; phone: name 12 px + count 17 px only. It fits at 360 px.
  - *Box numbers* (*built 2026-12-08, not yet released*; BR-AA-65): a **ranking, 1 the best** — the school's standard for
    decisions about people (user, 2026-12-08). Fixed, never edited; `talentMatrix.ts` `BOX_NUMBERS` is the only copy.
    Low → high Values: **High `6 3 1` · Middle `8 4 2` · Low `9 7 5`** — confirmed (user, 2026-12-08: Values matters
    more than Performance). Always the same grey **number tag** (`analysisUi.tsx` `BoxNumber`), so it's never read as the people
    count (bare, bold, at the right): 20 × 20 (16 in a phone box), radius 4, `#f1f5f9`, 11 px 700 `#475569` tabular; in a
    picked box white with `#4338ca`. No colour by rank. Where: the grid — before the name, 8 apart (phone: on its own line
    above the name, the count staying bottom-right); the list's Box column and the phone card, before the box name (names
    can repeat); a picked box's list title "[6] Needs values support · 3 people" (the count 400 `#64748b`); Settings → Box
    names — inside each field's left edge. Read out as "Box 6".
  - *Picking*: a box with people is a `button aria-pressed`; picked = `#eef2ff`, a 2 px accent ring (border + inset shadow, so
    nothing moves), name `#4338ca` with `faCheck` — never colour alone; an empty box is not a button. **No group pills**
    on the view (user, 2026-12-06 — removed; boxes sharing a name just show the same name), and **no "9 groups: …" line**
    under Settings' box names (removed 2026-12-07). The pick and filters live in the address (replace), so Back from a
    row restores them.
  - *Who's left out is said*: one `faCircleInfo` line under the grid with a count per reason, following the filters; a fixing
    link only for those who may fix it.
  - *Its settings* — **two pages** (built 2026-12-06 — `TalentMatrixPage.tsx`, `TalentMatrixFormPage.tsx`, shared `talentMatrixUi.tsx`; user: "should this be in their own page?" → the list stays on
    the main page, each form opens its own page; replaces the inline-opening rows built earlier the same day).
    Weights come from the API's `forms[].weights`, shares from `talentMatrix.ts` `sharesOf`.
    - **Settings → Talent matrix** (`/settings/talent-matrix`): title → amber note (only when a live form needs tags)
      → the info note → **Cut-offs** → **Box names** (inputs laid out as the matrix; phone: three eyebrow groups of
      three labelled fields) → **their Save row** (16 under Box names: "Last changed by Aisyah on 3 Dec 2026, 10:42 AM"
      left, Discard, Save — **cut-offs and box names only**, so it sits under what it saves) → **Section tags**
      (`id="section-tags"`) last.
      - *Amber note* (`SettingsNote tone="warning"`, above the info note), live forms only, from the **saved** tags
        (it never moves while you work): one form "**Demo Teacher Appraisal** is new and not counted yet." / "**KPI
        Form** has 2 new sections, not counted yet." / "**KPI Form** has no Values section, so its staff can’t be
        placed." + the link **"Tag sections"**, which opens that form's page · 2+ "**3 forms** need section tags." +
        **"Show them"**, which scrolls to the list and focuses the first of them. 13 px 600 accent; 44 px tall on a phone.
      - *A form = one link row* (drill-in, Apple's list row) in one card, hairlines between, the server's order (the
        view's Form pill uses it): a `<Link>`, 48 px (56 phone), padding `0 16px`, white, hover `#f8fafc` only under
        `@media (hover: hover)`, focus ring `2px #5a67d8` inset. Name 13 px 600 `#0f172a` · Draft pill · amber badge
        ("New form, not counted yet" / "2 new sections") · the **summary** right-aligned, 12 px `#64748b`, one line,
        "…" + `title` ("Performance: KPI, Lesson · Values: Core Values"; nothing tagged "Not counted"; one axis
        "Performance: KPI" + 8 + amber `faCircleExclamation` "No Values section", `nowrap`) · 12 · a **trailing**
        `faChevronRight` 12 px `#94a3b8` (decorative, as iOS). The summary and badges read the saved tags. Phone: name (15 px) and pills on
        line 1, the summary under it (13 px, wraps), the chevron at the right, centred.
      - *Retired*: one fold button after the live rows — leading `faChevronRight` (90° open), "Retired forms" 13 px
        500 `#475569` + the count 12 px `#64748b`, closed; open, their link rows indented 32 (no Retired pill — the
        heading says it). Not in the amber note.
      - *No forms*: "No appraisal forms yet." + "Add an appraisal form" inside the card. *No search* (add a `SearchBar`
        only if schools pass ~15 forms).
      - *Leaving with unsaved cut-offs or names* through a form row or "Tag sections": `ConfirmDialog` "Leave without
        saving?" · "Your cut-off and box name changes aren’t saved." · "Cancel" / **"Leave"** (`destructive`, not the
        default). Closing or reloading the tab: the browser's own `beforeunload` warning.
    - **A form's tags** (`/settings/talent-matrix/forms/:familyId`; one per form family; the Settings sidebar keeps
      Talent matrix highlighted by its path prefix — no `settingsNav` item):
      - *Header*, as the other settings detail pages (`AppraisalFormEditPage`): above the title the parent link
        "Talent matrix" (13 px `#64748b`), after a `.back-btn` `faChevronLeft` on a phone (`useGoBack` with
        `/settings/talent-matrix` as the fallback) — no `SettingsBreadcrumb`. Title = the form's name (h1) + its pill
        beside it ("Draft" / "Retired"; none when live) + "New form, not counted yet" (amber) when no name has a saved
        tag — then no per-section New badges (BR-AA-15). One info note: "Changes apply to everyone on this form at once,
        past months included."
      - *Sections*: one card, rows split by hairlines, 52 px, padding `0 24px` (phone `12px 16px`): name 13 px 500
        `#334155` · 8 · weight "30%" (12 px 500 `#64748b`, tabular, the newest version's) · "New, not counted yet" badge
        · `Segmented` right (`fit`, 32). Phone: name + weight over a full-width 44 px `Segmented`. Older-only names under a
        32 px subheading row **"Only in older versions"** (the eyebrow: 11 px 800 uppercase `#64748b`, `#f8fafc`, hairline
        above).
      - *How it's scored*, the card's last part (hairline above, padding `12px 24px 16px`): a share line per axis with
        2+ sections — `faCircleInfo` + 12 px `#64748b` "Performance score: KPI 60% · Lesson 40%, by section weight."; all
        at 0% → amber "Performance sections all weigh 0%, so it can’t be scored."; one axis only → the amber box "No
        Values section yet, so staff on this form can’t be placed." Lines follow the draft (they're under the pointer,
        nothing above moves).
      - *Footer* (below the card, 24 above): left "Last changed by Aisyah on 3 Dec 2026, 10:42 AM" (this form's tags;
        "Not saved yet" before its first save) · Discard (only after an edit) · **Save** (always on — every combination
        is valid; unchanged with no new names → just "Saved"; new names → saved as Not counted). Saving: "Saving…",
        disabled; done: toast "Saved", stay on the page; failed: the server's words in red beside it, Save on. Phone:
        Save full width, Discard as text under it, the line last.
      - *Leaving with unsaved tags* (Back, the parent link): `ConfirmDialog` "Leave without saving?" · "Your changes to
        Demo Teacher Appraisal’s tags aren’t saved." · "Cancel" / **"Leave"** (`destructive`); the tab: `beforeunload`.
        (Navbar and sidebar links aren't caught — `BrowserRouter` has no blocker; the same as other settings pages.)
      - *States*: loading — the parent link and a 200 px card with the delayed spinner, no title; error "Couldn’t load this form’s tags." + Retry; unknown or legacy
        `familyId` — "This form isn’t on the Talent matrix." + "Back to Talent matrix". A 409 (saved meanwhile) adds
        "Reload" beside the red line (built).
    - *Links in*: "Check section tags" (the view's not-placed line) opens the form's page when one form is ticked, else
      `/settings/talent-matrix#section-tags`; the not-set-up card's "Tag sections" opens `#section-tags`.

## 6. States — design all of them

Order: **loading → error → empty → content.**
- Loading: spinner in the area that's loading (never replace tabs / filters); delay ~200–300 ms for fast fetches.
  A staff list opened every day (the Notices board and Past notices — built: `NoticeSkeleton` + `hooks/useDelayedFlag.ts`,
  250 ms) may show a **skeleton** instead, after the same delay: 3 rows of its real height in its real card, no shimmer —
  admin: grey bars `#eef0f4` radius 6 (title 60 %, meta 35 %); staff (v4): a 40 circle and two bars (60 % × 12, 85 % × 10),
  all `STAFF.hairline`, radius 999.
- **A look decided by a slower read never shows a guess first** (*built 2027-01-01 on Home's identity card, not
  released* — it showed violet, then turned gold for a High performer; §5 "Identity card loading"): the card's
  placeholder is **colour-neutral** (no accent, no status colour — `STAFF.hairline` shapes on white) and stays until the
  read that decides the look has **settled** (data or failed), **at most 1 s longer** than the card's own content; past
  that, or if that read fails, the card shows its **everyday look** — never a default that could be wrong (e.g.
  `tierMarksFrom(undefined)`'s 80). If the special look arrives later, what can ease does, in 300 ms (solid colours,
  borders, shadows); what can't (a gradient, swapped elements) changes at once; none of it moves under Reduce Motion.
  No error line for a decoration that failed. Reserve what the special look adds to the box (a `1px solid transparent`
  border where it has a border) so nothing moves when it lands.
- Error: plain words + **Retry** ("Couldn't load the timetable. Retry").
- **A failed refresh keeps what's shown** (code review, 2026-12-31; built on the Notices board, `NoticeParts`
  `RefreshFailedLine`, BR-NB-63): when a read fails and data is already on screen, the rows **stay** and one quiet line
  goes under them — "Couldn’t refresh {what}." 13 dusk (staff) + a **Retry** text link, `role="status"`. **The error card
  (`StaffStateCard tone="error"`) shows only when nothing has loaded** — never swap rows the person is reading for an
  error. `useFailedLoad` (§4) gives exactly this: `failed` is only true with no data. Staff pages still on
  `error={isError}` move to it when touched.
- **Access still loading ≠ no access** (built 2026-12-24; `usePermissions()` → `{ loading, failed, retry, retrying }`):
  while `/api/me/permissions` loads, `/no-access` shows nothing, then `LoadingSpinner label="Checking your access"` after
  250 ms (`useDelayedFlag`); the gates (`RequireModule`, `RequireView`, Settings home / layout) show nothing. If the read
  fails, the gate draws `AccessCheckFailed` (`components/common/AccessCard.tsx`) **in place** — the address stays, so
  Retry opens the page asked for: centred card (440 max, radius 14, 52 px `#eef2ff` circle icon), `faCircleExclamation`,
  "Couldn’t check your access", indigo **Retry** 16 below the title (36 tall, 44 on a phone), "Trying again…" disabled
  while it runs. Only a real empty answer, on `/no-access`, shows `faUserLock` "You’re logged in, but nothing’s assigned
  yet" + its paragraph. Retry once access answers opens the page asked for (browser-checked on `/teachers`, `/no-access`,
  Settings, desktop + phone, 2026-12-24).
  **The rule for any "failed + Retry" on a query with no data** (React Query 5 turns such a refetch back to `pending` and
  clears the error, and refetches an errored query whenever another component mounts its hook — which looped the
  access card): `retryOnMount: false`; `failed = !data && errorUpdateCount > 0`; `loading = isPending && !failed`;
  `retrying = isFetching` → the button reads "Trying again…", disabled, `cursor: default`. Built in `usePermissions`
  and `useMedicalBenefit`.
- Empty, nothing yet: short title ending in a period + the create action ("No requests yet." + "Request an item").
- Empty, filtered to nothing: "No reports match these filters." + "Clear filters".
- An empty state shows **once per view**, in place of the content — never repeated per row, day or group. Its action is
  right there (a link / button that does it) — never "use the + button" pointing somewhere else.
- Saving: progress in the button ("Saving…"), button disabled.
- **A select never shows an option it doesn't hold** (the 3Y/4Y bug, 2026-12-21: a native select holding a value it has no
  option for shows its first option and saves the held one). "Choose …" is its first option, disabled; a value that depends
  on another (a package on its year) follows it **only to an exact match**, else empties with the reason; **nothing moves on
  opening**. Example, built (student enrolment: the Initial Enrolment and Edit current forms, Change package, Edit enrolment
  period; `EditStudentPage.tsx`, `packageForYear.ts`): Year starts at the package's year, and the held year is always in its list.
  On an existing student only a Year change moves the package — to the same programme at that year's age; the class age
  narrows the list but moves nothing. A 12 px `#64748b` note under the box: "Changed to the 2027 package for age 4." (cleared
  by a pick by hand) · "No 2027 Full Day package for age 4. Choose another." · "Their package isn’t in the 2026 list. Choose
  one." The box: a spinner while loading · "Couldn’t load the packages." + Retry · "No packages for 2028 yet." Save is off
  with its reason beside the buttons, 12 `#64748b`, pushed left ("Choose a package." / "Choose a year with packages."). The
  fee follows the package unless overridden. Cancel in Edit current puts back what it changed.
- **A save with side effects** (e.g. it would break planned blocks): say so *before* the press, in the pop-up's `notice`
  (amber `#fffbeb`, `1px solid #fcd34d`, radius 8, `faTriangleExclamation` `#b45309`, bold first line + one plain line),
  and rename the button ("Save anyway"). No second dialog. If the check itself fails: "Couldn’t check the timetable. Retry",
  and the button still reads "Save anyway". When the Save is on the page, not in a pop-up (e.g. Company → Branches), the same
  notice sits just above that Save, one per Save, listing every consequence together *(new, BR-BRANCH-10/11)*.
- **An action that needs a few fields, then tells people** (the Confirm event pop-up, BR-EV-11 / UC-EV-2 — built:
  `schoolEvents/EventPopups.tsx` `ConfirmEventModal`, 560, from the Planning row and the event page's Confirm…): **one
  `FormModal`, one press** — never a form page and then a `ConfirmDialog`, never a dialog from the pop-up. The
  pop-up asks only what the action needs plus what staff will read, in tabs (§5 "A pop-up too long for one view"): **Basics**
  (Name, When, Place — the fields confirming needs — then the optional Times last, so the required ones are never below the
  pane's scroll) · **Details** (Person in charge, Details) · **Who it’s for**. The primary is
  the action's verb ("Confirm" → "Confirming…"), off until valid. What it causes is the `notice` beside it, in the
  **info tone** — no box, `faBell` `#64748b`, 12 px: bold `#334155` "3 staff are told now." + `#64748b` "Reminders 7 days and 1
  day before." (none: "No staff match yet, so nobody is told."; nothing at all until the first count is in, or while "Some
  staff" has nothing chosen — never a dimmed placeholder sentence); desktop at the footer's leading edge, phone in the strip
  under the tabs (a problem line takes the strip while there is one). **A problem on another tab names the tab**: the line
  ends with a text link to it ("A confirmed event needs a place. Go to Basics"). The loading shell is the same pop-up — same
  title, tabs and footer (Cancel + Confirm off), body at its final height — so nothing jumps when the event arrives.
  A 409 (someone saved first) keeps what was typed and says so on Basics with the pop-up's own verb ("Confirm again to keep
  yours, or use their version"); if the other manager already confirmed it, the pop-up becomes "Aisyah confirmed this event
  on 3 Dec." + Close. Done: the pop-up closes, toast "Event confirmed".
- **A save whose effect the person chooses** (edit a notice that asks for confirmation — built, `NoticeFormPage.tsx`): a 2-row radio group
  just above the Save ("Keep the 9 confirmations" / "Ask everyone to confirm again", each with a one-line caption), the safe
  one chosen by default; the button's label follows the choice ("Save" / "Save and ask again"). No second dialog.
- **Someone else saved first** (a 409 with the latest version, ADR 0018 — built in `NoticeFormPage.tsx`, the first): keep
  everything typed. An amber notice (as above) at the top of the form, scrolled to (`scrollIntoView` — §5): bold "Mr Tan changed this notice at
  10:42 AM." + "They changed the text and Show until. Your changes aren't saved yet." (fields worked out by comparing the
  version the form started from with theirs) + a "Show their version" disclosure (read-only, inline). The primary becomes
  "Save anyway" (sends the new version), with a quiet "Use their version" (loads theirs into the form). Gone on the next
  successful save. Deleted meanwhile (404): a red notice "This notice was deleted while you were editing." and Save off.
- **Changed while the form was left** (a kept draft whose record changed — built 2026-12-31): the form opens on the
  new version with the staff note band "This was changed since you left it, so your changes weren’t kept." — §5
  "Half-written staff forms".
- **Disabled controls:** `cursor: default` (never `not-allowed`), opacity ~0.35–0.5, with a tooltip saying why. A
  control that still shows a value (a filter pill) greys instead of fading, so the value stays readable (§4 `FilterPill`).
  A staff page's off button greys too (`offStyle`, §5 "The staff look (v4)"), its reason in words under it.
- **A filter or picker with 0–1 choices is never hidden** (user's rule, 2026-12-06: "don't hide it because there's
  nothing. it should always show with explanation" — a hidden Staff pill read as a broken feature). It stays where it
  always is. With **one** choice it stays **enabled** — that one can be picked (user, 2026-12-06: "if only 1 teacher, it
  should be enabled as well, just that only 1 teacher can be selected"); only **none** disables it. For 0 or 1 it says
  why **in words on the screen** — a tooltip alone isn't enough (a phone has none). When the whole view is empty for
  another reason the page explains (e.g. the Talent matrix with no form ticked), the controls it empties are disabled
  with no reason line — the empty state says it once. **A Home shortcut tile is not covered** (*designer's call,
  2026-12-23*): a tile to something the school hasn't switched on (a module, no rule allowing requests) is left out of Home;
  the real control stays on its own page, off, with its reason (Nominate, §5 "Home's shortcut tiles"). **Nor is a setting
  that belongs to a switch** (*designer's call, 2026-12-23*): it shows only while its switch is on, right under it — the
  switch stays and says the state (the earning rule's nomination limits, §5 "The earning rule and reward form, redesigned";
  user approved 2026-12-23: "Show only while on"). **Nor is a segment for content only some people have** (*designer's
  call, 2026-12-24; the user picked the design*): My training's **Onboarding** segment shows only while that person is
  onboarding with tasks of their own (§5 "Staff onboarding") — most staff never onboard, and an always-empty tab is noise.
  **Nor is a reading-language switch with one language** (user, 2026-12-31: "if no chinese verions, no need show the
  toggle butotn"): Our culture's EN | 中文 shows only when something has Chinese (§5 "Our culture").
  The reason names the thing: "Only Test Teacher is on this form.", "No
  one is on this form yet.", "The school has one branch." — never "No options". A toolbar puts its reasons on **one
  quiet line under it** (`faCircleInfo` + 12 px `#64748b`, sentences in the controls' order, each said once); a form
  field puts it under the field. The control also carries the reason as its `title` (on the wrapper — a disabled
  input fires no mouse events); a disabled one also `aria-describedby` the line. A filter whose control is disabled is off (a stale value
  in the address is ignored). Until the data that decides it has loaded, it's disabled with no reason (never a flash of
  "No one…"). Not covered: a setting another setting turns off (§5 "A pop-up too long for one view") — that's about a
  choice already made, not choices running out. *Still hiding (fix when touched):* `BranchPicker` with one branch,
  `AudienceField`'s Branches with one. (The Notices board's filter is gone, 2026-12-31.)
- **Feedback comes in four kinds** — design each one a screen needs: *status* (what's going on —
  "Saving…" in the button, a `role="status"` line, the delayed spinner / skeleton) · *completion* (a toast, §4) ·
  *warning* (said **before** the press — the amber `notice` beside the button, below) · *error* (the red line by the
  field, the error toast or card, saying what to do).
- **Forms:** a visible label per field; Save / Add / Next stay disabled until the form is valid; never silently change
  what the user typed — keep it, flag it, block saving with the reason. **Validate inline**: a
  touched field says what's wrong as the person types or leaves it — never only after pressing Save.
  The reason must be **visible**, not only a tooltip (a phone has none): under its field when the field is on screen. In a
  tabbed pop-up, when the problem is on another pane: that tab gets a `faCircleExclamation` `#b91c1c` after its label
  (plus screen-reader text "needs attention"), and `FormModal`'s `problemText` line shows it — desktop: in the body's bottom
  padding, just above the footer and the Save it explains (it takes no room, so nothing moves); phone: under the tabs, only
  while there is a problem (the full-height sheet doesn't move) — same icon,
  12 px `#b91c1c` like a field error, the reason word for word ("Pick at least one day.") — gone as soon as it's fixed.
  A fresh form stays quiet on its own pane: the empty Name shows no error until something's been typed there.
  **Still missing vs wrong:** a reason that only says what's not filled in yet ("Add the text.", "Choose a branch or a
  department.") is grey `#64748b` with `faCircleInfo`; red `#b91c1c` with `faCircleExclamation` is for what's wrong as it
  stands (too long, a date in the past, "No staff match", a failed save).

## 7. Copy

- Sentence case everywhere in content and buttons (desktop Navbar menu items: Title Case).
- **The points are "happiness points"** (user, 2026-12-30: "we actually call it happiness point", "english name only,
  everywhere"; BR-PTS-350 to 353): every title, label, button, menu item, toast, empty state, notification and message that
  names them says "happiness points" ("Happiness points" at the start; "happiness point" for one; Title Case in the
  Navbar and top bar: "Staff Happiness Points"). **English only**, never 幸福积分. What stays short:
  - **Counts**: "1,030 pts", "+10 pts", "50 pts back" (BR-PTS-351), and the amount box's unit after the number: **"pts"**
    (its label already says "Happiness points").
  - **Narrow table column headers** over counts (80–96 px): **"Points"**, "Points back" — the column of a count, under a
    page title that names them; "Happiness points" would wrap the header.
  - **Phone header buttons** with no room: "Grant", "Deduct" (the dialog's title names them).
  - **A back-reference** in the same sentence or dialog after the name is said: "these points", "them". Never as the
    first mention ("Given 12 times. Those happiness points stay, with this name.").
- **Staff never see money next to happiness points** (user, 2027-01-01; BR-PTS-381, 403): no staff screen or bell shows
  a reward's RM value, the point value, the monthly budget, or the monthly limit in points — the limit exists for staff
  only as words ("this month's happiness points limit"), never as a number. The one exception is a receipt reward's "Up
  to RM 15.00", which is money paid back, not a price. Admin screens name the limit in points and RM.
- **Fewer happiness points than the activity gives is an outcome, never an error** (FB-165): grey / info tone, never red,
  the given number first, then "of" the activity's, then why — "10 of 15 pts: …", "0 pts: …". Said to the granter or
  approver *before* they decide ("This gives 0 happiness points: Aisyah has reached this month’s limit."), to the person
  *after* ("0 pts: you’ve reached this month’s happiness points limit."), and **never to a nominator** (their colleague's
  standing is private). A 0 row shows "0" in the muted grey — no sign, never green, never "−0".
- Buttons are verbs ("Publish", "Mark as bought") — not "OK" / "Submit".
- **Specific labels beat safe generic ones**: a heading, tab, link or button names what it holds or
  does — "Past notices", "Review notice", "See all 5 events" — not "More", "Details", "View", "Go". (The staff tab
  "Home" is the one generic name left; renaming it is the user's call.)
- The user's words: names, classes, months — never ids, enum values or "record".
- Errors say what happened and what to do ("That photo is over 10 MB.").
- **No advice lines on form fields** (user, 2026-12-23, of the request form's "Describe what your colleague did. Having no
  incidents… Don’t name a child.": "please don't use this kind of description"; earlier the same day "remove this" of two other
  lines there). App-wide: a field shows **its label, at most a short placeholder, and real errors** — never a hint that
  advises, explains a policy, lists limits or says what to write, above or below it. Limits show only as the red line when
  broken. The only lines that stay: an error, a fact the user asked for by name (the points form's consent line, §5),
  and **a value that hides something from staff**, said only while it does — Settings → Grow my pay, "Drive bonus a
  trip" blank or RM 0: "Blank or RM 0: staff don’t see this card." 12 `HR.muted` `#64748b`, 4 under the box (built
  2027-01-01; the card is "Drive to approved training", faCar, "RM 60 a trip" to staff, hidden at 0 — no allowance a day). Tie the
  line to its box with `aria-describedby` (built: `MoneyBox`'s `describedBy`).
  Distinct from §6's reasons: a control that's *off* still says why. Older forms (Facilities' "At least one, up to 4 —
  photos under 10 MB…", Settings hints) drop theirs when touched. Nor is a placeholder a place for a hint that matters
  while typing: it's hidden the moment the box takes focus (`main.tsx`).
- Who did something: "**<Verb> by <name> on <day>**" ("Published by Aisyah on 14 Dec", "Cancelled by Admin on 1 Dec",
  "Last changed by Aisyah on 3 Dec 2026, 10:42 AM") — the name kept by the server at the time, the day in Malaysia time.
- Naming a menu item in running text: drop its "…" and join levels with → ("set up in the Planner: Details → Tasks.") —
  the ellipsis belongs on the menu, not in a sentence (Apple style).
- **Link previews** (WhatsApp etc.): the tags in `index.html` (`og:*`, `twitter:card`) give the default card,
  `public/share-card.png` (logo, title "Ten Toes Preschool", absolute URL via `VITE_SITE_URL`), for every link — parent,
  staff and admin — so its copy must be true on any link (no promises like "Book a visit", no branch name).
  A link parents get on its own may have its own card: add it in `src/utils/linkPreview.ts` (today only `ENQUIRY_CARD`
  for `/enquiry`), built into its own HTML file and served by `public/.htaccess`. Rules for every card image:
  1200 × 630, JPEG/PNG under 300 KB (WhatsApp drops bigger ones); logo, headline and faces inside the centre
  630 × 630 square (small cards crop to a square); nothing important within ~16 px of the edges; headline big enough to
  read at ~360 px wide (≈ 1/8 of the image height). `og:description` may repeat the image's text — on the square
  thumbnail it is the only readable copy.
- No emoji. Icons: **Font Awesome solid only**, coloured like the text beside them; icon-only buttons have
  `aria-label` + `title`.

## 8. Motion, materials & accessibility

Principles: the `design-guidelines` skill — its motion and press rules come from the apple-design skill (feel only);
materials are not taken from it beyond the glass already built. In this codebase:
- **Motion**
  - Animate only `transform` / `opacity`. Never block input while something moves.
  - **No motion library** in the app (`package.json`, checked 2026-12-30) — adding one is the user's decision. CSS
    transitions / `@keyframes` are fine for simple, non-gesture changes: a pop-up appearing (`phonePopup.ts`: fade + scale
    .96 → 1, 200 ms), a toast (`Toast.tsx`: 6 px drop + fade, 180 ms), a pressed tint. Anything the finger drives (the
    viewer's swipe, a drag handle) follows the pointer 1:1 from the grab point and settles with a short ease-out from
    where it is.
  - **No overshoot on what simply appears** (a tab turning active, a menu, a badge) — bounce only after a flick.
  - **Same path in and out; grow from the trigger:** a popover / ⋯ menu sets `transform-origin` at its trigger (top
    right under a right-aligned ⋯); a centred pop-up scales from its centre and fades out the way it came.
  - **Reduced motion:** a short cross-fade (≤ 200 ms) or an instant change, never a slide, scale or bounce. The global
    rule in `main.tsx` makes every animation and transition near-instant under `prefers-reduced-motion: reduce` — that's
    the "instant" choice, and it's enough; a component that wants a cross-fade there re-allows `opacity` itself.
- **Materials**
  - **Glass only where it's built** (user, 2026-12-30: the Liquid Glass bars): the staff tab bar (`TeacherMobileNav`)
    and the top bar's glass circles (back, bell, ⋯, the star — `glassCircle.ts` `GLASS_CIRCLE`).
    **Not a pattern for anything else** — pages, cards, pop-ups, menus and admin bars stay solid; never glass on glass
    (and the circles have no blur at all — below).
  - **The top bar's circles have no blur** (user, 2027-01-02): iOS 26 Safari crops a blurred element fixed at the top
    of the screen, so only the circles' lower part showed. `GLASS_CIRCLE` drops `backdrop-filter` in every state; it
    keeps the border, rims, sheen and shadow, and its fill goes a touch whiter, `rgba(255,255,255,.72) → .48` (was `.58
    → .32` + `brightness(1.06)`), so it reads the same over the wash and the solid collapsed bar. Nothing scrolls
    behind them (flat wash at rest, the solid bar once scrolled), so the blur did nothing there anyway.
  - **The collapsed staff top bar is solid, not glass** (user, 2027-01-02, replacing their 2026-12-31 choice): iPhone
    Safari can't let the page draw behind the clock and paints that strip one flat colour, so a see-through bar never
    joins it cleanly (the Manager view's solid bar does). Once scrolled past 4 px the bar's backdrop is **solid
    `TEACHER_PALE` `#f5f3ff`** — no blur, no sheen, no top rim — with a **straight lower edge, no fade** (user, same
    day, on the iPhone: "make it solid instead of fade"; the "no hard line" rule gives way here): the layer is exactly
    the bar's height (`TEACHER_TOPBAR_SPACE`, no extra 16 px, no mask), and while collapsed it carries the sticky-bar
    hairline, `box-shadow: 0 1px 0 #e2e8f0` (`STAFF.outline` — a box-shadow, so the height doesn't change). At rest:
    transparent, no line. Reduce Transparency / Increase Contrast: unchanged (solid `#f8fafc`; + `#cbd5e1` border).
  - **One glass recipe** (decided 2026-12-31, *being built*; one copy in `glassCircle.ts`):
    - *Sheen* `GLASS_SHEEN` — `linear-gradient(105deg, rgba(255,255,255,.50) 0%, rgba(255,255,255,0) 30%,
      rgba(255,255,255,0) 70%, rgba(255,255,255,.22) 100%)`: the tab bar's `::before` and the circles' first
      background layer (no longer on the top bar — solid since 2027-01-02).
    - *Rim* — `GLASS_RIM_TOP` `inset 0 1px 0 rgba(255,255,255,.95)` and `GLASS_RIM_BOTTOM`
      `inset 0 -1px 0 rgba(255,255,255,.40)` on the closed shapes (the tab bar, the circles).
    - *Body*, per shape: the tab bar a white gradient `.62 → .40 → .50`, `blur(18px) saturate(190%) brightness(1.1)`;
      a circle a white gradient `.72 → .48`, **no blur** (since 2027-01-02, above).
    - *Glyphs and labels on glass are plum* (`STAFF.plum` — the tab bar's inactive icons and labels, the circles'
      glyphs, the collapsed title), with the built white halo kept; the lit tab `violetDeep` on its lilac pill. Measured
      over a violet button scrolled under: plum 6.1:1, where `#334155` was 4.1 (2026-12-31). Over a dark photo no
      colour reaches 4.5 on its own — the halo carries it.
    - *The lit tab reads lighter than the others, by design* (decided 2026-12-31): the selected tab is the coloured one
      (`violetDeep` `#5B21B6` on the pill `rgba(124,58,237,.16)`, ≥ 5.3:1), the rest are the label colour (plum, ≥ 7.3:1)
      — the iOS pattern (tint vs label), not "darker = chosen". The pill (shape) and `aria-current` mark it, so colour
      is never alone. Don't make the lit tab plum (then only the pill differs), don't use `#7C3AED` / `#6D28D9` there
      (4.4 on the pill), and don't bump its weight (700 everywhere, or long labels resize the tabs).
  - **Sticky bars get a hairline** (`1px #e2e8f0`, §3 "Hairlines over boxes"), as do a pop-up's fixed header / footer
    over its own scrolling body and a sticky table head — the collapsed staff top bar too (since 2027-01-02). No faded
    edges on bars any more.
  - **Fallbacks** on the built glass (built: `TeacherMobileNav`, `TeacherTopBar`):
    `prefers-reduced-transparency: reduce` → a solid background, `backdrop-filter: none`; `prefers-contrast: more` →
    the same plus a visible border and no mask. Text stays its normal colour.
  - Text on the glass is a step darker and heavier than on white (≥ 4.5:1 against what can scroll under — plum, above).
- **Accessibility:** contrast ≥ 4.5:1 for small text; tap targets ≥ 44 px (phone) / ≥ 28 px (desktop); visible focus;
  Return / Escape in dialogs; layouts survive 200 % text (§3 "px, not rem").
- Every UI change keeps the phone width working (cards / fewer columns, wrapping, small padding).

## 9. Where a page goes (information architecture)

- **HRMS** (`/teachers`, `/hr/*`) — people-ops *workflows*: anything with a queue / a "today I do this" feel (staff records,
  recruitment, appraisals, the redemptions workbench, approval queues). Grouped by the classic HR modules, in the order
  `settingsNav.ts` uses: HR Planning → Compensation & Benefits → Recruitment & Hiring → Training & Development →
  Performance Management → Employee Relations — in the HRMS menu and as Settings groups (only modules with something show).
  E.g. appraisals / schedule / observations → Performance Management; career missions → Training & Development; payroll,
  points, rewards → Compensation & Benefits (*agreed 2026-12-16, revised 2026-12-18; all built 2026-12-18 (F1–F3), not yet
  released*: an HRMS menu section
  "Compensation & Benefits" after Team — **Staff Points** `/hr/points` `faAward` with `HR_POINTS_GRANT` or
  `HR_SEE_ALL_STAFF` (the latter alone opens it read-only, §5 "Granting points"), **Rewards to Deliver** `/hr/rewards`
  `faBoxOpen` with `HR_SEE_ALL_STAFF`; the same two tiles in their own `managerAreas.ts` group "Compensation & Benefits"
  after Team (`ManagerArea` needs `anyView` for Staff Points); nothing in Settings links to them
  (user, 2026-12-20: "these are not needed in settings"; §5 "Settings → Earning rules and Settings → Rewards"). No count on the menu item either: the bell already tells HR of each redemption
  (BR-PTS-24; "Reward redeemed: Coffee voucher — Mei Ling", body "100 points spent · to deliver" or "· Last day 31 Dec",
  opening `/hr/rewards?r=:id`, grouped "3 rewards redeemed"); **staff notices → Employee Relations** (built: HRMS menu item "Staff
  Notices" at `/hr/staff-notices`, shown with `HR_NOTICES_POST`; Settings group "Employee Relations" → "Staff notices" at
  `/settings/staff-notices`; "Notice categories" at `/settings/notice-categories` (built), its own page — the ordered
  list pattern of Task categories, so the page keeps one filled button. *Designed 2026-12-30, not built: Notice categories
  and Students → School news go; Staff notices becomes the one place for what goes on the board — §5 "Settings → Staff
  notices"*).
- **Operation** (`/operations/*`, Navbar "Operation" menu) — running the school day to day, grouped Guides · Incidents ·
  Facilities · **Planning**. Planning holds **Planner** (the Operation function "Plan the timetable",
  `OPERATION_TIMETABLE_PLAN` — no longer the Tools module; ADR 0034, BR-PLAN-58), **Event Planning** (`/operations/school-events/planning`,
  `faCalendarDays`, `OPERATION_EVENTS_MANAGE`) and **Upcoming Events** (`/operations/school-events`, `faCalendarCheck`,
  `OPERATION_EVENTS_TRACK` or the planners' view); its heading shows when any item does. The Manager view's Planning
  group holds the Planner only (`managerAreas.ts`; *agreed 2026-12-31, not built (BR-VIEW-20): then Event Planning
  `faCalendarDays` `view: PLAN_EVENTS_VIEW`, then Upcoming Events `faCalendarCheck` `view: TRACK_EVENTS_VIEW` — the
  menu's order, each on its route's guard; the server gives planners the track view*), shown at every width: the Planner home works on a phone; the editor
  opens there too (cramped, not blocked). The planning pages in Settings (Classes, Subjects, Task categories, Working day)
  follow the same function (`settingsNav.ts` `SETTINGS_ACCESS`). **Who is planned is not a Settings page** (user,
  2026-12-18): it's the editor's Staff to plan pop-up (§5 "Planner resource tray"); `/settings/staff-to-plan` only
  redirects there.
  **What a teacher may teach is not on the staff record** (FB-123, 2026-12-22): set only in
  Planner → Details → Teachers (§5 "Teacher details"); the staff record keeps working days and hours, **the lunch break's
  length** (back with HR, FB-126 / ADR 0053), branches and the HR fields; the Planner keeps how lunch is split. Each side names where the other is, only to people who may open it: Details → Teachers shows their working days and hours
  read-only under "From their staff record" + "Edit" only for whoever may change that record (FB-124); the staff record's Schedule card "Subjects, classes and
  how lunch is split are set in the Planner. Open the Planner" (FB-126; was "Lunch break, subjects and classes …") (`OPERATION_TIMETABLE_PLAN`; new tab). Someone without it sees no
  trace of them (built 2026-12-22, not released).
- **Analysis** (Navbar "Analysis" menu) — the `/analysis/*` pages (Analysis module), then **Talent Matrix** last (user,
  2026-12-08, moved from HRMS; *built, not yet released*). It keeps its older address `/hr/appraisal-analysis` and still
  needs the **HR** module, so the menu shows with either module: HR only → just Talent Matrix; Analysis only → all but it.
  On the page Analysis is lit, not HRMS. The Manager view (`manage/managerAreas.ts`) lists it last under Analysis too. Its
  setup stays in Settings → Performance Management.
- **Settings** (`/settings/*`) — config set once, rarely changed (thresholds, templates, catalogs, year rollover). Add the page
  to `pages/settings/settingsNav.ts` (group, description, keywords, `alsoAt`) and route it inside the `SettingsLayout` block in
  `App.tsx`. Earning rules and the reward catalog are templates → Settings; *granting* and *fulfilling* → HRMS.
  **Medical claims** (*built 2026-12-23, not released*): the limit is Settings → Compensation & Benefits → Medical claims;
  claims are recorded and paid in HRMS → Compensation & Benefits → Medical Claims (`/hr/medical-claims`) and on the staff
  record (`?tab=medical`), never in Settings; staff read theirs as a My Pay spoke (§5 "Medical claims").
  The Operations group ends with **Event stages** (`/settings/event-stages`, `faBarsProgress`, after How-to guides;
  `SETTINGS_ACCESS['event-stages'] = only('OPERATION', 'OPERATION_EVENTS_MANAGE')` — planners and Admins; trackers don't see
  it).
  A view's setup stays in Settings even when the view is the only place it's used — never an edit mode or setup panel
  on the view itself. It is reached from Settings only: **no "Settings ›" link on the view** (the user declined it on
  the Talent matrix, 2026-12-06). A link that fixes a specific problem the view shows ("Check section tags", a
  not-set-up card's "Set up …" button) is fine, for those who may edit.
  Team & access (users, roles, access log, year rollover) is a Settings group. A settings page embedded as a tab (e.g. under
  Payroll) drops its own inner max-width box when `embedded`.
- **Staff app** pages live under `/teachers/:id/…` (bottom-nav tabs: `home`, `timetable`, `notices` and the Guides library;
  `leaderboard` is a tab — agreed 2026-12-16, not built; `my-career` opens from Home; onboarding is My training's Onboarding
  segment (`my-training?tab=onboarding`, from its Home card's "See all"; `my-onboarding` only redirects — 2026-12-24, §5
  "Staff onboarding"); medical claims have no staff page (HR only, 2026-12-24); `rewards` from a Home tile — built
  2026-12-16, not yet released, §5); anything else opens from Home (quick actions) or from its tab with a back chevron. A tab's spokes stay under its path (e.g. `/teachers/:id/notices/past`,
  `…/drafts`, `…/new`, `…/:noticeId`, `…/:noticeId/edit`, `…/read-list`, `…/history` — literal routes before `:noticeId`).
- **Naming of paired pages:** `TeacherXyzPage` = the admin / legacy view (`/teachers/:id/career`); `TeacherMyXyzPage` /
  `TeacherPayPage` = the staff-app view (`/teachers/:id/my-career`, `/my-compensation`).

## 10. Checklist before a UI change is done

1. Right audience look (font, accent, sizes)? Only palette values from §2, spacing and the type scale from §3?
2. Shared component used where one exists (§4)?
3. All states (§6) designed — loading, error + Retry, both empties, saving, disabled with a reason, validation inline?
4. Copy (§7): verbs, specific labels, sentence case, no ids, no emoji?
5. Phone width works; targets and contrast meet §8?
6. Pressed look on pointer-down, hover a tint only (§3); motion and Reduce Motion as §8; no new glass?
7. Anything new that should become a convention → tell the `ui-ux-designer` to add it here.
