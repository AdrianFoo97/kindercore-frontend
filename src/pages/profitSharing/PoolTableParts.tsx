import React from 'react';

/** Shared by the Profit Sharing and Annual Bonus distribution tables. */
const TEXT = '#0f172a';
const TAG_BG = '#f1f3f6';
const TAG_TEXT = '#64748b';

/** Text under 11 px goes up to 11 on a phone (readable-text floor); wider screens keep their size. */
export function smallText(desktopSize: number, compact?: boolean): number {
  return compact ? Math.max(11, desktopSize) : desktopSize;
}

/** Dot + name, then the tags. On a phone the name wraps beside the dot (never under it) and the tags take a second line. */
export function TeacherNameCell({ name, color, tags, compact }: { name: string; color: string; tags?: React.ReactNode; compact?: boolean }) {
  const dot = <span style={{ width: 9, height: 9, borderRadius: '50%', background: color, flexShrink: 0, ...(compact ? { marginTop: 5 } : {}) }} />;
  if (!compact) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' as const }}>
        {dot}
        <span style={{ fontWeight: 600, color: TEXT, fontSize: 14 }}>{name}</span>
        {tags}
      </div>
    );
  }
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flexWrap: 'nowrap' as const }}>
        {dot}
        <span style={{ minWidth: 0, fontWeight: 600, color: TEXT, fontSize: 13 }}>{name}</span>
      </div>
      {tags && <div style={{ display: 'flex', flexWrap: 'wrap' as const, gap: 4, marginTop: 4, paddingLeft: 19 }}>{tags}</div>}
    </div>
  );
}

/** Small uppercase tag (Override / Forecast / partial months). */
export function MiniTag({ children, color, bg, title, compact }: { children: React.ReactNode; color?: string; bg?: string; title?: string; compact?: boolean }) {
  return (
    <span
      title={title}
      style={{
        display: 'inline-block',
        padding: '2px 7px',
        fontSize: smallText(10, compact),
        fontWeight: 700,
        borderRadius: 999,
        background: bg ?? TAG_BG,
        color: color ?? TAG_TEXT,
        textTransform: 'uppercase',
        letterSpacing: '0.06em',
        lineHeight: 1.4,
      }}
    >
      {children}
    </span>
  );
}
