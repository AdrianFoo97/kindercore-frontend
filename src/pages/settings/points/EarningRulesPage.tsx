import { useQuery } from '@tanstack/react-query';
import { fetchAllEarningRules, type PointsEarningRule } from '../../../api/points.js';
import { RULE_CATEGORY_META, resolveRuleIcon, type RuleCategory } from '../../../constants/pointsMeta.js';
import PointsItemList from './PointsItemList.js';
import { C } from './pointsSettings.js';
import { useDeletePointsItem } from './useDeletePointsItem.js';

const categoryOf = (r: PointsEarningRule) => (RULE_CATEGORY_META[r.category as RuleCategory] ?? RULE_CATEGORY_META.other).label;
const pointsOf = (r: PointsEarningRule) => `+${r.amount.toLocaleString('en-MY')} pts`;

/** Settings → Earning rules: what staff earn points for, and how many — live or not (BR-PTS-139). */
export default function EarningRulesPage() {
  const query = useQuery({ queryKey: ['points-rules', 'all'], queryFn: fetchAllEarningRules });
  const askDelete = useDeletePointsItem('rule');
  return (
    <PointsItemList<PointsEarningRule> kind="rule" query={query} onDelete={askDelete}
      icon={r => resolveRuleIcon(r.icon)} description={r => r.description}
      columns={[
        { label: 'Category', width: 160, cell: categoryOf },
        { label: 'Points', width: 140, right: true, cell: r => <span style={{ fontWeight: 600, color: C.text }}>{pointsOf(r)}</span> },
      ]}
      facts={r => `${pointsOf(r)} · ${categoryOf(r)}`} />
  );
}
