import { splitMonthTotal } from './noticeDisplay.js';

/** The strong text colour (both the Home card and the board use it for headings). */
const STRONG = '#0f172a';

/**
 * A school news post's text, with the month's count in bold, in the strong text colour (user, 2026-12-15: "the 2 should be
 * emphasized"; UI-CONVENTIONS §5 "The month's count in the text"). The last words are kept together, so "far!" never
 * sits alone on a line.
 */
export default function NewsBody({ body }: { body: string }) {
  const parts = splitMonthTotal(body);
  if (!parts) return <>{body}</>;
  const after = parts.after.replace(/ (\S+) (\S+)$/, '\u00a0$1\u00a0$2');
  return <>{parts.before}<strong style={{ fontWeight: 800, color: STRONG }}>{parts.total}</strong>{after}</>;
}
