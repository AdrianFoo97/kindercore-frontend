# Threat model: KinderCore frontend
<!-- threat-model-format: 1 -->
<!-- DRAFT by the architect agent, 2026-12-30: not yet read by an owner. Entries marked (assumed) need the owner's check. -->

## System
One React 18 + Vite + TypeScript single-page app for a Malaysian kindergarten: the admin desktop UI, the staff mobile app
(`/teachers/:id/…`), and public pages (website home, enquiry, job application, new staff join, privacy, terms). Built
to static files and served by Hostinger's web hosting behind its CDN (`public/.htaccess`: every unknown path falls back
to `index.html`) (assumed for production; `build:test` shows the test site). It calls the API in `kindercore-backend`
at `VITE_API_BASE_URL`, a different origin on the same site (assumed), with an httpOnly session cookie. Does not ship:
`src/tests/**`, `.github/**`, `docs/**`; the developer pages (Test Catalog, Database Design, Backend Architecture) ship
but are admin-only and fed by admin or test-only API routes.

## Principals
- P1 Anyone on the internet: opens the public pages or a link someone shares (the enquiry link, a guide link, a
  `/login?next=` link). Controls: the URL (path, query, hash), the window name of a window they open, what they type
  into public forms. Trusted for: nothing.
- P2 Another person whose stored input this browser draws: staff (notices, guides, links, request notes, file names,
  display names, bug reports), applicants and parents through the public forms (names, phone numbers, resume links).
  Controls: text, links and files saved through the API. Trusted for: nothing; their content is data, never markup.
- P3 The signed-in user in their own browser, possibly on a shared school computer. Controls: everything in their
  browser, including `localStorage`. Trusted for: what the server lets them do; nothing the browser decides.
- P4 An admin using View Staff App (a second window named `kc-staff-app-<teacherId>`). Trusted for: reading as the
  person, never writing (ADR 0067).
- P5 The backend API. Trusted for: who the user is, what they may see and do, and every money and points figure.
- P6 Sites the app links out to (WhatsApp, Google Maps, video sites, a shop link). Trusted for: nothing.

