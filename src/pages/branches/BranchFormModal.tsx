import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faMapLocationDot } from '@fortawesome/free-solid-svg-icons';
import FormModal from '../../components/common/FormModal.js';
import type { CompanyBranch } from '../../types/index.js';
import { mapsLinkFor } from '../../utils/mapsLink.js';
import OpeningHoursFields from './OpeningHoursFields.js';
import { hoursDraftOf, type HoursDraft } from './branchHours.js';
import { appliedBranch, branchFormProblem } from './branchForm.js';

// The Add branch / Edit branch pop-up (Settings → Company → Branches; BR-BRANCH-3). Name, address and opening hours
// in one place. Add / Done only changes the list on screen — the Branches card's Save writes it. Cancel / Escape
// leaves everything as it was.

const C = { label: '#334155', border: '#cbd5e1', accent: '#5a67d8', red: '#b91c1c' };

/** Opens the address being typed in Google Maps, to check it lands in the right place. Hidden while blank. */
function MapsCheckLink({ address }: { address: string }) {
  const href = mapsLinkFor(address);
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="maps-check"
      aria-label="Check this address on Google Maps" title="Check on Google Maps"
      style={{ width: 36, height: 36, flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', borderRadius: 8, color: C.accent, textDecoration: 'none' }}>
      <FontAwesomeIcon icon={faMapLocationDot} />
    </a>
  );
}

export default function BranchFormModal({ branch, onApply, onClose }: {
  /** null = a new branch. */
  branch: CompanyBranch | null;
  onApply: (b: CompanyBranch) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(branch?.name ?? '');
  const [address, setAddress] = useState(branch?.address ?? '');
  const [hours, setHours] = useState<HoursDraft>(() => hoursDraftOf(branch ?? {}));
  // A blank name / address is said in words once that field has been touched (a phone shows no tooltip).
  const [touched, setTouched] = useState({ name: false, address: false });
  const problem = branchFormProblem(name, address, hours);
  const fieldProblem = touched.name && !name.trim() ? 'Add the branch name.' : touched.address && !address.trim() ? 'Add the address.' : null;

  return (
    <FormModal
      title={branch ? 'Edit branch' : 'New branch'}
      onClose={onClose}
      primary={{ label: branch ? 'Done' : 'Add', disabled: !!problem, hint: problem ?? undefined, onClick: () => { onApply(appliedBranch(branch, name, address, hours)); onClose(); } }}
    >
      <style>{'.maps-check:hover { background: #eef2ff !important; }'}</style>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <label htmlFor="branch-name" style={labelStyle}>Name</label>
          {/* Focus Name only for a new branch — an edit is mostly about the hours, and a phone keyboard would cover them. */}
          <input id="branch-name" autoFocus={!branch} value={name} onChange={e => { setName(e.target.value); setTouched(t => ({ ...t, name: true })); }} style={inputStyle} />
        </div>
        <div>
          <label htmlFor="branch-address" style={labelStyle}>Address</label>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input id="branch-address" value={address} onChange={e => { setAddress(e.target.value); setTouched(t => ({ ...t, address: true })); }} style={inputStyle} />
            <MapsCheckLink address={address} />
          </div>
          {fieldProblem && <p role="alert" style={{ margin: '8px 0 0', fontSize: 12, color: C.red }}>{fieldProblem}</p>}
        </div>
        <div style={{ marginTop: 8 }}>
          <OpeningHoursFields value={hours} onChange={setHours} />
        </div>
      </div>
    </FormModal>
  );
}

const labelStyle: React.CSSProperties = { display: 'block', fontSize: 12, fontWeight: 600, color: C.label, marginBottom: 4 };
const inputStyle: React.CSSProperties = {
  width: '100%', minHeight: 36, padding: '6px 10px', fontSize: 14, border: `1px solid ${C.border}`, borderRadius: 8,
  fontFamily: 'inherit', color: '#0f172a', background: '#fff', boxSizing: 'border-box',
};
