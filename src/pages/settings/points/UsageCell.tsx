import { fmtDay } from '../../rewards/rewardsUi.js';
import type { PointsUsage } from '../../../api/points.js';
import { C, times, type PointsItemKind } from './pointsSettings.js';

const VERB: Record<PointsItemKind, string> = { rule: 'given', reward: 'redeemed' };

/** "Last given 3 Mar 2025" when there were none in 12 months, or "Never given" (BR-PTS-208). */
const notLately = (kind: PointsItemKind, { lastOn }: PointsUsage): string =>
  (lastOn ? `Last ${VERB[kind]} ${fmtDay(lastOn)}` : `Never ${VERB[kind]}`);

/** How often it's used, in the table: "17 times" over "Last 17 Dec". Always neutral — unused isn't an error. */
export function UsageCell({ kind, usage }: { kind: PointsItemKind; usage: PointsUsage | undefined }) {
  if (!usage) return <>—</>;
  if (!usage.last12Months) return <span style={{ color: C.muted }}>{notLately(kind, usage)}</span>;
  return (
    <>
      {times(usage.last12Months)}
      <div style={{ marginTop: 2, fontSize: 12, color: C.muted }}>Last {fmtDay(usage.lastOn!)}</div>
    </>
  );
}

/** The same in a row's line of facts: "Given 17 times", "last 17 Dec". */
export function usageFacts(kind: PointsItemKind, usage: PointsUsage | undefined): string[] {
  if (!usage) return [];
  if (!usage.last12Months) return [notLately(kind, usage)];
  const verb = VERB[kind];
  return [`${verb[0].toUpperCase()}${verb.slice(1)} ${times(usage.last12Months)}`, `last ${fmtDay(usage.lastOn!)}`];
}
