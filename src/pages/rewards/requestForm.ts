import type { RequestColleague, RequestOptions, RequestableRule } from '../../api/points.js';
import type { SearchOption } from '../../components/common/SearchSelect.js';
import { REQUEST_FILE_LIMITS } from '../../api/pointsRequestFiles.js';

// The Nominate form's rules, on their own (ADR 0045, 0054, 0055; UI-CONVENTIONS §5 "Nominate").

/** Who the nomination is for: yourself or a colleague (ADR 0055). */
export type Who = 'self' | 'colleague';

/**
 * What's typed and picked. `files` are the prepared ones (photos already shrunk), in the order picked. The colleague is
 * kept while Myself is chosen, so it comes back with A colleague.
 */
export interface RequestDraft { who: Who; colleague: string; ruleId: string; note: string; files: File[] }

/** The rule allows this kind of nomination (BR-PTS-243). */
export const allowsWho = (rule: Pick<RequestableRule, 'forColleague' | 'forSelf'>, who: Who): boolean =>
  (who === 'self' ? rule.forSelf : rule.forColleague);

/** Why each Who choice can't be used now, or null when it can (BR-PTS-246, 247). */
export function whoReasons(options: Pick<RequestOptions, 'rules' | 'self'>): Record<Who, string | null> {
  return {
    self: !options.rules.some(r => r.forSelf) ? 'No earning rule allows nominating yourself yet.'
      : options.self.blocked === 'noDecider' ? 'Nobody can decide points for you at the moment.' : null,
    colleague: options.rules.some(r => r.forColleague) ? null : 'No earning rule allows nominating a colleague yet.',
  };
}

/** The choice the form opens on: the kept one while it can be used, else A colleague when it can, else Myself when it can. */
export function startingWho(options: Pick<RequestOptions, 'rules' | 'self'>, kept?: Who): Who {
  const why = whoReasons(options);
  if (kept && !why[kept]) return kept;
  return why.colleague && !why.self ? 'self' : 'colleague';
}

/** A picked rule that doesn't allow the Who chosen: "“Love children” can’t be used to nominate yourself. Choose another rule." */
export const wrongWhoText = (rule: string, who: Who): string =>
  `“${rule}” can’t be used to nominate ${who === 'self' ? 'yourself' : 'a colleague'}. Choose another rule.`;

/** How the limit lines name the person: their name, or "yourself". */
export const limitName = (who: Who, colleagueName: string): string => (who === 'self' ? 'yourself' : colleagueName);

/** "Bangsar", "Bangsar · Teacher": only two people with the same name get one (BR-PTS-166). */
const twinHint = (c: RequestColleague) => [c.branch, c.position].filter(Boolean).join(' · ');

/**
 * The colleague list: the ones that can be picked A–Z, then those nobody can approve for, off. The hint is only for
 * same-name twins; why one can't be (or needn't be) asked for is `why`, shown in the list and never in the closed box.
 */
export function colleagueOptions(colleagues: RequestColleague[]): SearchOption[] {
  const option = (c: RequestColleague): SearchOption => {
    const why = c.blocked === 'noDecider' ? 'No one can approve points for them yet'
      : c.blocked === 'canGrant' ? 'You can grant them points yourself' : '';
    const hint = twinHint(c);
    return { value: c.teacherId, label: c.name, ...(hint ? { hint } : {}), ...(why ? { why } : {}), ...(c.blocked === 'noDecider' ? { disabled: true } : {}) };
  };
  return [...colleagues.filter(c => c.blocked !== 'noDecider'), ...colleagues.filter(c => c.blocked === 'noDecider')].map(option);
}

/**
 * One rule’s limit for one person this month (BR-PTS-220 to 226; for yourself BR-PTS-244, 245): null when the rule has no
 * limit for that kind. `personId` is the colleague, or the asker themselves for Myself (their own count).
 */
export interface RuleLimit { limit: number; used: number; left: number }

