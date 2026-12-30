// An activity that requires evidence can't be nominated for without a file (BR-PTS-364; ADR 0081), for a colleague or
// for yourself. The server's copy is `evidenceProblem` (backend services/pointsRequestFiles.logic.ts); a parity test there
// loads this file and checks the two agree, so it imports nothing. Only files that are ready count: one still getting
// ready, or refused, isn't sent.

export const evidenceMissing = (rule: { evidenceRequired?: boolean }, readyFiles: number): boolean =>
  !!rule.evidenceRequired && readyFiles < 1;
