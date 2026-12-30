import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import {
  faBullhorn, faChildren, faDoorOpen, faFlagCheckered, faSackDollar, faStar, faTag,
} from '@fortawesome/free-solid-svg-icons';

// A notice kind's icon, by the Font Awesome name the server sends with it (ADR 0075: the kinds and their looks are fixed
// in the server's code — noticeKinds.logic NOTICE_KINDS; this only draws them).

const ICONS: Record<string, IconDefinition> = {
  faBullhorn, faChildren, faStar, faDoorOpen, faSackDollar, faFlagCheckered,
};

/** The icon to draw — a plain tag for a name this app can't draw (never a crash). */
export const noticeIcon = (name: string): IconDefinition => ICONS[name] ?? faTag;
