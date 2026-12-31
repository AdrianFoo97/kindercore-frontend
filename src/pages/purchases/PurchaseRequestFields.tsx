import type { ReactNode } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faCartShopping, faUser } from '@fortawesome/free-solid-svg-icons';
import type { PurchaseBuyer } from '../../api/purchaseRequests.js';
import { shopLinkProblem, type PurchaseDraft } from './purchaseDisplay.js';
import {
  FormColumns, OptionalMark, STAFF_FIELD_GAP, StaffChoiceTile, useStaffFormLook,
} from '../../components/common/staffForm.js';
import { STAFF } from '../../components/common/staffTheme.js';

const LINK_ERROR = '#b91c1c';

// The "request an item" fields — used by the teacher app's request page and
// the Shopping List's "Add item" pop-up, each with its own colours. The staff
// theme also takes the staff form's look (SPEC-forms §3); admin keeps its own.

export interface PurchaseFieldsTheme {
  text: string;
  muted: string;
  border: string;
  accent: string;
  accentSoft: string;
  /** The staff app's form look: its labels, fields and choice tiles. Left out (admin): today's look. */
  staff?: boolean;
}

export const TEACHER_PURCHASE_THEME: PurchaseFieldsTheme = {
  text: STAFF.plum, muted: STAFF.dusk, border: STAFF.chevron, accent: STAFF.violet, accentSoft: STAFF.lilacSoft, staff: true,
};
export const ADMIN_PURCHASE_THEME: PurchaseFieldsTheme = { text: '#0f172a', muted: '#64748b', border: '#e2e8f0', accent: '#5a67d8', accentSoft: '#eef2ff' };

const BUYER_OPTIONS: { key: PurchaseBuyer; label: string; hint: string; icon: IconDefinition }[] = [
  { key: 'SUPERVISOR', label: 'Help me buy it', hint: 'Goes on the shopping list', icon: faCartShopping },
  { key: 'SELF', label: 'I’ll buy it myself', hint: 'After approval — keep the receipt', icon: faUser },
];

interface Props {
  value: PurchaseDraft;
  onChange: (d: PurchaseDraft) => void;
  theme: PurchaseFieldsTheme;
  disabled?: boolean;
  /** Two columns (a wide staff screen): who, what and what for at the left; link, notes and `photos` at the right. */
  split?: boolean;
  /** The page's photos field, after Notes (the staff request page). */
  photos?: ReactNode;
}

export default function PurchaseRequestFields({ value, onChange, theme: t, disabled, split = false, photos }: Props) {
  const set = <K extends keyof PurchaseDraft>(key: K, v: PurchaseDraft[K]) => onChange({ ...value, [key]: v });
  const staffLook = useStaffFormLook();
  // A wrong shop link is a mistake, said under the field as it's typed (an older request's http link too).
  const linkWrong = shopLinkProblem(value.link);
  const label: React.CSSProperties = t.staff ? staffLook.label : { display: 'block', fontSize: 13, fontWeight: 700, color: t.text, marginBottom: 6 };
  const optional = t.staff ? <OptionalMark /> : <span style={{ fontWeight: 500, color: t.muted }}>(optional)</span>;
  const input: React.CSSProperties = t.staff ? staffLook.input : {
    width: '100%', boxSizing: 'border-box', padding: '11px 12px', fontSize: 15, borderRadius: 10,
    border: `1px solid ${t.border}`, background: '#fff', color: t.text, fontFamily: 'inherit', outline: 'none',
  };
  const textarea = (adminMinHeight: number): React.CSSProperties => (t.staff ? staffLook.textarea : { ...input, minHeight: adminMinHeight, resize: 'vertical' });

  const left = (
    <>
      <div>
        <span style={label}>Who’s buying it?</span>
        <div role="radiogroup" aria-label="Who’s buying it?" style={{ display: 'grid', gridTemplateColumns: t.staff ? 'repeat(2, minmax(0, 1fr))' : '1fr 1fr', gap: 8 }}>
          {BUYER_OPTIONS.map(o => {
            const on = value.buyer === o.key;
            if (t.staff) {
              return <StaffChoiceTile key={o.key} on={on} disabled={disabled} icon={o.icon} label={o.label} hint={o.hint} onClick={() => set('buyer', o.key)} />;
            }
            return (
              <button key={o.key} type="button" role="radio" aria-checked={on} disabled={disabled} onClick={() => set('buyer', o.key)} style={{
                display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 10, textAlign: 'left', fontFamily: 'inherit',
                border: `1.5px solid ${on ? t.accent : t.border}`, background: on ? t.accentSoft : '#fff', color: on ? t.accent : t.text,
                cursor: disabled ? 'default' : 'pointer', WebkitTapHighlightColor: 'transparent',
              }}>
                <FontAwesomeIcon icon={o.icon} style={{ fontSize: 14, width: 16, color: on ? t.accent : t.muted }} />
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 13.5, fontWeight: 700 }}>{o.label}</span>
                  <span style={{ display: 'block', fontSize: 11.5, color: t.muted, marginTop: 1 }}>{o.hint}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* What + how many share a row; "what for" gets the full width below — it's the part people explain. */}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ flex: '2 1 200px' }}>
          <label style={label} htmlFor="pr-item">What needs to be bought?</label>
          <input id="pr-item" style={input} value={value.item} disabled={disabled} maxLength={191}
            placeholder="e.g. Glue sticks" onChange={e => set('item', e.target.value)} />
        </div>
        <div style={{ flex: '1 1 110px' }}>
          <label style={label} htmlFor="pr-qty">How many?</label>
          <input id="pr-qty" style={input} value={value.quantity} disabled={disabled} maxLength={50}
            placeholder="e.g. 2 boxes" onChange={e => set('quantity', e.target.value)} />
        </div>
      </div>
      <div>
        <label style={label} htmlFor="pr-purpose">For which class / what for?</label>
        <textarea id="pr-purpose" style={textarea(84)} value={value.purpose} disabled={disabled}
          maxLength={191} placeholder={t.staff ? 'e.g. Sunflower class, art on Friday' : 'e.g. Sunflower class — art project on Friday, we ran out last week'}
          onChange={e => set('purpose', e.target.value)} />
      </div>
    </>
  );

  const right = (
    <>
      <div>
        <label style={label} htmlFor="pr-link">Shop link {optional}</label>
        <input id="pr-link" style={linkWrong && !t.staff ? { ...input, border: `1px solid ${LINK_ERROR}` } : input} value={value.link} disabled={disabled}
          maxLength={500} inputMode="url" aria-invalid={!!linkWrong} aria-describedby={linkWrong ? 'pr-link-error' : undefined}
          placeholder={t.staff ? 'https://…' : 'https://… so the right one gets bought'} onChange={e => set('link', e.target.value)} />
        {linkWrong && (
          <p id="pr-link-error" role="alert" style={{ margin: t.staff ? '8px 0 0' : '6px 0 0', fontSize: t.staff ? 13 : 12.5, fontWeight: 600, color: LINK_ERROR }}>
            {linkWrong}
          </p>
        )}
      </div>
      <div>
        <label style={label} htmlFor="pr-note">Notes {optional}</label>
        <textarea id="pr-note" style={textarea(74)} value={value.note} disabled={disabled}
          maxLength={2000} placeholder="Brand, colour, size, needed by…" onChange={e => set('note', e.target.value)} />
      </div>
      {photos}
    </>
  );

  return <FormColumns split={split} gap={t.staff ? STAFF_FIELD_GAP : 16} left={left} right={right} />;
}