export function ruleLimit(options: Pick<RequestOptions, 'askedThisMonth'>, personId: string, rule: RequestableRule | null, who: Who = 'colleague'): RuleLimit | null {
  const limit = !rule ? null : who === 'self' ? rule.selfRequestLimit : rule.requestLimit;
  if (!rule || limit == null) return null;
  const used = options.askedThisMonth.find(a => a.teacherId === personId && a.ruleId === rule.id)?.count ?? 0;
  return { limit, used, left: Math.max(0, limit - used) };
}

/** '2026-12' → ['December', 'January']: the month the limit counts by, and when it starts again. */
export function monthNames(month: string): [string, string] {
  const [y, m] = month.split('-').map(Number);
  const name = (i: number) => new Date(Date.UTC(y, i, 1)).toLocaleString('en-MY', { month: 'long', timeZone: 'UTC' });
  return [name(m - 1), name(m)];
}

/** At the limit, in the server’s words (BR-PTS-225). `used` is above the limit when it was lowered later (BR-PTS-224). */
export function limitReachedText(colleague: string, rule: string, limit: number, month: string, used = limit): string {
  const [now, next] = monthNames(month);
  if (limit > 1 && used > limit) {
    return `You’ve nominated ${colleague} under “${rule}” ${used} times in ${now}; this rule now allows ${limit}. You can nominate again in ${next}.`;
  }
  return limit === 1
    ? `You’ve already nominated ${colleague} under “${rule}” in ${now}. You can nominate again in ${next}.`
    : `You’ve nominated ${colleague} under “${rule}” ${limit} times in ${now}, the most this rule allows. You can nominate again in ${next}.`;
}

/** The count line: only when the limit is above 1, some are used and some are left. */
export function limitLeftText(colleague: string, l: RuleLimit | null): string | null {
  if (!l || l.limit <= 1 || l.used === 0 || l.left === 0) return null;
  return `You can nominate ${colleague} ${l.left} more ${l.left === 1 ? 'time' : 'times'} this month under this rule.`;
}

/**
 * The For list: the rules that allow the Who chosen. With a colleague picked (or Myself), a rule at its limit for them
 * stays, off, saying so: in its label for the native list, in `why` for the search box (its list only). `keep` is the
 * rule already picked: listed even when it doesn't allow this Who, so the box still shows it (its red line says why).
 */
export function ruleOptions(
  options: RequestOptions, personId: string, asSearch: boolean, fmt: (n: number) => string,
  pick: { who?: Who; keep?: string } = {},
): SearchOption[] {
  const who = pick.who ?? 'colleague';
  const list = options.rules.filter(r => allowsWho(r, who) || r.id === pick.keep).map((r): SearchOption => {
    const label = `${r.label} (${fmt(r.amount)})`;
    if (!allowsWho(r, who)) return { value: r.id, label, disabled: true };
    const l = personId ? ruleLimit(options, personId, r, who) : null;
    if (!l || l.left > 0) return { value: r.id, label };
    const why = l.limit > 1 && l.used > l.limit ? `nominated ${l.used}, limit ${l.limit}`
      : l.limit === 1 ? 'nominated this month' : `nominated ${l.used} of ${l.limit} this month`;
    return asSearch ? { value: r.id, label, why: why[0].toUpperCase() + why.slice(1), disabled: true } : { value: r.id, label: `${label} · ${why}`, disabled: true };
  });
  // The search box lists the ones that can be picked first.
  return asSearch ? [...list.filter(o => !o.disabled), ...list.filter(o => o.disabled)] : list;
}

/** What keeps Send off, first first, or null. Files are optional (BR-PTS-228). Myself has no colleague to choose. */
export function missing(v: Pick<RequestDraft, 'colleague' | 'ruleId' | 'note'> & { who?: Who }): string | null {
  const self = v.who === 'self';
  if (!self && !v.colleague) return 'Choose a colleague.';
  if (!v.ruleId) return 'Choose an earning rule.';
  if (!v.note.trim()) return self ? 'Write what you did.' : 'Write what you saw.';
  return null;
}

