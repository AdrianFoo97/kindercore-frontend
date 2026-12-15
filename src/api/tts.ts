import { apiFetch, fetchPrivateFile } from './client.js';

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '';

/** What the page knows about a greeting clip — never where it's stored (the file is private). */
export interface SpeechClip {
  id: string;
  text: string;
  createdAt: string;
}

/** The student's current attendance-greeting clip, or null if none generated yet. */
export function fetchStudentSpeech(studentId: string) {
  return apiFetch<{ clip: SpeechClip | null }>(`/api/students/${studentId}/speech`);
}

/** The greeting's audio, fetched with the login (an extension-less address, safe behind the CDN). */
export function fetchStudentSpeechAudio(studentId: string): Promise<Blob> {
  return fetchPrivateFile(`${BASE_URL}/api/students/${studentId}/speech/audio`, 'Couldn’t load the greeting.');
}

/** Generate (or regenerate) the student's greeting via ElevenLabs. */
export function generateStudentSpeech(studentId: string, text?: string) {
  return apiFetch<{ ok: true; clip: SpeechClip }>(`/api/students/${studentId}/speech`, {
    method: 'POST',
    body: JSON.stringify({ text }),
  });
}
