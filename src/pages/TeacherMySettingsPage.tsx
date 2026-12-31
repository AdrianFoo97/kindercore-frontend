import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { signOut } from '../utils/signOut.js';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import {
  faEnvelope, faBriefcase, faCakeCandles, faIdCard, faPhone, faArrowRightFromBracket, faMobileScreenButton, faBell, faChevronRight,
} from '@fortawesome/free-solid-svg-icons';
import { useIsMobile } from '../hooks/useIsMobile.js';
import { fetchTeacherCareer } from '../api/career-missions.js';
import { fetchTeachers } from '../api/planner.js';
import { fetchStandings } from '../api/points.js';
import { TEACHER_CONTENT_TOP } from '../components/common/TeacherTopBar.js';
import { User } from '../types/index.js';
import { useInstallApp } from '../hooks/useInstallApp.js';
import ProfilePhotoButton from './profile/ProfilePhotoButton.js';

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

const C = {
  bg: '#f8fafc',
  card: '#ffffff',
  cardBorder: '#eceef2',
  text: '#475569',
  textStrong: '#334155',
  muted: '#64748b',
  pAccent: '#7c3aed',
  danger: '#dc2626',
  dangerSoft: '#fef2f2',
  dangerBorder: '#fecaca',
};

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

  const pageStyle: React.CSSProperties = {
    paddingTop: isMobile ? TEACHER_CONTENT_TOP : 28,
    paddingRight: isMobile ? 16 : 32,
    paddingBottom: 40,
    paddingLeft: isMobile ? 16 : 32,
    minHeight: '100vh',
    fontFamily: FONT,
    color: C.text,
    background: C.bg,
  };

  return (
    <div style={pageStyle}>
      <div style={{ maxWidth: isMobile ? 640 : 480, margin: '0 auto' }}>
        {/* Page title — lives here as plain content, not in the shared
            floating bar (which suppresses its own at-rest title for
            every teacher page now — see TeacherTopBar.tsx's
            collapsed-only title). Same treatment as Home/Pay hub/Guides.
            Gated to mobile only — desktop shows the real admin Navbar
            instead of this floating chrome, same as Home's own gate. */}
        {isMobile && (
          <h1 style={{
            margin: '0 0 16px', paddingLeft: 4, fontSize: 30, fontWeight: 800,
            color: C.textStrong, letterSpacing: '-0.02em',
          }}>
            My profile
          </h1>
        )}

        {others && <ViewOnlyBand name={teacher?.name} preview={false} what="profile" />}
        {/* A kept display name dropped because the saved one changed meanwhile (ADR 0091) — until the pencil is pressed. */}
        {nameChanged && <div style={{ marginBottom: 16 }}><StaffNoteBand onPage>{DISPLAY_NAME_CHANGED}</StaffNoteBand></div>}

        {/* ── Profile ──────────────────────────────────────────── */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 14,
          background: C.card, border: `1px solid ${C.cardBorder}`,
          borderRadius: 18, padding: '18px', marginBottom: 16,
          boxShadow: '0 1px 3px rgba(15,23,42,0.05)',
        }}>
          {others ? (
            <StaffAvatar teacherId={id!} name={headName ?? '?'} color={teacher?.color ?? C.pAccent} size={56} photo={boardRow?.photo} />
          ) : (
            <ProfilePhotoButton name={shownName(currentUser) || '?'} accent={C.pAccent} />
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            {others
              ? <div style={{ fontSize: 18, fontWeight: 800, color: C.textStrong, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{headName ?? 'Staff member'}</div>
              : currentUser
                ? <DisplayNameEditor user={currentUser} accent={C.pAccent} textColor={C.textStrong}
                  onDraftDropped={() => setNameChanged(true)} onEdit={() => setNameChanged(false)} />
                : <div style={{ fontSize: 18, fontWeight: 800, color: C.textStrong }}>Account</div>}
            {positionName && (
              <div style={{ fontSize: 13.5, fontWeight: 700, color: C.pAccent, marginTop: 2 }}>
                {positionName}
              </div>
            )}
            {/* Photos show to colleagues on the Leaderboard and on Nominate, so everyone is told, always (BR-PTS-349; user, 2026-12-30). */}
            <p style={{ margin: '4px 0 0', fontSize: 13, lineHeight: 1.4, color: C.muted }}>All staff can see {others ? 'their' : 'your'} profile photo.</p>
          </div>
        </div>

        {/* ── Account details ──────────────────────────────────── */}
        {rows.length > 0 && (
          <div style={{
            background: C.card, border: `1px solid ${C.cardBorder}`,
            borderRadius: 14, marginBottom: 24, overflow: 'hidden',
            boxShadow: '0 1px 3px rgba(15,23,42,0.05)',
          }}>
            {rows.map((row, i) => (
              <div key={row.label} style={{
                display: 'flex', alignItems: 'center', gap: 12,
                padding: '14px 16px',
                borderBottom: i < rows.length - 1 ? `1px solid ${C.cardBorder}` : undefined,
              }}>
                <FontAwesomeIcon icon={row.icon} style={{ width: 16, color: C.muted }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 11, fontWeight: 800, color: C.muted, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                    {row.label}
                  </div>
                  <div style={{
                    fontSize: 14, fontWeight: 700, color: C.textStrong, marginTop: 2,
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
        {/* Their own settings: notifications. */}
        <div style={{
          marginBottom: 16, background: C.card, border: `1px solid ${C.cardBorder}`, borderRadius: 14, overflow: 'hidden',
          boxShadow: '0 1px 3px rgba(15,23,42,0.05)',
        }}>
          <button type="button" onClick={() => navigate(`/teachers/${id}/settings/notifications`)} style={{
            display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 52, padding: '14px 16px',
            background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit',
          }}>
            <FontAwesomeIcon icon={faBell} style={{ width: 16, color: C.pAccent }} />
            <span style={{ flex: 1, fontSize: 14, fontWeight: 700, color: C.textStrong }}>Notifications</span>
            <FontAwesomeIcon icon={faChevronRight} style={{ fontSize: 12, color: C.muted }} />
          </button>
        </div>

        {/* Android only, while Chrome says the app can be installed — opens Chrome's install dialog. */}
        {installApp.canInstall && (
          <button type="button" onClick={() => { void installApp.install(); }} style={{
            display: 'flex', alignItems: 'center', gap: 12, width: '100%', marginBottom: 16, padding: '14px 16px',
            background: C.card, border: `1px solid ${C.cardBorder}`, borderRadius: 14, cursor: 'pointer',
            textAlign: 'left', fontFamily: 'inherit', boxShadow: '0 1px 3px rgba(15,23,42,0.05)',
          }}>
            <FontAwesomeIcon icon={faMobileScreenButton} style={{ width: 16, color: C.pAccent }} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: 14, fontWeight: 700, color: C.textStrong }}>Install the app</span>
              <span style={{ display: 'block', fontSize: 12, color: C.muted, marginTop: 1 }}>Open KinderTech from your home screen, full screen.</span>
            </span>
          </button>
        )}

        {/* ── Logout ───────────────────────────────────────────── */}
        <button
          type="button"
          onClick={handleLogout}
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9,
            width: '100%', padding: '13px', border: `1.5px solid ${C.dangerBorder}`,
            borderRadius: 12, background: C.dangerSoft, cursor: 'pointer',
            color: C.danger, fontSize: 14.5, fontWeight: 700, fontFamily: 'inherit',
          }}
        >
          <FontAwesomeIcon icon={faArrowRightFromBracket} />
          Logout
        </button>
        </>}
      </div>
    </div>
  );
}
