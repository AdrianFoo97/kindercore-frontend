import { useId } from 'react';
import { faBell } from '@fortawesome/free-solid-svg-icons';
import LoadingSpinner from '../components/common/LoadingSpinner.js';
import { StaffStateCard } from '../components/common/StaffStateCard.js';
import StaffSwitchTrack from '../components/common/StaffSwitchTrack.js';
import { STAFF, STAFF_CARD, STAFF_H2 } from '../components/common/staffTheme.js';
import { groupByCategory, groupBySource } from '../components/common/notificationDisplay.js';
import type { NotificationEventSetting } from '../api/notifications.js';
import { RewardsFrame } from './rewards/rewardsUi.js';
import { SAVE_FAILED, useNotificationChoices } from './settings/NotificationSettingsPage.js';

// My profile → Notifications (/teachers/:id/settings/notifications): the same choices as everyone's notification
// settings (useNotificationChoices: a tap saves at once), in the staff look at every width — a heading over one white card
// per area, each notice a row with a switch. Where a notice comes from is named only when there is more than one place.

export default function TeacherNotificationSettingsPage() {
  const { data, isError, refetch, on, toggle, failed } = useNotificationChoices();

  return (
    <RewardsFrame title="Notifications">
      {isError && !data ? (
        <StaffStateCard tone="error" title="Couldn’t load your notification settings." action={{ label: 'Retry', onClick: () => void refetch() }} />
      ) : !data || !on ? (
        <LoadingSpinner delay={250} />
      ) : data.events.length === 0 ? (
        <StaffStateCard icon={faBell} title="None of your roles come with notifications yet." />
      ) : (
        <>
          {failed && <p role="alert" style={{ margin: '-4px 2px 16px', fontSize: 13, fontWeight: 600, color: STAFF.errorText, lineHeight: 1.45 }}>{SAVE_FAILED}</p>}
          <Groups events={data.events} on={on} toggle={toggle} />
        </>
      )}
    </RewardsFrame>
  );
}

function Groups({ events, on, toggle }: { events: NotificationEventSetting[]; on: Set<string>; toggle: (kind: string) => void }) {
  const sources = new Set(groupBySource(events).map(g => g.label));
  const nameSources = sources.size > 1;
  return (
    <div style={{ display: 'grid', gap: 24 }}>
      {groupByCategory(events).map(g => (
        <section key={g.category} aria-labelledby={`cat-${g.category}`}>
          <h2 id={`cat-${g.category}`} style={{ ...STAFF_H2, margin: '0 2px 12px' }}>{g.category}</h2>
          <div style={STAFF_CARD}>
            {groupBySource(g.events).map((src, si) => (
              <div key={src.label} style={{ borderTop: si ? `1px solid ${STAFF.hairline}` : 'none' }}>
                {nameSources && <p style={{ margin: 0, padding: '16px 16px 0', fontSize: 13, fontWeight: 700, color: STAFF.dusk }}>{src.label}</p>}
                {src.events.map((e, i) => (
                  <SwitchRow key={e.kind} title={e.label} description={e.description} on={on.has(e.kind)} divided={i > 0} onToggle={() => toggle(e.kind)} />
                ))}
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/** One notice: the whole row is the switch — its name and what it's for, the track at the right (on: violet, the thumb over). */
function SwitchRow({ title, description, on, divided, onToggle }: { title: string; description: string; on: boolean; divided: boolean; onToggle: () => void }) {
  const titleId = useId();
  const descId = useId();
  return (
    <button
      type="button" role="switch" aria-checked={on} aria-labelledby={titleId} aria-describedby={descId} onClick={onToggle}
      className="kc-press-row kc-hover-tint kc-focus-in"
      style={{
        display: 'flex', alignItems: 'center', gap: 16, width: '100%', minHeight: 64, padding: '12px 16px', boxSizing: 'border-box',
        background: 'none', border: 'none', borderTop: divided ? `1px solid ${STAFF.hairline}` : 'none', textAlign: 'left',
        fontFamily: 'inherit', cursor: 'pointer',
      }}
    >
      <span style={{ flex: 1, minWidth: 0 }}>
        <span id={titleId} style={{ display: 'block', fontSize: 15, fontWeight: 700, color: STAFF.plum, lineHeight: 1.3 }}>{title}</span>
        <span id={descId} style={{ display: 'block', marginTop: 2, fontSize: 13, color: STAFF.dusk, lineHeight: 1.35 }}>{description}</span>
      </span>
      <StaffSwitchTrack on={on} />
    </button>
  );
}
