import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { NoticeText, STAFF_THEME, prettyUrl } from '../../pages/staffNotices/NoticeParts';

// Staff noticeboard — a notice's text (BR-NB-8: plain text with line breaks; web links can be tapped). It's drawn for
// real: a blank line starts a paragraph, only https:// links become links (opening in a new tab, telling the new page
// nothing about us), punctuation after a link stays text, and nothing typed is ever treated as HTML or as a script link.

const show = (text: string) => render(<NoticeText text={text} t={STAFF_THEME} />).container;

describe('Staff notices — how a link reads', () => {
  it('drops “https://”, “www.” and a closing slash', () => {
    expect(prettyUrl('https://www.example.com/')).toBe('example.com');
    expect(prettyUrl('https://forms.gle/abc')).toBe('forms.gle/abc');
    expect(prettyUrl('http://example.com/a')).toBe('example.com/a');
  });

  it('cuts a long link to about 32 characters, ending in “…”', () => {
    const exact = `https://${'a'.repeat(32)}`;
    expect(prettyUrl(exact)).toBe('a'.repeat(32));
    const long = prettyUrl(`https://example.com/${'policy-'.repeat(10)}`);
    expect(long).toBe('example.com/policy-policy-polic…');
    expect(long).toHaveLength(32);
  });
});

describe('Staff notices — the notice’s text', () => {
  it('starts a new paragraph at a blank line, keeping line breaks and indents inside one', () => {
    const c = show('First line\n  - an indented point\n\n\nNext paragraph');
    const ps = [...c.querySelectorAll('p')];
    expect(ps.map(p => p.textContent)).toEqual(['First line\n  - an indented point', 'Next paragraph']);
    expect(ps[0].style.whiteSpace).toBe('pre-wrap'); // shows the line breaks and the leading spaces as typed
  });

  it('makes an https link tappable, opening in a new tab with rel “noopener noreferrer”', () => {
    show('Read the policy at https://example.com/policy today.');
    const link = screen.getByRole('link', { name: 'example.com/policy, opens in a new tab' });
    expect(link.getAttribute('href')).toBe('https://example.com/policy');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(link.getAttribute('title')).toBe('https://example.com/policy');
  });

  it('leaves the full stop, comma or bracket after a link as text, outside the link', () => {
    const c = show('See https://example.com/a. Or (https://forms.gle/x), then https://example.com/b!');
    expect(screen.getAllByRole('link').map(a => a.getAttribute('href'))).toEqual(['https://example.com/a', 'https://forms.gle/x', 'https://example.com/b']);
    for (const a of screen.getAllByRole('link')) expect(a.textContent).not.toMatch(/[.,)!]$/);
    expect(c.textContent).toBe('See example.com/a. Or (forms.gle/x), then example.com/b!');
  });

  it('never makes a link of “javascript:” or plain “http:”, and shows typed HTML as text', () => {
    const c = show('Try javascript:alert(1) or http://insecure.example.com or <b>bold</b><script>x()</script>');
    expect(screen.queryAllByRole('link')).toHaveLength(0);
    expect(c.querySelector('b, script, a')).toBeNull();
    expect(c.textContent).toBe('Try javascript:alert(1) or http://insecure.example.com or <b>bold</b><script>x()</script>');
  });

  it('leaves a bare “https://” with nothing after it as text', () => {
    const c = show('Link: https://.');
    expect(screen.queryAllByRole('link')).toHaveLength(0);
    expect(c.textContent).toBe('Link: https://.');
  });
});
