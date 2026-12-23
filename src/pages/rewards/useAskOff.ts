import { useQuery } from '@tanstack/react-query';
import { fetchEarningRules } from '../../api/points.js';
import { useDelayedFlag } from '../../hooks/useDelayedFlag.js';
import { onlyOwnerCanUse } from './rewardsUi.js';

/**
 * Why "Request points" is off, or null when it's on (UI-CONVENTIONS §5): someone else's page, the rules still loading
 * ('' for the first 250 ms, so a fast load never flashes "Loading…") or failed, or no rule allows it.
 */
export function useAskOff(isOwner: boolean, ownerName: string | null | undefined): string | null {
  const rules = useQuery({ queryKey: ['points-rules'], queryFn: fetchEarningRules });
  const slow = useDelayedFlag(rules.isLoading);
  if (!isOwner) return onlyOwnerCanUse(ownerName);
  if (rules.isLoading) return slow ? 'Loading…' : '';
  if (!rules.data) return 'Couldn’t load the earning rules.';
  return rules.data.some(r => r.active && (r.staffCanRequest || r.staffCanRequestSelf)) ? null : 'No earning rule allows nominations yet.';
}
