# KinderCore — UI conventions

> Maintained by the **`ui-ux-designer` agent** (`.claude/agents/ui-ux-designer.md`). This is *how we build UI in
> this codebase* — the concrete palettes, components, layouts and copy. The *principles* behind it (Stripe for
> look, states and copy; Apple HIG for behaviour) live in `.claude/skills/design-guidelines/SKILL.md`; the
> non-negotiable house rules are also listed in `CLAUDE.md`. Code is the fact: if this disagrees with what the
> shared components do, this is wrong.

## Non-negotiables
- Font Awesome solid only — no emoji, no other icon set.
- No hover lift (no `translateY`, no growing shadow); `cursor: default` on disabled controls — never `not-allowed`.
- `DeleteDialog` / `ConfirmDialog` for hard-to-undo actions — never `confirm()`.
- Every change works at phone width; Back goes where the person came from.
- Buttons stay disabled until the form is valid; never silently change what the user typed.
- No "what this page is" subtitle under a title.
- No advice or policy lines on form fields — a label, at most a short placeholder, and real errors (user, 2026-12-23; §7).
- Icon buttons side by side each have their own real box on touch, 44 × 44 with no overlap: the invisible touch area (`main.tsx`) lets the later button take the earlier one's taps.
- Never hide a filter or picker because it has 0–1 choices — show it (one choice: still pickable; none: disabled) with a visible reason (user, 2026-12-06; §6).

## 1. Two audiences, two looks

| | **Admin desktop** | **Staff app (teacher mobile)** |
|---|---|---|
| Where | Navbar areas, Settings, HRMS, Operation, Analysis, Tools | `/teachers/:id/…` (Home, Timetable, Notices, Career, Pay, Rewards…) and any page at phone width |
| Behaviour rules | macOS (pointer, keyboard, ≥ 28 px targets) | iOS (touch, ≥ 44 px targets, bottom sheets) |
| Font | `system-ui, sans-serif` | `"Nunito", "Segoe UI", Roboto, Arial, sans-serif` |
| Accent | indigo `#5a67d8` (soft `#eef2ff`) | violet `#7c3aed` (soft `#f5f3ff`) |
| Body text | 13 px | 15–17 px |
| Page title | 24 px bold (20 px on a phone) | 30 px extra-bold on a phone, 24 px wider |

**Staff font, as the code stands (checked 2026-12-16):** there's no app-wide staff font — each staff page sets its own
`fontFamily` (Notices, Facilities, Requests: the Nunito stack above; Home `TeacherHomePage.tsx` `FONT`: `"Segoe UI", Roboto,
Arial` — no Nunito), and **Nunito is never loaded** (no `@font-face`, `@fontsource` or font link), so it only shows on a device
that has it installed; an iPhone falls through to Arial. Open question for the user: bundle Nunito, or make the staff stack
system-ui. Until then a new staff page copies the Nunito stack, so one change later fixes them all.

Pay surfaces may add gold accents — and show **real money only** (no points or scores on salary screens; no estimate shown
as RM — §5 "Team pools on Pay").

## 2. Colour

- **Neutrals carry the page:** background `#f8fafc`, cards `#ffffff`, hairlines `#e2e8f0` / `#eceef2`, text `#0f172a`
  (strong) · `#334155` / `#475569` (body) · `#64748b` (secondary — the lightest allowed for small text).
- **`#94a3b8` is never small text** (2.6:1) — only dividers, disabled state, decorative icons, ≥ 18 px text.
- **One accent per surface** (indigo admin, violet staff app). Other colours mean status only:
  green `#047857` / `#ecfdf5` done · amber `#b45309` / `#fffbeb` waiting / needs attention · red `#b91c1c` / `#fef2f2` problem.
  Status is never colour alone — always with a word or an icon.
  "Now" (a calendar's now-line, a "Now" label) uses the accent, not red. Red means a problem — except **count badges**
  (the bell, the Notices tab): iOS's badge, red `#dc2626`, white 11 px 700, 18 px high, radius 999 (`NotificationBell`
  `s.badge`, text from `badgeText`, "9+" past 9). Only ever on an unread count.
