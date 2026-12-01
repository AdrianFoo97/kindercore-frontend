import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faClockRotateLeft, faEllipsisVertical, faEyeSlash, faPen, faThumbtack, faTrash } from '@fortawesome/free-solid-svg-icons';
import { deleteNotice, invalidateStaffNotices, pinNotice, withdrawNotice, type Notice } from '../../api/staffNotices.js';
import ConfirmDialog from '../../components/common/ConfirmDialog.js';
import DeleteDialog from '../../components/common/DeleteDialog.js';
import { useToast } from '../../components/common/Toast.js';
import { useIsMobile } from '../../hooks/useIsMobile.js';
import { STAFF_THEME, type NoticeTheme } from './NoticeParts.js';
import { plural } from './noticeDisplay.js';

// A notice's ⋯ menu for those who may post (design spec B): Edit, Pin, History, Withdraw…, Delete…. In the staff top bar on
// a phone (like a guide's); otherwise where the page puts it (the title row). Closes on a tap outside and on Escape.
// A withdrawn notice is read-only (BR-NB-21): no Edit or Pin — it's put back first (HRMS → Staff notices).

export function NoticeMenu({ n, base, onGone, admin = false, t = STAFF_THEME }: {
  n: Notice; base: string; onGone: () => void;
  /** HRMS: Edit is a button and the history is on the page, so the menu leaves them out; never in the staff top bar. */
  admin?: boolean;
  t?: NoticeTheme;
}) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { isMobile } = useIsMobile();
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState<'withdraw' | 'delete' | null>(null);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const inBar = isMobile && !admin;
  useEffect(() => { if (inBar) setSlot(document.getElementById('teacher-topbar-right-slot')); }, [inBar]);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);

  const done = (msg: string, leave: boolean) => { setAsking(null); showToast(msg); void invalidateStaffNotices(qc); if (leave) onGone(); };
  const fail = (e: unknown) => { setAsking(null); showToast(e instanceof Error ? e.message : 'Couldn’t save.', 'error'); };
  const pin = useMutation({ mutationFn: () => pinNotice(n.id, !n.pinnedFlag), onSuccess: () => done(n.pinnedFlag ? 'Unpinned' : 'Pinned', false), onError: fail });
  const withdraw = useMutation({ mutationFn: () => withdrawNotice(n.id), onSuccess: () => done('Notice withdrawn', true), onError: fail });
  const remove = useMutation({ mutationFn: () => deleteNotice(n.id), onSuccess: () => done('Notice deleted', true), onError: fail });

  const withdrawn = n.status === 'WITHDRAWN';
  const item = (icon: IconDefinition, label: string, onClick: () => void, danger = false) => (
    <button type="button" role="menuitem" onClick={() => { setOpen(false); onClick(); }} style={{
      display: 'flex', alignItems: 'center', gap: 10, width: '100%', minHeight: 44, padding: '0 12px', border: 'none', borderRadius: 8,
      background: 'transparent', color: danger ? '#b91c1c' : '#334155', fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', textAlign: 'left',
    }}><FontAwesomeIcon icon={icon} style={{ width: 14, color: danger ? '#b91c1c' : t.accent }} />{label}</button>
  );
  const confirmed = n.counts?.confirmed ?? 0;
  const menu = (
    <div ref={box} style={{ position: 'relative' }}>
      <button type="button" aria-label="More actions" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)} style={inBar ? {
        width: 36, height: 36, borderRadius: '50%', border: '1px solid rgba(255,255,255,0.32)', background: 'rgba(255,255,255,0.22)',
        backdropFilter: 'blur(22px) saturate(180%)', WebkitBackdropFilter: 'blur(22px) saturate(180%)', boxShadow: '0 2px 10px rgba(15,23,42,0.12)',
        color: '#334155', fontSize: 16, cursor: 'pointer',
      } : {
        width: 36, height: 36, borderRadius: 8, border: `1px solid ${t.border}`, background: '#fff', color: '#334155', fontSize: 15, cursor: 'pointer',
      }}><FontAwesomeIcon icon={faEllipsisVertical} /></button>
      {open && (
        <div role="menu" style={{
          position: 'absolute', top: '100%', right: 0, marginTop: 6, width: 200, background: '#fff', border: `1px solid ${t.border}`,
          borderRadius: 12, boxShadow: '0 8px 24px rgba(15,23,42,0.14)', zIndex: 60, padding: 4,
        }}>
          {!admin && !withdrawn && item(faPen, 'Edit', () => navigate(`${base}/${n.id}/edit`))}
          {!withdrawn && item(faThumbtack, n.pinnedFlag ? 'Unpin' : 'Pin to top', () => pin.mutate())}
          {!admin && item(faClockRotateLeft, 'History', () => navigate(`${base}/${n.id}/history`))}
          {!(admin && withdrawn) && <div style={{ height: 1, background: t.border, margin: '4px 0' }} />}
          {n.status === 'POSTED' && item(faEyeSlash, 'Withdraw…', () => setAsking('withdraw'))}
          {item(faTrash, 'Delete…', () => setAsking('delete'), true)}
        </div>
      )}
    </div>
  );
  return (
    <>
      {inBar ? (slot && createPortal(menu, slot)) : menu}
      {asking === 'withdraw' && (
        <ConfirmDialog title={`Withdraw “${n.title}”?`} confirmLabel="Withdraw" loading={withdraw.isPending}
          message="It comes off every staff member’s Notices. Its read list is kept; you can put it back from HRMS → Staff notices."
          onConfirm={() => withdraw.mutate()} onCancel={() => setAsking(null)} />
      )}
      {asking === 'delete' && (
        <DeleteDialog entityType="notice" entityName={n.title} title={`Delete “${n.title}”?`} actionLabel="Delete"
          consequence={n.status === 'DRAFT' ? 'This draft is removed for good.'
            : confirmed > 0 ? `${plural(confirmed, 'staff member', 'staff')} confirmed reading this. Deleting it removes that record for good. To keep it, withdraw instead.`
            : 'It’s removed for good, with its files and read list.'}
          onConfirm={() => remove.mutateAsync()} onCancel={() => setAsking(null)} />
      )}
    </>
  );
}
