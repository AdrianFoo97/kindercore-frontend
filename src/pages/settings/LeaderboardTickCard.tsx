import { FormSwitch } from '../../components/common/FormRow.js';
import type { Teacher } from '../../types/index.js';

// The staff record's Leaderboard switch (FB-102, ADR 0042), a bare row under Employment: whether they're on the
// Leaderboard. The server says who may change it (`onLeaderboardRefusal`); this only words it. Points and rewards work
// either way.

type Refusal = Teacher['onLeaderboardRefusal'];

const WHY: Record<NonNullable<Refusal>, string> = {
  own: 'Someone else in whole-school HR changes this for you.',
  notWholeSchool: 'Only whole-school HR changes this.',
};

export default function LeaderboardTick({ on, onChange, refusal, isMobile }: {
  on: boolean; onChange: (on: boolean) => void; refusal: Refusal; isMobile: boolean;
}) {
  return (
    <FormSwitch on={on} onChange={onChange} title="Show on the Leaderboard" trailing={isMobile} disabled={!!refusal}
      hint={`Ranked with colleagues by happiness points earned. ${refusal ? WHY[refusal] : 'Happiness points and rewards work either way.'}`} />
  );
}
