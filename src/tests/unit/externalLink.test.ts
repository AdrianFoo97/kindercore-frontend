import { describe, it, expect } from 'vitest';
import { HTTPS_LINK_PROBLEM, MAX_VIDEO_URL, isFullWebLink, isSafeExternalUrl, linkProblem, videoLinkProblem } from '../../utils/externalLink.js';

describe('Outside links — only safe ones open', () => {
  it('opens https links and refuses script, data and plain-http links', () => {
    expect(isSafeExternalUrl('https://drive.google.com/open?id=abc')).toBe(true);
    for (const bad of ['javascript:alert(1)', 'JavaScript:alert(1)', 'data:text/html,<script>alert(1)</script>', 'http://drive.google.com/x', 'not a url', ''])
      expect(isSafeExternalUrl(bad), bad).toBe(false);
  });

  it('says why a typed link can’t be kept — “Use a link that starts with https://” for an http one — and nothing for https or a blank field', () => {
    expect(HTTPS_LINK_PROBLEM).toBe('Use a link that starts with https://'); // the server's words (validators/webLink.ts)
    for (const bad of ['http://youtu.be/abc', 'javascript:alert(1)', 'youtu.be/abc']) expect(linkProblem(bad), bad).toBe(HTTPS_LINK_PROBLEM);
    for (const fine of ['https://youtu.be/abc', ' https://youtu.be/abc ', '', '   ']) expect(linkProblem(fine), JSON.stringify(fine)).toBeNull();
    expect(linkProblem('http://shop.example', 'Paste the shop link.')).toBe('Paste the shop link.'); // a form's own words
  });
});

describe('A link that may already be saved — a guide’s video (the server’s videoUrlProblem)', () => {
  const OLD_HTTP = 'http://example.com/drop-off';

  it('lets the saved link stay as it is, even an old http one, spaces around it ignored', () => {
    expect(videoLinkProblem(OLD_HTTP, OLD_HTTP)).toBeNull();
    expect(videoLinkProblem(` ${OLD_HTTP}  `, OLD_HTTP)).toBeNull();
  });

  it('judges a new or changed link: an http or broken one is refused, an https one or a blank field is fine', () => {
    expect(videoLinkProblem('http://example.com/fire-drill', OLD_HTTP)).toBe(HTTPS_LINK_PROBLEM);
    expect(videoLinkProblem(OLD_HTTP, null)).toBe(HTTPS_LINK_PROBLEM);
    expect(videoLinkProblem(OLD_HTTP, undefined)).toBe(HTTPS_LINK_PROBLEM);
    expect(videoLinkProblem('javascript:alert(1)', 'https://youtu.be/abc')).toBe(HTTPS_LINK_PROBLEM);
    expect(videoLinkProblem('https://youtu.be/new', OLD_HTTP)).toBeNull();
    for (const blank of ['', '   ']) expect(videoLinkProblem(blank, OLD_HTTP), JSON.stringify(blank)).toBeNull();
  });

  it('refuses a new link longer than the server keeps (500 characters), and takes one exactly that long', () => {
    const base = 'https://youtu.be/';
    expect(MAX_VIDEO_URL).toBe(500); // the server's MAX_VIDEO_URL (guideVideo.logic.ts)
    expect(videoLinkProblem(base + 'a'.repeat(MAX_VIDEO_URL - base.length), null)).toBeNull();
    expect(videoLinkProblem(base + 'a'.repeat(MAX_VIDEO_URL - base.length + 1), null)).toBe(HTTPS_LINK_PROBLEM);
  });

  it('a stored link that only looks the same once trimmed counts as unchanged; a blank saved link changes nothing', () => {
    expect(videoLinkProblem(OLD_HTTP, `  ${OLD_HTTP} `)).toBeNull();
    expect(videoLinkProblem(OLD_HTTP, '')).toBe(HTTPS_LINK_PROBLEM);
  });
});

describe('A typed link must be a whole https link, as the server checks (isFullWebLink)', () => {
  it('refuses a typo the browser would still read as https — https:/ or https: alone — which the server refuses', () => {
    for (const typo of ['https:/youtu.be/x', 'https:youtu.be', 'https:///']) {
      expect(isFullWebLink(typo), typo).toBe(false);
      expect(linkProblem(typo), typo).toBe(HTTPS_LINK_PROBLEM);
    }
    expect(isSafeExternalUrl('https:/youtu.be/x')).toBe(true); // drawing it is still safe — only saving one is refused
    expect(isFullWebLink('HTTPS://youtu.be/x')).toBe(true);
  });
});
