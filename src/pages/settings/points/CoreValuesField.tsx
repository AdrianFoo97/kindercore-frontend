import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCircleInfo } from '@fortawesome/free-solid-svg-icons';
import { fetchSettings } from '../../../api/settings.js';
import MultiSearchSelect from '../../../components/common/MultiSearchSelect.js';
import { useIsMobile } from '../../../hooks/useIsMobile.js';
import { usePermissions } from '../../../hooks/usePermissions.js';
import type { CoreValue } from '../../../types/index.js';
import { joinNames, readCoreValues } from '../../../utils/coreValues.js';
import { listLinkBtn } from '../orderedList/orderedListStyles.js';
import { Field, problemLine, quietLine } from './PointsFields.js';
import { C } from './pointsSettings.js';

/**
 * The core values an earning rule is linked to: optional, several allowed, only from the company's list (BR-PTS-152 to
 * 155). When there's nothing to pick from, the field stays in place, off, and says why. `removed`: names the server just
 * refused because they're no longer in the list.
 */
export default function CoreValuesField({ picked, onChange, removed }: {
  picked: CoreValue[]; onChange: (picked: CoreValue[]) => void; removed: string[];
}) {
  const { isMobile } = useIsMobile();
  const { isAdmin } = usePermissions();
  const { data: settings, isPending, isFetching, refetch } = useQuery({ queryKey: ['settings'], queryFn: fetchSettings });
  const values = settings ? readCoreValues(settings.company_core_values) : null;
  // What's picked always shows, also while the list is loading or couldn't be read.
  const options = [...(values ?? []), ...picked.filter(p => !values?.some(v => v.id === p.id))];
  const names = options.filter(o => picked.some(p => p.id === o.id)).map(o => o.name);

  let line: ReactNode = null;
  if (removed.length) {
    line = (
      <span role="alert" style={problemLine(C.red)}>
        {removed.map(n => `“${n}”`).join(', ')} {removed.length === 1 ? 'was' : 'were'} removed from the core values. Choose again.
      </span>
    );
  } else if (!values && !isPending) {
    line = (
      <span style={{ ...quietLine, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span role="alert">Couldn’t load the core values.</span>
        <button type="button" onClick={() => void refetch()} disabled={isFetching} style={listLinkBtn(isMobile)}>Retry</button>
      </span>
    );
  } else if (values && options.length === 0) {
    line = (
      <span style={quietLine}>
        <FontAwesomeIcon icon={faCircleInfo} style={{ fontSize: 12, marginRight: 4 }} />
        No core values yet. {isAdmin
          ? <>Add them in <Link to="/settings/company" target="_blank" rel="noopener" style={{ color: C.accent, fontWeight: 600 }}>Settings → Company</Link>.</>
          : 'An admin adds them in Settings → Company.'}
      </span>
    );
  } else if (names.length > 2) {
    // The closed box only says "Kindness and 2 others".
    line = <span style={{ ...quietLine, color: C.body, overflowWrap: 'anywhere' }}>{joinNames(names)}</span>;
  }

  return (
    <Field label="Core values (optional)" hint="Staff see these with the rule." problem={line}>
      {a11y => (
        <MultiSearchSelect id={a11y.id} describedBy={a11y['aria-describedby']} compact disabled={!values || options.length === 0}
          options={options.map(o => ({ value: o.id, label: o.name }))} values={picked.map(p => p.id)}
          onChange={ids => onChange(options.filter(o => ids.includes(o.id)))}
          placeholder={isPending ? 'Loading…' : 'Choose core values'} noMatches="No core values match." />
      )}
    </Field>
  );
}
