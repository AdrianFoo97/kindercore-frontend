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
| Where | Navbar areas, Settings, HRMS, Operation, Analysis, Tools | `/teachers/:id/…` (Home, Career, Pay, Rewards, Timetable…) and any page at phone width |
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
  "Now" (a calendar's now-line, a "Now" label) uses the accent, not red. Red means a problem.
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
| Confirm a hard-to-undo action | `ConfirmDialog` | Verb button ("Withdraw"), exactly "Cancel" — never `window.confirm()` |
| Delete something | `DeleteDialog` / `useDeleteDialog()` | Shows dependencies; destructive red, not the default. Any dependency → the *blocked* state (no Delete, only Close). Dependencies that are *places* (e.g. "Setia Alam · Term 1 · Published — 3 times") use `place` *(new, BR-PLAN-34 build)*. Look up dependencies before opening it; the button that opens it says "Checking…" meanwhile |
| A small form pop-up | `FormModal` | Desktop: Cancel leading, primary trailing, Return / Escape. Phone: bottom sheet. `destructive` = red text far left of the footer (confirm it with `DeleteDialog`, after closing the pop-up); `header` = a picker that *is* the title (e.g. Planner → Details); `notice` = what pressing the primary will cause, shown beside it, never a second dialog *(new, BR-PLAN-36 build)* |
| "Saved" / "Request withdrawn" | `useToast().showToast(…)` | Under 4 words; anything needing action is a banner, not a toast |
| Loading | `LoadingSpinner` | Page / section / `inline` |
| One-of-few views of the same list | `SegmentedControl` | Equal width, ≤ 5 on a phone, text only, never actions. Exception (user's choice): the staff Timetable's whose-view (Mine / By class / My team) is a pill dropdown beside the title |
| Choices inside a Planner pop-up (category, days, "Any / Only these") | `pages/planner/Segmented.tsx` (`Segmented`, `DaysPicker`) | Chosen = raised white + bold; a ✓ when several can be on |
| Several filters on at once | toggle pills (`FilterPill`) with a ✓ when on | Options that can grow to many → a dropdown / `SearchSelect`, never pills |
| Search a list | `SearchBar`; pick from many → `SearchSelect` | |
| Photos on a form / record | `AttachmentPicker` / `PrivateAttachments` | Private files fetched with the login |
| Staff-app page chrome | `TeacherTopBar` (title + back), `TeacherMobileNav` (tabs), `TeacherFab` (main "+") | New staff page → add to `TEACHER_SURFACE` (App.tsx), `TEACHER_PATH` (TeacherMobileNav) and a title in `teacherTopBar()` |
| A note before acting (Settings) | `SettingsNote` | Only caveats — never a "what this page is" subtitle |
| Route guards | `RequireModule` / `RequireView` | Mirror the backend's rule |

A new shared component goes in `components/common/` only after 2–3 real uses with the same shape (see CLAUDE.md
"Component sharing"). Until then it lives next to its page.

## 5. Page patterns

- **Admin list page:** title (top-left) → primary action top-right (≤ 3 header actions, the rest in a ⋯ menu) →
  filters in one row → the list / table (rows tint on hover; drill-in shows a chevron or a link).
  Full-page data on desktop = a real table; on a phone the same data becomes a card list.
- **Settings page:** inside `SettingsLayout`, listed in `settingsNav.ts`; title only (24 px, no breadcrumb, no subtitle).
- **A settings list whose items have more than a name** (e.g. Company → Branches: name, address, opening hours) *(new, BR-BRANCH build)*:
  rows are read-only summaries with a pencil; "Add branch" (card header) and the pencil open a `FormModal` ("New branch" ·
  "Add" / "Edit branch" · "Done"). The pop-up only changes the list on screen; the list still saves as one with the card's
  Cancel / Save. No inline multi-field row edits (they can't hold days and times, and leave a half edit open when Save is pressed).
- **Staff-app page:** `TEACHER_CONTENT_TOP` padding under the top bar, 16 px gutters, cards stacked in one column,
  the main "add" is the floating `TeacherFab`; content clears the bottom nav.
  Home order is the user's: Next up (`teacherHome/NextUpCard.tsx`) sits just above Current Focus, after the news cards.
- **Back goes where the person came from** (phone): real history via `useGoBack(fallback)` (`src/hooks/useGoBack.ts`) or
  `GO_BACK` in `teacherTopBar()` — a fixed fallback only when the page was opened directly. Never `navigate('/fixed/path')` for
  Back / Cancel. Exception: in a multi-step form, Back on step 2 goes to step 1.
- **The bottom-tab highlight follows where a screen is opened from** (e.g. a page opened from Home highlights Home) — set it in
  `TeacherMobileNav` (`activeSeg`) for every new staff-app route.
- **Editor-style tool (e.g. Operations Planner):** the thing's name as the title (rename in place), save status beside
  it, a text menu bar (File · Edit · Details) for rare / destructive actions, only the 1–2 main actions as buttons top-right,
  one tinted toolbar for what's on screen.
  - *Rename in place* (`planner/TimetableTitle.tsx`): 18 px bold plain text — no box at rest or on hover (user's choice);
    a field with the accent border only on focus; Return or clicking away saves, Escape puts the old name back, a blank name is never saved.
  - *Menu bar* (`planner/HeaderMenu.tsx` `HeaderMenu` / `MenuItem` / `MenuDivider` / `MenuHeading`): sentence case like the
    rest of the page (Title Case is for the Navbar only); "…" on an item that opens a dialog; commands carry an icon (a ✓ takes
    the same slot in a pick-list such as File → Open); items that don't apply now stay visible, disabled, with the reason as the tooltip; separators group
    them; a destructive item goes last, in red, ending in "…".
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
- **Disabled controls:** `cursor: default` (never `not-allowed`), opacity ~0.35–0.5, with a tooltip saying why.
- **Forms:** a visible label per field; Save / Add / Next stay disabled until the form is valid; never silently change
  what the user typed — keep it, flag it, block saving with the reason.

## 7. Copy

- Sentence case everywhere in content and buttons (desktop Navbar menu items: Title Case).
- Buttons are verbs ("Publish", "Mark as bought") — not "OK" / "Submit".
- The user's words: names, classes, months — never ids, enum values or "record".
- Errors say what happened and what to do ("That photo is over 10 MB.").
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
  recruitment, appraisals, the redemptions workbench, approval queues). Grouped by the classic HR modules, in order:
  HR Planning → Recruitment & Hiring → Training & Development → Performance Management → Compensation & Benefits →
  Employee Relations — in the HRMS menu and as Settings groups (only modules with something show). E.g. appraisals /
  schedule / observations → Performance Management; career missions → Training & Development; payroll, points, rewards →
  Compensation & Benefits.
- **Settings** (`/settings/*`) — config set once, rarely changed (thresholds, templates, catalogs, year rollover). Add the page
  to `pages/settings/settingsNav.ts` (group, description, keywords, `alsoAt`) and route it inside the `SettingsLayout` block in
  `App.tsx`. Earning rules and the reward catalog are templates → Settings; *granting* and *fulfilling* → HRMS.
  Team & access (users, roles, access log, year rollover) is a Settings group. A settings page embedded as a tab (e.g. under
  Payroll) drops its own inner max-width box when `embedded`.
- **Staff app** pages live under `/teachers/:id/…` (bottom-nav tabs: `home`, `my-career`, `my-compensation`, `rewards`,
  `leaderboard`); anything else opens from Home (quick actions) with a back chevron.
- **Naming of paired pages:** `TeacherXyzPage` = the admin / legacy view (`/teachers/:id/career`); `TeacherMyXyzPage` /
  `TeacherPayPage` = the staff-app view (`/teachers/:id/my-career`, `/my-compensation`).

## 10. Checklist before a UI change is done

1. Right audience look (font, accent, sizes)? Only palette values from §2, spacing from §3?
2. Shared component used where one exists (§4)?
3. All states (§6) designed — loading, error + Retry, both empties, saving, disabled with a reason?
4. Copy (§7): verbs, sentence case, no ids, no emoji?
5. Phone width works; targets and contrast meet §8?
6. Anything new that should become a convention → tell the `ui-ux-designer` to add it here.
