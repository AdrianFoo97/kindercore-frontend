import { malaysiaClock } from '../../utils/malaysiaDate.js';

/** Before this hour it's still the evening before (a late night is never "Good morning"). */
const MORNING_FROM = 5;

/** The identity card's greeting above the name, by the Malaysian clock whatever the device's time zone (user, 2026-12-30;
 *  the small hours decided 2026-12-31): morning from 5 am until noon, afternoon until 6 pm, then evening until 5 am. */
export function greetingAt(at: Date): string {
  const { hour } = malaysiaClock(at);
  if (hour < MORNING_FROM) return 'Good evening,';
  if (hour < 12) return 'Good morning,';
  if (hour < 18) return 'Good afternoon,';
  return 'Good evening,';
}
