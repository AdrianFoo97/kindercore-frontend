import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faClockRotateLeft, faPenToSquare, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import type { PublishHistoryRow, PublishMonth, PublishOverview } from '../../api/profitSharePublish.js';
import { usePermissions } from '../../hooks/usePermissions.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { useToast } from '../../components/common/Toast.js';
import ConfirmDialog from '../../components/common/ConfirmDialog.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { MONTH_NAMES, changedSincePublished, publishRowState, reasonLengthProblem } from './publishState.js';
import PublishMonthDialog from './PublishMonthDialog.js';
import { PUBLISH_KINDS, type PublishKind, type PublishKindId } from './publishKinds.js';

// Analysis → Profit Sharing / Annual Bonus → "Published to staff" (ADR 0090): each month of the year — its team pool or
// annual bonus now, and whether staff can see it. Staff see a month on Pay only once it's published here. Publishing /
// taking back is for holders of the kind's function (the Finance Manager's); everyone else on the page sees the states.

const C = {
  card: '#ffffff', border: '#e2e8f0', divider: '#f1f5f9', text: '#0f172a', sub: '#334155', muted: '#64748b',
  accent: '#5a67d8', green: '#047857', greenSoft: '#ecfdf5', amber: '#b45309', amberSoft: '#fffbeb', red: '#b91c1c',
};

