// Link previews (WhatsApp, Facebook…) are read from the page's HTML without running the app, so every link shows
// index.html's card. The enquiry link parents get (/enquiry) has its own: the build writes enquiry.html — the same page
// with the enquiry card's tags — and public/.htaccess serves it for /enquiry. Used by vite.config.ts at build time.
// Pure, unit-tested.

export interface PreviewCard { title: string; description?: string; image: string; alt: string }

/** The enquiry link's card (user's banner and title, 2026-11-30). */
export const ENQUIRY_CARD: PreviewCard = {
  title: '入学咨询预约表格',
  description: '开启孩子的快乐学习之旅 · 立即填写咨询表格',
  image: '/share-enquiry.jpg',
  alt: 'Ten Toes Preschool — 入学咨询预约表格',
};

const TAG = {
  'og:title': /(<meta property="og:title" content=")[^"]*(")/,
  'og:image': /(<meta property="og:image" content=")[^"]*(")/,
  'og:image:alt': /(<meta property="og:image:alt" content=")[^"]*(")/,
} as const;

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** The preview tags `withPreviewCard` replaces that this page doesn't have (the build fails on any). */
export const missingPreviewTags = (html: string): string[] =>
  (Object.keys(TAG) as (keyof typeof TAG)[]).filter(name => !TAG[name].test(html));

/**
 * index.html with `card`'s preview tags instead: og:title, og:image (same site address as the original), og:image:alt,
 * and og:description (added when the card has one). Everything else is unchanged. Values go in as plain text (replacer
 * functions, so a "$" in a card is never read as a replacement pattern).
 */
export function withPreviewCard(html: string, card: PreviewCard): string {
  const site = html.match(/<meta property="og:image" content="([^"]*?)\/[^/"]*"/)?.[1] ?? '';
  const put = (value: string) => (_: string, open: string, close: string) => open + value + close;
  let out = html
    .replace(TAG['og:title'], put(escape(card.title)))
    .replace(TAG['og:image'], put(site + card.image))
    .replace(TAG['og:image:alt'], put(escape(card.alt)));
  if (card.description) {
    const description = `\n    <meta property="og:description" content="${escape(card.description)}" />`;
    out = out.replace(/<meta property="og:title" content="[^"]*" \/>/, tag => tag + description);
  }
  return out;
}
