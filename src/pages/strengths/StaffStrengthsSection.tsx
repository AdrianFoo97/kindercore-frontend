import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleInfo } from '@fortawesome/free-solid-svg-icons';
import { fetchStrengthMoments, fetchStrengths, momentLine, momentOpenLabel, momentWhen, momentsKey, NO_CORE_VALUES, NO_LONGER_A_VALUE, NOT_YET, strengthsKey, timesLabel } from '../../api/strengths.js';
import LoadingSpinner from '../../components/common/LoadingSpinner.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { SR_ONLY } from '../../utils/srOnly.js';
import MomentMarker from './MomentMarker.js';
import MomentSheet from './MomentSheet.js';
import { malaysiaDay } from '../../utils/malaysiaDate.js';

// The staff record's Strengths section (FB-116; BR-PTS-195; UI-CONVENTIONS §5 "My strengths" → Staff record): what
// others recognise them for, view-only, in the admin look. No bar or "more to" — never shown anywhere (BR-PTS-192).
// A moment from an approved nomination opens the shared sheet (UI-CONVENTIONS §5 "A moment opens"; ADR 0080): what the
// nominator wrote and the files (BR-PTS-241); whole-school HR may take a file down in the viewer.

const C = { text: '#1e293b', sub: '#475569', muted: '#64748b', border: '#eef0f4', hairline: '#f1f5f9', primary: '#5a67d8' } as const;
const card: React.CSSProperties = {
  background: '#fff', borderRadius: 14, padding: '22px 26px', border: `1px solid ${C.border}`, marginBottom: 16,
  boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04), 0 4px 16px rgba(15, 23, 42, 0.06)',
};
const title: React.CSSProperties = { fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: '0.06em', margin: '0 0 14px' };
const th: React.CSSProperties = { textAlign: 'left', fontSize: 12, fontWeight: 600, color: C.muted, padding: '0 12px 8px 0', borderBottom: `1px solid ${C.hairline}` };
/** A moment that opens: the row's text (phone) or its marker (table), plain, left to right. */
const openButton: React.CSSProperties = {
  display: 'flex', alignItems: 'center', padding: 0, border: 'none', background: 'none', borderRadius: 8, font: 'inherit',
  color: 'inherit', textAlign: 'left', cursor: 'pointer',
};
const td: React.CSSProperties = { fontSize: 13, color: C.text, padding: '10px 12px 10px 0', borderBottom: `1px solid ${C.hairline}`, verticalAlign: 'top', overflowWrap: 'anywhere' };

function Loading({ loading, error, onRetry, what }: { loading: boolean; error: boolean; onRetry: () => void; what: string }) {
  const spin = useDelayedFlag(loading);
  if (error) {
    return (
      <p role="alert" style={{ margin: 0, fontSize: 13, color: C.text }}>
        Couldn’t load {what}.{' '}
        <button type="button" onClick={onRetry} style={{ border: 'none', background: 'none', padding: 0, font: 'inherit', fontWeight: 600, color: C.primary, cursor: 'pointer' }}>Retry</button>
      </p>
    );
  }
  return <div style={{ minHeight: 40 }}>{spin && <LoadingSpinner inline label={`Loading ${what}`} />}</div>;
}