const rm = (n: number) => `RM ${n.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const day = (iso: string) => new Date(iso).toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' });

export default function PublishMonthsPanel({ kind, year }: { kind: PublishKindId; year: number }) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { isMobile } = useIsMobile();
  const { hasView } = usePermissions();
  const k = PUBLISH_KINDS[kind];
  const canPublish = hasView(k.publishFunction);
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: k.queryKey(year), queryFn: () => k.fetch(year) });
  const [publishing, setPublishing] = useState<PublishMonth | null>(null);
  const [takingBack, setTakingBack] = useState<PublishMonth | null>(null);
  const [reason, setReason] = useState('');
  const reasonId = `${k.idPrefix}-reason`;

  const done = (next: PublishOverview, toast: string) => {
    qc.setQueryData(k.queryKey(year), next);
    // Staff's Pay and the notice board's published-month rows read what's published.
    qc.invalidateQueries({ queryKey: ['teacher-pay-pools'] });
    qc.invalidateQueries({ queryKey: ['staff-notices'] });
    showToast(toast);
  };
  const takeBack = useMutation({
    mutationFn: (m: PublishMonth) => k.unpublish(year, m.monthIdx, reason.trim()),
    onSuccess: next => { setTakingBack(null); setReason(''); done(next, 'Taken back'); },
    onError: (e: Error) => showToast(e.message || 'Couldn’t take it back', 'error'),
  });

  return (
    <section aria-labelledby={`${k.idPrefix}-publish-title`} style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 14, marginBottom: 24, overflow: 'hidden' }}>
      <div style={{ padding: '16px 24px', borderBottom: `1px solid ${C.divider}` }}>
        <h2 id={`${k.idPrefix}-publish-title`} style={{ margin: 0, fontSize: 15, fontWeight: 700, color: C.text }}>Published to staff · {year}</h2>
      </div>

      {isLoading ? (
        <div style={{ padding: 24, textAlign: 'center' }}><LoadingSpinner /></div>
      ) : isError || !data ? (
        <div style={{ padding: 24, textAlign: 'center', fontSize: 13, color: C.muted }}>
          Couldn’t load what’s published. <button type="button" onClick={() => refetch()} style={linkBtn}>Retry</button>
        </div>
      ) : (
        <>
          <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {data.months.map((m, i) => (
              <MonthRow key={m.monthIdx} kind={k} month={m} first={i === 0} mobile={isMobile} canPublish={canPublish}
                onPublish={() => setPublishing(m)} onTakeBack={() => { setReason(''); setTakingBack(m); }} />
            ))}
          </ol>
          {data.history.length > 0 && <History kind={k} rows={data.history} />}
        </>
      )}

      {publishing && (
        <PublishMonthDialog kind={kind} year={year} month={publishing}
          onRefetch={async () => (await refetch()).data?.months.find(m => m.monthIdx === publishing.monthIdx)}
          onPublished={next => { setPublishing(null); done(next, 'Published to staff'); }}
          onClose={() => setPublishing(null)} />
      )}
      {takingBack && (
        <ConfirmDialog
          title={`Take back ${MONTH_NAMES[takingBack.monthIdx]} ${year} ${k.name}?`}
          destructive confirmLabel="Take back" loading={takeBack.isPending} disabled={!reason.trim() || !!reasonLengthProblem(reason)}
          message={
            <>
              <p style={{ margin: '0 0 12px' }}>Staff stop seeing this month’s {k.name} until it’s published again.</p>
              <label htmlFor={reasonId} style={{ display: 'block', fontSize: 13, fontWeight: 600, color: C.sub, marginBottom: 6 }}>Reason</label>
              <textarea id={reasonId} value={reason} onChange={e => setReason(e.target.value)} rows={3} autoFocus
                placeholder="e.g. Operating costs were entered twice" aria-invalid={!!reasonLengthProblem(reason) || undefined}
                aria-describedby={reasonLengthProblem(reason) ? `${reasonId}-long` : undefined}
                style={{ width: '100%', boxSizing: 'border-box', padding: '8px 12px', fontSize: isMobile ? 16 : 14, fontFamily: 'inherit', border: `1px solid ${reasonLengthProblem(reason) ? C.red : '#cbd5e1'}`, borderRadius: 8, resize: 'vertical' }} />
              {/* Flagged, never cut: what was typed stays. */}
              {reasonLengthProblem(reason) && <p id={`${reasonId}-long`} role="alert" style={{ margin: '6px 0 0', fontSize: 12, color: C.red }}>{reasonLengthProblem(reason)}</p>}
            </>
          }
          onConfirm={() => takeBack.mutate(takingBack)} onCancel={() => setTakingBack(null)} />
      )}
    </section>
  );
}

function MonthRow({ kind, month: m, first, mobile, canPublish, onPublish, onTakeBack }: {
  kind: PublishKind; month: PublishMonth; first: boolean; mobile: boolean; canPublish: boolean; onPublish: () => void; onTakeBack: () => void;
}) {
  const state = publishRowState(m);
  /** "RM 1,500.00 pool", and " · target missed" only when it missed. */
  const figures = (amount: number, hit: boolean) => `${rm(amount)} ${kind.noun}${hit ? '' : ' · target missed'}`;
  return (
    <li style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', padding: mobile ? '12px 16px' : '12px 24px', borderTop: first ? 'none' : `1px solid ${C.divider}` }}>
      <span style={{ width: 96, fontSize: 14, fontWeight: 600, color: C.text }}>{MONTH_NAMES[m.monthIdx]}</span>
      <span style={{ flex: 1, minWidth: 180, fontSize: 13, color: C.sub }}>
        {state === 'published' && m.published && (
          <>
            <Pill tone="green" icon={faCheck}>Published · {figures(m.published.amount, m.published.hit)}</Pill>
            <span style={{ marginLeft: 8, fontSize: 12, color: C.muted }}>by {m.published.byName}, {day(m.published.publishedAt)}</span>
            {m.published.overridden && m.published.reason && (
              // One line with "…" on a desktop (the whole text on hover), up to two on a phone.
              <span title={m.published.reason} style={{
                display: mobile ? '-webkit-box' : 'block', marginTop: 4, fontSize: 12, color: C.muted, overflow: 'hidden',
                ...(mobile ? { WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' as const } : { whiteSpace: 'nowrap', textOverflow: 'ellipsis' }),
              }}>
                <FontAwesomeIcon icon={faPenToSquare} style={{ fontSize: 11, marginRight: 6 }} />
                Changed from the suggestion: “{m.published.reason}”
              </span>
            )}
            {changedSincePublished(m) && (
              <span style={{ display: 'block', marginTop: 4, fontSize: 12, color: C.amber }}>
                <FontAwesomeIcon icon={faTriangleExclamation} style={{ marginRight: 6 }} />
                The figures have changed since — it would be {figures(m.liveAmount, m.liveHit)} now.
              </span>
            )}
          </>
        )}
        {state === 'ready' && (<><Pill tone="amber">Not published</Pill><span style={{ marginLeft: 8, fontVariantNumeric: 'tabular-nums' }}>{figures(m.liveAmount, m.liveHit)}</span></>)}
        {state === 'not-finished' && <span style={{ color: C.muted }}>Month not finished</span>}
      </span>
      {canPublish && state === 'ready' && <button type="button" onClick={onPublish} style={{ ...primaryBtn, minHeight: mobile ? 44 : 32 }}>Publish</button>}
      {canPublish && state === 'published' && <button type="button" onClick={onTakeBack} style={{ ...secondaryBtn, minHeight: mobile ? 44 : 32 }}>Take back</button>}
    </li>
  );
}

function Pill({ tone, icon, children }: { tone: 'green' | 'amber'; icon?: typeof faCheck; children: React.ReactNode }) {
  const [bg, color] = tone === 'green' ? [C.greenSoft, C.green] : [C.amberSoft, C.amber];
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '2px 10px', borderRadius: 999, background: bg, color, fontSize: 12, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
      {icon && <FontAwesomeIcon icon={icon} style={{ fontSize: 10 }} />}
      {children}
    </span>
  );
}

/** Every publish / take-back, newest first — who, when, and why it was taken back. */
function History({ kind, rows }: { kind: PublishKind; rows: PublishHistoryRow[] }) {
  return (
    <details style={{ borderTop: `1px solid ${C.divider}`, padding: '12px 24px' }}>
      <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 600, color: C.sub, minHeight: 28, display: 'flex', alignItems: 'center', gap: 8 }}>
        <FontAwesomeIcon icon={faClockRotateLeft} style={{ fontSize: 12, color: C.muted }} /> History
      </summary>
      <ul style={{ listStyle: 'none', margin: '8px 0 0', padding: 0, fontSize: 12, color: C.sub }}>
        {rows.map((h, i) => (
          <li key={i} style={{ padding: '4px 0' }}>
            <strong>{MONTH_NAMES[h.month]}</strong> — {h.action === 'PUBLISHED' ? publishedWords(h, kind.noun) : `taken back: “${h.reason}”`} · {h.byName}, {day(h.at)}
          </li>
        ))}
      </ul>
    </details>
  );
}

/**
 * "published RM 1,500.00 pool · target hit" (a team pool from before the split also "· RM 750.00 bonus", ADR 0090), and
 * when it differed from the suggestion, only what differed ("· suggested RM 2,424.00 pool") and the reason
 * (": “Two teachers left mid-month.”").
 */
function publishedWords(h: PublishHistoryRow, noun: string): string {
  const target = (hit: boolean) => `target ${hit ? 'hit' : 'missed'}`;
  const bonus = h.jointBonus;
  const chosen = [`${rm(h.amount ?? 0)} ${noun}`, ...(bonus ? [`${rm(bonus.amount)} bonus`] : []), ...(h.hit === null ? [] : [target(h.hit)])];
  const s = h.overridden ? h.suggested : null;
  const sen = (n: number | null) => Math.round((n ?? 0) * 100);
  const differed = s ? [
    ...(h.hit !== null && s.hit !== h.hit ? [target(s.hit)] : []),
    ...(sen(s.amount) !== sen(h.amount) ? [`${rm(s.amount)} ${noun}`] : []),
    ...(bonus && sen(bonus.suggested) !== sen(bonus.amount) ? [`${rm(bonus.suggested)} bonus`] : []),
  ] : [];
  return `published ${chosen.join(' · ')}${differed.length ? ` · suggested ${differed.join(' · ')}` : ''}${h.overridden && h.reason ? `: “${h.reason}”` : ''}`;
}

const primaryBtn: React.CSSProperties = {
  minHeight: 32, padding: '0 16px', borderRadius: 8, border: 'none', background: C.accent, color: '#fff',
  fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer',
};
const secondaryBtn: React.CSSProperties = {
  minHeight: 32, padding: '0 16px', borderRadius: 8, border: `1px solid #cbd5e1`, background: '#fff', color: C.sub,
  fontSize: 13, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer',
};
const linkBtn: React.CSSProperties = { border: 'none', background: 'none', color: C.accent, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', fontSize: 13 };
