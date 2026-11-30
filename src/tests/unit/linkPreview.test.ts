import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ENQUIRY_CARD, missingPreviewTags, withPreviewCard, type PreviewCard } from '../../utils/linkPreview';

// Link previews (WhatsApp, Facebook…) read the page's HTML without running the app. The enquiry link parents get
// (/enquiry) has its own card: the build copies index.html into enquiry.html with the enquiry card's tags
// (vite.config.ts), and fails if index.html has lost a tag it needs to replace.

const ROOT = resolve(__dirname, '../../..');
const realIndexHtml = () => readFileSync(resolve(ROOT, 'index.html'), 'utf8');

/** A page shaped like index.html, with the image at `site` + /share-card.png. */
const page = (site: string) => [
  '<!doctype html>',
  '<html lang="en">',
  '  <head>',
  '    <title>KinderTech</title>',
  '    <meta property="og:type" content="website" />',
  '    <meta property="og:site_name" content="Ten Toes Preschool" />',
  '    <meta property="og:title" content="Ten Toes Preschool" />',
  `    <meta property="og:image" content="${site}/share-card.png" />`,
  '    <meta property="og:image:width" content="1200" />',
  '    <meta property="og:image:height" content="630" />',
  '    <meta property="og:image:alt" content="Ten Toes Preschool logo" />',
  '    <meta name="twitter:card" content="summary_large_image" />',
  '  </head>',
  '  <body><div id="root"></div></body>',
  '</html>',
].join('\n');

const card: PreviewCard = { title: 'Enquiry form', description: 'Book a visit', image: '/share-enquiry.jpg', alt: 'Enquiry banner' };
const contentOf = (html: string, property: string) =>
  html.match(new RegExp(`<meta property="${property}" content="([^"]*)"`))?.[1];

describe('The enquiry link’s own preview card', () => {
  it('points the picture at the same site as the original — with a full site address', () => {
    const out = withPreviewCard(page('https://x.com'), card);
    expect(contentOf(out, 'og:image')).toBe('https://x.com/share-enquiry.jpg');
  });

  it('points the picture at the same site as the original — when the page has no site address', () => {
    const out = withPreviewCard(page(''), card);
    expect(contentOf(out, 'og:image')).toBe('/share-enquiry.jpg');
  });

  it('swaps in the card’s title, picture and picture description, and changes nothing else on the page', () => {
    const out = withPreviewCard(page('https://x.com'), card);
    const expected = page('https://x.com')
      .replace('<meta property="og:title" content="Ten Toes Preschool" />',
        '<meta property="og:title" content="Enquiry form" />\n    <meta property="og:description" content="Book a visit" />')
      .replace('https://x.com/share-card.png', 'https://x.com/share-enquiry.jpg')
      .replace('content="Ten Toes Preschool logo"', 'content="Enquiry banner"');
    expect(out).toBe(expected);
  });

  it('adds the description right after the title, only when the card has one', () => {
    const lines = withPreviewCard(page(''), card).split('\n');
    const title = lines.findIndex(l => l.includes('property="og:title"'));
    expect(lines[title + 1]).toBe('    <meta property="og:description" content="Book a visit" />');
    expect(lines.filter(l => l.includes('og:description'))).toHaveLength(1);

    const noDescription = withPreviewCard(page(''), { ...card, description: undefined });
    expect(noDescription).not.toContain('og:description');
    expect(withPreviewCard(page(''), { ...card, description: '' })).not.toContain('og:description');
  });

  it('writes quotes, ampersands and angle brackets in the card as safe text, so they can’t break the page', () => {
    const out = withPreviewCard(page(''), {
      title: 'Tom & Jerry "Kids" <Club>', description: 'Fees & "extras" <now>', image: '/share-enquiry.jpg', alt: 'A & B "C" <D>',
    });
    expect(contentOf(out, 'og:title')).toBe('Tom &amp; Jerry &quot;Kids&quot; &lt;Club>');
    expect(contentOf(out, 'og:description')).toBe('Fees &amp; &quot;extras&quot; &lt;now>');
    expect(contentOf(out, 'og:image:alt')).toBe('A &amp; B &quot;C&quot; &lt;D>');
    expect(out).not.toContain('"Kids"');
  });

  it('keeps a “$&” or “$1” in the card exactly as written — never read as a replacement pattern', () => {
    const out = withPreviewCard(page('https://x.com'), {
      title: 'Save $1 and $&', description: 'Pay $1 now $&', image: '/a$1b$&.jpg', alt: 'Price $1 $&',
    });
    expect(contentOf(out, 'og:title')).toBe('Save $1 and $&amp;');
    expect(contentOf(out, 'og:description')).toBe('Pay $1 now $&amp;');
    expect(contentOf(out, 'og:image')).toBe('https://x.com/a$1b$&.jpg');
    expect(contentOf(out, 'og:image:alt')).toBe('Price $1 $&amp;');
  });

  it('applies the enquiry card to the real index.html, keeping its site address placeholder', () => {
    const out = withPreviewCard(realIndexHtml(), ENQUIRY_CARD);
    expect(contentOf(out, 'og:title')).toBe('入学咨询预约表格');
    expect(contentOf(out, 'og:description')).toBe('开启孩子的快乐学习之旅 · 立即填写咨询表格');
    expect(contentOf(out, 'og:image')).toBe('%VITE_SITE_URL%/share-enquiry.jpg');
    expect(contentOf(out, 'og:image:alt')).toBe('Ten Toes Preschool — 入学咨询预约表格');
  });

  it('the enquiry card’s picture is in the site’s public files', () => {
    expect(existsSync(resolve(ROOT, 'public', ENQUIRY_CARD.image.replace(/^\//, '')))).toBe(true);
  });
});

describe('Checking a page has the tags the enquiry card replaces', () => {
  it('finds nothing missing in the real index.html', () => {
    expect(missingPreviewTags(realIndexHtml())).toEqual([]);
  });

  it('lists every tag the page doesn’t have', () => {
    expect(missingPreviewTags('<html><head></head></html>')).toEqual(['og:title', 'og:image', 'og:image:alt']);
    const noAlt = page('').replace(/\n.*og:image:alt.*/, '');
    expect(missingPreviewTags(noAlt)).toEqual(['og:image:alt']);
    const noTitle = page('').replace(/\n.*og:title.*/, '');
    expect(missingPreviewTags(noTitle)).toEqual(['og:title']);
  });

  it('doesn’t mistake og:image:alt or og:image:width for the og:image tag itself', () => {
    const noImage = page('').replace(/\n.*property="og:image" .*/, '');
    expect(noImage).toContain('og:image:width');
    expect(missingPreviewTags(noImage)).toEqual(['og:image']);
  });
});
