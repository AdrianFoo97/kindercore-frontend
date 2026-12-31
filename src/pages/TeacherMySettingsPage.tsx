import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { signOut } from '../utils/signOut.js';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import {
  faEnvelope, faBriefcase, faCakeCandles, faIdCard, faPhone, faRightFromBracket, faMobileScreenButton, faBell, faChevronRight,
} from '@fortawesome/free-solid-svg-icons';
import { useIsMobile } from '../hooks/useIsMobile.js';
import { fetchTeacherCareer } from '../api/career-missions.js';
import { fetchTeachers } from '../api/planner.js';
import { fetchStandings } from '../api/points.js';
import { TEACHER_CONTENT_TOP } from '../components/common/TeacherTopBar.js';
import { User } from '../types/index.js';
import { useInstallApp } from '../hooks/useInstallApp.js';
import ProfilePhotoButton from './profile/ProfilePhotoButton.js';
import { STAFF, STAFF_CARD, STAFF_H1 } from '../components/common/staffTheme.js';

import DisplayNameEditor, { DISPLAY_NAME_CHANGED } from './profile/DisplayNameEditor.js';
import StaffNoteBand from '../components/common/StaffNoteBand.js';
import { shownName, useSignedInUser } from '../utils/signedInUser.js';
import { useOthersStaffApp } from '../hooks/useOthersStaffApp.js';
import StaffAvatar from '../components/common/StaffAvatar.js';
import { ViewOnlyBand } from './rewards/rewardsUi.js';
function fmtBirthday(iso: string) {
  return new Date(iso).toLocaleDateString('en-MY', { day: '2-digit', month: 'short', year: 'numeric' });
}

// ─────────────────────────────────────────────────────────────────────────────
// Teacher My Profile — reached from the "⋯" on every main tab. Just the
// account basics (who you're signed in as) plus the one action that
// actually belongs here: Logout. This floating chrome otherwise had no
// account surface at all; this page (not the "⋯" menu itself) is where
// it lives now.
// ─────────────────────────────────────────────────────────────────────────────

const FONT =
  'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** A row in a staff card: an 18 glyph in a 24 slot, then the words; 52 high, 16 in. */
const ROW: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 12, minHeight: 52, padding: '12px 16px', boxSizing: 'border-box' };
/** A tappable row: the whole card width, no box of its own (the card is the box). */
const ROW_BUTTON: React.CSSProperties = {
  ...ROW, width: '100%', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit',
};
const ROW_ICON: React.CSSProperties = { width: 18, fontSize: 16, flexShrink: 0 };
/** The name when it isn't editable here (someone else's profile). */
const NAME: React.CSSProperties = { fontSize: 22, fontWeight: 800, color: STAFF.plum, letterSpacing: '-0.02em' };
const ROW_TITLE: React.CSSProperties = { flex: 1, minWidth: 0, fontSize: 15, fontWeight: 700, color: STAFF.plum };