// What's typed and picked is kept per person while the app is open, so leaving the form any way (Back, the tab bar, a
// link) never loses it; sending clears it. In memory only, never in the browser's storage: the words or photos may show
// a child, and signing out (a full reload) must leave nothing behind on a shared tablet (ADR 0054 amendment A). A real
// reload asks first (useWarnOnUnload).
const drafts = new Map<string, RequestDraft>();

export function saveDraft(teacherId: string, d: Omit<RequestDraft, 'files' | 'who'> & { files?: File[]; who?: Who }): void {
  const files = d.files ?? [];
  if (!d.colleague && !d.ruleId && !d.note && !files.length) drafts.delete(teacherId);
  else drafts.set(teacherId, { ...d, who: d.who ?? 'colleague', files });
}

export function clearDraft(teacherId: string): void {
  drafts.delete(teacherId);
}

/**
 * The kept draft, against what can be picked now: a colleague who can no longer be asked for, or a rule no longer
 * offered, is dropped (the missing-reason line then says what to choose); a Who that can't be used now gives way to one
 * that can. The words and the files always stay.
 */
export function loadDraft(teacherId: string, options: RequestOptions): RequestDraft {
  const d: Partial<RequestDraft> = drafts.get(teacherId) ?? {};
  const colleague = options.colleagues.find(c => c.teacherId === d.colleague && c.blocked !== 'noDecider');
  const rule = options.rules.find(r => r.id === d.ruleId);
  return {
    who: startingWho(options, d.who),
    colleague: colleague?.teacherId ?? '', ruleId: rule?.id ?? '', note: typeof d.note === 'string' ? d.note : '',
    files: Array.isArray(d.files) ? d.files : [],
  };
}

// ── Photos, video, a document (ADR 0054; BR-PTS-229 to 231) ─────────────────────────────────────────────────────

const MB = 1024 * 1024;

/** What each type is called in the wrong-kind line, in its order. */
const TYPE_NAMES: Record<string, string> = {
  'image/jpeg': 'JPG', 'image/png': 'PNG', 'image/webp': 'WebP', 'image/gif': 'GIF',
  'video/mp4': 'MP4', 'video/quicktime': 'MOV', 'video/webm': 'WebM', 'application/pdf': 'PDF',
};

/** An iPhone photo: taken only to be shrunk into a JPEG here (the server never takes a HEIC). */
export const HEIC_TYPES: readonly string[] = ['image/heic', 'image/heif'];
const HEIC_NAME = /\.hei[cf]$/i;
const isHeic = (f: { type: string; name: string }) => HEIC_TYPES.includes(f.type) || (!f.type && HEIC_NAME.test(f.name));

export type PickedKind = 'image' | 'video' | 'pdf';

/** What a picked file is, as the form takes it; null for anything else (a sound, a spreadsheet). */
export function pickedFileKind(f: { type: string; name: string }): PickedKind | null {
  if (REQUEST_FILE_LIMITS.photoTypes.includes(f.type) || isHeic(f)) return 'image';
  if (REQUEST_FILE_LIMITS.videoTypes.includes(f.type)) return 'video';
  if (REQUEST_FILE_LIMITS.documentTypes.includes(f.type)) return 'pdf';
  return null;
}

/** "62 MB": rounded up, so a file just over the limit never reads as the limit itself. */
const mbText = (bytes: number) => `${Math.ceil(bytes / MB)} MB`;

