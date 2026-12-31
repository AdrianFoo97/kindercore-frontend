import type { RequestColleague, RequestOptions, RequestableRule } from '../../api/points.js';
import type { SearchOption } from '../../components/common/SearchSelect.js';
import { REQUEST_FILE_LIMITS } from '../../api/pointsRequestFiles.js';
import { monthNames } from '../../utils/malaysiaDate.js';
import { dropDraft, keepDraft, keptValue, myDraftKey, readDraft } from '../../utils/formDrafts.js';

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
      : options.self.blocked === 'noDecider' ? 'Nobody can decide happiness points for you at the moment.' : null,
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
export const twinHint = (c: RequestColleague) => [c.branch, c.position].filter(Boolean).join(' · ');

/** "Nur Aisyah, Bangsar · Teacher" for a twin, else the name: how a colleague is announced where only the name shows. */
export const colleagueLabel = (c: RequestColleague): string => [c.name, twinHint(c)].filter(Boolean).join(', ');

/** Still offered on Nominate: anyone some approver can decide for (the Who slots and the Find list). */
export const isPickable = (c: RequestColleague): boolean => c.blocked !== 'noDecider';

/**
 * The Colleague box's rows: the up-to-3 colleagues nominated most recently first ("Recent"), then everyone else A–Z
 * ("Everyone"), those no one can approve for last, greyed (user, 2026-12-30; designer's spec). Someone no one can approve
 * for is never in Recent. With no recent colleague there are no groups. `recentIds` is newest first.
 */
export function colleagueOptions(colleagues: RequestColleague[], recentIds: string[] = []): SearchOption[] {
  const option = (c: RequestColleague): SearchOption => {
    const why = c.blocked === 'noDecider' ? 'No one can approve happiness points for them yet'
      : c.blocked === 'canGrant' ? 'You can grant them happiness points yourself' : '';
    const hint = twinHint(c);
    return { value: c.teacherId, label: c.name, ...(hint ? { hint } : {}), ...(why ? { why } : {}), ...(c.blocked === 'noDecider' ? { disabled: true } : {}) };
  };
  const pickable = colleagues.filter(c => c.blocked !== 'noDecider');
  const recent = recentIds.map(id => pickable.find(c => c.teacherId === id)).filter((c): c is RequestColleague => !!c).slice(0, RECENT_COLLEAGUES);
  const rest = [...pickable.filter(c => !recent.includes(c)), ...colleagues.filter(c => c.blocked === 'noDecider')];
  if (!recent.length) return rest.map(option);
  return [...recent.map(c => ({ ...option(c), group: 'Recent' })), ...rest.map(c => ({ ...option(c), group: 'Everyone' }))];
}

/** How many recent colleagues lead the list. */
export const RECENT_COLLEAGUES = 3;

/**
 * Who's slots after Myself (up to RECENT_COLLEAGUES): `extra` — a colleague picked from Find who isn't recent — first,
 * then the recent ones that can be picked, newest first; any slots left are filled with other colleagues A–Z, so the
 * card always offers a few (user, 2026-12-30). Someone no one can approve for, or whom you can grant yourself, never
 * fills a slot.
 */
export function colleagueSlots(colleagues: RequestColleague[], recentIds: string[], extra: string | null): RequestColleague[] {
  const pickable = (id: string) => colleagues.find(c => c.teacherId === id && isPickable(c));
  const ids = [...(extra ? [extra] : []), ...recentIds.filter(id => id !== extra)];
  const lead = ids.map(pickable).filter((c): c is RequestColleague => !!c).slice(0, RECENT_COLLEAGUES);
  const fill = colleagues
    .filter(c => !c.blocked && !lead.includes(c))
    .sort((x, y) => x.name.localeCompare(y.name));
  return [...lead, ...fill].slice(0, RECENT_COLLEAGUES);
}

/** The colleagues someone nominated, newest first, each once; nominating themselves doesn't count. */
export function recentColleagueIds(mine: { teacherId: string; self?: boolean; createdAt: string }[]): string[] {
  const ids: string[] = [];
  for (const r of [...mine].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))) {
    if (!r.self && !ids.includes(r.teacherId)) ids.push(r.teacherId);
  }
  return ids;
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