export default function TeacherMySettingsPage() {
  const installApp = useInstallApp();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { isMobile } = useIsMobile();

  // Kept up to date — a new display name shows straight away.
  const currentUser = useSignedInUser();
  // Someone else's app (View Staff App): their profile from their staff record, read-only — never the viewer's own
  // name, email, photo or settings (user, 2026-12-28).
  const others = useOthersStaffApp(id);
  const [nameChanged, setNameChanged] = useState(false);

  const { data: career } = useQuery({
    queryKey: ['teacher-career', id],
    queryFn: () => fetchTeacherCareer(id!),
    enabled: !!id,
  });
  const positionName = career?.currentPosition?.name ?? null;

  // Same query/cache key TeacherHomePage.tsx already uses for this
  // teacher's own row — phone/dob live here, not on the career record.
  const { data: teachers = [] } = useQuery({
    queryKey: ['planner-teachers'],
    queryFn: fetchTeachers,
  });
  const teacher = teachers.find(t => t.id === id);

  // For the header row's name and photo — the Leaderboard's own query.
  const { data: board } = useQuery({ queryKey: ['points-standings', id, 'current'], queryFn: () => fetchStandings(id!), enabled: !!id });
  // Their own Leaderboard row: the name they chose and their photo (someone else's app only).
  const boardRow = board ? [...board.rows, ...(board.me ? [board.me] : [])].find(r => r.teacherId === id) ?? null : null;
  const fullName = others ? teacher?.name ?? null : currentUser?.name ?? null;
  const headName = others ? boardRow?.displayName ?? teacher?.name ?? null : null;

  const rows: { icon: IconDefinition; label: string; value: string }[] = [
    // Their full name — what records use (the name above can be a display name they chose).
    ...(fullName ? [{ icon: faIdCard, label: 'Full name', value: fullName }] : []),
    ...(teacher?.dob ? [{ icon: faCakeCandles, label: 'Birthday', value: fmtBirthday(teacher.dob) }] : []),
    ...(teacher?.phone ? [{ icon: faPhone, label: 'Phone', value: teacher.phone }] : []),
    // The email is the signed-in account's — not known for someone else (the staff list doesn't carry it).
    ...(!others && currentUser?.email ? [{ icon: faEnvelope, label: 'Email', value: currentUser.email }] : []),
    ...(positionName ? [{ icon: faBriefcase, label: 'Position', value: positionName }] : []),
  ];

  // Full reload (not an in-app navigate) so nothing loaded stays in memory for the next person.
  const handleLogout = () => signOut();

  // The layout paints the staff wash behind the page (App.tsx), so the page has no background of its own.
  const pageStyle: React.CSSProperties = {
    paddingTop: isMobile ? TEACHER_CONTENT_TOP : 28,
    paddingRight: isMobile ? 16 : 32,
    paddingBottom: 40,
    paddingLeft: isMobile ? 16 : 32,
    minHeight: '100vh',
    fontFamily: FONT,
    color: STAFF.ink,
  };

  return (
    <div style={pageStyle}>
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        {/* The page's title, at every width (UI-CONVENTIONS §1): the floating bar on a phone shows its own only once scrolled. */}
        <h1 style={{ ...STAFF_H1, margin: '0 0 16px', paddingLeft: 2 }}>My profile</h1>

        {others && <ViewOnlyBand name={teacher?.name} preview={false} what="profile" />}
        {/* A kept display name dropped because the saved one changed meanwhile (ADR 0091) — until the pencil is pressed. */}
        {nameChanged && <div style={{ marginBottom: 16 }}><StaffNoteBand onPage>{DISPLAY_NAME_CHANGED}</StaffNoteBand></div>}

        {/* Who they are: photo, name (with the pencil), position. */}
        <div style={{ ...STAFF_CARD, display: 'flex', alignItems: 'center', gap: 16, padding: 20, marginBottom: 16 }}>
          {others ? (
            <StaffAvatar teacherId={id!} name={headName ?? '?'} color={teacher?.color ?? STAFF.violet} size={56} photo={boardRow?.photo} />
          ) : (
            <ProfilePhotoButton name={shownName(currentUser) || '?'} accent={STAFF.violet} />
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            {others
              ? <div style={{ ...NAME, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{headName ?? 'Staff member'}</div>
              : currentUser
                ? <DisplayNameEditor user={currentUser} accent={STAFF.violet} textColor={STAFF.plum}
                  onDraftDropped={() => setNameChanged(true)} onEdit={() => setNameChanged(false)} />
                : <div style={NAME}>Account</div>}
            {positionName && (
              <div style={{ fontSize: 15, fontWeight: 700, color: STAFF.violetText, marginTop: 2 }}>
                {positionName}
              </div>
            )}
            {/* Photos show to colleagues on the Leaderboard and on Nominate, so everyone is told, always (BR-PTS-349; user, 2026-12-30). */}
            <p style={{ margin: '4px 0 0', fontSize: 13, lineHeight: 1.4, color: STAFF.dusk }}>All staff can see {others ? 'their' : 'your'} profile photo.</p>
          </div>
        </div>

        {/* Their account details: a label over each value, sentence case. */}
        {rows.length > 0 && (
          <div style={{ ...STAFF_CARD, marginBottom: 16 }}>
            {rows.map((row, i) => (
              <div key={row.label} style={{ ...ROW, borderTop: i > 0 ? `1px solid ${STAFF.hairline}` : undefined }}>
                <FontAwesomeIcon icon={row.icon} aria-hidden style={{ ...ROW_ICON, color: STAFF.dusk }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: STAFF.dusk }}>{row.label}</div>
                  <div style={{
                    fontSize: 15, fontWeight: 700, color: STAFF.plum, marginTop: 2,
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  }}>
                    {row.value}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Report a Bug lives in the ⋯ menu now (TeacherTopBar), next to My Profile. */}

        {/* The viewer's own settings and account — not in someone else's app. */}
        {!others && <>
        {/* Their own settings: notifications, and (Android, while Chrome offers it) installing the app. */}
        <div style={{ ...STAFF_CARD, marginBottom: 16 }}>
          <button type="button" onClick={() => navigate(`/teachers/${id}/settings/notifications`)} className="kc-press-row kc-hover-tint" style={ROW_BUTTON}>
            <FontAwesomeIcon icon={faBell} aria-hidden style={{ ...ROW_ICON, color: STAFF.violet }} />
            <span style={ROW_TITLE}>Notifications</span>
            <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 13, color: STAFF.chevron }} />
          </button>
          {installApp.canInstall && (
            <button type="button" onClick={() => { void installApp.install(); }} className="kc-press-row kc-hover-tint"
              style={{ ...ROW_BUTTON, borderTop: `1px solid ${STAFF.hairline}` }}>
              <FontAwesomeIcon icon={faMobileScreenButton} aria-hidden style={{ ...ROW_ICON, color: STAFF.violet }} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 15, fontWeight: 700, color: STAFF.plum }}>Install the app</span>
                <span style={{ display: 'block', fontSize: 13, color: STAFF.dusk, marginTop: 2 }}>Open KinderTech from your home screen, full screen.</span>
              </span>
            </button>
          )}
        </div>

        {/* Sign out: a row in its own card, in red words — no pink block. */}
        <div style={STAFF_CARD}>
          <button type="button" onClick={handleLogout} className="kc-press-row kc-hover-tint" style={ROW_BUTTON}>
            <FontAwesomeIcon icon={faRightFromBracket} aria-hidden style={{ ...ROW_ICON, color: STAFF.errorText }} />
            <span style={{ ...ROW_TITLE, color: STAFF.errorText }}>Sign out</span>
          </button>
        </div>
        </>}
      </div>
    </div>
  );
}
