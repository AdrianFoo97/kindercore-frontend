// What every phone pop-up shares (UI-CONVENTIONS §5 "Phone pop-ups: centred, or a page — never a bottom sheet"): the
// dimmed backdrop that centres the card, 16 px from the screen's edges (or the safe area where that's larger — notch,
// home bar), the card's height limit, and the entrance — a fade with a slight scale (transform / opacity only), none
// with reduced motion. Used by FormModal, IconChoices, RowMenu and the staff app's info pop-ups.
import type { CSSProperties } from 'react';

/** Put `<style>{PHONE_POPUP_CSS}</style>` inside the pop-up; give the backdrop `PHONE_POPUP_BACKDROP_CLASS` and the card `PHONE_POPUP_CLASS`. */
export const PHONE_POPUP_CSS = '@keyframes kcPopFade{from{opacity:0}to{opacity:1}}@keyframes kcPopIn{from{opacity:0;transform:scale(0.96)}to{opacity:1;transform:none}}'
  + '.kc-popup-backdrop{animation:kcPopFade 160ms ease-out}.kc-popup{animation:kcPopIn 200ms cubic-bezier(0.2,0.8,0.2,1)}'
  + '@media (prefers-reduced-motion: reduce){.kc-popup-backdrop,.kc-popup{animation:none}}';
export const PHONE_POPUP_BACKDROP_CLASS = 'kc-popup-backdrop';
export const PHONE_POPUP_CLASS = 'kc-popup';

const EDGE_TOP = 'max(16px, env(safe-area-inset-top))';
const EDGE_BOTTOM = 'max(16px, env(safe-area-inset-bottom))';
/** The backdrop's padding: the card's gap to each edge of the screen. */
export const PHONE_POPUP_PADDING = `${EDGE_TOP} max(16px, env(safe-area-inset-right)) ${EDGE_BOTTOM} max(16px, env(safe-area-inset-left))`;

/** The backdrop: fixed over the screen, dimmed, the card centred in it. Pass the z-index the caller already used. */
export const phonePopupBackdrop = (zIndex: number): CSSProperties => ({
  position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.4)', zIndex, boxSizing: 'border-box',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  padding: PHONE_POPUP_PADDING,
});

/** The card never grows past the screen less its edges — its body scrolls inside instead. */
export const PHONE_POPUP_MAX_HEIGHT = `calc(100dvh - ${EDGE_TOP} - ${EDGE_BOTTOM})`;
