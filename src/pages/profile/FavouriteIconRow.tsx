import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronRight } from '@fortawesome/free-solid-svg-icons';
import IconChoices from '../../components/common/IconChoices.js';
import { MY_ICON_KEY, useMyIcon } from '../../components/common/MyAvatar.js';
import { useToast } from '../../components/common/Toast.js';
import { ICON_ACCENT_VIOLET } from '../../components/common/iconChoiceStyles.js';
import { saveMyIcon } from '../../api/profilePhoto.js';
import { FAVOURITE_ICONS, FAVOURITE_ICONS_PER_ROW, favouriteIconOf } from '../../constants/favouriteIcons.js';

// My Profile → "Favourite icon" (UI-CONVENTIONS §5; ADR 0078): the icon on their Home card. One button row; the picker
// saves on pick — the row and Home show the new icon at once, and a failure puts the old one back with a toast. Only in
// their own app (View Staff App is read-only), so the caller leaves it out there.

const C = { label: '#334155', muted: '#64748b', accent: ICON_ACCENT_VIOLET };

export default function FavouriteIconRow({ phone }: { phone: boolean }) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { data: key } = useMyIcon();
  const [open, setOpen] = useState(false);
  const row = useRef<HTMLButtonElement>(null);
  const shown = favouriteIconOf(key);
  // Until the saved icon is known (loading, or it couldn't be read), only the label and chevron, and the row is off —
  // never a seedling shown as chosen that then swaps.
  const known = key !== undefined;

  const save = useMutation({
    mutationFn: saveMyIcon,
    onMutate: async next => {
      await qc.cancelQueries({ queryKey: MY_ICON_KEY }); // a read still on its way must not put the old icon back
      const before = qc.getQueryData<string>(MY_ICON_KEY);
      qc.setQueryData(MY_ICON_KEY, next);
      return { before };
    },
    onSuccess: saved => qc.setQueryData(MY_ICON_KEY, saved),
    onError: (_e, _next, ctx) => {
      qc.setQueryData(MY_ICON_KEY, ctx?.before);
      showToast('Couldn’t save your icon.', 'error');
    },
  });

  const close = (refocus: boolean) => { setOpen(false); if (refocus) row.current?.focus(); };
  const choose = (next: string) => {
    close(true);
    if (next !== key) save.mutate(next);
  };

  return (
    <>
      <button ref={row} type="button" onClick={() => (open ? close(false) : setOpen(true))}
        disabled={!known || save.isPending} aria-busy={save.isPending || undefined}
        aria-label={known ? `Favourite icon, ${shown.label}` : 'Favourite icon'} aria-haspopup={phone ? 'dialog' : 'listbox'} aria-expanded={open}
        style={{
          display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 52, padding: '14px 16px', border: 'none',
          background: 'none', textAlign: 'left', fontFamily: 'inherit', cursor: !known || save.isPending ? 'default' : 'pointer',
        }}>
        {/* The glyph's 16-wide slot is kept while loading, so the label doesn't move when the icon arrives. */}
        <span aria-hidden style={{ width: 16, flexShrink: 0, display: 'inline-flex', justifyContent: 'center', color: C.accent }}>
          {known && <FontAwesomeIcon icon={shown.icon} />}
        </span>
        <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 700, color: C.label }}>Favourite icon</span>
        {known && <span style={{ fontSize: 14, color: C.muted, whiteSpace: 'nowrap' }}>{shown.label}</span>}
        <FontAwesomeIcon icon={faChevronRight} aria-hidden style={{ fontSize: 12, color: C.muted }} />
      </button>
      {open && (
        <IconChoices anchor={row} options={FAVOURITE_ICONS} perRow={FAVOURITE_ICONS_PER_ROW} chosen={shown.key}
          title="Icon for your Home card" phone={phone} accent="violet" onChoose={choose} onClose={close} />
      )}
    </>
  );
}