- **A task block never looks like a lesson** (BR-TCAT-18): a subject
  and a task category may share a colour, so the difference is the **pattern and the icon**, in every view where both show
  (Planner Class / Teacher views, the staff day grid — Mine, My team — and Home's Next up). One helper,
  `src/utils/blockFill.ts`: `blockFill(color, isTask)` — lesson = a solid wash `color-mix(in srgb, C 16%, white)`; task =
  `repeating-linear-gradient(135deg, mix 10% 0 6px, mix 24% 6px 12px)` (solid, so hour lines never show through) — and
  `blockEdge(color, isTask)` for a 4 px colour bar (task: `135deg, C 0 4px, mix 35% 4px 8px`). The task's icon leads its title
  and takes the **title's text colour** (never the block colour — a 500-shade on a wash is ~2:1). Secondary text on any block
  fill is `#475569`, never `#64748b` (it drops under 4.5:1 on the darker stripe). The word "Task" is screen-reader text, not
  shown. The Planner's Task view is the exception: its rows are tasks, so blocks are plain in the teacher's colour.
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

## 3. Spacing & shape

- Spacing steps only: **2 · 4 · 8 · 12 · 16 · 24 · 32 · 48**. Tight within a group (4–8), generous between groups (24–32).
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
  `useOwnBackRow(true)` (`settings/settingsBackRow.ts`) so the bar goes. Never two back rows stacked.
- Radius: controls 8 px · cards 12 px (staff app 16 px) · pills 999 px.
- **Hairlines over boxes**; shadows only on things that float (menus, sheets, the "+" button, tooltips).
- **No hover lift** — no `translateY`, no growing shadow. Hover = tint / background / border.
- Numbers that line up use `font-variant-numeric: tabular-nums`.

## 4. Use the shared component — don't rebuild it

| Need | Use | Notes |
|---|---|---|
| Confirm a hard-to-undo action | `ConfirmDialog` | Verb button ("Withdraw"), exactly "Cancel" — never `window.confirm()`. `message` may hold a field (a reason): `disabled` keeps the button off until it's valid, with the reason under the field; Return in a text box is a new line, never the confirm. **One exception to "Cancel"** — when the action itself is a cancel, the dismiss button would sit beside its twin: cancelling a school event reads "Keep event" / **"Cancel event"** (red, `cancelLabel="Keep event"`), cancelling a reward "Keep reward" / "Cancel reward". While it saves, `loading` disables both buttons and the confirm says what's happening: `loadingLabel` ("Cancelling…"; default "Working…"). A field in `message` takes the focus on open (a ref + `focus()`), not the dismiss button. A failure that isn't "already done elsewhere" keeps the dialog open with what was typed and a red line under the field |
| Delete something | `DeleteDialog` / `useDeleteDialog()` | Destructive red, not the default. Title `Delete “Name”?` + one line of consequence, button "Delete". Any dependency → the *blocked* state: title `Can’t delete “Name”`, no Delete. Look up dependencies before opening it; the button that opens it reads "Checking…" (disabled) meanwhile, and the pop-up it sits in closes only once the answer is in. A refusal with no list (e.g. the last category) passes `blocked: true` + `blockedHint` — never a made-up "1 category" row. **Blocked because it's on timetables** (`places` + `intro` + `blockedAction`; rows from `pages/planner/plannedWhere.ts` `deletePlaces` / `deleteHint` — BR-PLAN-34; BR-LIST-22/26 reuse it): intro "It’s planned on these timetables:", rows `Published “Term 2”` · `Scheduled “Term 3” · 1 Jan` · `Working copy` · `Draft “Term 2 v2”` with the count right-aligned ("12 times", tabular), in that order, grouped under branch names (headings only when more than one branch; the branch on screen first); the first 5 rows, then "Show all 14". The hint says how to clear them. When one place can be fixed from where you are (the editor's own week), `blockedAction` makes that jump the filled button ("Show in this week") with "Close" beside it; otherwise "Close" alone. **A removal that needs a reason** (built 2026-12-18 — Staff points → a history row's Remove…, `hr/points/StaffPointsPage.tsx` `RemoveDialog`): the component form `<DeleteDialog>` (not the hook — the reason is state), a labelled reason textarea in `extra`, `confirmDisabled` keeping the confirm off until it's filled (a reason past its limit is kept as typed, red, and also keeps it off), `actionLabel` "Remove". While it's off, the line under the field says why — grey `faCircleInfo` "Add a reason. Aisyah sees it." (just "Aisyah sees it." once filled) — and the reason field takes the focus on open. A refusal from the server is an error toast and the dialog stays open. Blocked (`blocked` + `blockedHint`) leaves `extra` out |
| A small form pop-up | `FormModal` | Desktop: Cancel leading, primary trailing, Return / Escape. Escape closes the innermost thing: an open list inside it (`SearchSelect`, `MultiSearchSelect`, a menu) calls `preventDefault()` on its Escape so only the list closes, never the half-filled form. Phone: bottom sheet. `destructive` = red text far left of the footer (confirm it with `DeleteDialog`, after closing the pop-up); `header` = a picker that *is* the title on desktop, a row under the title bar on a phone — in the Planner always `planner/TitlePicker.tsx` (Details → Classes / Subjects / Teachers / Tasks…): the name hugging its ▾ (the "select that must hug the chosen text" pattern below), never a stretched select with the arrow far right, and no caption above it; while the form has changes it reads as plain text (no ▾, no hover) with "Save or cancel to switch task" (12 px `#64748b`; *becomes "Unsaved changes · Discard" with ‹ › beside the picker when the pop-ups stay open after Save — §5 "Edit pop-ups stay open after Save", not built*) on the same line after it on desktop — so the header never changes height — and under it on a phone. Edit pop-ups only — a "New …" pop-up has a plain title, no picker; `notice` = what pressing the primary will cause, shown beside it, never a second dialog — built as a quiet line (12 px, `role="status"`; Confirm event, §6): desktop the footer's leading slot (not shown with `destructive`), phone the strip under the header / tabs, which a `problemText` takes while there is one. The amber warning form of §6 (BR-PLAN-36) is *not in the code yet*; `tabs` = a pop-up's panes and `problemText` = why the primary is off, in words — see §5, §6. `footer` = a question asked in place of the buttons (built 2026-12-23 — the Planner's "Unsaved changes to Aisyah." §5): desktop replaces the footer's contents, phone takes the strip under the header. `secondary` may be `disabled` (shown, `#64748b`, no fade; the reason in `problemText`) and carry an `id`: **when the primary turns off while focused, move focus to what's left** — e.g. Review request's RULE_OFF focuses "Decline…" by that id — never let it fall to the page |
| "Saved" / "Nomination withdrawn" | `useToast().showToast(message, type, link, action)` | Under 4 words; anything needing action is a banner, not a toast. `type` (`ToastType`): `success` (default; dark `#0f172a`, `faCircleCheck` `#4ade80`) · `error` (red `#b91c1c`, `faCircleXmark`, `role="alert"`) · **`info`** (built 2026-12-17, FB-106; dark, `faCircleInfo` `#cbd5e1`, `role="status"`) — a heads-up with nothing to celebrate, e.g. what opening a saved timetable left out or found ("3 blocks are on Aisyah, who has left."). An info toast may run past 4 words, but only when something on screen keeps saying it (the Planner's red chip); 5 s, with its ✕ |
| Loading | `LoadingSpinner` | Page / section / `inline` |
| A long list that grows as you scroll | `LoadMoreSentinel` (`components/common/LoadMoreSentinel.tsx`, `onReach`) at the end of the rows — the Notices board, Past notices, the SOP library | Fires 200 px before the end; give it `key={count}` so it fires again if the new rows still don't fill the screen. No "Load more" button, no spinner when the rows are already loaded. Only under the rows — never under an error card |
| An event's date (month over day) | `schoolEvents/EventDateTile.tsx` (`day`, `size` 36 / 44, `tone`) — Home's Coming up (44) and the board / Past notices rows (36) | `upcoming` `#f1f5f9`, month 11 px 800 `#475569`, day 800 `#0f172a` · `today` `#f5f3ff`, both violet · `off` (cancelled) white, `1px #e2e8f0`, `#64748b`, the day struck through · `ended` the same outline, not struck. `aria-hidden` — the row says the date in words |
| One-of-few views of the same list | `SegmentedControl` | Equal width, ≤ 5 on a phone, text only, never actions. Exception (user's choice): the staff Timetable's whose-view (Mine / By class / My team) is a pill dropdown beside the title. **When its rows open other pages, the view lives in the address** (*agreed 2026-12-16* — the Guides library; the staff Rewards page did this from 2026-12-17 until its views became screens of their own, 2026-12-18): `?view=…`, the default view = no param (so the bare link from Home or a tab opens it), changed with `replace` (a switch is never a Back step; Back from a row returns to the same view), merged with the page's other params (`preview=1`), an unknown value → the default. A view with nothing to open (the Leaderboard's period) may stay in state. **Something waiting for the person goes above the control, not in a view** — shown in every view, left out at 0 |
| One choice from a fixed, short set inside a form — a Planner pop-up ("Any / Only these", "Any number / A set number"), a settings row (Settings → Talent matrix: each section "Performance · Values · Not counted"), the personal-task form's Day | `components/common/Segmented.tsx` `Segmented` (a `radiogroup`; `pages/planner/Segmented.tsx` re-exports it for the Planner) | Chosen = raised white + bold. Fixed, short sets only — a list that can grow is a select. In a label-left row (§5) it hugs its options (`fit`); on a phone full width with `height={44}`, under its label. An option that can't be picked takes `disabled` (built 2026-12-09): stays in place, text `#94a3b8`, `aria-disabled`, `cursor: default`, a tap does nothing — say why under the control (§5 "A weekday picker…") |
| Several on at once inside a Planner pop-up (days) | `DaysPicker` (same file) | Not a segmented control — toggle pills like the toolbar filters: on = `#eef2ff`, `1px #5a67d8`, text `#4338ca` 600 + a ✓; off = white, `1px #e2e8f0`, `#475569` 500. 32 px, radius 999, 6 apart, natural width on desktop; on a phone one row that never wraps — equal width (`flex: 1; minWidth: 0`), 44 px, `padding: 0 4px`, 4 apart. One per row in a list of classes (a subject's preferred days): the compact *day strip*, §5 "Preferred days for a subject" (designed, not built) |
| Pick one item from a list the school manages in Settings (task categories, …) | native `<select>` (`selectStyle`); `SearchSelect` past ~15 items | Never segments or chips — the list can grow. An item with a colour shows an 8 px dot inside the field, left of the text (`.frame` + `.in-frame`, below) — the name still says it; an item with an icon and a colour shows its 24 px tile instead (the notice form's Category, `staffNotices/NoticeFormPage.tsx`, with the category's starting values as a 12 px caption under it on a new notice). E.g. the task pop-up's Category (`planner/EditTaskModal.tsx`, from Settings → Task categories, in list order). The way to change the list is a quiet text link after the field ("Manage categories" + `faArrowUpRightFromSquare`, opens in a new tab; the list refetches on return), shown only to people who may open that page — **never an option inside the native select** (arrow keys on a closed select pick it, and leaving the pop-up loses the form) |
| A choice a rule rules out, in a native select (why isn't X here?) | `<optgroup>` per group, built — Settings → Positions "Reports to" (`settings/PositionsPage.tsx` `reportsTo`; reasons from `settings/orgStructure.ts` `blockedChoices`) | Greyed out with the reason, **never just missing**. A whole group ruled out → one `<optgroup disabled label="Academic · not Management">` holding its items (reason after a `·`, 2–3 words, in the label — not on every item). One item ruled out in an open group → a disabled option with the reason in brackets: "Principal (already reports to this line)". Order: the empty choice ("Nobody — top of its line") → the saved value if the rules now refuse it, "(needs changing)" → its own group (a flat list, no labels, when no other group shows) → the other groups, open or ruled out, in their Settings order. A rule that hides a whole kind of choice says so as the **last, disabled option** — "Only the head, Supervisor, reports outside Academic" — no full stop, never a tooltip |
| A toggle chip a rule affects (*built 2026-12-17*: Settings → Appraisal forms "Who it’s for", `appraisalForms/PositionChips.tsx` `notes` (`ChipNote { text, locked }`); a position is held only by a **live** form — user, 2026-12-17) | The chip stays, with the reason after its name: `Junior EI · Live on “Teachers 2026”` (12 px 400 `#64748b`, ellipsis past 220 px, full text in `title`). Allowed but blocking a later step (a draft) → still tickable; ticked it turns amber (`#fffbeb`, `1px #b45309`, text and note `#b45309`, ✓ kept) and the step's problem list says how to fix it ("Junior EI is on the live form “X” — untick it, or take it off that form first."). Not allowed (a live form, or a live form's next draft) → `#f8fafc`, `1px #e2e8f0`, a 10 px `faLock` `#94a3b8` before the name, name and note `#64748b`, `aria-disabled`, `cursor: default`, stays focusable; a ticked chip can always be unticked. Never hidden. Phone 44 px, `padding: 0 16px`. The same rule on the list row (`AppraisalFormsPage`, drafts only): an amber `faTriangleExclamation` line under "For …" — "Junior EI is live on “X”" (one line per holding form). *Gap: the 220 px cut hides a long reason on a phone, where there is no `title` — fix when touched* |
| An item's colour (subject, task category, notice category, teacher, placeholder) | `ItemColorField` (`components/common/ItemColorField.tsx`; `color`, `onChange`, `sharedWith`, `isMobile`) — used by the task and notice category pop-ups; older colour fields adopt it when touched | Set by the system, never a grid or a hex box (`item-colours.md`). 24 px circle (inset `1px rgba(15,23,42,0.08)` ring) · "Change colour" text button (accent, 13 px 600; 44 px on a phone). `onChange` = the caller's next unused colour in its group (`utils/freeColor.ts` `changedColor`). Shared with another item in its group → one quiet line under it, 12 px `#64748b` (`sharedColorText`): "Malay has this colour too." / "A and B have…" / "A, B and 3 more have…" — never a warning, Save stays on |
| Several filters on at once | toggle pills (`FilterPill`) with a ✓ when on | Options that can grow to many → a dropdown / `SearchSelect`, never pills |
| A list page's toolbar controls (year, month, view, a filter that's on / off) | `components/common/FilterPill.tsx` — `PillSelect` (a styled native select, optional icon), `PillToggle` (2–3 views), `PILL_HEIGHT` 36; include `<FilterPillStyles />` once | Operating costs, the Analysis pages, School events. A list of presets plus a list that grows (the Talent matrix's period) is one `PillSelect` with an `<optgroup>` for the growing part (built: `PillOption.group` — consecutive options with the same `group` share one `<optgroup>`), never a toggle + a second pill. One height, border and radius for every control in a toolbar — never a bare checkbox or native select beside them. Hover = background `#f8fafc` + border `#cbd5e1` only — **no shadow growth** (house rule); focus = border `#5a67d8` + 3 px soft ring. **Disabled** (`disabled`; built 2026-12-06 — no fade, as opacity would take a shown value under 4.5:1): background `#f8fafc`, border `#e2e8f0`, no shadow, no opacity; text `#64748b` 13 px 600 (still readable — it may show a value, e.g. the one form); icon and chevron `#94a3b8`; no hover, no focus ring, `cursor: default`, not a tab stop; same size and place as when on. `title` / `describedBy` props carry the reason (§6 "0–1 choices"). In a filter bar (built): `prefix`, `clearValue` (applied look + ✕) and `PillOption.short` (the closed text, "All") — "A filter bar" below |
| Search a list | `SearchBar`; pick from many → `SearchSelect` | On a phone pass `size="phone"` (built 2026-12-18, Staff points): 44 high, `padding: 0 16px`, input text 16 px (a 44 px target, and iOS zooms into smaller text). Older phone searches adopt it when touched |
| Pick several from a list that can grow (staff, branches, departments) | `pages/appraisals/StaffMultiSelect.tsx` | A `SearchSelect` you tick in: ✓ per row, stays open while picking, "Select all shown"; closed it reads "Amelia", "Amelia and James", "Amelia and 4 others" (`pickedLabel`). Now `components/common/MultiSearchSelect.tsx` with an `accent` prop (violet in the staff app) — also the notice form's audience. Placeholder says what to do ("Choose branches") until another filter makes empty mean "any" ("Any branch"). Never chips. A form field only (Clear is 44 px on a phone). A row's hint drops whole under the name, never wrapping beside it. A qualifier lives in the label *or* the hint, never both ("Old form (retired)", not "Old form (retired) retired"). In a filter bar use `FilterMultiPill` (next row). **A person who can't be picked** (built 2026-12-18 — the Grant points pop-up, §5; `SearchOption.disabled` in `SearchSelect.tsx`, honoured by `MultiSearchSelect`): the row stays, after the pickable ones (each group in the order given), name and hint both `#64748b` (still readable), the tick's 16 px slot left blank — the missing box and the reason say it can't be picked, not the colour — the reason as its hint ("Left 30 Nov"), `aria-disabled`, `cursor: default`, no hover highlight, a click does nothing; "Select all shown (n)" counts and ticks only pickable rows and shows with 2+ of them. `SearchOption.searchOnly`: the row shows only while the search box has text (leavers). **The viewer themselves** is one such row, always last: "Nur (you)" · "You can’t grant to yourself" (revised 2026-12-16). People who have left show **only while a search matches them** (the list never fills up with years of leavers, and "where's Mei?" is answered when it's asked). A rule that leaves a kind of person out is the **last disabled row**, no full stop ("Only staff who report to you"); the people it leaves out who'd be looked for by name show as `searchOnly` disabled rows, the reason as the hint (built 2026-12-18 — the Grant points pop-up: "Junior EI · Not in your reporting line" for every such row; *open: BR-PTS-122 wants "Not in your team" / "Nobody set above them: admin only", one per reason*) |
| Pick several in a filter bar | `components/common/FilterMultiPill.tsx` (built 2026-12-06: the Talent matrix's Forms and Staff) | A button trigger with the `PillSelect` filter-bar look ("Staff  All" / "Staff  Aisyah" / "Staff  3 selected" — `selectedLabel`; names as the trigger's tooltip) and a popover under it (§4 "A filter bar"). Props: `prefix`, `emptyText` (closed text with nothing ticked: "All", "None"), `allLabel` (a first row meaning no filter — "All staff", ticked while nothing is picked, clicking it clears), `clearable` (applied look + ✕; filters only — never Forms), `closedLabel`, `searchPlaceholder`, `noMatches`, `disabled` + `title` + `describedBy`. A search field from 8 options; "Select all shown (n)" only while searching. Nothing is `required` — every tick can come off |
| Who something is for (staff audience) | `pages/staffNotices/AudienceField.tsx` — the notice form and the school-event form | "Who it’s for": Everyone / Some staff `SegmentedControl`, then Branches (only with more than one — *breaks the 0–1 choices rule (§6); fix when touched*) and Departments as `MultiSearchSelect`s, then the live count (`faUsers` + "3 staff", dimmed while it recounts). The caller runs the count query. Zero staff: notices red, blocking ("No staff match. Choose another branch or department."); `emptyAllowed` (events, BR-EV-8) grey `faCircleInfo`, not blocking ("No staff match yet, so nobody would be told. You can still save."). On a pop-up tab already named "Who it’s for" (the event pop-ups) the visible heading is left out — the segmented control keeps it as its `ariaLabel` (`heading={false}`) |
| Who a staff member reports to | `pages/settings/ReportsToField.tsx` (*agreed 2026-12-04; built in v1.232.0 — details not yet re-audited against the code* — lifted from `EditTeacherPage`'s Reporting card) — the staff record, `/teachers/new`, `candidates/HireDetailsModal` (Confirm & hire, Approve & add to staff); rules in `orgStructure.ts` (`personReportsToProblem`, `suggestedManagers`; `staff-records.md` BR-STAFF-4..17) | Three values: **unanswered** (`''`), a person, **`NOBODY`** — never the empty option standing for Nobody. Label "Reports to" ("Reports to *" in the hire pop-up). Select (`SearchSelect` past ~15): a disabled placeholder **"Choose who they report to"** it starts on (never pre-filled) · "Nobody — top of the organisation" (only for a Management position) · the allowed current staff A–Z · a last disabled option naming the rule ("Only people above Junior EI in its line: Supervisor, Principal"; no position: "Only Management staff, until a position is chosen"). Under it the **suggestions**: "Their position reports to Supervisor: [Use Aisyah] [Use Siti]" (`#eef2ff`, `1px #c7d2fe`, `#5a67d8` 13 px 600, 32 px / 44 phone; one click, never applied by themselves; hidden once one is chosen). A choice the rules no longer allow stays chosen — "Aisyah (needs changing)" — with the reason in red 13 px under it; a manager who has left reads "Siti (has left)" + "**Needs changing — Siti has left.** Choose a current manager." No department marked Management and nobody to choose → the amber note "No department is marked Management, so nobody can be at the top." + "Mark one in Departments" (`faArrowUpRightFromSquare`, new tab, refetch on return, only for people who may open it). The form's add / save button stays off until it's answered and allowed, the reason as its tooltip **and** in words |
| An on / off setting in a form | `FormSwitch` (`components/common/FormRow.tsx`) | Title + one-line hint; `trailing` on a phone (switch at the right); `accent` = the surface's accent (violet in the staff app, indigo default). **`disabled`** (built 2026-12-18 — first use: the staff record's "Show on the Leaderboard" for those who may not change it): stays in place showing its state (knob position + `aria-checked`), track on `color-mix(in srgb, <accent> 40%, white)` / off `#e2e8f0`, title and hint `#64748b`, the input `disabled`, `cursor: default` on the whole row; the hint says who changes it — never hidden |
| A yes / no about **this one save** (not a setting): "Announce the good news to staff" when a child is enrolled | a checkbox row (built 2026-12-08, not yet released: `components/students/AnnounceToStaff.tsx` + `useAnnounceChoice` — Enroll Student, Add Student, the add-sibling form; BR-NB-72 to 75) | The last field, just above the buttons. One `<label>`: box 16 px (20 phone, accent) · 8 · title 13 px 600 `#0f172a` over a hint 12 px `#64748b`; ≥ 44 px high on a phone; no card, no icon. The hint says what others will see. A default that follows another field stops following once the person ticks or unticks; while that default is off, the hint says why instead ("Left unticked because the first day is more than 30 days ago."); once they’ve set it themselves, just the fact ("The first day is more than 30 days ago."). In a tabbed form the choice lives in the form, not the pane (a pane forgets it when left). Turned off in Settings → still shown, unticked and disabled, the hint naming the setting. Never blocks the save |
| A row's actions in an admin table or list (Staff points: a staff row's Grant / Deduct, a history row's Correct / Remove, the person page's ⋯) | `components/common/RowMenu.tsx` (built 2026-12-18; `label`, `items: RowMenuEntry[]` — `{ icon, label, onClick, disabledReason?, disabledNote?, danger? }` or `'separator'`; `title?`; *in 1.257.0, on the test site, not in production:* `busy?`). The staff list's ⋯ (`teachers/ActionMenu.tsx`) is on it since 2026-12-24 (title = the person's name); `onboarding/ActionMenu.tsx` adopts it when touched. **Inside a row that is itself `role="button"`** (a phone card), the touch area of `main.tsx` (`::after`, 100 % of the card) covers the ⋯ — lift the ⋯'s wrapper above it (`position: relative; z-index: 1`) or a tap opens the row instead | ⋯ button `faEllipsis` 14 `#64748b`, 28 × 28 (44 × 44 on a phone), radius 6, hover / open `#f1f5f9`, `aria-label` names the row ("Actions for Aisyah binti Rahman"), `title` "Actions", `aria-haspopup="menu"`. **Desktop:** a popover 220 wide, under the ⋯ right-aligned (flips above near the screen's foot), white, `1px #e2e8f0`, radius 10, the floating shadow; it closes on a click outside, Escape (focus back to the ⋯) and on scroll. Items 34 high, `padding: 0 16px`, icon-to-verb 8, FA icon 12 + verb 13 / 500 `#334155`, "…" when it opens a dialog, hover `#f8fafc` (only under `@media (hover: hover)`, one shared stylesheet for every menu on the page); the destructive one red `#b91c1c`, last, after a separator. Opening focuses the first item (even a disabled one, so its reason is read); ↑ / ↓ move round the items. **Phone:** an action sheet from the bottom — `title` (when given) as a first 13 px `#64748b` line naming the row ("Redeemed: Coffee voucher"; the sheet sits away from the row it came from), items 48 high, `padding: 0 24px`, 16 px, then a separate "Cancel" (48, bordered). **A disabled item stays in the list** (`#94a3b8`, `aria-disabled`, `cursor: default`, nothing happens) and its reason is **one 12 px `#64748b` line at the menu's foot** under a hairline (a phone has no tooltip), and the item's `title`; different reasons join in one line, each once. When the reason names a page the viewer may open, `disabledNote` is the same words with that page as a link (the foot line uses it; `title` keeps the plain `disabledReason`) — e.g. "… cancel the reward in [Rewards to deliver]." Put the ⋯ on **every** row of a table so the column lines up — items that don't apply to a row are disabled with the reason, never missing. The row's own click (open the person) stops at the ⋯ cell. **`busy`** (*in 1.257.0, on the test site, not in production*; first use: Delete… in Settings → Earning rules and Rewards, §5): while something picked in it is being checked, the ⋯ takes no presses (`aria-disabled`, `cursor: default`), the caller's `label` says what ("Checking Coffee voucher…"), and after about 300 ms (`useDelayedFlag`) `faSpinner` turns in place of the dots, same box |
| A staff-app spoke's secondary actions (edit, pin, delete…) | a ⋯ portaled into `TeacherTopBar`'s `#teacher-topbar-right-slot` | As on a guide (`operations/SopTemplateStepsPage.tsx`) and a notice (`staffNotices/NoticeDetailPage.tsx` `NoticeMenu`): the glass circle beside the back chevron; items icon + verb, separators, the destructive one last in red, "…" on items that open a dialog. The menu closes on an outside tap and on Escape. At desktop width (no top bar) the same ⋯ sits at the right of the page's title row, never on a row of its own |
| Which branch you're looking at | `pages/branches/BranchPicker` + `useBranch()` | Pin · name · chevron; hidden with one branch — *breaks the 0–1 choices rule (§6); fix when touched*. Default: a 36 px bordered pill in a filter row (Planner home, Settings → Timetable). `quiet`: 30 px, no border until a hover tint — in a title row (Planner editor) |
| Add photos / videos / documents on a form (Facilities, purchase requests, nominations) | `components/common/AttachmentPicker.tsx` (`files`, `onChange`, `rules: AttachmentRules`, `theme`, `disabled`) | Tiles 84 × 84, radius 12, 8 apart; the **Add** tile 1 px dashed `#cbd5e1`, `faCamera` 18 accent, "Add" (`aria-label` "Add photos or a video"; when the rules take PDFs — nominations only, *agreed 2026-12-23, not built*: `faPaperclip` 18 and "Add photos, a video or a document"; staff notices pass `addLabel` "Add photos or documents"), one tap = the phone's own chooser (camera, library, files); at `max` the Add tile goes and the hint says so. A picked tile shows the photo (cover), **a document** (PDF) as `#f1f5f9` with `faFilePdf` 22 `#475569` (not red — red means a problem; as notices) 14 from the top over its name 11 / 600 `#334155`, centred, 2 lines then "…", padding 0 6 (`aria-label` "Open “Report.pdf”", the full name in the viewer; its ⊗ "Remove document 1"), or the video's first frame with a bottom-left chip `faPlay` + its length ("0:24"; its size when the length can't be read); a tap opens it in `PrivateFileViewer` from the local copy. **Remove ⊗**: a 24 px circle `rgba(15,23,42,.7)` + `faXmark` 11 white, centred in a **44 × 44 box (28 desktop) inside the tile's top-right corner** — never overlapping the next tile; `aria-label` "Remove photo 1" / "Remove the video" (never the phone's file name); focus then goes to the next ⊗, or Add. **No hint under the tiles** (§7 "No advice lines"; `AttachmentRules.hint` goes — Facilities and Purchases drop theirs when touched). **A pick keeps its good files** and refuses only the bad ones: one red line each under the tiles (13 / 600 `#b91c1c`, `role="alert"`, at most 3, then "and 2 more weren’t added."), cleared on the next pick or remove. An async `prepare(file)` (shrink a photo, read a video's length) shows the tile at once as `#f1f5f9`, `faSpinner` 16 `#64748b` after 250 ms, its ⊗ working. *Agreed 2026-12-23 for nominations (ADR 0054), not built: today's picker has a 24 px ⊗ with no larger box, refuses the whole pick, a 1.5 px dash and a hint line — Facilities and Purchases inherit the fix* |
| Show a record's private photos / videos / documents (facility issues, purchase requests, nominations, moments) | `components/common/PrivateAttachments.tsx` (`files: PrivateFile[]`, `cacheKey`, `load`) | Thumbnails 64, radius 10, **8** apart, 8 above (built: 6 / 10 — align when touched). A photo loads at once; a video is a `#0f172a` tile with `faPlay` and its size, loaded only when opened; **a document** (`kind: 'pdf'`, *agreed 2026-12-23, not built*) is a `#f1f5f9` tile, `faFilePdf` 18 `#475569` over its name 11 / 600 `#475569`, 2 lines then "…", loaded only when opened, `aria-label` "Open the document “Report.pdf”". On a moment's 48 thumbnail (and the record's 40) a document is `faFilePdf` 16 alone. Failed: `faCircleExclamation` `#64748b` (never a tooltip-only `#94a3b8` icon). **A file that's gone** (`{ id, kind, gone: true }`; *agreed, not built*): stays in its slot, not a button — `#f8fafc`, 1 px dashed `#cbd5e1`, "No longer available" 11 / 600 `#64748b`, 2 lines, centred. Never who removed it or why |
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

## 5. Page patterns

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
    set in the Planner. Open the Planner ↗". **Pay** Salary type (+ Fixed amount / Hourly rate while chosen) · Employer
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
  - *My training → Onboarding* (user, 2026-12-24: onboarding "should show under the training" → My training, its own
    segment; built 2026-12-24, not released, reviewed — `TeacherMyTrainingPage.tsx`, `staffOnboarding/MyOnboardingPanel.tsx`,
    `teacherHome/myTraining.ts` `showsOnboarding` / `defaultTab` / `pickTab`). My training (title "My training" 30/800, top
    bar "My Training" in the top bars' Title Case, content max 640) has `SegmentedControl` **"Onboarding · Trainee ·
    Trainer"** (violet; Trainee and Trainer carry their open counts, Onboarding none — it wouldn't fit a third of a phone).
    ```
    My training
    [ Onboarding | Trainee 1 | Trainer ]
    4 of 6 done
    ▓▓▓▓▓▓▓▓░░░░░░
    WEEK 1 …  (PeriodList, as before)
    ```
    - **The Onboarding segment shows only while they're onboarding with tasks of their own** (`status` "onboarding" and at
      least one task) — **a deliberate exception to "never hide a control"** (§6): it isn't a filter with 0–1 choices but
      content that exists only for new joiners, like Home's card; finished (or never onboarded — the server answers
      "completed" for both), left, or no tasks of their own → `[ Trainee | Trainer ]` as before, no empty card.
    - *Which segment opens:* `?tab=` if that segment is there (an `onboarding` they no longer have is ignored); otherwise
      Onboarding while any of their tasks is unticked, else Trainee — worked out once when the onboarding answer is in, so
      the last tick doesn't swap the segment under the finger. Until then: the title, and a spinner after 250 ms where the
      segments and list go (Home has usually loaded the same query, `myOnboardingQuery`, so it's instant).
    - *Inside Onboarding* (as the old page): "4 of 6 done" 15 `#64748b` + a 6 px bar (violet on `#ede9fe`) → 16 → the
      periods, no list headings; ahead of the start date "You start on 4 January 2027 · 0 of 6 done". **No HR task, "Mark
      all done" or "Complete onboarding" — not even disabled.** After the last tick the bar's place is a green band
      (`#ecfdf5`, `#047857`, `faCircleCheck`, `role="status"`) "All done. HR will complete your onboarding."; it scrolls up to
      it (instant under reduced motion); the list and the segment stay, so a wrong tick can come off. "These steps have
      changed. Check your last tick." as before. Someone else's (a manager, HR: they may tick): `ViewOnlyBand` "This is
      Aisyah’s onboarding. Ticks you make here are saved for them."
    - *Errors:* onboarding failed → above the segments, `faCircleExclamation` `#b45309` + 14 `#334155` "Couldn’t check your
      onboarding." + **Retry** (44); Trainee / Trainer work as ever. Training failed → "Couldn’t load your training." + Retry.
    - *The old address* `/teachers/:id/my-onboarding` redirects to `my-training?tab=onboarding` with `FIRST_ENTRY_STATE`
      (`hooks/useGoBack.ts`): a redirect's target gets a fresh key, so `hasInAppHistory` also reads that state — Back from a
      bookmark falls back to Home. Switching segments keeps the state (`replace` with `state`). Home stays lit.
    - The Home "My training" tile gets no badge for onboarding (Home's card already shows what's due).
  - *Home card* (`MyOnboardingCard`): eyebrow "My onboarding" + **"See all"** at its right (13/700 accent, 44; →
    `my-training?tab=onboarding`) → one card, no
    icon tile, welcome line or bar. Rows as above, only what's due now and unticked when Home opened (BR-ONB-35), earliest due
    first, Any time last; under the text, overdue: red 12 px `faCircleExclamation` "Was due 10 Jan", dated: "Due 17 Jan"
    `#64748b`, Any time: nothing. A ticked row stays, ticked, until Home is opened again. Last line 13 `#64748b`: "4 more later".
    Nothing due: "Nothing due now." with "4 more later" under it; ahead of the start date "Nothing due yet. You start on 4
    January 2027." Last task of all: the card goes, toast "All tasks done". Not loaded: no card (most staff have no onboarding);
    My training is where an error shows.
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
  - *Who*: `FormSwitch` "Active", no hint (reward: the waiting line only). 24 below, "Nominations" 13/600 `#334155` (+ the
    inactive line 4 below it); 8 to the colleague switch; 16 between the two blocks.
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
    - *The two cards*: white, `1px #e2e8f0`, radius 14; side by side (`1fr 1fr`, gap 24, top-aligned) when the content is
      ≥ 960 wide, else stacked, Mission first. Header padding 16 24, hairline under: title 15/700 `#0f172a` · count badge
      12/600 `#475569` on `#f1f5f9`, radius 999, padding 0 8 (`aria-label` "3 missions") · the Add button at the right.
      **Rows** (padding 12 24 — 12 16 phone — hairlines `#f1f5f9`): grip `faGripVertical` 12 `#94a3b8` (desktop drag; none on a
      phone) · **tile** 32, radius 8, icon 14 · text · pencil and bin, 28 (44 phone), `title` + `aria-label` "Edit Kindness" /
      "Delete Kindness" ("Edit Teachers"; untitled mission "Edit mission 2"). Non-admin: no grip, buttons or Add.
      - Mission row: title 13/700 `#0f172a`, the mission 13 `#334155` under it (no title → the mission alone); each Chinese
        line under its English, 12 `#64748b`, `lang="zh"`. Tile `#eef2ff`, icon `#5a67d8` (one colour for all missions);
        no icon → the default `target` (`faBullseye`) — so missions saved before icons show it until edited.
      - Value row: name 13/600 `#0f172a`, its Chinese 12 `#64748b` under. **Tile colour by order**, cycling (`valueTile(i)`,
        nothing stored; moving a value changes its colour — Settings only, never on staff screens, which stay "never
        coloured by value"): rose `#fdf2f8` / `#be185d` · sky `#eff6ff` / `#1d4ed8` · emerald `#ecfdf5` / `#047857` · violet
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
        "Vision in Chinese" ≤ 1,000. **Save**; toast "Vision saved".
      - **Add mission / Edit mission** — desktop rows: **"Title" | "Icon"**, then **"Mission" | "Mission in Chinese"**, then
        (Edit only) "Position"; phone one column: Title, Mission, Mission in Chinese, Icon, Position (review 2026-12-29:
        Icon fills the half-row the title left). **The title is English only** — no "Title in Chinese" (the server stores
        one title, ADR 0070). "Title" one line, optional, ≤ 40 · "Mission" textarea 3 rows, required ("Enter the
        mission."), ≤ 500 · "Mission in Chinese" ≤ 500 · **"Icon"**, optional: the 32 tile + its label (beside the tile, or screen-reader only when the half-row is too tight —
        a screen reader always hears it; "Target" while
        it's the default) + "Choose icon" (secondary); with one picked, "Remove icon" (text button) beside it, which puts
        the default back. "Choose icon" swaps the fields for the icon grid **inside the pop-up** (a step with "Back" at the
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
    - *Where staff see the Chinese* (as built in 1.268.9), always `lang="zh"`, regular weight `#64748b`:
      - **Under the name**, 13 (12 on admin), where the value is a heading or has its own line: How to earn's value cards
        and the value page's title; My values in action — the Known for card and the values list.
      - **Inline after the name**, "Kindness 仁爱", where the value sits in a sentence or a one-line list (a line under
        each name would break them; the main session told the user): `CoreValuesLine` — How to earn's rule lines, Point
        history, the timeline, **the Nominate form**; and **Home's "Known for" row**, one sentence ("Recognised 9 times for
        Kindness 仁爱"): the Chinese follows the name and shortens with it ("…"), so the row stays one line.
      - Vision and missions show nowhere for staff today, so their Chinese is Settings-only for now.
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
    - *Where it shows* — always beside the value's name, never alone, never coloured by value (only Settings → Company's
      tiles take a colour, by order): Known for tile (18, violet
      tile); Also recognised for rows (14 `#64748b`); Home "Known for" row (13 `#7c3aed`); ~~Leaderboard~~ (its badge is gone, BR-PTS-279);
      `CoreValuesLine` — How to earn, Point history, the Nominate form, the timeline (11 `#64748b`). **Not** in admin tables,
      the staff record, the rule form's picker, the Grant points hint or notifications (names only). A value no longer
      in the list (on a moment or a strength) shows the heart. The icon comes from today's list by id, as the name does.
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
  - *The form* (`rewards/requests/new`, `RewardsFrame` **"Nominate for points"**, top bar **"Nominate for Points"** (the top bar's Title Case), back = `useGoBack`, else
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
    colleague, rule, words **and picked files** are kept as a draft **in memory**, per person (`requestForm.ts` `drafts` — never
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
- **A number-of-days setting** (built: Settings → Staff notices "Show new notices for"; *agreed 2026-12-15, not built:*
  Settings → School news "Show school news for", `staff-noticeboard.md` §16): a text input (`inputMode="numeric"`, 72 wide (96 for 3 digits),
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
- **An ordered settings list saved item by item** (built: Settings → Operations → Task categories, Settings → Employee
  Relations → Notice categories; shared parts in `pages/settings/orderedList/` — `useListReorder`, `DragHandle`,
  `ReorderArrows`, `ListLoading`, `ReorderAnnouncer`, `openRowProps`, `listRow` / `listCard`; the older How-to guide /
  Mission category pages adopt it when next touched): title → `SettingsNote` only if a caveat is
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
  The page scrolls inside `ProtectedLayout`'s scroll box, not the window — to bring something into view use
  `element.scrollIntoView(…)` (with `scroll-margin-top: TEACHER_CONTENT_TOP` + 8 px so the top bar doesn't cover it), never
  `window.scrollTo`.
  Page title: 30 px 800 `#334155` on a phone, 24 px wider.
  **Background on a phone: the violet wash** (user, 2026-12-01: "all the page should have this kind of color design … for
  mobile view", pointing at Guides) — built: every page under the staff top bar at phone width (tabs, spokes,
  forms, detail pages, Guides and appraisals opened with `?app=teacher`) gets it **from the layout, with no per-page code**:
  `ProtectedLayout` (`App.tsx`) puts `.teacher-wash` on the page wrapper while the staff chrome shows, and paints
  `teacherWash('title')` on the page's root element (so it scrolls with the page). A page with a taller hero marks its root
  `data-own-wash` and sets `teacherPageBg(isMobile, 'hero')` itself (Home, My Pay, the Mission board). A new staff page must
  render **one root element** (not a fragment whose first child is a `<style>`), or the wash lands on the wrong element.
  One copy, `components/common/teacherPageBg.ts` (`PAGE_BG`, `TEACHER_WASH`, `teacherWash`, `teacherPageBg`): `#f8fafc` 0 → `#ede9fe` at
  `calc(90px + env(safe-area-inset-top))`, held to 120 px, back to `#f8fafc` by 190 px (+ safe top) — ramped from 0, never two
  stops at one point (that reads as a hard line). `depth: 'hero'` (Home, My Pay, the Mission board — a big card under the
  title): 160 / 220 / 290 px. One colour, violet, on every page — My Pay and the Mission board lose their blue (gold stays
  inside Pay's cards). Desktop width: flat `#f8fafc`, unchanged. The wash is fixed to the top of the page, never sized from the
  title, so a page whose heading is its content (a notice) gets the same depth. Never inside a sheet, card or pop-up.
  **Staff Home order** (built 2026-12-15; the user's choice: "tiles on top, Next up right under them" — after asking
  "the button is at the end? i thought those are more important?"). `TeacherHomePage.tsx`, the same at every width:
  "Home" title + `IdentityHero` → "Around school" tiles → "Pay & growth" tiles → `NextUpCard` → `MyAppraisalTasksCard`
  → `MyOnboardingCard` (*changing, §5 "Staff onboarding"*) → `SchoolNewsCard` → `ComingUpCard` → Current focus → the pool previews (behind
  `SHOW_TEACHER_POOLS`). Every card still hides when it has nothing. Next up stays on the first screen at 390 × 844
  (its card ends at about y 614). **24 between sections**: the hero's `marginBottom` 24, every Home card's bottom
  margin 24 (not 26), each `QuickActions` section `margin: 0 0 24px` and no top margin.
  **Current focus** (`teacherHome/CurrentFocus.tsx`): a mission card shows its title only (15 px 800, one line, "…"),
  no subtitle; a required one gets a **"Required"** badge after the title (11 px 700 `#475569` on `#f1f5f9`, radius 999,
  `2px 8px`, `flex: none`; the title ellipsises first; `aria-label` "Open {title}, required"). The role is said **once**,
  on the eyebrow line at the right, as "See all" sits: "For Junior EI" (12 px 600 `#64748b`, not a link; none at the top
  role). Tile 40, padding 16 (72 px card), 8 between cards. Heading "Current focus" (sentence case in the source). The
  empty-state cards keep their subtitles (they're instructions).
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
- **A weekday picker in a form where some days can't be chosen** (the personal-task form's Day — *built 2026-12-09, not
  yet released*): `Segmented` "Mon · Tue · Wed · Thu · Fri", full width (44 on a phone). A day ruled out (they don't work it)
  stays **in place, disabled** — text `#94a3b8`, `aria-disabled`, `cursor: default`, never picked — with one 12 px
  `#64748b` line under the control naming it ("You don’t work on Fridays." / "… on Wednesdays or Fridays."). Prefill the
  day shown only if it can be chosen; otherwise nothing is chosen and the grey "Choose a day." waits (`Segmented`'s
  per-option `disabled`, §4). A saved choice that's now ruled out (HR took the day away) stays chosen, greyed, with the
  red reason in place of the plain line — never both saying the same thing. A limit that follows from the choice is said **before** typing, as a 12 px `#64748b` hint under
  the fields it limits ("Your hours: 8 AM–5 PM."), and becomes the red reason only when a value breaks it.
- **A staff-app reading list in groups** (the Notices board — built: `staffNotices/NoticeParts.tsx` `NoticeGroups`): groups in a fixed order, each
  under the Home eyebrow (11 px 800 uppercase `#64748b`) and in **one card with hairline rows** — never a card per item; a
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
  all", which opens the board filtered to New students (`?category=`, as Coming up's opens Events). The
  only motion: on an **unread** post, the badge pops once (`scale .6 → 1.15 → 1`, 400 ms, transform + opacity; none under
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
  something of the person (To confirm, Pinned) always show in full; the last group (Latest) shows **15 rows**, and 15 more as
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
  `filterBoard`):* each row leads with its **36 px category tile** (below) right after the unread-dot gutter — the dot stays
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
  Coming up card"):* an event is a row **as itself**, in the Latest group only (never To confirm or Pinned, no "I've read
  this"), in the notice row's frame (unread dot gutter, heavier title when unread, chevron) but with **the 36 px date tile**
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
    paged). With To confirm / Pinned absent it's the first group, so the Drafts / Past notices links sit on its heading line.
    Visits never go to Past notices. **Shown only on the unfiltered board** — a category filter leaves them out, and
    "School visits" isn't a filter option; nothing on Home. *As built, BR-NB-93's built-in category "School visits"
    (`faDoorOpen`, "Built in", name and colour editable) is listed in Settings → Notice categories, but its name, icon and
    colour show nowhere on the board (date tile, fixed group heading) — a setting that changes nothing. Designer's
    recommendation: leave it out of the Settings list (or let its name be the group heading); BA to settle.*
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
- **"Was" — what something was before** (built — school events; reuse for any change staff must not miss): the new value in
  full, and under it, 13 px `#64748b`, "Was ~~old value~~" (`<del>`), **one line per fact that changed** (date, time, place) —
  never a separate box. "Was" is a visible word, so it is never strike-through alone, and it is read once (no second
  screen-reader-only "Was"). Only the latest change is shown; earlier ones live in the managers' history.
- **A Home card that lists a few dated things** (built — "Coming up", `teacherHome/ComingUpCard.tsx`, BR-EV-26/27; after
  School news, before Next up): the Home eyebrow with "See all" (13 px 700 accent, 44 px) at its right, opening the board
  filtered to Events; one card (white, `1px #eceef2`, radius 16, no shadow) with hairline rows; each row one `Link` (≥ 64 px,
  chevron) to the item with `?from=home`, so Home stays the lit tab. A **date tile** leads (`EventDateTile` at 44 — §4; the
  board's event rows use the same tile at 36): `upcoming`, or `today` (violet) on the event's own day(s), with the countdown
  word beside it (never colour alone). Title 15 px 700; then the countdown 13 px 700 ("In 13 days" `#64748b`;
  "Today" / "On now · Day 2 of 3" accent) · detail (`countdownDetail`: "Mon, 9:00 AM" / "Saturday" / "Sat – Mon") and an amber "Changed".
  Nothing while loading, on an error, or with none — the card simply isn't there.
- **A category's look** (notice categories; the shape to reuse for any item that has an icon *and* a colour) — built in
  (`staffNotices/CategoryTile.tsx`, `categoryTone`; used in Settings, the board, the notice, the form and HRMS — not the read list, whose title already names the notice):
  a **tile**, never a dot or a pill: rounded square (radius ≈ 28 % of its size), background `color-mix(in srgb, C 14%, white)`,
  icon `color-mix(in srgb, C 70%, #0f172a)` (≥ 3:1 on the tile for every palette hue — the raw 500-shade isn't). Sizes: 44 / 18
  on Home's school news (with `strong`, school news only), 36 px / icon 15 in a board row, 28 / 13 on a reading card, 24 / 12 in a settings row, table, form field or menu, 20 / 11 in a
  filter pill. Always
  with the name beside it, in text colours (never the category colour) — the colour alone never says the category. It is
  never shaped like a status pill, so a red "Health & safety" can't read as a problem.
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
- **Pick an item that has an icon from a fixed set** (notice categories — built: `settings/NoticeCategoryModal.tsx`, set and
  groups in `staffNotices/noticeIcons.ts` `pickableIconGroups`): tiles of 40 px (44 on a phone), never a dropdown, **one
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
  `TeacherMobileNav` (`activeSeg`) for every new staff-app route. A link to a tab's own page (Next up → Timetable) switches to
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
  font, clipped text or "…" in the tab bar. Icon `faTrophy` in the tabs' own colours (not the old tile's orange). Nothing is
  both a tab and a Home tile. The desktop Navbar's staff links mirror the tabs in the same order (`Navbar.tsx`
  `STAFF_LINKS`: Home · Timetable · Notices · Ranking · Guides — the tab's label too, because with every admin menu
  plus the staff links the compact "Leaderboard" (100 px) tipped a 1440 window into ☰, checked 2026-12-16). Every staff
  link adds to the Navbar's measured fit (`fit`: full → compact → ☰) — check a new link against the real accounts that
  have both.
  *Someone else's Leaderboard* (a viewer or `?preview=1`, §5 "A staff-app page seen by someone who isn't its owner") is
  not their tab root: it keeps the back chevron (`GO_BACK`) and lights no tab.
  Pay is a Home tile ("My pay"), not a tab: it's looked at monthly, not daily; the Pay hub and its pages are spokes that
  highlight Home. One way in per place: My appraisal is a Home tile, so the Pay hub has no "My Appraisal" row (user,
  2026-12-01). **Career opens from Home's identity card** (`teacherHome/IdentityHero.tsx`, `to` prop): the whole card is one
  link (user, 2026-12-01) with a chevron, like the other Home cards; Career and its pages are spokes (back chevron, Home
  highlighted).
  **My Pay hub** (user, 2026-12-24: "can the breakdown be a link in the your pay card", "link to the benefit", the
  user's mock-up; *built in 1.268.0, not released; reviewed 2026-12-25* — `TeacherPayPage.tsx`). Title → **Monthly pay**
  card (→ Pay Breakdown) → **Performance score** card (`teacherPay/tier/PerformanceCard.tsx`, → Benefits & Perks) → **Team
  pools** (`teacherPay/PoolPreviews.tsx`). No Pay Breakdown / Benefits & Perks rows, no "+RM … /mo within reach".
  - *A card that is one link* (the pattern, `teacherPay/CardCue.tsx`): the whole card is one `Link` with class
    `card-link` (`main.tsx`: pressed `#f8fafc`, gold `#fffbeb`; hover border `#cbd5e1`, gold `#eab308`; focus 2px
    `#5a67d8` offset 2; no lift, no shadow change). The cue is a `faChevronRight` 13 `#64748b` at the top right; the
    words go to screen readers only, the visible text `aria-hidden` — the name says the figure and the cue: "Monthly
    pay RM 2,400. See breakdown" · "Performance score 70 of 100, Performer. See benefits".
  - *Monthly pay:* label 14/700 `#64748b`, the amount the page's one big figure, "Senior EI · 1 mo" under it, the
    position badge at the right.
  - *Performance score:* "Performance score" 14/700 muted · the score **24/800** + "/100" 14/700 muted (pay stays the only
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
    gets no switcher.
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
      - Labels: "Q3", with the year on the first segment and wherever the year changes, e.g. "Q1 2026 · Q2 · Q3 · Q4"
        or "Q2 2026 · Q3 · Q4 · Q1 2027". Each segment's screen-reader name is the full "Q3 2026" (a new optional
        `srLabel` on `Segment`).
      - It never hides and is never off: the four quarters are worked out from today in Malaysia time, so it shows
        while the page loads and when the load fails.
    - *The address:* `?quarter=2026-Q3`, set with `replace` (keeping `state`), so Back leaves the page instead of
      stepping back through quarters. No parameter, or one outside the four, → the current quarter.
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
  - *States:* nothing published → "Nothing published yet" (year page: "Nothing published for 2026 yet") in place of the
    figure, no count line — **never "RM 0"**; loading / failed → `rewards/rewardsUi.tsx` `LoadState` (spinner after the
    delay; "Couldn’t load the pools." on Pay, one card for both · "Couldn’t load the profit sharing pool." · "Couldn’t load
    the annual bonus." + Retry), no figure or chips.
  - *The top bar's info sheet* (`TeacherTopBar.tsx` `POOL_INFO`, both pages): "This is the team’s pool, not your payout." ·
    "A month shows here once Finance publishes it." · "Your share is worked out at payout." Nothing else — no "How to grow
    the pool" chips (they looked tappable and named nothing staff can act on; removal agreed 2026-12-23).
- **Publishing a month's pools** (Analysis → Profit Sharing → "Published to staff", `profitSharing/PublishMonthsPanel.tsx`;
  user, 2026-12-29: "there should show a suggested amount, but user can enter their own amount, and select target hit or
  miss"; pool and bonus both editable, Missed = RM 0 locked, a reason required when anything differs — *agreed, not built*).
  - *Dialog*: `FormModal` 480 (phone: sheet, Cancel / **Publish** in the header), title "Publish July 2026", no subtitle.
    Fields stacked, 16 apart. Each label row: the label 13/600 `#334155` at the left, **the suggestion at the right** — 12
    `#64748b`, tabular: "Suggested: Hit" · "Suggested RM 2,424.00". It's a value, not advice. When the field differs, the
    right side is a text button instead, "Use RM 2,424.00" / "Use Hit" (12/600 `#5a67d8`, 28 tall, 44 on a phone), which
    puts the suggestion back.
    1. **Target**: `Segmented` "Hit target | Missed target" (`fit` desktop; full width, 44, on a phone), preset from the
       suggestion.
    2. **Team pool** and 3. **Annual-bonus contribution**: `MoneyBox` (`medicalClaims/claimUi.tsx`; 160 wide desktop, full
       width phone), prefilled with the suggestion. Blank → "Enter the team pool." / "Enter the annual-bonus contribution.";
       not a number of RM with up to 2 decimals, or below 0 → "Enter an amount like 1500.00." (red box). **Missed** shows
       both as RM 0.00 read-only (`#f1f5f9`, text `#64748b`, `aria-readonly`, `cursor: default`), the suggestion side
       empty. **What was typed is kept**: Hit again brings back the amounts as they were before Missed.
    4. **Reason for the change**: only while the target or an amount differs from the suggestion (Missed counts as
       differing only when the suggestion is Hit). Textarea, 3 rows, required, ≤ 500 — no `maxLength`; over it "Keep the
       reason to 500 characters (512 now)."; the text is kept if it hides and shows again. Not focused by itself.
  - *Publish* (primary): off while anything is wrong, the reason in `problemText`: "Give a reason for the change." / the
    field's message. Busy "Publishing…". `notice` beside it: "Staff see it on Pay and get a notification." Toast
    "Published to staff". Return publishes when valid; Escape cancels.
  - *Row, published*: the green pill "Published · RM 1,500.00 pool · RM 750.00 bonus" (" · target missed" added when missed)
    · "by Aisyah, 29 Dec 2026". When it differs from the suggestion, a second line 12 `#64748b`: `faPenToSquare` 11 +
    "Changed from the suggestion: “Two teachers left mid-month.”" (one line with "…" on desktop, the whole text in
    `title`; up to 2 lines on a phone). The amber "figures have changed since" line compares **today's suggestion with
    the suggestion at publishing**, never with the published amounts (they differ on purpose).
  - *History*: "**July** — published RM 1,500.00 pool · RM 750.00 bonus · target hit · suggested RM 2,424.00 pool · RM 1,212.00 bonus:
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
- **A Home card that opens a page** (Next up, the identity card, Appraisals): the whole card is one `Link`, with an
  `faChevronRight` (13 px, `#94a3b8`, `aria-hidden`) centred at the right; nothing tappable inside it. Pressed:
  `filter: brightness(0.97)` (no lift, no scale); keyboard focus: `2px solid #7c3aed`, offset 2. Its `aria-label` names the
  destination first ("My career: Leonie, Supervisor, 0% to Shadow Principal").
  **Exception: the identity card holds two links once the person has a top value** (My strengths, below; *built 2026-12-22, not released* — `IdentityHero` `footer` + `teacherHome/StrengthsRow.tsx`) — the top part
  opens My Career, the row under the hairline opens My strengths. Two sibling links, never one inside the other; each has
  its own pressed and focus look, chevron and `aria-label`. With no top value the card is the one My Career link. Any other
  Home card stays one link.
- **My strengths** (user, 2026-12-20: "motivate the staff by showing their most core value demonstrated"; *built
  2026-12-22, not released; reviewed* — `strengths/MyStrengthsPage.tsx`, `strengths/StaffStrengthsSection.tsx`; BR-PTS-183 to 199; needs Core values on earning rules). Counts times recognised per core value — never points, never a ranking of
  staff, never a value they haven't been recognised for. Levels: Starter 3 · Role Model 8 · Champion 15, the same for
  every value.
  - **Not a third progress system.** Rank = my role (shield, violet ring, stars, %). Skill badge = what I can do (round
    medal in the category's colour, lock, 1 / 12). Strength = what others recognise me for: a flat violet tile with the value's icon (a heart by default), a level
    word, a count, plain words. So never a ring, medal, star, lock, bar, % or "x / y" on a strength, one colour (violet) for every
    value, and value and level never one phrase ("Love" + a "Champion" pill, not "Love Champion" — a skill badge can be
    called "Wellbeing Champion").
  - *Home row* in `IdentityHero`, under a hairline (`#eef0f3`; `GOLD.border` on the gold card): 44 high, the value's icon
    (§5 "Core value icons") 13 `#7c3aed` · "Known for **Love** · 12 times" 13/600 `#475569` (value 800 `#1e293b`; only the value shortens with "…") ·
    chevron. **Only with a top value** (user, 2026-12-23: "if not strength, then shouldn't show the text"): none yet,
    loading or failed → no row and no hairline, no placeholder words, no error on Home. `TeacherHomePage` fetches
    `strengthsKey` and passes `top` to `StrengthsRow`; the row may appear a moment after the card — never reserve its height
    (most people have no top value, so a held slot would collapse for them instead). Home is then the only way in, so
    someone below Starter reaches My strengths when their first value reaches 3.
  - *Page* `/teachers/:id/my-strengths` on `RewardsFrame` (one column everywhere): title "My strengths", top bar "My
    Strengths", `GO_BACK`, Home lit; not inside Rewards. **KNOWN FOR** card (padding 20): tile 44 with the value's icon 18 (`#7c3aed` on `#f5f3ff`) · value 22/800,
    wraps · level pill 12/700 `#5b21b6` on `#f5f3ff` + "12 times" 13 — and nothing else. **Never how far to the next level**
    (user, 2026-12-23: "the ... to champoion. i don't think it's needed"; built on dev, not released): no bar, no "3 more to
    Champion", here or anywhere (`strengthLine`, `api/strengths.ts`). **ALSO RECOGNISED FOR**: the value's icon 14 `#64748b` (review 2026-12-23: black read heavy beside the violet Known for) in a 16-wide slot, 8 before the name, on its first line (the level line
    starts under the name, not the icon: indented 24) · name 15/700 over its level 13
    `#64748b` ("Starter"); below Starter no line at all (never an empty line held); "5 times" right 15/800; no bars, no
    chevrons; most first, then the latest. A value since removed from the company's list: last, "Role Model · No longer a
    core value" (just "No longer a core value" below Starter), never the top one.
    **The levels line** (option B — user, 2026-12-23: "stregnth design follow your reocmmendation", after asking "How to
    determine starter, role model, champion?"; *built 2026-12-23, not released*): "Levels: Starter at 3 times · Role Model at 8 ·
    Champion at 15." — 13 `#64748b`, no icon, indented 2 like the eyebrows, 8 under the last values card, 24 above Moments. Shown
    whenever there's a value (also when all are below Starter); not in the empty state. A fixed key, never "N more to …". The
    numbers come from the strengths reply's `levels: [{ name, from }]` (the server's `STRENGTH_LEVELS` stays the one copy,
    ADR 0052) via `levelsLine` in `api/strengths.ts`. When it wraps, it breaks only between the "·" parts (each "Champion at 15"
    stays whole — never a lone "15." on the second line).
    **MOMENTS** (option B, *built 2026-12-23, not released*): **the latest 5** (`MOMENTS_PREVIEW`), no sentinel. **"See all 23"** on
    the heading row, right — 13/700 `#7c3aed`, 44 tall (28 desktop), its word on the eyebrow's baseline and its extra height
    reaching up into the gap above (the eyebrow stays 24 below the levels line, like every other eyebrow); `aria-label` "See all
    23 moments"; opens the Moments page through `link()` (a preview stays one). **Only past 5** — with 5 or fewer it would show
    nothing new (a link, not a filter, so §6's "never hide" doesn't apply). Loading / error ("Couldn’t load moments." + Retry)
    under the eyebrow; left out at 0.
    **The moments are a timeline** (user, 2026-12-23, "make it like a timestamp" → picked *Timeline*; *agreed, not built* —
    replaces the hairline rows; `strengths/MomentRow.tsx`, both pages). One grant = one row. Never the points, who granted it,
    or what the colleague wrote. Inside the section's white `card`, padding 16 all round, **no hairlines** (the rail groups).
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
      `line-height: 21px` so it shares the rule name's first line; line 2 the time "3:45 PM" 12 `#64748b` tabular, 4 below in an 18 px line — on the values line's baseline (review 2026-12-23) —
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
    **Its files** (BR-PTS-241, 242; ADR 0054; *agreed, not built*) — the moments reply's `files` (`{ id, kind, size, name }` or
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
- **Home's shortcut tiles come in two groups** (user, 2026-12-08: HR and operation kept apart; *built, not yet released* —
  `teacherHome/QuickActions.tsx`; My guide ideas only with the Operation module): **Around school** (Incident Log · Facilities · Request an item · Nominate (*agreed 2026-12-23, not built*) · My guide ideas), then **Pay & growth**
  (My pay · My appraisal · My training) — the staff's words, not the admin areas' (user, 2026-12-15: were "Operations" /
  "HR"). A new tile joins the group **for what it's about**: something you do about the school day (report, ask for, put
  forward) → Around school; your own pay, appraisal, training, points → Pay & growth. Mostly that's the admin area that
  runs it (Operation / HRMS); Nominate is HRMS-run but about the work done at school (a colleague's, or your own), so it's Around school. **A
  tile that needs a module goes last in its group**, so the others keep their places for everyone (as the tab bar). Each
  group: the Home eyebrow as an `<h2>` (`#475569` here — `#64748b` is only 4:1 on the violet wash) over a 4-column grid, the
  same columns in both groups, never 5 (at 360 a tile is 76 wide, its label 68); a fifth tile starts a second row at the
  left, same size — never a scrolling row or smaller tiles. A group with no tiles is left out, heading too. Each group is placed on its own (§5
  "Staff Home order" — today side by side, right under the identity card; built 2026-12-15): `QuickActions` takes `group: 'operations' |
  'hr'` and renders that one `<section aria-labelledby>`; the training query is shared by its key (no second fetch).
  **Nominate is a Home tile** (user, 2026-12-23: "a button at the home is required. otherwise it's too hard to
  reqeust" — it was Rewards → How to earn → a row; renamed from "Request points" the same day, the user's pick; *agreed, not built*; layout and words the designer's):
  - *Place*: Around school, **after Request an item**, before My guide ideas: Incident Log · Facilities · Request an item ·
    **Nominate** · My guide ideas. Without Operation that's one row of four; with it, My guide ideas starts the second
    row (+112 px; worked out 2026-12-23 from the 390 × 844 screen: Next up then ends about y 726, still above the tab bar
    at about 772 — check it once built).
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
  yet released*; `TeacherLeaderboardPage.tsx` on `rewardsUi.tsx`; rules `points-rewards.md` §6.5, BR-PTS-42 to 49, 57 to 60). Order: title
  "Leaderboard" → the band (viewers: "Viewing the Leaderboard as Amelia sees it." / "Preview of …" — the same in both
  periods) → `SegmentedControl` **This month · All time** (`ariaLabel` "Period"; full width on a phone, 280 wide on
  desktop; 44 high on a phone) → 24 → **TOP 5** eyebrow + one card: the **podium**, then a hairline (inset 16) and the
  rest of the top 5 as rows → **YOUR PLACE** (viewer: AMELIA'S PLACE) → **BIGGEST CLIMBERS** (This month only, and only
  with any) → **team card** (This month only). *No who's-included line* (removed 2026-12-18, user: who is on the board
  is a tick on each staff record, §5 "On the Leaderboard").
  *Medal disc* (ranks 1–3): 28 circle, the number 13/800 inside — gold `#fef3c7` / `1px #fcd34d` / `#92400e`, silver
  `#f1f5f9` / `#cbd5e1` / `#334155`, bronze `#ffedd5` / `#fdba74` / `#9a3412`. The number always shows (never the colour
  alone); shared ranks repeat it (screen reader "Joint 2nd").
  *Podium* (the first three rows in the server's order — rank, then name): an `<ol>` grid, `repeat(3, minmax(0, 1fr))` on a
  phone (gap 8, padding `20px 12px 16px`), `repeat(3, minmax(0, 160px))` centred on desktop (gap 16, padding `24px 16px
  16px`). **DOM order 1st, 2nd, 3rd; laid out 2-1-3** with `gridRow: 1` and `gridColumn` 2 / 1 / 3 — screen readers read
  1, 2, 3. Each column centred, padding `12px 4px`, radius 12: avatar **64 for rank 1, 48 for any other rank** (size by
  rank, not slot — a shared 1st is two 64s), a 48 column gets 16 on top so every avatar's bottom lines up; a ring
  `0 0 0 2px <column bg>, 0 0 0 4px <medal border colour>`; the medal disc centred on the avatar's bottom edge (half
  over it) with a 2px ring in the column's background; an initial (no photo) sits 4 higher in the circle
  (`paddingBottom: 8`) so the disc never covers it → 8 → the names (below), centred → the owner's "You" 13/700
  accent on its own line → 4 → points 15/800 tabular "740 pts", no wrap → movement 13 centred (This month only; may
  wrap). The owner's column: `#f5f3ff`. 1 person → the centre only; 2 → centre and left; an empty slot stays empty (no placeholder). Ties: two at 2nd → both sides silver
  "2"; two at 1st → centre and left gold "1"; someone else sharing a podium rank (1, 2, 3, 3) continues in the rows below
  with their medal disc. Each item starts with a screen-reader rank ("1st", "Joint 2nd"); avatar and disc `aria-hidden`.
  Nothing on the podium is tappable; no entrance animation.
  *A row* (after the podium, your place): rank slot 28 (a medal disc for a podium-rank tie, else the plain number 15/700
  `#475569`) · 12 · avatar 32 · the names, then the movement 13 under them · points right 15/800 tabular "640 pts".
  *The names* (user, 2026-12-16; every podium column, row, place card and climber): the **display name** they set
  (`User.displayName`) 15/700 `#0f172a`, then their **real name** (`Teacher.name`) 13/600 `#64748b`, 2 under it, one
  line "…". Only one name when they haven't set a display name or it matches the real name (trimmed, any case) — no
  second line. In rows each line is one line "…", and "You" sits on the display-name line after it; on the podium the
  display name may take 2 lines (`-webkit-line-clamp: 2`, `overflow-wrap: anywhere`), the real name one. On the owner's
  `#f5f3ff` tint every `#64748b` line (real name, "New this month", "Down 1") is `#475569` — `#64748b` is 4.4:1 there.
  *Movement* (This month only): `faArrowUp` "Up 2" `#047857` · "New this month" `#64748b` · the owner's own
  drop `faArrowDown` "Down 1" `#64748b` (never red); no movement → no line, no dash. The owner in the top 5: `#f5f3ff`
  across the row (or the podium column) + "You" (13/700 accent). **Your place** (owner, not in the top 5): the same row in
  its own card; 0 points → "No points yet this month." / All time "No points yet.", no rank, medal or movement. A viewer
  always gets the place card, in or out of the top 5 (no "You", no drop; 0 points → "Amelia has no points yet this
  month." / "Amelia has no points yet."), and nothing gets the tint. **Not on the board:** the place card becomes
  `faCircleInfo` + "**You’re not on the Leaderboard.** HR chooses who’s on it. Your points and rewards work as usual."
  (viewer: "**Amelia isn’t on the Leaderboard.** HR chooses who’s on it." — built 2026-12-18, BR-PTS-130; the old
  "first three steps" sentence is gone). **Climbers:** rows avatar ·
  the names (the owner's own with "You", no tint) · "Up 3 places" `#047857` at the right; All time has no climbers section at all (not an empty one).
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
  `#64748b`: "All staff see your photo on the Leaderboard." (`TeacherMySettingsPage.tsx`, *built 2026-12-20*; only for
  someone on the board, with or without a photo yet, so they know before adding one; two lines on a phone).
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
    chip, never stops Publish, **planners only** (never in Mine, By class, My team, Next up, the export).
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
      "Task". `aria-label` "Snack duty, 9:15 to 9:30 AM". Next up shows the full line as today.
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
  250 ms) may show a **skeleton** instead, after the same delay: 3 rows of its real height in its real card, grey bars
  `#eef0f4` (title 60 %, meta 35 %), no shimmer.
- Error: plain words + **Retry** ("Couldn't load the timetable. Retry").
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
- **Disabled controls:** `cursor: default` (never `not-allowed`), opacity ~0.35–0.5, with a tooltip saying why. A
  control that still shows a value (a filter pill) greys instead of fading, so the value stays readable (§4 `FilterPill`).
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
  The reason names the thing: "Only Test Teacher is on this form.", "No
  one is on this form yet.", "The school has one branch." — never "No options". A toolbar puts its reasons on **one
  quiet line under it** (`faCircleInfo` + 12 px `#64748b`, sentences in the controls' order, each said once); a form
  field puts it under the field. The control also carries the reason as its `title` (on the wrapper — a disabled
  input fires no mouse events); a disabled one also `aria-describedby` the line. A filter whose control is disabled is off (a stale value
  in the address is ignored). Until the data that decides it has loaded, it's disabled with no reason (never a flash of
  "No one…"). Not covered: a setting another setting turns off (§5 "A pop-up too long for one view") — that's about a
  choice already made, not choices running out. *Still hiding (fix when touched):* `BranchPicker` with one branch,
  `AudienceField`'s Branches with one, the Notices board's category filter on an empty board.
- **Forms:** a visible label per field; Save / Add / Next stay disabled until the form is valid; never silently change
  what the user typed — keep it, flag it, block saving with the reason.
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
- Buttons are verbs ("Publish", "Mark as bought") — not "OK" / "Submit".
- The user's words: names, classes, months — never ids, enum values or "record".
- Errors say what happened and what to do ("That photo is over 10 MB.").
- **No advice lines on form fields** (user, 2026-12-23, of the request form's "Describe what your colleague did. Having no
  incidents… Don’t name a child.": "please don't use this kind of description"; earlier the same day "remove this" of two other
  lines there). App-wide: a field shows **its label, at most a short placeholder, and real errors** — never a hint that
  advises, explains a policy, lists limits or says what to write, above or below it. Limits show only as the red line when
  broken. The only lines that stay: an error, and a fact the user asked for by name (the points form's consent line, §5).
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

## 8. Motion & accessibility

- Animate only `transform` / `opacity`; respect `prefers-reduced-motion`.
- Contrast ≥ 4.5:1 for small text; tap targets ≥ 44 px (phone) / ≥ 28 px (desktop); visible focus; Return / Escape
  in dialogs; layouts survive 200 % text.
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
  list pattern of Task categories, so the page keeps one filled button).
- **Operation** (`/operations/*`, Navbar "Operation" menu) — running the school day to day, grouped Guides · Incidents ·
  Facilities · **Planning**. Planning holds **Planner** (the Operation function "Plan the timetable",
  `OPERATION_TIMETABLE_PLAN` — no longer the Tools module; ADR 0034, BR-PLAN-58), **Event Planning** (`/operations/school-events/planning`,
  `faCalendarDays`, `OPERATION_EVENTS_MANAGE`) and **Upcoming Events** (`/operations/school-events`, `faCalendarCheck`,
  `OPERATION_EVENTS_TRACK` or the planners' view); its heading shows when any item does. The Manager view's Planning
  group holds the Planner only (`managerAreas.ts`), shown at every width: the Planner home works on a phone; the editor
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

1. Right audience look (font, accent, sizes)? Only palette values from §2, spacing from §3?
2. Shared component used where one exists (§4)?
3. All states (§6) designed — loading, error + Retry, both empties, saving, disabled with a reason?
4. Copy (§7): verbs, sentence case, no ids, no emoji?
5. Phone width works; targets and contrast meet §8?
6. Anything new that should become a convention → tell the `ui-ux-designer` to add it here.