/**
 * The person can't be given this rule again this month: its limit per person is reached (BR-PTS-286, 290). The options
 * say only who, never how many times. `personId` is the colleague, or the asker themselves for Myself.
 */
export const receiveIsFull = (options: Pick<RequestOptions, 'receiveFull'>, personId: string, ruleId: string): boolean =>
  !!personId && !!options.receiveFull?.[ruleId]?.includes(personId);

/** "Ali can’t receive “Help a colleague” again in December." / "You can’t …" — never the count (BR-PTS-290). */
export function receiveFullText(who: Who, name: string, rule: string, month: string): string {
  return `${who === 'self' ? 'You' : name} can’t receive “${rule}” again in ${monthNames(month)[0]}.`;
}

/** The count line: only when the limit is above 1, some are used and some are left. */
export function limitLeftText(colleague: string, l: RuleLimit | null): string | null {
  if (!l || l.limit <= 1 || l.used === 0 || l.left === 0) return null;
  return `You can nominate ${colleague} ${l.left} more ${l.left === 1 ? 'time' : 'times'} this month under this rule.`;
}

/**
 * Why this rule can't be used for this person now, or null: their nominator's limit (said first when both are reached),
 * then the person's own limit per month (BR-PTS-286, 290 — never the count). "Nominated this month" /
 * "Nominated 10 of 10 this month" / "Nominated 5, limit 3" / "Ali can’t receive it this month".
 */
export function ruleBlockedWhy(options: RequestOptions, personId: string, rule: RequestableRule, who: Who, personName?: string): string | null {
  if (!personId) return null;
  const l = ruleLimit(options, personId, rule, who);
  if (l && l.left === 0) {
    return l.limit > 1 && l.used > l.limit ? `Nominated ${l.used}, limit ${l.limit}`
      : l.limit === 1 ? 'Nominated this month' : `Nominated ${l.used} of ${l.limit} this month`;
  }
  if (receiveIsFull(options, personId, rule.id)) return who === 'self' ? 'You can’t receive it this month' : `${personName ?? 'They'} can’t receive it this month`;
  return null;
}

/**
 * The For list: the rules that allow the Who chosen. With a colleague picked (or Myself), a rule at its limit for them
 * stays, off, saying so: in its label for the native list, in `why` for the search box (its list only). `keep` is the
 * rule already picked: listed even when it doesn't allow this Who, so the box still shows it (its red line says why).
 */
export function ruleOptions(
  options: RequestOptions, personId: string, asSearch: boolean, fmt: (n: number) => string,
  pick: { who?: Who; keep?: string; personName?: string } = {},
): SearchOption[] {
  const who = pick.who ?? 'colleague';
  const list = options.rules.filter(r => allowsWho(r, who) || r.id === pick.keep).map((r): SearchOption => {
    const label = `${r.label} (${fmt(r.amount)})`;
    if (!allowsWho(r, who)) return { value: r.id, label, disabled: true };
    const why = ruleBlockedWhy(options, personId, r, who, pick.personName);
    if (!why) return { value: r.id, label };
    // The native list says it in the label, lower case after the dot ("· they can’t…") — but a name keeps its capital.
    // The search box says it in `why`.
    const named = !!pick.personName && why.startsWith(pick.personName);
    const inLabel = named ? why : why[0].toLowerCase() + why.slice(1);
    return asSearch ? { value: r.id, label, why, disabled: true } : { value: r.id, label: `${label} · ${inLabel}`, disabled: true };
  });
  // The search box lists the ones that can be picked first.
  return asSearch ? [...list.filter(o => !o.disabled), ...list.filter(o => o.disabled)] : list;
}

/**
 * What keeps Send off on Nomination details, or null: the words (the person and rule were picked on step 1). Files are
 * optional (BR-PTS-228). "Write what Nikki did." / "Write what you did."
 */
export function missing(v: Pick<RequestDraft, 'note'> & { who?: Who }, name: string): string | null {
  if (!v.note.trim()) return v.who === 'self' ? 'Write what you did.' : `Write what ${name} did.`;
  return null;
}

