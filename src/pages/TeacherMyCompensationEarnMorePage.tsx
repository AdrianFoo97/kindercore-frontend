import { useParams } from 'react-router-dom';
import { MoneyQuests, useCompensationData } from './TeacherCompensationPage.js';
import { RewardsFrame } from './rewards/rewardsUi.js';

// Grow my pay (/teachers/:id/my-compensation/earn-more, from My pay's link card): only the ways to earn more, in the
// staff look (MoneyQuests look="staff"), in the staff frame — the same at every width.

export default function TeacherMyCompensationEarnMorePage() {
  const { id } = useParams<{ id: string }>();
  const { eligibility } = useCompensationData(id);
  return (
    <RewardsFrame title="Grow my pay">
      <MoneyQuests eligibility={eligibility} whenEmpty="say" titled={false} look="staff" />
    </RewardsFrame>
  );
}
