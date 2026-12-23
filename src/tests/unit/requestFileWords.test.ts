import { describe, it, expect } from 'vitest';
import {
  allGone, filesLabel, filesNoun, filesSummary, filesThere, goneText, preparingText, withdrawMessage, type FileOnScreen,
} from '../../pages/rewards/requestFileWords.js';

// How a nomination's photos, videos and documents are named on screen (ADR 0054; UI-CONVENTIONS §5 "Nominate", "My
// strengths" → "Its files"): the same words on My nominations, To approve, Review and the moments.

const photo: FileOnScreen = { kind: 'image' };
const video: FileOnScreen = { kind: 'video' };
const pdf: FileOnScreen = { kind: 'pdf' };
const gone = (f: FileOnScreen): FileOnScreen => ({ ...f, gone: true });

describe('Nomination files — their words', () => {
  it('names one kind by its noun, one or many, photos with a video together, and any mix with a document “files”', () => {
    expect([[photo], [photo, photo], [video], [pdf], [pdf, pdf]].map(filesNoun)).toEqual(['photo', 'photos', 'video', 'document', 'documents']);
    expect(filesNoun([photo, video])).toBe('photo and video');
    expect(filesNoun([video, photo, photo])).toBe('photos and video');
    expect(filesNoun([photo, pdf])).toBe('files');
    expect(filesNoun([video, pdf])).toBe('files');
    expect(filesNoun([])).toBe('');
  });

  it('gives Review’s row label with a capital: Photo, Photos and video, Document, Files', () => {
    expect([[photo], [photo, photo, video], [pdf], [photo, pdf]].map(filesLabel)).toEqual(['Photo', 'Photos and video', 'Document', 'Files']);
  });

  it('counts each kind still there for To approve — never a gone one — and says nothing when none is left', () => {
    expect(filesSummary([photo, photo, video])).toBe('2 photos, 1 video');
    expect(filesSummary([photo, pdf, gone(video)])).toBe('1 photo, 1 document');
    expect(filesSummary([gone(photo)])).toBeNull();
    expect(filesSummary([])).toBeNull();
  });

  it('knows when every file has ended — and that no files at all isn’t that — and says so for a moment', () => {
    expect(allGone([gone(photo), gone(video)])).toBe(true);
    expect(allGone([gone(photo), video])).toBe(false);
    expect(allGone([])).toBe(false);
    expect(goneText([gone(photo)])).toBe('Photo no longer available');
    expect(goneText([gone(photo), gone(photo), gone(video)])).toBe('Photos and video no longer available');
    expect(filesThere([photo, gone(video), pdf])).toEqual([photo, pdf]);
  });

  it('says what is being got ready before Send — never a PDF, which needs nothing', () => {
    expect(preparingText([{ type: 'image/jpeg' }])).toBe('Getting the photo ready…');
    expect(preparingText([{ type: 'video/mp4' }])).toBe('Getting the video ready…');
    expect(preparingText([{ type: 'image/heic' }, { type: 'video/quicktime' }])).toBe('Getting the photo and video ready…');
    expect(preparingText([{ type: 'application/pdf' }])).toBe('Getting the files ready…');
  });

  it('warns on Withdraw that the files still there are deleted too, one or many, and says nothing of them when none is left', () => {
    expect(withdrawMessage([])).toBe('It won’t be decided. You can send it again.');
    expect(withdrawMessage([gone(photo)])).toBe('It won’t be decided. You can send it again.');
    expect(withdrawMessage([photo])).toBe('It won’t be decided, and its photo is deleted. You can send it again.');
    expect(withdrawMessage([photo, pdf, gone(video)])).toBe('It won’t be decided, and its files are deleted. You can send it again.');
  });
});
