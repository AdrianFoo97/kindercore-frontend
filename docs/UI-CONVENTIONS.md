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

## 1. Two audiences, two looks

| | **Admin desktop** | **Staff app (teacher mobile)** |
|---|---|---|
| Where | Navbar areas, Settings, HRMS, Operation, Analysis, Tools | `/teachers/:id/…` (Home, Timetable, Notices, Career, Pay, Rewards…) and any page at phone width |
| Behaviour rules | macOS (pointer, keyboard, ≥ 28 px targets) | iOS (touch, ≥ 44 px targets, bottom sheets) |
| Font | `system-ui, sans-serif` | `"Nunito", "Segoe UI", Roboto, Arial, sans-serif` |
| Accent | indigo `#5a67d8` (soft `#eef2ff`) | violet `#7c3aed` (soft `#f5f3ff`) |
| Body text | 13 px | 15–17 px |
| Page title | 24 px bold (20 px on a phone) | 30 px extra-bold on a phone, 24 px wider |

Pay surfaces may add gold accents — and show **real money only** (no points or scores on salary screens).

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
- Per-feature palettes in code (e.g. the appraisal `runTheme.ts` `ADMIN` / `TEACHER`) must use these values. Don't
  invent a new `const C = {…}` with different shades (known debt: per-file palettes — reuse an existing one).

## 3. Spacing & shape

- Spacing steps only: **2 · 4 · 8 · 12 · 16 · 24 · 32 · 48**. Tight within a group (4–8), generous between groups (24–32).
- Phone side gutters **16 px** (`.m-pad`); admin pages `24px 32px 48px`, content max-width ~900 px (Settings pages get
  their spacing and 1040 px column from `SettingsLayout` / `.settings-frame` — never set your own).
- Radius: controls 8 px · cards 12 px (staff app 16 px) · pills 999 px.
- **Hairlines over boxes**; shadows only on things that float (menus, sheets, the "+" button, tooltips).
- **No hover lift** — no `translateY`, no growing shadow. Hover = tint / background / border.
- Numbers that line up use `font-variant-numeric: tabular-nums`.

## 4. Use the shared component — don't rebuild it

