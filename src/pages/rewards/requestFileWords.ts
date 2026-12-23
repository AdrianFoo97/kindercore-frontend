// How a points request's files — photos, videos and documents — are named on screen (ADR 0054; UI-CONVENTIONS §5
// "Points requests for a colleague", "My strengths" → "Its files"). Pure: the same words on My requests, To approve,
// Review and the moments.

export type FileKind = 'image' | 'video' | 'pdf';

/** A file as the replies send it: still there, or `{ gone: true }` once it has ended. */
export type FileOnScreen = { kind: FileKind; gone?: true };

/** Each kind's word, one and many, in the order the words list them. */
const WORDS: readonly { kind: FileKind; one: string; many: string }[] = [
  { kind: 'image', one: 'photo', many: 'photos' },
  { kind: 'video', one: 'video', many: 'videos' },
  { kind: 'pdf', one: 'document', many: 'documents' },
];

const isThere = (f: FileOnScreen) => !f.gone;
const capitalised = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** The kinds present, with how many of each, in WORDS order. */
const counted = (files: readonly FileOnScreen[]) =>
  WORDS.map(w => ({ ...w, n: files.filter(f => f.kind === w.kind).length })).filter(w => w.n > 0);

/**
 * One kind → its noun ("photo", "photos", "video", "document", "documents"); photos and a video → "photos and video"
 * ("photo and video"); any other mix (a document with a photo or video) → "files". For "its …", "the …", "the words or …".
 * The caller picks which files it is about (all, or only those still there). '' for none.
 */
export function filesNoun(files: readonly FileOnScreen[]): string {
  const kinds = counted(files);
  const word = (w: (typeof kinds)[number]) => (w.n === 1 ? w.one : w.many);
  if (kinds.length === 0) return '';
  if (kinds.length === 1) return word(kinds[0]);
  if (kinds.some(w => w.kind === 'pdf')) return 'files';
  return `${word(kinds[0])} and ${word(kinds[1])}`;
}

/** Review's row label: "Photo" · "Photos" · "Video" · "Photos and video" · "Document" · "Documents" · "Files". */
export const filesLabel = (files: readonly FileOnScreen[]): string => capitalised(filesNoun(files));

/** To approve's line: "2 photos, 1 video", "1 photo, 1 document" — gone files aren't counted; null when none is left. */
export function filesSummary(files: readonly FileOnScreen[]): string | null {
  const parts = counted(files.filter(isThere)).map(w => `${w.n} ${w.n === 1 ? w.one : w.many}`);
  return parts.length ? parts.join(', ') : null;
}

/** Every file has ended (and there was at least one). */
export const allGone = (files: readonly FileOnScreen[]): boolean => files.length > 0 && !files.some(isThere);

/** A moment whose files have all ended: "Photo no longer available" · "Photos and video no longer available". */
export const goneText = (files: readonly FileOnScreen[]): string => `${filesLabel(files)} no longer available`;

/** The files still there. */
export const filesThere = <T extends FileOnScreen>(files: readonly T[]): Exclude<T, { gone: true }>[] =>
  files.filter((f): f is Exclude<T, { gone: true }> => isThere(f));

/**
 * "Getting the photos ready…" / "Getting the video ready…" — Send's line while picked photos and videos are being
 * prepared (a PDF needs no getting ready, so it isn't named).
 */
export function preparingText(preparing: readonly { type: string }[]): string {
  const named = preparing.filter(f => f.type !== 'application/pdf')
    .map((f): FileOnScreen => ({ kind: f.type.startsWith('video/') ? 'video' : 'image' }));
  return `Getting the ${filesNoun(named) || 'files'} ready…`;
}

/** My requests' Withdraw message: with files still there, it says they go too ("its photos are deleted"). */
export function withdrawMessage(files: readonly FileOnScreen[]): string {
  const there = filesThere(files);
  if (!there.length) return 'It won’t be decided. You can send it again.';
  return `It won’t be decided, and its ${filesNoun(there)} ${there.length === 1 ? 'is' : 'are'} deleted. You can send it again.`;
}