/** "JPG, PNG, WebP, GIF, MP4, MOV or WebM" — the types taken now. */
function typeNamesText(): string {
  const { photoTypes, videoTypes, documentTypes } = REQUEST_FILE_LIMITS;
  const names = [...photoTypes, ...videoTypes, ...documentTypes].map(t => TYPE_NAMES[t] ?? t);
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}` : names.join('');
}

/** "“Notes.docx” isn’t a photo, video or PDF. Use JPG, PNG, WebP, GIF, MP4, MOV, WebM or PDF." — from the limits. */
const wrongKindText = (name: string) =>
  `“${name}” isn’t ${REQUEST_FILE_LIMITS.documentTypes.length ? 'a photo, video or PDF' : 'a photo or video'}. Use ${typeNamesText()}.`;

/** "“party.gif” is 14 MB. Use one under 10 MB." (a document the same, with its own limit) */
export const tooBigText = (f: { name: string; size: number }, limit: number) => `“${f.name}” is ${mbText(f.size)}. Use one under ${limit / MB} MB.`;

/** "“IMG_2201” is 62 MB. Use a clip under 50 MB: shorter, and not 4K." */
const videoTooBigText = (f: { name: string; size: number }) =>
  `“${f.name}” is ${mbText(f.size)}. Use a clip under ${REQUEST_FILE_LIMITS.videoBytes / MB} MB: shorter, and not 4K.`;

/** The size a file of this kind may be once ready to send. */
const bytesFor = (kind: PickedKind) => (kind === 'video' ? REQUEST_FILE_LIMITS.videoBytes
  : kind === 'pdf' ? REQUEST_FILE_LIMITS.documentBytes : REQUEST_FILE_LIMITS.photoBytes);

/**
 * Why this picked file can't be added, before it's prepared, or null. `kept` are the files already on the form (and
 * those still being prepared). A shrunk photo's size is checked once shrunk (`prepareRequestFile`); a GIF isn't shrunk.
 */
export function requestFileProblemOf(file: { name: string; type: string; size: number }, kept: readonly { type: string; name: string }[]): string | null {
  const kind = pickedFileKind(file);
  if (!kind) return wrongKindText(file.name);
  if (kept.length >= REQUEST_FILE_LIMITS.maxFiles) {
    return `A nomination takes up to ${REQUEST_FILE_LIMITS.maxFiles} files. “${file.name}” wasn’t added.`;
  }
  if (kind === 'video' && kept.filter(k => pickedFileKind(k) === 'video').length >= REQUEST_FILE_LIMITS.maxVideos) {
    return `A nomination takes ${REQUEST_FILE_LIMITS.maxVideos} video. “${file.name}” wasn’t added.`;
  }
  if (kind === 'video' && file.size > REQUEST_FILE_LIMITS.videoBytes) return videoTooBigText(file);
  // A photo that will be shrunk is checked once shrunk; a GIF or a document goes as it is.
  const sentAsIs = kind === 'pdf' || file.type === 'image/gif';
  if (sentAsIs && file.size > bytesFor(kind)) return tooBigText(file, bytesFor(kind));
  return null;
}

/** "“IMG_2201” is 45 seconds. Use a clip under 30 seconds." — null when the length is fine or couldn't be read. */
export function videoLengthProblem(name: string, seconds: number | null): string | null {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= REQUEST_FILE_LIMITS.videoSeconds) return null;
  return `“${name}” is ${Math.ceil(seconds)} seconds. Use a clip under ${REQUEST_FILE_LIMITS.videoSeconds} seconds.`;
}

/** A photo this browser can't open (a HEIC on desktop Chrome), so it can't be shrunk. */
export const photoNotOpenedText = (name: string) => `“${name}” couldn’t be opened here. Try a JPG or PNG.`;

/**
 * The server refused the files (FILE_PROBLEM, which doesn't say which one): the same checks again here name the file
 * and the limit, as the table's words. When this browser finds nothing wrong, the server's own words stand.
 */
export function refusedFilesText(files: readonly File[], serverWords: string): string {
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const kind = pickedFileKind(f);
    const problem = requestFileProblemOf(f, files.slice(0, i))
      ?? (kind && kind !== 'video' && f.size > bytesFor(kind) ? tooBigText(f, bytesFor(kind)) : null);
    if (problem) return problem;
  }
  return serverWords;
}

/** The host in front of the server refused the size: a 413 with no reply of ours. */
export const FILES_TOO_BIG_TO_SEND = 'The files are too big to send. Use a shorter video.';