| Need | Use | Notes |
|---|---|---|
| Confirm a hard-to-undo action | `ConfirmDialog` | Verb button ("Withdraw"), exactly "Cancel" — never `window.confirm()`. `message` may hold a field (a reason): `disabled` keeps the button off until it's valid, with the reason under the field; Return in a text box is a new line, never the confirm. **One exception to "Cancel"** — when the action itself is a cancel, the dismiss button would sit beside its twin: cancelling a school event reads "Keep event" / **"Cancel event"** (red, `cancelLabel="Keep event"`) |
| Delete something | `DeleteDialog` / `useDeleteDialog()` | Destructive red, not the default. Title `Delete “Name”?` + one line of consequence, button "Delete". Any dependency → the *blocked* state: title `Can’t delete “Name”`, no Delete. Look up dependencies before opening it; the button that opens it reads "Checking…" (disabled) meanwhile, and the pop-up it sits in closes only once the answer is in. A refusal with no list (e.g. the last category) passes `blocked: true` + `blockedHint` — never a made-up "1 category" row. **Blocked because it's on timetables** (`places` + `intro` + `blockedAction`; rows from `pages/planner/plannedWhere.ts` `deletePlaces` / `deleteHint` — BR-PLAN-34; BR-LIST-22/26 reuse it): intro "It’s planned on these timetables:", rows `Published “Term 2”` · `Scheduled “Term 3” · 1 Jan` · `Working copy` · `Draft “Term 2 v2”` with the count right-aligned ("12 times", tabular), in that order, grouped under branch names (headings only when more than one branch; the branch on screen first); the first 5 rows, then "Show all 14". The hint says how to clear them. When one place can be fixed from where you are (the editor's own week), `blockedAction` makes that jump the filled button ("Show in this week") with "Close" beside it; otherwise "Close" alone |
| A small form pop-up | `FormModal` | Desktop: Cancel leading, primary trailing, Return / Escape. Escape closes the innermost thing: an open list inside it (`SearchSelect`, `MultiSearchSelect`, a menu) calls `preventDefault()` on its Escape so only the list closes, never the half-filled form. Phone: bottom sheet. `destructive` = red text far left of the footer (confirm it with `DeleteDialog`, after closing the pop-up); `header` = a picker that *is* the title on desktop, a row under the title bar on a phone — in the Planner always `planner/TitlePicker.tsx` (Details → Classes / Subjects / Teachers / Tasks…): the name hugging its ▾ (the "select that must hug the chosen text" pattern below), never a stretched select with the arrow far right, and no caption above it; while the form has changes it reads as plain text (no ▾, no hover) with "Save or cancel to switch task" (12 px `#64748b`) on the same line after it on desktop — so the header never changes height — and under it on a phone. Edit pop-ups only — a "New …" pop-up has a plain title, no picker; `notice` = what pressing the primary will cause, shown beside it, never a second dialog — built as a quiet line (12 px, `role="status"`; Confirm event, §6): desktop the footer's leading slot (not shown with `destructive`), phone the strip under the header / tabs, which a `problemText` takes while there is one. The amber warning form of §6 (BR-PLAN-36) is *not in the code yet*; `tabs` = a pop-up's panes and `problemText` = why the primary is off, in words — see §5, §6 |
| "Saved" / "Request withdrawn" | `useToast().showToast(…)` | Under 4 words; anything needing action is a banner, not a toast |
| Loading | `LoadingSpinner` | Page / section / `inline` |
| A long list that grows as you scroll | `LoadMoreSentinel` (`components/common/LoadMoreSentinel.tsx`, `onReach`) at the end of the rows — the Notices board, Past notices, the SOP library | Fires 200 px before the end; give it `key={count}` so it fires again if the new rows still don't fill the screen. No "Load more" button, no spinner when the rows are already loaded. Only under the rows — never under an error card |
| An event's date (month over day) | `schoolEvents/EventDateTile.tsx` (`day`, `size` 36 / 44, `tone`) — Home's Coming up (44) and the board / Past notices rows (36) | `upcoming` `#f1f5f9`, month 11 px 800 `#475569`, day 800 `#0f172a` · `today` `#f5f3ff`, both violet · `off` (cancelled) white, `1px #e2e8f0`, `#64748b`, the day struck through · `ended` the same outline, not struck. `aria-hidden` — the row says the date in words |
| One-of-few views of the same list | `SegmentedControl` | Equal width, ≤ 5 on a phone, text only, never actions. Exception (user's choice): the staff Timetable's whose-view (Mine / By class / My team) is a pill dropdown beside the title |
| One choice inside a Planner pop-up ("Any / Only these", "Any number / A set number") | `pages/planner/Segmented.tsx` `Segmented` | Chosen = raised white + bold. Fixed, short sets only. In a label-left row (§5) it hugs its options (`fit`); full width on a phone |
| Several on at once inside a Planner pop-up (days) | `DaysPicker` (same file) | Not a segmented control — toggle pills like the toolbar filters: on = `#eef2ff`, `1px #5a67d8`, text `#4338ca` 600 + a ✓; off = white, `1px #e2e8f0`, `#475569` 500. 32 px, radius 999, 6 apart, natural width on desktop; on a phone one row that never wraps — equal width (`flex: 1; minWidth: 0`), 44 px, `padding: 0 4px`, 4 apart |
| Pick one item from a list the school manages in Settings (task categories, …) | native `<select>` (`selectStyle`); `SearchSelect` past ~15 items | Never segments or chips — the list can grow. An item with a colour shows an 8 px dot inside the field, left of the text (`.frame` + `.in-frame`, below) — the name still says it; an item with an icon and a colour shows its 24 px tile instead (the notice form's Category, `staffNotices/NoticeFormPage.tsx`, with the category's starting values as a 12 px caption under it on a new notice). E.g. the task pop-up's Category (`planner/EditTaskModal.tsx`, from Settings → Task categories, in list order). The way to change the list is a quiet text link after the field ("Manage categories" + `faArrowUpRightFromSquare`, opens in a new tab; the list refetches on return), shown only to people who may open that page — **never an option inside the native select** (arrow keys on a closed select pick it, and leaving the pop-up loses the form) |
| A choice a rule rules out, in a native select (why isn't X here?) | `<optgroup>` per group, built — Settings → Positions "Reports to" (`settings/PositionsPage.tsx` `reportsTo`; reasons from `settings/orgStructure.ts` `blockedChoices`) | Greyed out with the reason, **never just missing**. A whole group ruled out → one `<optgroup disabled label="Academic · not Management">` holding its items (reason after a `·`, 2–3 words, in the label — not on every item). One item ruled out in an open group → a disabled option with the reason in brackets: "Principal (already reports to this line)". Order: the empty choice ("Nobody — top of its line") → the saved value if the rules now refuse it, "(needs changing)" → its own group (a flat list, no labels, when no other group shows) → the other groups, open or ruled out, in their Settings order. A rule that hides a whole kind of choice says so as the **last, disabled option** — "Only the head, Supervisor, reports outside Academic" — no full stop, never a tooltip |
| An item's colour (subject, task category, notice category, teacher, placeholder) | `ItemColorField` (`components/common/ItemColorField.tsx`; `color`, `onChange`, `sharedWith`, `isMobile`) — used by the task and notice category pop-ups; older colour fields adopt it when touched | Set by the system, never a grid or a hex box (`item-colours.md`). 24 px circle (inset `1px rgba(15,23,42,0.08)` ring) · "Change colour" text button (accent, 13 px 600; 44 px on a phone). `onChange` = the caller's next unused colour in its group (`utils/freeColor.ts` `changedColor`). Shared with another item in its group → one quiet line under it, 12 px `#64748b` (`sharedColorText`): "Malay has this colour too." / "A and B have…" / "A, B and 3 more have…" — never a warning, Save stays on |
| Several filters on at once | toggle pills (`FilterPill`) with a ✓ when on | Options that can grow to many → a dropdown / `SearchSelect`, never pills |
| A list page's toolbar controls (year, month, view, a filter that's on / off) | `components/common/FilterPill.tsx` — `PillSelect` (a styled native select, optional icon), `PillToggle` (2–3 views), `PILL_HEIGHT` 36; include `<FilterPillStyles />` once | Operating costs, the Analysis pages, School events. One height, border and radius for every control in a toolbar — never a bare checkbox or native select beside them. Hover = background `#f8fafc` + border `#cbd5e1` only — **no shadow growth** (house rule); focus = border `#5a67d8` + 3 px soft ring |
| Search a list | `SearchBar`; pick from many → `SearchSelect` | |
| Pick several from a list that can grow (staff, branches, departments) | `pages/appraisals/StaffMultiSelect.tsx` | A `SearchSelect` you tick in: ✓ per row, stays open while picking, "Select all shown"; closed it reads "Amelia", "Amelia and James", "Amelia and 4 others" (`pickedLabel`). Now `components/common/MultiSearchSelect.tsx` with an `accent` prop (violet in the staff app) — also the notice form's audience. Placeholder says what to do ("Choose branches") until another filter makes empty mean "any" ("Any branch"). Never chips |
| Who something is for (staff audience) | `pages/staffNotices/AudienceField.tsx` — the notice form and the school-event form | "Who it’s for": Everyone / Some staff `SegmentedControl`, then Branches (only with more than one) and Departments as `MultiSearchSelect`s, then the live count (`faUsers` + "3 staff", dimmed while it recounts). The caller runs the count query. Zero staff: notices red, blocking ("No staff match. Choose another branch or department."); `emptyAllowed` (events, BR-EV-8) grey `faCircleInfo`, not blocking ("No staff match yet, so nobody would be told. You can still save."). On a pop-up tab already named "Who it’s for" (the event pop-ups) the visible heading is left out — the segmented control keeps it as its `ariaLabel` (`heading={false}`) |
| Who a staff member reports to | `pages/settings/ReportsToField.tsx` (*agreed 2026-12-04, not built yet* — lifted from `EditTeacherPage`'s Reporting card) — the staff record, `/teachers/new`, `candidates/HireDetailsModal` (Confirm & hire, Approve & add to staff); rules in `orgStructure.ts` (`personReportsToProblem`, `suggestedManagers`; `staff-records.md` BR-STAFF-4..17) | Three values: **unanswered** (`''`), a person, **`NOBODY`** — never the empty option standing for Nobody. Label "Reports to" ("Reports to *" in the hire pop-up). Select (`SearchSelect` past ~15): a disabled placeholder **"Choose who they report to"** it starts on (never pre-filled) · "Nobody — top of the organisation" (only for a Management position) · the allowed current staff A–Z · a last disabled option naming the rule ("Only people above Junior EI in its line: Supervisor, Principal"; no position: "Only Management staff, until a position is chosen"). Under it the **suggestions**: "Their position reports to Supervisor: [Use Aisyah] [Use Siti]" (`#eef2ff`, `1px #c7d2fe`, `#5a67d8` 13 px 600, 32 px / 44 phone; one click, never applied by themselves; hidden once one is chosen). A choice the rules no longer allow stays chosen — "Aisyah (needs changing)" — with the reason in red 13 px under it; a manager who has left reads "Siti (has left)" + "**Needs changing — Siti has left.** Choose a current manager." No department marked Management and nobody to choose → the amber note "No department is marked Management, so nobody can be at the top." + "Mark one in Departments" (`faArrowUpRightFromSquare`, new tab, refetch on return, only for people who may open it). The form's add / save button stays off until it's answered and allowed, the reason as its tooltip **and** in words |
| An on / off setting in a form | `FormSwitch` (`components/common/FormRow.tsx`) | Title + one-line hint; `trailing` on a phone (switch at the right); `accent` = the surface's accent (violet in the staff app, indigo default) |
| A staff-app spoke's secondary actions (edit, pin, delete…) | a ⋯ portaled into `TeacherTopBar`'s `#teacher-topbar-right-slot` | As on a guide (`operations/SopTemplateStepsPage.tsx`) and a notice (`staffNotices/NoticeDetailPage.tsx` `NoticeMenu`): the glass circle beside the back chevron; items icon + verb, separators, the destructive one last in red, "…" on items that open a dialog. The menu closes on an outside tap and on Escape. At desktop width (no top bar) the same ⋯ sits at the right of the page's title row, never on a row of its own |
| Which branch you're looking at | `pages/branches/BranchPicker` + `useBranch()` | Pin · name · chevron; hidden with one branch. Default: a 36 px bordered pill in a filter row (Planner home, Settings → Timetable). `quiet`: 30 px, no border until a hover tint — in a title row (Planner editor) |
| Photos on a form / record | `AttachmentPicker` / `PrivateAttachments` | Private files fetched with the login |
| Staff-app page chrome | `TeacherTopBar` (title + back), `TeacherMobileNav` (tabs), `TeacherFab` (main "+") | New staff page → add to `TEACHER_SURFACE` (App.tsx), `TEACHER_PATH` (TeacherMobileNav) and a title in `teacherTopBar()` |
| A note before acting (Settings) | `SettingsNote` | Only caveats — never a "what this page is" subtitle |
| Route guards | `RequireModule` / `RequireView` | Mirror the backend's rule |

A new shared component goes in `components/common/` only after 2–3 real uses with the same shape (see CLAUDE.md
"Component sharing"). Until then it lives next to its page.

**Field borders** (`main.tsx`): every `input` / `select` / `textarea` gets the app-wide box — `1px #e2e8f0`, `#cbd5e1` on
hover, `#93c5fd` + a 3 px soft-blue ring on focus — with `!important`, so an inline `border: 'none'` does nothing. Opt out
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

## 5. Page patterns

- **Admin list page:** title (top-left) → primary action top-right (≤ 3 header actions, the rest in a ⋯ menu) →
  filters in one row → the list / table (rows tint on hover; drill-in shows a chevron or a link).
  Full-page data on desktop = a real table; on a phone the same data becomes a card list.
  Views of the list by state (e.g. HRMS → Staff notices: Current · Drafts · Past · Withdrawn): a `SegmentedControl` on
  desktop, counts only when above 0; on a phone, where the labels would be cut off, a native select pill ("Current (3) ▾").
  A rarely opened audit view (Deleted notices) is not a segment — a quiet row after the list ("Deleted notices 2 ›"), with
  "← All notices" to come back.
  **Records that need fixing** (the staff list, HRMS → Staff `/teachers` — *agreed 2026-12-04, not built yet*;
  `staff-records.md` BR-STAFF-15, 16): an amber **banner** above the list in the shape of the "2 new staff waiting for
  approval" one (`#fffbeb`, `1px #fde68a`): `faUserTie`, "**4 staff** need a manager", "Show them →" at the right — only
  above 0 (current staff outside Management with no manager, or whose manager has left). "Show them" filters
  (`?needs=manager`, in the address); the banner then reads "Showing the 4 staff who need a manager" + "Show all"; filtered
  to nothing "Everyone has a manager." + "Show all". Never a status-select option (that's employment status). Each such row
  gets a **badge** after the name in the shape of "STARTS · DEC 4", amber (`#fffbeb` / `#b45309`, `faCircleExclamation`):
  "NEEDS A MANAGER" / "MANAGER HAS LEFT"; the row opens the record on its Operations tab (`?tab=operations`). Phone: the
  banner full width, the badge under the name.
- **Choosing who a new staff member reports to** (*agreed 2026-12-04, not built yet*; BR-STAFF-4..17) — `ReportsToField`
  (§4) on every way of adding staff:
  - *`/teachers/new`*: the Reporting card shows for new staff too, **on the Operations tab** (where it is on every record;
    user's choice). The add button — renamed **"Add staff member"** (user's choice) — stays off with the reason as its
    tooltip, and beside it the amber pointer "Choose who they report to" (`goToReportsTo`) jumps to the field, from every
    tab with the footer.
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
- **Settings page:** inside `SettingsLayout`, listed in `settingsNav.ts`; title only (24 px, no breadcrumb, no subtitle).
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
- **A settings pop-up made of one-control rows** (the Planner's task pop-up; the Details pop-ups adopt it when next touched):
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
  Home order is the user's: Next up (`teacherHome/NextUpCard.tsx`) sits just above Current Focus, after the news cards
  (School news, then Coming up).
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
- **A staff-app reading list in groups** (the Notices board — built: `staffNotices/NoticeParts.tsx` `NoticeGroups`): groups in a fixed order, each
  under the Home eyebrow (11 px 800 uppercase `#64748b`) and in **one card with hairline rows** — never a card per item; a
  group with nothing is left out, and the last group's heading ("Latest") shows only when another group is above it. A row
  (≥ 56 px, whole row one link, `faChevronRight` 13 px `#94a3b8`): an 8 px accent **unread dot** in a 16 px left gutter *and*
  a heavier title (800 `#0f172a` unread, 600 `#334155` read) — never the dot alone; screen-reader text "Unread". Under the
  title one line of the text (13 px `#64748b`, ellipsis), then the meta line (12 px `#64748b`: category · when — staff never
  see who posted, user 2026-12-01: "no need to show who publish"; HRMS still does). A row with nothing
  more to open (school news) shows its whole text, no chevron.
  **Length (built — `staff-noticeboard.md` §15; `useShownRows.ts`, `noticeDisplay.ts` `visibleBoard`):** the groups that ask
  something of the person (To confirm, Pinned) always show in full; the last group (Latest) shows **15 rows**, and 15 more as
  its end comes near (`LoadMoreSentinel`, §4) — no button, no spinner, no "end of list" card. A filter or a fresh entry (the
  tab, Home, a bell) starts again at 15, at the top; the count rides in the address (`?shown=`, replace) and the scroll
  position in the history entry, so Back from a row returns to the same rows and place. A refresh never pulls a drawn row
  off the screen. Only rows drawn count as seen (school news). Past notices: the same, 15 at a time.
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
  so Back from a notice keeps it and entering the tab (bare address) resets it. Hidden while the board is empty. Opened with
  `?category=`, the board shows its skeleton until the category list is in — never a flash of the unfiltered board; if the
  list can't load, the filter is dropped and the whole board shows (never a skeleton that doesn't end).
  **A filter never hides a confirmation silently:** notices waiting for this person in other categories → an amber banner under
  the title (`#fffbeb`, `1px #fcd34d`, `faCircleExclamation` `#b45309`, radius 12): "2 notices are waiting for your
  confirmation in other categories." + "Show all". Filtered to nothing → "No notices in Events." (New students: "No new
  students in the last 14 days.") + "Show all categories" — one way back on screen, not two (with the banner showing, the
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
  icon `color-mix(in srgb, C 70%, #0f172a)` (≥ 3:1 on the tile for every palette hue — the raw 500-shade isn't). Sizes: 36 px /
  icon 15 in a board row, 28 / 13 on a reading card, 24 / 12 in a settings row, table, form field or menu, 20 / 11 in a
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
- **Staff tab bar** (`TeacherMobileNav` `TABS`; built 2026-12-01): **Home · Timetable · Notices · Guides**
  (`kindercore-backend/docs/requirements/staff-noticeboard.md` BR-NB-25: Notices took Career's place, for every staff member).
  The daily things, in order of use; Guides only with the Operation module. A tab page has no back chevron (`MAIN_PAGES` in
  `TeacherTopBar.tsx`, plus Home, Timetable and Notices there), only the bell and ⋮; a spoke has only the back chevron. Tapping
  a tab opens its root (Timetable: Mine, today). Labels are one word matching the page title. Nothing is both a tab and a Home
  tile. The desktop Navbar's staff links mirror the tabs (`Navbar.tsx` `STAFF_LINKS`: Home · Timetable · Notices · Guides).
  Pay is a Home tile ("My pay"), not a tab: it's looked at monthly, not daily; the Pay hub and its pages are spokes that
  highlight Home. One way in per place: My appraisal is a Home tile, so the Pay hub has no "My Appraisal" row (user,
  2026-12-01). **Career opens from Home's identity card** (`teacherHome/IdentityHero.tsx`, `to` prop): the whole card is one
  link (user, 2026-12-01) with a chevron, like the other Home cards; Career and its pages are spokes (back chevron, Home
  highlighted).
  *Notices tab:* seg `notices`, label "Notices", icon `faThumbtack` (not `faBullhorn` — that's Marketing's, right beside it in
  the desktop Navbar); every `/teachers/:id/notices/…` page highlights it. Its **unread badge** (unread notices + unread school
  news, BR-NB-12/39; `fetchUnread`, polled every 60 s) is the bell's badge (red `#dc2626`, `badgeText` → "9+"), on the icon's
  top-right with a 2 px white ring; hidden at 0; the tab's `aria-label` carries it ("Notices, 3 unread"). The desktop staff
  link reads "Notices" with the same count as a pill after the label.
- **A Home card that opens a page** (Next up, the identity card, Appraisals): the whole card is one `Link`, with an
  `faChevronRight` (13 px, `#94a3b8`, `aria-hidden`) centred at the right; nothing tappable inside it. Pressed:
  `filter: brightness(0.97)` (no lift, no scale); keyboard focus: `2px solid #7c3aed`, offset 2. Its `aria-label` names the
  destination first ("My career: Leonie, Supervisor, 0% to Shadow Principal").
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
    A chip click goes to the next one (by day, then time): selects it, scrolls it to the centre, opens its hover card at once
    with "2 of 4", and clears only the filter that hid it. Tooltips and hover cards use FA icons — never "⚠" characters.
  - *A setup flag* (something that can't be planned yet: a teacher with no working hours, a class with no hours or lessons):
    an amber `faCircleExclamation` after the name — on the resource chip and the lane name — with the reason as its tooltip;
    clicking it opens where it's fixed — the Details pop-up for a class's hours or lessons; the teacher's staff record
    (Edit teacher) for working days and hours, which the Planner never edits (user's choice). It never stops other planning.
  - *A refused main action* (Publish while blocks break a rule): `aria-disabled`, muted, `cursor: default`, the reason as the
    tooltip ("4 blocks break a rule — fix them to publish"); the count chip beside the title is the way to fix it. If the
    server refuses anyway: a `ConfirmDialog` "Can’t publish “Term 2” yet" · "Cancel" / "Go to the first".
- **Charts:** follow the `dataviz` skill — one colour per series, legend for ≥ 2 series, a table view, hover tooltip.

## 6. States — design all of them

Order: **loading → error → empty → content.**
- Loading: spinner in the area that's loading (never replace tabs / filters); delay ~200–300 ms for fast fetches.
  A staff list opened every day (the Notices board and Past notices — built: `NoticeSkeleton` + `hooks/useDelayedFlag.ts`,
  250 ms) may show a **skeleton** instead, after the same delay: 3 rows of its real height in its real card, grey bars
  `#eef0f4` (title 60 %, meta 35 %), no shimmer.
- Error: plain words + **Retry** ("Couldn't load the timetable. Retry").
- Empty, nothing yet: short title ending in a period + the create action ("No requests yet." + "Request an item").
- Empty, filtered to nothing: "No reports match these filters." + "Clear filters".
- An empty state shows **once per view**, in place of the content — never repeated per row, day or group. Its action is
  right there (a link / button that does it) — never "use the + button" pointing somewhere else.
- Saving: progress in the button ("Saving…"), button disabled.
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
- **Disabled controls:** `cursor: default` (never `not-allowed`), opacity ~0.35–0.5, with a tooltip saying why.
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
  points, rewards → Compensation & Benefits; **staff notices → Employee Relations** (built: HRMS menu item "Staff
  Notices" at `/hr/staff-notices`, shown with `HR_NOTICES_POST`; Settings group "Employee Relations" → "Staff notices" at
  `/settings/staff-notices`; "Notice categories" at `/settings/notice-categories` (built), its own page — the ordered
  list pattern of Task categories, so the page keeps one filled button).
- **Operation** (`/operations/*`, Navbar "Operation" menu) — running the school day to day, grouped Guides · Incidents ·
  Facilities · **Planning**. Planning holds **Planner** (Tools module), **Event Planning** (`/operations/school-events/planning`,
  `faCalendarDays`, `OPERATION_EVENTS_MANAGE`) and **Upcoming Events** (`/operations/school-events`, `faCalendarCheck`,
  `OPERATION_EVENTS_TRACK` or the planners' view); its heading shows when any item does.
- **Settings** (`/settings/*`) — config set once, rarely changed (thresholds, templates, catalogs, year rollover). Add the page
  to `pages/settings/settingsNav.ts` (group, description, keywords, `alsoAt`) and route it inside the `SettingsLayout` block in
  `App.tsx`. Earning rules and the reward catalog are templates → Settings; *granting* and *fulfilling* → HRMS.
  The Operations group ends with **Event stages** (`/settings/event-stages`, `faBarsProgress`, after How-to guides;
  `SETTINGS_ACCESS['event-stages'] = only('OPERATION', 'OPERATION_EVENTS_MANAGE')` — planners and Admins; trackers don't see
  it).
  Team & access (users, roles, access log, year rollover) is a Settings group. A settings page embedded as a tab (e.g. under
  Payroll) drops its own inner max-width box when `embedded`.
- **Staff app** pages live under `/teachers/:id/…` (bottom-nav tabs: `home`, `timetable`, `notices` and the Guides library;
  `my-career` opens from Home; `rewards` and `leaderboard` are built but not tabs); anything else opens from Home (quick
  actions) or from its tab with a back chevron. A tab's spokes stay under its path (e.g. `/teachers/:id/notices/past`,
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
