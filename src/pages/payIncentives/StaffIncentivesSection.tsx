import { useId, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleInfo } from '@fortawesome/free-solid-svg-icons';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { useToast } from '../../components/common/Toast.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { useSignedInUser } from '../../utils/signedInUser.js';
import {
  fetchPersonIncentives, invalidateIncentives, invalidateTierPay, personIncentivesKey, saveCompletions, saveTier,
  type Course, type PersonIncentives, type Semester,
} from '../../api/payIncentives.js';
import { failText, fieldStyle } from '../medicalClaims/claimUi.js';
import { moneyText, optionalLine, semesterText, tierPayChangeText, trainingProgress } from './incentiveWords.js';
import { HR, LoadFailed, SaveRow } from './payIncentivesUi.js';

// The staff record's Salary section, below the allowances: which required-training courses the person finished in a
// semester (this one, or one before it), and their qualification incentive tier — which sets their Qualification
// Allowance (pay), said before saving. HR on their team with "See pay & salaries" changes them (the server checks:
// teamPay); nobody changes their own. Each card saves on its own.

const SETTINGS_PATH = '/settings/training-qualification';
/** Room under the allowances' Save button above. */
const GAP_ABOVE = 16;
const OWN = 'This is your own record. Someone else in HR records these for you.';

const cardOf = (isMobile: boolean): React.CSSProperties => ({
  background: '#fff', borderRadius: 14, padding: isMobile ? 16 : '22px 26px', border: '1px solid #eef0f4', marginBottom: 16,
  boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04), 0 4px 16px rgba(15, 23, 42, 0.06)',
});
const eyebrow: React.CSSProperties = { fontSize: 11, fontWeight: 700, color: HR.muted, textTransform: 'uppercase', letterSpacing: '0.06em', margin: 0 };

export default function StaffIncentivesSection({ teacherId }: { teacherId: string }) {
  const { isMobile } = useIsMobile();
  const user = useSignedInUser();
  const own = (user?.teacherId ?? null) === teacherId;
  // null = this semester (the same copy the person's own Earn more cards read).
  const [semester, setSemester] = useState<Semester | null>(null);
  // Unsaved ticks per semester: going to another semester and back keeps them.
  const [drafts, setDrafts] = useState<Record<Semester, string[]>>({});
  const q = useQuery({
    queryKey: personIncentivesKey(teacherId, semester),
    queryFn: () => fetchPersonIncentives(teacherId, semester),
    placeholderData: keepPreviousData,
  });
  const slow = useDelayedFlag(q.isPending);

  if (!q.data) {
    return (
      <section aria-label="Required training and qualification" style={{ ...cardOf(isMobile), marginTop: GAP_ABOVE }}>
        {q.isError ? <LoadFailed text={failText(q.error, 'Couldn’t load the training and qualification.')} onRetry={() => void q.refetch()} isMobile={isMobile} />
          : <div style={{ minHeight: 40 }}>{slow && <LoadingSpinner inline label="Loading the training" />}</div>}
      </section>
    );
  }
  const d = q.data;
  const current = d.semesters[0] ?? d.semester;
  return (
    <div style={{ marginTop: GAP_ABOVE }}>
      <TrainingCard teacherId={teacherId} d={d} own={own} isMobile={isMobile} loading={q.isPlaceholderData}
        draft={drafts[d.semester] ?? null}
        onDraft={ticks => setDrafts(prev => { const next = { ...prev }; if (ticks) next[d.semester] = ticks; else delete next[d.semester]; return next; })}
        onSemester={s => setSemester(s === current ? null : s)} />
      <TierCard key={d.tierId ?? 'none'} teacherId={teacherId} d={d} own={own} isMobile={isMobile} />
    </div>
  );
}

function SetUpLine({ text }: { text: string }) {
  return (
    <p style={{ margin: 0, fontSize: 13, color: HR.text }}>
      {text}{' · '}<Link to={SETTINGS_PATH} style={{ fontWeight: 600, color: HR.accent, textDecoration: 'none' }}>Open Settings</Link>
    </p>
  );
}

