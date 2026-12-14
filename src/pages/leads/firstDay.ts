import { malaysiaDay } from '../../utils/malaysiaDate.js';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * The First Day of School the Enroll Student form starts with: a week after the visit (or the enquiry, with no visit), but
 * never a day already past, and never before 1 January of the year the child is enrolling for. Revenue counts fees from
 * this day, the package is that year's, and an old day isn't announced as school news.
 */
export function suggestedFirstDay(lead: { appointmentStart?: string | null; submittedAt: string; enrolmentYear: number }, today: string): string {
  const weekAfter = malaysiaDay(new Date(new Date(lead.appointmentStart ?? lead.submittedAt).getTime() + WEEK_MS));
  const yearStart = `${lead.enrolmentYear}-01-01`;
  return [weekAfter, today, yearStart].sort()[2];
}