/** A draft that names who and what (step 1 done): Nomination details opens on it; anything less goes back to step 1. */
export const draftIsReady = (d: Pick<RequestDraft, 'who' | 'colleague' | 'ruleId'>): boolean =>
  !!d.ruleId && (d.who === 'self' || !!d.colleague);

// Sent from Nomination details: step 1, under it in history, replaces itself with My nominations (UI-CONVENTIONS §5
// "The form in two steps"). Per person, in memory.
const justSent = new Set<string>();
export const markJustSent = (teacherId: string): void => { justSent.add(teacherId); };
export const isJustSent = (teacherId: string): boolean => justSent.has(teacherId);
export const clearJustSent = (teacherId: string): void => { justSent.delete(teacherId); };

// What's typed and picked is kept per person (and per signed-in user) while the app is open, so leaving the form any
// way (Back, the tab bar, a link) never loses it; sending clears it. In the shared in-memory store of half-written staff
// forms (utils/formDrafts.ts, ADR 0091), never in the browser's storage: the words or photos may show a child, and
// signing out (a full reload) must leave nothing behind on a shared tablet (ADR 0054 amendment A). A real reload asks
// first (useWarnOnUnload).
const nominateKey = (teacherId: string) => myDraftKey(teacherId, 'nominate', 'new');

export function saveDraft(teacherId: string, d: Omit<RequestDraft, 'files' | 'who'> & { files?: File[]; who?: Who }): void {
  const files = d.files ?? [];
  if (!d.colleague && !d.ruleId && !d.note && !files.length) dropDraft(nominateKey(teacherId));
  else keepDraft(nominateKey(teacherId), { ...d, who: d.who ?? 'colleague', files } satisfies RequestDraft, null);
}

export function clearDraft(teacherId: string): void {
  dropDraft(nominateKey(teacherId));
}

/**
 * The kept draft, against what can be picked now: a colleague who can no longer be asked for, or a rule no longer
 * offered, is dropped (the missing-reason line then says what to choose); a Who that can't be used now gives way to one
 * that can. The words and the files always stay.
 */
export function loadDraft(teacherId: string, options: RequestOptions): RequestDraft {
  const d: Partial<RequestDraft> = keptValue(readDraft<RequestDraft>(nominateKey(teacherId), null)) ?? {};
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


// ── Step 1's Core values filter (UI-CONVENTIONS §5 "The form in two steps") ─────────────────────────────────────────

/** The last tile, for rules with no core value (as How to earn). */
export const OTHER_ACTIVITIES = 'Other activities';

/**
 * One Core values tile: a value with at least one of the rules shown, in the company's order. `place` is its place in
 * Settings → Company's list (for `valueTile`), so a value keeps its colour when others come and go; values no longer in
 * that list follow it. Null for Other activities.
 */
export interface ValueFilter { name: string; icon: string | null; place: number | null; ruleIds: string[] }

export function valueFilters(rules: readonly RequestableRule[], companyOrder: readonly string[]): ValueFilter[] {
  const order = [...companyOrder];
  for (const r of rules) for (const v of r.coreValues) if (!order.includes(v.name)) order.push(v.name);
  const out: ValueFilter[] = [];
  order.forEach((name, place) => {
    const of = rules.filter(r => r.coreValues.some(v => v.name === name));
    if (!of.length) return;
    const icon = of.flatMap(r => r.coreValues).find(v => v.name === name)?.icon ?? null;
    out.push({ name, icon, place, ruleIds: of.map(r => r.id) });
  });
  const loose = rules.filter(r => r.coreValues.length === 0);
  if (loose.length) out.push({ name: OTHER_ACTIVITIES, icon: null, place: null, ruleIds: loose.map(r => r.id) });
  return out;
}

// ── Evidence an activity requires (ADR 0081; BR-PTS-364) ──────────────────────────────────────────────────────────────

export { evidenceMissing } from './evidenceRule.js';

/**
 * Step 2's reason under the picker while a Required activity has no file ready: "… of what Alicia Tan did." / "… of what
 * you did." — `name` as the note's reason says it.
 */
export const evidenceText = (who: Who, name: string): string =>
  `Add a photo, video or document of what ${who === 'self' ? 'you' : name} did.`;
