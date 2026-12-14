import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchSettings } from '../../api/settings.js';
import { ENROLMENT_NEWS_SETTING, enrolmentNewsOn } from '../../api/schoolNews.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { todayInMalaysia } from '../../utils/malaysiaDate.js';
import { SR_ONLY } from '../../utils/srOnly.js';
import { isOldStart } from './announceRules.js';

// Enrolling a child: whether to tell the staff (school news, BR-NB-72 to 75). On Enroll Student, Add Student and add sibling.

const TITLE = 'Announce the good news to staff';
const OLD_DAY = 'The first day is more than 30 days ago.';

type AnnounceChoice = { announce: boolean; newsOff: boolean; oldStart: boolean; touched: boolean; setAnnounce: (v: boolean) => void };

/** The tick: follows the first day until the admin sets it themselves. Keep it in the form, not a tab — a tab forgets it when left. */
export function useAnnounceChoice(firstDay: string): AnnounceChoice {
  const { data: settings } = useQuery({ queryKey: ['settings'], queryFn: fetchSettings });
  const [choice, setChoice] = useState<boolean | null>(null);
  const newsOff = !enrolmentNewsOn((settings as Record<string, unknown> | undefined)?.[ENROLMENT_NEWS_SETTING]);
  const oldStart = isOldStart(firstDay, todayInMalaysia());
  return { announce: !newsOff && (choice ?? !oldStart), newsOff, oldStart, touched: choice !== null, setAnnounce: setChoice };
}

function helperText({ newsOff, oldStart, touched }: AnnounceChoice): string {
  if (newsOff) return `School news is off in Settings → Students.${oldStart ? ` ${OLD_DAY}` : ''}`;
  if (oldStart) return touched ? OLD_DAY : 'Left unticked because the first day is more than 30 days ago.';
  return 'Staff see the programme, age group and first day, not the child’s name.';
}

export default function AnnounceToStaff({ choice }: { choice: AnnounceChoice }) {
  const { announce, newsOff, oldStart, touched, setAnnounce } = choice;
  const { isMobile } = useIsMobile();
  const [focused, setFocused] = useState(false);
  const id = useId();
  const helper = helperText(choice);
  const box = isMobile ? 20 : 16;
  return (
    <div style={{ position: 'relative' }}>
      <label title={newsOff ? helper : undefined} style={{
        display: 'flex', alignItems: 'flex-start', gap: 8, borderRadius: 4, cursor: newsOff ? 'default' : 'pointer', lineHeight: 1.4,
        ...(isMobile ? { minHeight: 70, padding: '8px 0', boxSizing: 'border-box' } : {}),
        outline: focused ? '2px solid #6366f1' : 'none', outlineOffset: 2,
      }}>
        <input type="checkbox" checked={announce} disabled={newsOff} onChange={e => setAnnounce(e.target.checked)}
          aria-labelledby={`${id}-title`} aria-describedby={`${id}-helper`}
          onFocus={e => setFocused(e.currentTarget.matches(':focus-visible'))} onBlur={() => setFocused(false)}
          style={{ width: box, height: box, margin: '1px 0 0', flexShrink: 0, accentColor: '#5a67d8', cursor: 'inherit' }} />
        <span>
          <span id={`${id}-title`} style={{ display: 'block', fontSize: 13, fontWeight: 600, color: newsOff ? '#64748b' : '#0f172a' }}>{TITLE}</span>
          <span id={`${id}-helper`} style={{ display: 'block', marginTop: 2, fontSize: 12, fontWeight: 400, color: '#64748b' }}>{helper}</span>
        </span>
      </label>
      <span role="status" style={SR_ONLY}>
        {oldStart && (newsOff || touched ? OLD_DAY : `${TITLE} is unticked, because the first day is more than 30 days ago.`)}
      </span>
    </div>
  );
}
