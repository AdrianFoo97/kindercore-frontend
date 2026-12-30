// Someone else's round avatar (MyAvatar is your own): their photo, or — with none, until it arrives, or if it fails —
// their initial on their colour (staffAvatarColor), in the same circle, so nothing shifts. Decorative: their name is
// always beside it, so it's hidden from screen readers. `lazy`: the photo is fetched only once the circle comes into view
// (a long list, e.g. Nominate's Find a colleague).

import { useEffect, useRef, useState, type RefObject } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchBoardPhoto, type BoardPhoto } from '../../api/points.js';
import { useBlobUrl } from '../../hooks/useBlobUrl.js';
import { staffAvatarColor } from '../../utils/avatarColor.js';

interface Props {
  teacherId: string;
  name: string;
  color: string;
  size: number;
  /** Their photo, when the Leaderboard gave a link to one (ADR 0038). */
  photo?: BoardPhoto | null;
  /** A box-shadow ring around the circle (the podium's medal ring). */
  ring?: string;
  /** Lifts the initial (padding under it) clear of a badge over the circle's bottom — the podium's medal disc. */
  initialLift?: number;
  /** Fetch the photo only once the circle is in view; the initial on its colour until then. */
  lazy?: boolean;
}

export default function StaffAvatar({ teacherId, name, color, size, photo, ring, initialLift, lazy = false }: Props) {
  // Their colour goes once the photo covers it — it would show as a thin ring round the edge.
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const covered = !!photo && loadedId === photo.id;
  const circle = useRef<HTMLSpanElement>(null);
  const seen = useInView(circle, lazy && !!photo);
  return (
    <span ref={circle} aria-hidden style={{
      position: 'relative', width: size, height: size, borderRadius: 999, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
      overflow: 'hidden', background: covered ? 'transparent' : staffAvatarColor(teacherId, color), color: '#fff', fontSize: Math.round(size * 0.42), fontWeight: 800,
      ...(ring ? { boxShadow: ring } : {}),
      ...(initialLift ? { paddingBottom: initialLift, boxSizing: 'border-box' as const } : {}),
    }}>
      {name.trim().charAt(0).toUpperCase()}
      {photo && (!lazy || seen) && <Photo key={photo.id} teacherId={teacherId} photo={photo} onLoaded={() => setLoadedId(photo.id)} />}
    </span>
  );
}

/** Whether the element has come into view (stays true after). Off: true at once — nothing to wait for. */
function useInView(el: RefObject<Element>, watch: boolean): boolean {
  const [seen, setSeen] = useState(!watch);
  useEffect(() => {
    if (!watch || seen) return;
    const target = el.current;
    if (!target || typeof IntersectionObserver === 'undefined') { setSeen(true); return; }
    const io = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) setSeen(true); }, { rootMargin: '100px' });
    io.observe(target);
    return () => io.disconnect();
  }, [el, watch, seen]);
  return seen;
}

/** Covers the initial once it has loaded. Kept by the photo's id, not its link, so a new link never downloads it again. */
function Photo({ teacherId, photo, onLoaded }: { teacherId: string; photo: BoardPhoto; onLoaded: () => void }) {
  const { data, isError, refetch } = useQuery({
    queryKey: ['staff-photo', teacherId, photo.id], queryFn: () => fetchBoardPhoto(photo.url), staleTime: Infinity, retry: false,
  });
  // An expired link was refused: try again once the board brings a new one — once per link, so a refusal never loops.
  const triedUrl = useRef(photo.url);
  useEffect(() => {
    if (!isError || triedUrl.current === photo.url) return;
    triedUrl.current = photo.url;
    void refetch();
  }, [isError, photo.url, refetch]);
  const url = useBlobUrl(data);
  const [broken, setBroken] = useState(false);
  if (!url || broken) return null;
  return (
    <img src={url} alt="" onLoad={onLoaded} onError={() => setBroken(true)}
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
  );
}
