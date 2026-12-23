import { momentDay, momentTime, momentWho, type StrengthMoment } from '../../api/strengths.js';
import CoreValuesLine from '../../components/common/CoreValuesLine.js';
import { SR_ONLY } from '../../utils/srOnly.js';
import { malaysiaDay } from '../../utils/malaysiaDate.js';
import { RC, card } from '../rewards/rewardsUi.js';
import { allGone, goneText } from '../rewards/requestFileWords.js';
import MomentFiles from './MomentFiles.js';

// The moments as a timeline (UI-CONVENTIONS §5 "My strengths" → "The moments are a timeline"; user, 2026-12-23): on the
// left the day and Malaysian time, a violet dot per moment on a grey rail that stops at the last dot, then the rule's name,
// its values and who nominated. Never the points, who granted it, or what anyone wrote. Photos, a video or a document from
// the request: a thumbnail at the right, the row's only control; once every one has ended, a last line says so
// (BR-PTS-241, 242), never who removed it or why.

const THUMB = { size: 48, radius: 8 } as const;
/** Line 1's height: the day, the dot and the rule's name share it. */
const LINE = 21;
const DOT = 8;
/** Between moments of the same day, and between days. */
const SAME_DAY_GAP = 16;
const NEW_DAY_GAP = 24;

/**
 * One card holding a run of moments (My strengths' latest 5, or one month on the Moments page): its rail ends at its last
 * dot. `withYear`: "21 Dec 2025" for another year (My strengths only).
 */
export default function MomentTimeline({ teacherId, moments, isOwner, withYear }: {
  teacherId: string; moments: readonly StrengthMoment[]; isOwner: boolean; withYear: boolean;
}) {
  return (
    <ul style={{ ...card, listStyle: 'none', margin: 0, padding: 16 }}>
      {moments.map((m, i) => {
        const next = moments[i + 1];
        return (
          <MomentRow key={m.id} teacherId={teacherId} m={m} isOwner={isOwner} withYear={withYear}
            firstOfDay={moments[i - 1]?.date !== m.date}
            gapAfter={!next ? null : next.date === m.date ? SAME_DAY_GAP : NEW_DAY_GAP} />
        );
      })}
    </ul>
  );
}

/** `gapAfter`: the space to the next moment, which the rail crosses; null on the last, where the rail stops. */
function MomentRow({ teacherId, m, isOwner, withYear, firstOfDay, gapAfter }: {
  teacherId: string; m: StrengthMoment; isOwner: boolean; withYear: boolean; firstOfDay: boolean; gapAfter: number | null;
}) {
  const files = m.files ?? [];
  const day = momentDay(m.date, withYear, malaysiaDay(new Date()));
  const time = momentTime(m.at);
  const who = momentWho(m, isOwner);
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
      <time dateTime={m.at ?? m.date} style={{ display: 'block', minWidth: 0 }}>
        {firstOfDay
          ? <span style={{ display: 'block', fontWeight: 700, color: '#334155', lineHeight: `${LINE}px` }}>{day}{time && <span style={SR_ONLY}>, </span>}</span>
          : <span style={{ display: 'block', height: LINE }}><span style={SR_ONLY}>{day}{time ? ', ' : ''}</span></span>}
        {time && <span style={{ display: 'block', marginTop: 4, lineHeight: '18px', fontSize: 12, color: RC.muted, fontVariantNumeric: 'tabular-nums' }}>{time}</span>}
      </time>
      <span aria-hidden style={{ position: 'relative', width: DOT, height: DOT, marginTop: (LINE - DOT) / 2, borderRadius: '50%', background: RC.accent }} />
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, minWidth: 0 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 15, fontWeight: 600, lineHeight: `${LINE}px`, color: RC.text, overflowWrap: 'anywhere' }}>{m.rule}</span>
          <CoreValuesLine values={m.values} />
          {who && <span style={{ display: 'block', marginTop: 2, color: RC.muted, overflowWrap: 'anywhere' }}>{who}</span>}
          {allGone(files) && <span style={{ display: 'block', marginTop: 2, color: RC.muted }}>{goneText(files)}</span>}
        </div>
        <MomentFiles teacherId={teacherId} moment={m} look={THUMB} isOwner={isOwner} withYear={withYear} />
      </div>
    </li>
  );
}
