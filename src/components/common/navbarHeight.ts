/** Height of the admin menu bar (Navbar). Its own file, so pages and the app shell can use it without loading the Navbar. */
export const NAVBAR_HEIGHT = 50;

/** Just below whatever is stuck to the top: on a phone that bar's height incl. the status bar (`--sticky-top`, set by
 *  usePhonePageChrome: the admin bar, the Manager view's or the staff top bar), on a computer the Navbar. For side panels and floating bars fixed near the top. */
export const BELOW_TOP_BAR = `var(--sticky-top, ${NAVBAR_HEIGHT}px)`;
