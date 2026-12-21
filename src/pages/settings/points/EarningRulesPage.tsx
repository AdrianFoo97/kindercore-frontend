import { useQuery } from '@tanstack/react-query';
import { fetchAllEarningRules, requestLimitText, type ManagedEarningRule } from '../../../api/points.js';
import CoreValuesLine from '../../../components/common/CoreValuesLine.js';
import { resolveRuleIcon } from '../../../constants/pointsMeta.js';
import { joinNames } from '../../../utils/coreValues.js';
import { byMostPoints } from '../../../utils/pointsOrder.js';
import { SR_ONLY } from '../../../utils/srOnly.js';
import PointsItemList from './PointsItemList.js';
import { UsageCell, usageFacts } from './UsageCell.js';
import { C, itemsQuery } from './pointsSettings.js';

const pointsOf = (r: ManagedEarningRule) => `${r.amount.toLocaleString('en-MY')} pts`;
const valueNames = (r: ManagedEarningRule) => (r.coreValues ?? []).map(v => v.name);
const NoCoreValue = () => <span style={{ color: C.muted }}>No core value</span>;

/** Settings → Earning rules: what staff earn points for, how many, and how often each is given — on or off (BR-PTS-139, 207). */
export default function EarningRulesPage() {
  const query = useQuery({ ...itemsQuery('rule'), queryFn: fetchAllEarningRules });
  return (
    <PointsItemList<ManagedEarningRule> kind="rule" query={query} staffOrder={byMostPoints}
      allOffNote="Every rule is off, so staff see no ways to earn."
      icon={r => resolveRuleIcon(r.icon)} description={r => r.description}
      columns={[
        { label: 'Core values', width: 200, cell: r => <CoreValuesCell names={valueNames(r)} /> },
        { label: 'Points', width: 96, right: true, cell: r => <span style={{ fontWeight: 600, color: C.text }}>{pointsOf(r)}</span> },
        { label: 'Given in 12 months', width: 160, cell: r => <UsageCell kind="rule" usage={r.usage} /> },
      ]}
      facts={r => [pointsOf(r), ...usageFacts('rule', r.usage)]}
      extraLine={r => (valueNames(r).length
        ? <CoreValuesLine names={valueNames(r)} />
        : <div style={{ marginTop: 4, fontSize: 13 }}><NoCoreValue /></div>)}
      lastLine={r => r.staffCanRequest
        ? <div style={{ marginTop: 4, fontSize: 12, color: C.muted }}>Staff can request it · {requestLimitText(r.requestLimit)}</div>
        : null} />
  );
}

/** The first two names, then "+1 more" — all of them on hover and to a screen reader. */
function CoreValuesCell({ names }: { names: string[] }) {
  if (names.length === 0) return <NoCoreValue />;
  if (names.length <= 2) return <>{joinNames(names)}</>;
  return (
    <span title={names.join(' · ')}>
      <span aria-hidden>{joinNames(names.slice(0, 2))} +{names.length - 2} more</span>
      <span style={SR_ONLY}>{names.join(', ')}</span>
    </span>
  );
}