## Assets
- A1 The signed-in person's session: the cookie itself is unreadable to scripts, but any script running in the page can
  act as that person (an admin's session reaches every record).
- A2 Personal data on screen and in memory: children's and parents' details, staff records, pay, medical claims,
  appraisals, applicants, points and rewards (PDPA 2010 personal data).
- A3 Private files shown in the page (receipts, claim files, notice files, request photos and videos).
- A4 What stays on a shared computer after sign-out: `localStorage`, `sessionStorage`, the HTTP cache.

## Wanted
In this order of concern (assumed: the owners haven't ranked them):
- W1 Script injection: another person's stored text, link or file name (P2), or a crafted URL (P1), runs script in a
  signed-in user's page, above all an admin's. Where: S2, S3.
- W2 A link drawn from stored data opens `javascript:`, `data:` or a non-https target, or a `?next=` / redirect sends the
  user to another site. Where: S1, S3.
- W3 Personal data left behind for the next person on a shared computer: written to `localStorage` / `sessionStorage`
  beyond the display hint, or still in memory after sign-out. Where: S1.
- W4 A View Staff App window writes anything, writes the admin's stored sign-in, or a page outside the window sends
  `X-View-As`. Where: S4.
- W5 A request to the API without the session helpers (`apiFetch`, `withSession`), so it lacks the app header or
  credentials, or a private file loaded by a bare URL instead of `fetchPrivateFile`. Where: S1, S3.
- W6 A secret or personal data shipped in the built files (`.env.production`, `public/`, the bundle). Where: S5.

## Not wanted
- N1 Hiding or showing a page, menu or button in the browser (`RequireModule`, `RequireView`, `usePermissions`, the
  `localStorage` user) being bypassed by P3. Reason: a display hint only; the server decides every read and write.
  Source: `src/api/client.ts` (`isSignedIn`), backend `docs/ARCHITECTURE.md` "Central access only". Report the server
  route that answers instead, against the backend's threat model.
- N2 Sums and checks the browser repeats from the server (limits, refusals, money words), being wrong or skipped. Reason:
  the server's copy is the rule. Source: backend `docs/ARCHITECTURE.md` §4 ("browser mirror").

## Validation
- V1 A finding names the input (stored field and the screen that draws it, or the URL), the principal who controls it,
  the component that draws it, and what runs or opens.
- V2 Check with the unit tests: `npm run test:unit` (`src/tests/unit/externalLink.test.ts`, `loginReturn.test.ts`,
  `signOut.test.ts`, `idleTimeout.test.ts`, `staffAppWindow.test.ts`, `staffAppViewOnly.test.tsx`, `viewStaffApp.test.tsx`).

## Surfaces
### S1 Sign-in, session and sign-out in the browser
- paths: `src/api/client.ts`, `src/main.tsx`, `src/utils/loginReturn.ts`, `src/utils/signOut.ts`, `src/utils/signedInUser.ts`, `src/utils/idleTimeout.ts`, `src/components/common/IdleSignOut.tsx`, `src/pages/LoginPage.tsx`, `src/pages/SetupAccountPage.tsx`, `src/api/auth.ts`
- reached by: P1, P3, P5
- input: `?next=`, the invite token in the URL, the server's replies.
- invariants:
  - I1 The session is never kept in script-readable storage; an old `token` key is removed at start. Enforced: `src/main.tsx`, `src/api/client.ts` (`withSession`, `credentials: 'include'`).
  - I2 Every API call sends credentials and `X-Requested-With: KinderCore`. Enforced: `src/api/client.ts` `apiFetch`, `withSession`.
  - I3 After sign-in the app goes only to an in-app path: one leading `/`, no `//`, no `\`, no control characters. Enforced: `src/utils/loginReturn.ts` `safeNextPath`.
  - I4 Signing out clears the cookie and fully reloads, so nothing loaded stays in memory. Enforced: `src/utils/signOut.ts` `signOut`.
  - I5 Admin screens sign out after 15 minutes idle. Enforced: `src/components/common/IdleSignOut.tsx`, `src/utils/idleTimeout.ts`.
- sinks: `window.location`, `localStorage` / `sessionStorage`.

### S2 Public pages
- paths: `src/pages/HomePage.tsx`, `src/pages/LandingPage.tsx`, `src/pages/EnquiryFormPage.tsx`, `src/pages/ApplyPage.tsx`, `src/pages/StaffJoinPage.tsx`, `src/pages/PrivacyPolicyPage.tsx`, `src/pages/TermsOfServicePage.tsx`, `src/utils/linkPreview.ts`, `index.html`
- reached by: P1
- input: URL query (promo code, campaign), form fields, the API's form options.
- invariants:
  - I6 Nothing is drawn as raw HTML: the app has no `dangerouslySetInnerHTML` or `innerHTML`; text goes through React's escaping. Enforced: React JSX (no exception in `src`).
- sinks: the page DOM, `POST` to the public API endpoints.

### S3 Drawing other people's content: links, text and files
- paths: `src/utils/externalLink.ts`, `src/utils/mapsLink.ts`, `src/utils/whatsapp.ts`, `src/utils/shareLink.ts`, `src/components/common/PrivateFileViewer.tsx`, `src/components/**`, `src/pages/**`
- reached by: P2, P5
- input: stored text, links and file names from the API; private file blobs.
- invariants:
  - I7 A stored link is drawn or opened only after `isSafeExternalUrl` (https only); a typed one is saved only as a whole
    https link. Enforced: `src/utils/externalLink.ts` (`isSafeExternalUrl`, `openExternalUrl`, `linkProblem`).
  - I8 A private file is fetched with the session as a blob, never put in an `<img>` / `<a>` as a bare API URL. Enforced: `src/api/client.ts` `fetchPrivateFile`.
  - I9 A link that leaves the app opens in a new tab with `rel="noopener noreferrer"` (or `noreferrer`). Enforced: each `<a target="_blank">`; review.
- sinks: `href`, `window.open`, object URLs from blobs, the DOM.

### S4 View Staff App window
- paths: `src/utils/staffAppWindow.ts`, `src/api/client.ts`, `src/pages/teacher*/**`, `src/pages/**/Teacher*.tsx`
- reached by: P1 (the window name), P4, P5
- input: `window.name`, the server's `VIEW_AS_READ_ONLY` and 401 answers.
- invariants:
  - I10 `X-View-As` is sent only from a window whose name starts `kc-staff-app-`. Enforced: `src/utils/staffAppWindow.ts` `viewedStaffId`, `viewAsHeaders`.
  - I11 A 401 in that window never opens the login page (signing in there would replace the admin's sign-in). Enforced: `src/api/client.ts` `apiFetch` (`STAFF_APP_SIGNED_OUT_EVENT`).
  - I12 The server's read-only refusal is shown as "View only". Enforced: `src/api/client.ts` (`VIEW_ONLY_REFUSED_EVENT`), `src/utils/staffAppWindow.ts`.
- sinks: request headers, `localStorage.user`.

### S5 Build, dependencies and what ships
- paths: `package.json`, `package-lock.json`, `vite.config.ts`, `public/**`, `.env.production`, `.env.test`, `Dockerfile`, `.github/workflows/**`
- reached by: P1 (downloads every built and public file), P3
- input: npm packages, env files, static media.
- invariants:
  - I13 Only `VITE_*` variables reach the bundle, and the tracked env files hold only the API's base URL. Enforced: Vite (`import.meta.env`), `.env.production`.
  - I14 `index.html` and `enquiry.html` are always re-checked after a deploy. Enforced: `public/.htaccess`.
- sinks: the public web root.

## Global invariants
- G1 The browser decides nothing about access, money or points; it shows what the server sends. Enforced: `src/hooks/usePermissions.ts` (`fetchMyPermissions`, `GET /api/me/permissions`), backend gates.
- G2 `localStorage` holds only the signed-in person's own account summary from the login reply (a display hint) and
  screen preferences, never anyone else's records. Enforced: `src/api/client.ts` `rememberUser`, `src/utils/signedInUser.ts`; review.