export function StaffStrengthsSection({ teacherId }: { teacherId: string }) {
  const today = malaysiaDay(new Date());
  const q = useQuery({ queryKey: strengthsKey(teacherId), queryFn: () => fetchStrengths(teacherId) });
  const m = useQuery({ queryKey: momentsKey(teacherId), queryFn: () => fetchStrengthMoments(teacherId) });
  const { isMobile } = useIsMobile();
  // 20 at a time — someone praised weekly for two years has a hundred moments.
  const [shown, setShown] = useState(20);
  const [openId, setOpenId] = useState<string | null>(null);
  const moments = m.data?.slice(0, shown) ?? [];
  const opened = m.data?.find(x => x.id === openId);
  return (
    <>
      <p role="note" style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 16px', fontSize: 13, color: C.sub }}>
        <FontAwesomeIcon icon={faCircleInfo} aria-hidden style={{ color: C.muted }} /> From happiness points given. Not an appraisal.
      </p>

      <section aria-labelledby="staff-strengths" style={card}>
        <h2 id="staff-strengths" style={title}>Strengths</h2>
        {!q.data ? <Loading loading={q.isLoading} error={q.isError} onRetry={() => q.refetch()} what="strengths" />
          // As My values in action: every school value is listed once any is set up (BR-PTS-377), so viewers see the same.
          : !q.data.coreValuesSetUp ? (
            <p style={{ margin: 0, fontSize: 13, color: C.muted }}>{NO_CORE_VALUES}</p>
          ) : (
            <>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead><tr><th style={th}>Core value</th><th style={{ ...th, textAlign: 'right', paddingRight: 0 }}>Recognised</th></tr></thead>
                <tbody>
                  {q.data.values.map(v => (
                    <tr key={v.id}>
                      <td style={{ ...td, fontWeight: 600 }}>
                        {v.name}
                        {v.removed && <span style={{ display: 'block', fontSize: 12, fontWeight: 400, color: C.muted }}>{NO_LONGER_A_VALUE}</span>}
                      </td>
                      <td style={{ ...td, textAlign: 'right', paddingRight: 0, fontVariantNumeric: 'tabular-nums' }}>{v.count > 0 ? timesLabel(v.count) : NOT_YET}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
      </section>

      {(!m.data || m.data.length > 0) && (
        <section aria-labelledby="staff-strength-moments" style={card}>
          <h2 id="staff-strength-moments" style={title}>Moments</h2>
          {!m.data ? <Loading loading={m.isLoading} error={m.isError} onRetry={() => m.refetch()} what="moments" /> : (
            <>
            {isMobile ? (
              // On a phone, stacked rows — a table would hide "Nominated by" off the side.
              <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {moments.map((x, i) => {
                  const text = (
                    <span style={{ display: 'block', flex: 1, minWidth: 0 }}>
                      <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: C.text, overflowWrap: 'anywhere' }}>{x.rule}</span>
                      <span style={{ display: 'block', marginTop: 2, fontSize: 12, color: C.muted, overflowWrap: 'anywhere' }}>{momentLine(x, momentWhen(x, today))}</span>
                    </span>
                  );
                  return (
                    <li key={x.id} style={{ padding: '10px 0', borderTop: i === 0 ? 'none' : `1px solid ${C.hairline}` }}>
                      {x.canOpen ? (
                        <button type="button" className="kc-moment-open-hr" onClick={() => setOpenId(x.id)} aria-haspopup="dialog" aria-label={momentOpenLabel(x, momentWhen(x, today), false)}
                          style={{ ...openButton, width: '100%', minHeight: 44, gap: 12 }}>
                          {text}<MomentMarker moment={x} />
                        </button>
                      ) : text}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead><tr><th style={th}>Date</th><th style={th}>For</th><th style={th}>Core values</th><th style={th}>Nominated by</th><th style={{ ...th, paddingRight: 0 }}><span style={SR_ONLY}>Open</span></th></tr></thead>
                <tbody>
                  {moments.map(x => (
                    <tr key={x.id}>
                      <td style={{ ...td, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{momentWhen(x, today)}</td>
                      <td style={td}>{x.rule}</td>
                      <td style={td}>{x.values.map(v => v.name).join(', ')}</td>
                      <td style={{ ...td, color: x.selfRequested ? '#475569' : x.nominated ? C.text : C.muted }}>{x.selfRequested ? 'Self-nominated' : x.suggestedByName || (x.nominated ? 'A colleague' : '—')}</td>
                      <td style={{ ...td, paddingRight: 0, paddingTop: 6, paddingBottom: 6, textAlign: 'right', whiteSpace: 'nowrap' }}>
                        {x.canOpen && (
                          <button type="button" className="kc-moment-open-hr" onClick={() => setOpenId(x.id)} aria-haspopup="dialog" title="Open this moment"
                            aria-label={momentOpenLabel(x, momentWhen(x, today), false)}
                            style={{ ...openButton, minHeight: 28, minWidth: 28, padding: '4px 8px', justifyContent: 'flex-end' }}>
                            <MomentMarker moment={x} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {m.data.length > shown && (
              <button type="button" onClick={() => setShown(n => n + 20)} style={{
                marginTop: 8, minHeight: isMobile ? 44 : 32, padding: 0, border: 'none', background: 'none', font: 'inherit',
                fontSize: 13, fontWeight: 600, color: C.primary, cursor: 'pointer',
              }}>
                Show {Math.min(20, m.data.length - shown)} more
              </button>
            )}
            </>
          )}
        </section>
      )}
      {opened && <MomentSheet teacherId={teacherId} moment={opened} isOwner={false} onClose={() => setOpenId(null)} accent={C.primary} />}
    </>
  );
}
