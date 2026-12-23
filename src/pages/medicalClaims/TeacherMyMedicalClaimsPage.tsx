import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleCheck } from '@fortawesome/free-solid-svg-icons';
import PrivateAttachments from '../../components/common/PrivateAttachments.js';
import { todayInMalaysia } from '../../utils/malaysiaDate.js';
import { fetchMyClaims, fetchMyReceipt, myMedicalKey, receiptKey, type MyMedicalClaims, type StaffClaim } from '../../api/medicalClaims.js';
import { LoadState, RC, RewardsFrame, SectionLabel, ViewOnlyBand, card, sectionGap, useRewardsViewer } from '../rewards/rewardsUi.js';
import { fetchTeachers } from '../../api/planner.js';
import { MODULES } from '../../constants/authModules.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import { approvalText, dayText, fullDayText, onlyOwnerSeesClaims, senText, staffStatusText } from './claimWords.js';

// My Pay → Medical Claims (UC-MED-8; BR-MED-22, 23; UI-CONVENTIONS §5 "Medical claims" → Staff app): what's left this
// period and every claim HR recorded for them. Their own only — the server answers only the person themselves; anyone
// else sees the view-only band.

const RECEIPT_THUMB = 48;

export default function TeacherMyMedicalClaimsPage() {
  const { id } = useParams<{ id: string }>();
  const { isOwner } = useRewardsViewer(id);
  const q = useQuery({ queryKey: myMedicalKey(id ?? ''), queryFn: () => fetchMyClaims(id!), enabled: !!id && isOwner });
  // Someone else: their name (the staff list, already cached for the staff app) and, for those who see pay, the way to
  // where HR sees these claims — the staff record.
  const staff = useQuery({ queryKey: ['planner-teachers'], queryFn: fetchTeachers, enabled: !isOwner });
  const { hasModule, hasView } = usePermissions();

  if (!isOwner) {
    const name = (staff.data as { id: string; name: string }[] | undefined)?.find(t => t.id === id)?.name;
    const seesPay = hasModule(MODULES.HR) && hasView('HR_SEE_PAY');
    return (
      <RewardsFrame title="Medical Claims">
        <ViewOnlyBand name={name} preview={false} text={<>
          {onlyOwnerSeesClaims(name)}
          {seesPay && id && <>{' '}<Link to={`/teachers/${encodeURIComponent(id)}?tab=medical`} style={{ color: RC.accent, fontWeight: 700, textDecoration: 'none' }}>Open staff record</Link></>}
        </>} />
      </RewardsFrame>
    );
  }
  return (
    <RewardsFrame title="Medical Claims">
      {!q.data ? <LoadState loading={q.isPending} error={q.isError} onRetry={() => void q.refetch()} what="your claims" /> : <Claims d={q.data} teacherId={id!} />}
    </RewardsFrame>
  );
}

function Claims({ d, teacherId }: { d: MyMedicalClaims; teacherId: string }) {
  const today = todayInMalaysia();
  // Newest visit first (the server's order), under each period's name; the current period's are "Your claims".
  const groups: { label: string; claims: StaffClaim[] }[] = [];
  for (const c of d.claims) {
    const label = c.periodKey && c.periodKey === d.current?.key ? 'Your claims' : c.periodLabel ?? 'Earlier';
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.claims.push(c); else groups.push({ label, claims: [c] });
  }
  return (
    <>
      <LeftCard d={d} />
      {d.claims.length === 0 ? (
        <div style={{ ...card, padding: 20 }}>
          <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: RC.text }}>No claims yet.</p>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: RC.muted }}>HR records your claims here.</p>
        </div>
      ) : groups.map((g, gi) => (
        <section key={`${g.label}-${gi}`} aria-labelledby={`mc-group-${gi}`} style={sectionGap}>
          <SectionLabel id={`mc-group-${gi}`}>{g.label}</SectionLabel>
          <div style={{ display: 'grid', gap: 8 }}>
            {g.claims.map(c => <ClaimCard key={c.id} c={c} teacherId={teacherId} today={today} />)}
          </div>
        </section>
      ))}
    </>
  );
}