function TrainingCard({ teacherId, d, own, isMobile, loading, draft, onDraft, onSemester }: {
  teacherId: string; d: PersonIncentives; own: boolean; isMobile: boolean; loading: boolean;
  /** The unsaved ticks for this semester, or null when none. */
  draft: string[] | null; onDraft: (ticks: string[] | null) => void; onSemester: (s: Semester) => void;
}) {
  const ids = useId();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const done = new Set(draft ?? d.completedCourseIds);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const listed = d.courses.filter(c => !c.removed);
  const history = d.courses.filter(c => c.removed);
  const progress = trainingProgress({ courses: d.courses, completedCourseIds: [...done], minOptional: d.minOptional });

  const toggle = (id: string) => {
    if (own) return;
    setFailure(null);
    const next = new Set(done);
    if (next.has(id)) next.delete(id); else next.add(id);
    onDraft([...next]);
  };
  const save = async () => {
    if (own || busy) return;
    setBusy(true); setFailure(null);
    try {
      await saveCompletions(teacherId, d.semester, listed.filter(c => done.has(c.id)).map(c => c.id));
      showToast('Saved');
      await invalidateIncentives(qc);
      onDraft(null);
    } catch (e) {
      setFailure(failText(e, 'Couldn’t save the training. Try again.'));
    }
    setBusy(false);
  };

  const group = (title: string, courses: Course[], removed = false) => courses.length > 0 && (
    <div>
      <div style={{ fontSize: 12, fontWeight: 600, color: HR.muted, marginBottom: 4 }}>{title}</div>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {courses.map(c => {
          const off = own || removed || loading;
          return (
            <li key={c.id}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: isMobile ? 44 : 32, fontSize: 13, color: removed ? HR.muted : HR.strong, cursor: off ? 'default' : 'pointer' }}>
                <input type="checkbox" checked={done.has(c.id)} disabled={off} onChange={() => toggle(c.id)}
                  style={{ width: 16, height: 16, margin: 0, accentColor: HR.accent, cursor: off ? 'default' : 'pointer' }} />
                <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{c.name}</span>
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );

  return (
    <section aria-labelledby={`${ids}-title`} style={cardOf(isMobile)}>
      <form onSubmit={e => { e.preventDefault(); void save(); }} style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <h2 id={`${ids}-title`} style={eyebrow}>Required training</h2>
          {d.courses.length > 0 && (
            <select aria-label="Semester" value={d.semester} onChange={e => onSemester(e.target.value)}
              style={{ ...fieldStyle(isMobile), width: isMobile ? '100%' : 'auto', cursor: 'pointer' }}>
              {d.semesters.map((s, i) => <option key={s} value={s}>{semesterText(s)}{i === 0 ? ' (this semester)' : ''}</option>)}
            </select>
          )}
        </div>
        {listed.length === 0 && history.length === 0 ? <SetUpLine text="No required training set up" /> : (
          <>
            {group('Mandatory', listed.filter(c => c.mandatory))}
            {group('Optional', listed.filter(c => !c.mandatory))}
            {group('Removed from the list', history, true)}
            {!progress.nothingRequired && (
              <p style={{ margin: 0, fontSize: 13, color: HR.text, fontVariantNumeric: 'tabular-nums' }}>
                {progress.need > 0 && <>{optionalLine(progress)}{' · '}</>}
                {progress.met} / {progress.total} met{' · '}
                <strong style={{ color: progress.eligible ? '#047857' : HR.text }}>{!progress.eligible ? 'In progress' : d.allowanceSen > 0 ? `Eligible for ${moneyText(d.allowanceSen)}` : 'All met'}</strong>
              </p>
            )}
            {own ? <p style={{ margin: 0, fontSize: 12, color: HR.muted }}>{OWN}</p>
              : listed.length > 0 && <SaveRow problem={null} missing={false} failure={failure} busy={busy || loading} isMobile={isMobile} />}
          </>
        )}
      </form>
    </section>
  );
}

function TierCard({ teacherId, d, own, isMobile }: { teacherId: string; d: PersonIncentives; own: boolean; isMobile: boolean }) {
  const ids = useId();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [tierId, setTierId] = useState<string>(d.tierId ?? '');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const picked = d.tiers.find(t => t.id === tierId) ?? null;
  const payChange = tierId === (d.tierId ?? '') ? null : tierPayChangeText(d.qualificationAllowanceSen, picked, d.tierId !== null);

  const save = async () => {
    if (own || busy) return;
    setBusy(true); setFailure(null);
    try {
      await saveTier(teacherId, tierId || null);
      showToast('Saved');
      await invalidateTierPay(qc);
    } catch (e) {
      setFailure(failText(e, 'Couldn’t save the tier. Try again.'));
    }
    setBusy(false);
  };

  return (
    <section aria-labelledby={`${ids}-title`} style={cardOf(isMobile)}>
      <form onSubmit={e => { e.preventDefault(); void save(); }} style={{ display: 'grid', gap: 14 }}>
        <h2 id={`${ids}-title`} style={eyebrow}>Qualification incentive</h2>
        {d.tiers.length === 0 ? <SetUpLine text="No qualification tiers set up" /> : (
          <>
            <select aria-label="Qualification incentive tier" value={tierId} disabled={own} onChange={e => { setTierId(e.target.value); setFailure(null); }}
              style={{ ...fieldStyle(isMobile), width: '100%', maxWidth: isMobile ? undefined : 480, cursor: own ? 'default' : 'pointer' }}>
              <option value="">None</option>
              {d.tiers.map(t => <option key={t.id} value={t.id}>{t.name}{t.condition ? ` · ${t.condition}` : ''} · {moneyText(t.amountSen)} a month</option>)}
            </select>
            {payChange && (
              <p style={{ display: 'flex', alignItems: 'flex-start', gap: 6, margin: 0, fontSize: 13, color: HR.text }}>
                <FontAwesomeIcon icon={faCircleInfo} style={{ fontSize: 12, marginTop: 3, color: HR.muted }} />{payChange}
              </p>
            )}
            {own ? <p style={{ margin: 0, fontSize: 12, color: HR.muted }}>{OWN}</p>
              : <SaveRow problem={null} missing={false} failure={failure} busy={busy} isMobile={isMobile} />}
          </>
        )}
      </form>
    </section>
  );
}
