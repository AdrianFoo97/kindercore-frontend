import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck, faCircleExclamation } from '@fortawesome/free-solid-svg-icons';

// What Settings → Company's cards share: the palette, the card / row styles, the Save bar and the problem line.

export const C = {
  primary: '#5a67d8', card: '#fff', text: '#1e293b',
  muted: '#94a3b8', border: '#e2e8f0', danger: '#ef4444',
};

// ── Save button ──────────────────────────────────────────────────────────────

export function SaveButton({ saving, saved, dirty, onSave, onCancel, error, blocked = false }: {
  saving: boolean; saved: boolean; dirty: boolean; onSave: () => void; onCancel: () => void; error: string;
  /** Something above can't be saved yet (it says what). */
  blocked?: boolean;
}) {
  if (!dirty && !error) return null;
  return (
    <>
      {error && <Problem style={{ margin: '8px 0 0' }}>{error}</Problem>}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
        <button onClick={onCancel} disabled={saving} style={st.cancelBtn}>Cancel</button>
        <button onClick={onSave} disabled={saving || blocked} style={{ ...(saved ? st.savedBtn : st.saveBtn), ...(blocked ? { background: '#cbd5e1', cursor: 'default' } : {}) }}>
          {saving ? 'Saving…' : saved ? <><FontAwesomeIcon icon={faCheck} style={{ marginRight: 6 }} />Saved</> : 'Save Changes'}
        </button>
      </div>
    </>
  );
}

/** What's wrong with a box, under it. */
export function Problem({ id, style, children }: { id?: string; style?: React.CSSProperties; children: React.ReactNode }) {
  return (
    <p id={id} role="alert" style={{ fontSize: 12, fontWeight: 600, color: '#b91c1c', lineHeight: 1.4, ...style }}>
      <FontAwesomeIcon icon={faCircleExclamation} style={{ fontSize: 11, marginRight: 5 }} />{children}
    </p>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

export const st: Record<string, React.CSSProperties> = {
  page: { padding: '28px 32px', background: '#f8fafc', minHeight: '100vh', fontFamily: 'system-ui, -apple-system, sans-serif', color: C.text },
  inner: { maxWidth: 960, margin: '0 auto' },
  heading: { fontSize: 22, fontWeight: 800, color: C.text, margin: '4px 0 0' },
  tabStrip: { display: 'flex', flexWrap: 'wrap' as const, gap: 2, borderBottom: `1px solid ${C.border}`, margin: '20px 0 20px' },
  tabBtn: {
    display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', fontSize: 13, fontWeight: 500,
    color: '#64748b', background: 'none', border: 'none', borderBottom: '2px solid transparent', borderRadius: '8px 8px 0 0',
    cursor: 'pointer', whiteSpace: 'nowrap' as const, fontFamily: 'inherit', transition: 'all 0.1s', marginBottom: -1,
  },
  tabBtnActive: { color: C.primary, fontWeight: 600, borderBottom: `2px solid ${C.primary}` },

  // Card
  card: {
    background: '#fff', border: '1px solid #eef0f4', borderRadius: 14, overflow: 'hidden',
    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04), 0 4px 16px rgba(15, 23, 42, 0.06)',
  },
  cardHeader: {
    padding: '14px 20px', borderBottom: '1px solid #f1f3f5',
  },
  cardTitle: { margin: 0, fontSize: 14, fontWeight: 700, color: '#1e293b' },
  cardSub: { margin: '3px 0 0', fontSize: 12, color: '#64748b' },
  cardBody: { padding: '16px 20px' },

  // Inputs
  textarea: {
    width: '100%', padding: '9px 12px', border: '1px solid #e2e8f0', borderRadius: 6,
    fontSize: 13, fontFamily: 'inherit', color: '#1e293b', background: '#fff',
    outline: 'none', boxSizing: 'border-box' as const, resize: 'vertical' as const, lineHeight: 1.5,
  },
  textInput: {
    padding: '7px 10px', border: '1px solid #e2e8f0', borderRadius: 6,
    fontSize: 13, fontFamily: 'inherit', color: '#1e293b', background: '#fff',
    outline: 'none', width: '100%', boxSizing: 'border-box' as const,
  },

  /** 16 px: iOS zooms into anything smaller. */
  phoneInput: { fontSize: 16, minHeight: 44 },

  // Save
  cancelBtn: {
    padding: '7px 16px', background: '#fff', color: '#64748b', border: '1px solid #e2e8f0',
    borderRadius: 6, cursor: 'pointer', fontSize: 13, fontWeight: 500,
  },
  saveBtn: {
    padding: '7px 20px', background: '#5a67d8', color: '#fff', border: 'none',
    borderRadius: 6, cursor: 'pointer', fontSize: 13, fontWeight: 600,
  },
  savedBtn: {
    padding: '7px 20px', background: '#5b9a6f', color: '#fff', border: 'none',
    borderRadius: 6, cursor: 'pointer', fontSize: 13, fontWeight: 600,
  },
};

export const rs: Record<string, React.CSSProperties> = {
  row: {
    display: 'flex', alignItems: 'center', gap: 8,
    padding: '6px 8px', background: '#fff',
    borderRadius: 5, border: '1px solid #eef0f3',
    minHeight: 32,
  },
  handle: { color: '#d4d4d8', fontSize: 12, cursor: 'grab', userSelect: 'none' as const, flexShrink: 0, width: 12, textAlign: 'center' as const },
  text: { flex: 1, fontSize: 13, color: '#334155' },
  actions: { display: 'flex', gap: 4, flexShrink: 0, marginLeft: 'auto' },
  actionBtn: {
    background: 'none', border: 'none', cursor: 'pointer', color: '#64748b',
    fontSize: 12, padding: 0, lineHeight: 1, borderRadius: 6,
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
  },
  actionOff: { color: '#cbd5e1', cursor: 'default' },
  detail: { fontSize: 12, color: '#64748b', display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' as const },
  addBtn: {
    padding: '7px 14px', background: '#fff', border: '1px solid #e2e8f0',
    borderRadius: 6, cursor: 'pointer', fontSize: 12, fontWeight: 600, color: '#475569',
    whiteSpace: 'nowrap' as const, flexShrink: 0,
  },
};