/** What's left this period: "RM 80.00 left" of the limit, with the used part as a bar; "Not covered" at RM 0. */
function LeftCard({ d }: { d: MyMedicalClaims }) {
  const c = d.current;
  const big: React.CSSProperties = { margin: '4px 0 0', fontWeight: 800, color: RC.text, fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em' };
  const eyebrow: React.CSSProperties = { margin: 0, fontSize: 12, fontWeight: 700, color: RC.muted, textTransform: 'uppercase', letterSpacing: '0.06em' };
  return (
    <div style={{ ...card, padding: 20, ...sectionGap }}>
      {!c ? <p style={{ ...big, margin: 0, fontSize: 20 }}>Not set up yet</p>
        : c.limitSen === 0 ? (
          <>
            <p style={eyebrow}>{c.label}</p>
            <p style={{ ...big, fontSize: 20 }}>Not covered</p>
          </>
        ) : (
          <>
            <p style={eyebrow}>{c.label}</p>
            <p style={{ ...big, fontSize: 30 }}>{senText(c.leftSen)} left</p>
            <p style={{ margin: '2px 0 0', fontSize: 13, fontWeight: 600, color: RC.muted, fontVariantNumeric: 'tabular-nums' }}>of {senText(c.limitSen)}</p>
            <div role="img" aria-label={`${senText(c.usedSen)} of ${senText(c.limitSen)} used`} style={{ marginTop: 12, height: 8, borderRadius: 999, background: '#ede9fe', overflow: 'hidden' }}>
              <div style={{ width: `${Math.min(100, (c.usedSen / c.limitSen) * 100)}%`, height: '100%', borderRadius: 999, background: '#7c3aed' }} />
            </div>
          </>
        )}
    </div>
  );
}

function ClaimCard({ c, teacherId, today }: { c: StaffClaim; teacherId: string; today: string }) {
  const capped = approvalText(c);
  const status = staffStatusText(c, today);
  const statusColor = c.status === 'PAID' ? RC.green : c.status === 'TO_PAY' ? RC.sub : RC.muted;
  return (
    <article style={{ ...card, padding: 16 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
        <h3 style={{ flex: 1, minWidth: 0, margin: 0, fontSize: 15, fontWeight: 700, color: RC.text, overflowWrap: 'anywhere' }}>{c.clinic}</h3>
        <span style={{ fontSize: 15, fontWeight: 700, color: RC.text, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{senText(c.approvedSen)}</span>
      </div>
      <p style={{ margin: '2px 0 0', fontSize: 13, color: RC.muted, fontVariantNumeric: 'tabular-nums' }}>
        <time dateTime={c.visitDate} title={fullDayText(c.visitDate)}>{dayText(c.visitDate, today)}</time> · Claimed {senText(c.amountSen)}
      </p>
      {capped && <p style={{ margin: '4px 0 0', fontSize: 13, color: RC.sub }}>{capped}</p>}
      {c.note && <p style={{ margin: '6px 0 0', fontSize: 13, color: RC.strong, overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>{c.note}</p>}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 10 }}>
        <div>
          {c.receipts.length > 0 && (
            <PrivateAttachments files={c.receipts} size={RECEIPT_THUMB} cacheKey={receiptKey(c.id)}
              load={fileId => fetchMyReceipt(teacherId, c.id, fileId)} caption={{ title: c.clinic, sub: fullDayText(c.visitDate) }} />
          )}
        </div>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 13, fontWeight: 600, color: statusColor, whiteSpace: 'nowrap' }}>
          {c.status === 'PAID' && <FontAwesomeIcon icon={faCircleCheck} style={{ fontSize: 12 }} />}{status}
        </span>
      </div>
    </article>
  );
}
