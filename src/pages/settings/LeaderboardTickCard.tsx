import { FormSwitch } from '../../components/common/FormRow.js';
import type { Teacher } from '../../types/index.js';

// The staff record's "Points & rewards" card (FB-102, ADR 0042): whether they're on the Leaderboard. The server says who
// may change it (`onLeaderboardRefusal`); this only words it. Points and rewards work either way.

type Refusal = Teacher['onLeaderboardRefusal'];

const WHY: Record<NonNullable<Refusal>, string> = {
  own: 'Someone else in whole-school HR changes this for you.',
  notWholeSchool: 'Only whole-school HR changes this.',
};

export default function LeaderboardTickCard({ on, onChange, refusal, isMobile, card, title }: {
  on: boolean; onChange: (on: boolean) => void; refusal: Refusal; isMobile: boolean;
  /** The page's card and section-title styles. */
  card: React.CSSProperties; title: React.CSSProperties;
}) {
  return (
    <div style={card}>
      <h2 style={title}>Points & rewards</h2>
      <FormSwitch on={on} onChange={onChange} title="Show on the Leaderboard" trailing={isMobile} disabled={!!refusal}
        hint={`Ranked with colleagues by points earned. ${refusal ? WHY[refusal] : 'Points and rewards work either way.'}`} />
    </div>
  );
}
