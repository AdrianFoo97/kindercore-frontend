import type { AttachmentRules } from '../../components/common/AttachmentPicker.js';
import { MEDICAL_CLAIM_LIMITS } from '../../api/medicalClaims.js';
import { shrinkPhotoFile } from '../../utils/shrinkPhoto.js';

// A claim's Receipt field (BR-MED-8; UI-CONVENTIONS §4 AttachmentPicker): up to 3 photos or PDFs, 10 MB each. A receipt
// reward's receipt takes the same (ADR 0073 §5), so it uses these too. A photo is
// shrunk to a JPEG before it's sent — an iPhone's HEIC too, where this browser can open it. The limits are mirrored from
// the server in api/medicalClaims.ts.

const MB = 1024 * 1024;
const HEIC_TYPES: readonly string[] = ['image/heic', 'image/heif'];
const HEIC_NAME = /\.hei[cf]$/i;

type Picked = { name: string; type: string; size: number };
const isPhoto = (f: Picked) => MEDICAL_CLAIM_LIMITS.photoTypes.includes(f.type) || HEIC_TYPES.includes(f.type) || (!f.type && HEIC_NAME.test(f.name));
const isDocument = (f: Picked) => MEDICAL_CLAIM_LIMITS.documentTypes.includes(f.type);

const tooBigText = (f: Picked) => `“${f.name}” is ${Math.ceil(f.size / MB)} MB. Use one under ${MEDICAL_CLAIM_LIMITS.receiptBytes / MB} MB.`;

/**
 * Why this picked file can't be added (type, count, a document's size), or null; a photo's size is checked once shrunk.
 * `what` takes the files: "A claim", "The receipt".
 */
export function receiptProblemOf(file: Picked, kept: readonly Picked[], alreadySaved = 0, what = 'A claim'): string | null {
  if (!isPhoto(file) && !isDocument(file)) return `“${file.name}” isn’t a photo or PDF. Use JPG, PNG, WebP or PDF.`;
  if (kept.length + alreadySaved >= MEDICAL_CLAIM_LIMITS.maxReceipts) {
    return `${what} takes up to ${MEDICAL_CLAIM_LIMITS.maxReceipts} files. “${file.name}” wasn’t added.`;
  }
  if (isDocument(file) && file.size > MEDICAL_CLAIM_LIMITS.receiptBytes) return tooBigText(file);
  return null;
}

async function prepareReceipt(file: File): Promise<{ file: File } | { problem: string }> {
  if (isDocument(file)) return { file };
  try {
    const shrunk = await shrinkPhotoFile(file, MEDICAL_CLAIM_LIMITS.photoSide);
    return shrunk.size > MEDICAL_CLAIM_LIMITS.receiptBytes ? { problem: tooBigText({ name: file.name, type: shrunk.type, size: shrunk.size }) } : { file: shrunk };
  } catch {
    return { problem: `“${file.name}” couldn’t be opened here. Try a JPG or PNG.` };
  }
}

/** The picker's rules; `alreadySaved` = receipts the claim keeps (an edit), which count towards the 3. */
export function receiptRules(alreadySaved: number, what = 'A claim'): AttachmentRules {
  return {
    max: Math.max(0, MEDICAL_CLAIM_LIMITS.maxReceipts - alreadySaved),
    accept: [...MEDICAL_CLAIM_LIMITS.photoTypes, ...HEIC_TYPES, ...MEDICAL_CLAIM_LIMITS.documentTypes].join(','),
    problemOf: (file, kept) => receiptProblemOf(file, kept, alreadySaved, what),
    prepare: prepareReceipt,
  };
}
