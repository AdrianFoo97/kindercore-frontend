import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPaperclip } from '@fortawesome/free-solid-svg-icons';
import { momentDay, momentOpenLabel, momentWho, type StrengthMoment } from '../../api/strengths.js';
import CoreValuesLine from '../../components/common/CoreValuesLine.js';
import { SR_ONLY } from '../../utils/srOnly.js';
import { malaysiaDay } from '../../utils/malaysiaDate.js';
import { RC, card } from '../rewards/rewardsUi.js';
import MomentSheet from './MomentSheet.js';

// The moments as a timeline (UI-CONVENTIONS §5 "My strengths" → "The moments are a timeline"; user, 2026-12-23): on the
// left the day, a violet dot per moment on a grey rail that stops at the last dot, then the rule's name, its values and who
// nominated. Never the points or who granted it on the row. A moment from an approved nomination opens (§5 "A moment
// opens"; ADR 0080): its text is one button, and the sheet shows what the nominator wrote and the files. A direct grant
// stays a plain row. No chevron, and files show only as a paperclip after the rule's name, no count (user, 2026-12-30).

/** Line 1's height: the day, the dot and the rule's name share it. */
const LINE = 21;
const DOT = 8;
/** Between moments of the same day, and between days. */
const SAME_DAY_GAP = 16;
const NEW_DAY_GAP = 24;
/** The open button's tint reaches this far past the text, with a matching negative margin so nothing moves. */
const TINT_PAD = { y: 4, x: 8 } as const;
/** The paperclip after the rule's name. */
const CLIP = '#64748b';

/**
 * One card holding a run of moments (My strengths' latest ones, or one month on the Moments page): its rail ends at its
 * last dot. `withYear`: "21 Dec 2025" for another year (My strengths only). One sheet open at a time.
 */
export default function MomentTimeline({ teacherId, moments, isOwner, withYear }: {
  teacherId: string; moments: readonly StrengthMoment[]; isOwner: boolean; withYear: boolean;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const opened = moments.find(m => m.id === openId);
  return (
    <>
      <ul style={{ ...card, listStyle: 'none', margin: 0, padding: 16 }}>
        {moments.map((m, i) => {
          const next = moments[i + 1];
          return (
            <MomentRow key={m.id} m={m} isOwner={isOwner} withYear={withYear} onOpen={() => setOpenId(m.id)}
              firstOfDay={moments[i - 1]?.date !== m.date}
              gapAfter={!next ? null : next.date === m.date ? SAME_DAY_GAP : NEW_DAY_GAP} />
          );
        })}
      </ul>
      {opened && <MomentSheet teacherId={teacherId} moment={opened} isOwner={isOwner} onClose={() => setOpenId(null)} />}
    </>
  );
}

/** `gapAfter`: the space to the next moment, which the rail crosses; null on the last, where the rail stops. */
function MomentRow({ m, isOwner, withYear, firstOfDay, gapAfter, onOpen }: {
  m: StrengthMoment; isOwner: boolean; withYear: boolean; firstOfDay: boolean; gapAfter: number | null; onOpen: () => void;
}) {
  const day = momentDay(m.date, withYear, malaysiaDay(new Date()));
  const who = momentWho(m, isOwner);
  const text = (
    <span style={{ display: 'block', flex: 1, minWidth: 0 }}>
      <span style={{ display: 'block', fontSize: 15, fontWeight: 600, lineHeight: `${LINE}px`, color: RC.heading, overflowWrap: 'anywhere' }}>
        {m.rule}
        {m.fileCount > 0 && <>
          <FontAwesomeIcon icon={faPaperclip} aria-hidden style={{ marginLeft: 6, fontSize: 13, color: CLIP }} />
          {/* The open button's name already says "2 files"; a plain row says it here. */}
          {!m.canOpen && <span style={SR_ONLY}>, has attachments</span>}
        </>}
      </span>
      <CoreValuesLine values={m.values} />
      {who && <span style={{ display: 'block', marginTop: 2, color: RC.muted, overflowWrap: 'anywhere' }}>{who}</span>}
    </span>
  );
  return (
    <li style={{
      position: 'relative', display: 'grid', gridTemplateColumns: `4.5em ${DOT}px minmax(0, 1fr)`, columnGap: 12,
      // The 13 px font sets the date column's 4.5em, so it grows with the text size.
      fontSize: 13, paddingBottom: gapAfter ?? 0,
    }}>
      {gapAfter !== null && (
        // From this dot's centre to the next one's, across the gap.
        <span aria-hidden style={{
          position: 'absolute', left: `calc(4.5em + 12px + ${(DOT - 2) / 2}px)`, top: LINE / 2, bottom: -LINE / 2,
          width: 2, borderRadius: 1, background: '#e2e8f0',
        }} />
      )}
      {/* The day only, no time (user, 2026-12-30). */}
      <time dateTime={m.date} style={{ display: 'block', minWidth: 0 }}>
        {firstOfDay
          ? <span style={{ display: 'block', fontWeight: 700, color: '#334155', lineHeight: `${LINE}px` }}>{day}</span>
          : <span style={{ display: 'block', height: LINE }}><span style={SR_ONLY}>{day}</span></span>}
      </time>
      <span aria-hidden style={{ position: 'relative', width: DOT, height: DOT, marginTop: (LINE - DOT) / 2, borderRadius: '50%', background: RC.accent }} />
      {m.canOpen ? (
        <button type="button" onClick={onOpen} aria-haspopup="dialog" aria-label={momentOpenLabel(m, day, isOwner)} className="kc-moment-open"
          style={{
            display: 'flex', alignItems: 'flex-start', gap: 12, minWidth: 0, minHeight: 44, textAlign: 'left', font: 'inherit', color: 'inherit',
            border: 'none', background: 'none', borderRadius: 8, cursor: 'pointer',
            padding: `${TINT_PAD.y}px ${TINT_PAD.x}px`, margin: `-${TINT_PAD.y}px -${TINT_PAD.x}px`,
          }}>
          {text}
        </button>
      ) : <div style={{ minWidth: 0 }}>{text}</div>}
    </li>
  );
}
