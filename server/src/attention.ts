import type { AttentionItem, ExceptionDTO } from '@sualruhaily/shared';
import type { CourseRow } from './repo';
import { isLessonDay } from './schedule';
import { addDays } from './time';

// Held lesson days in [since, today - graceDays] without a recorded lesson held that day.
export function missingDays(
  course: CourseRow,
  exceptions: ExceptionDTO[],
  recordedDays: Set<string>,
  since: string,
  today: string,
  graceDays: number,
): string[] {
  const last = addDays(today, -graceDays);
  const days: string[] = [];
  for (let d = since; d <= last; d = addDays(d, 1)) {
    if (!recordedDays.has(d) && isLessonDay(course, d, exceptions).held) days.push(d);
  }
  return days;
}

// Numbers absent between the lowest and highest present.
export function gaps(numbers: number[]): number[] {
  if (numbers.length === 0) return [];
  const present = new Set(numbers);
  const out: number[] = [];
  for (let n = Math.min(...numbers) + 1; n < Math.max(...numbers); n++) if (!present.has(n)) out.push(n);
  return out;
}

export const missingKey = (courseId: string, date: string) => `missing:${courseId}:${date}`;
export const gapKey = (courseId: string, section: string, n: number) => `gap:${courseId}:${section}:${n}`;

export function blank(item: Partial<AttentionItem> & Pick<AttentionItem, 'key' | 'kind' | 'since'>): AttentionItem {
  return {
    courseId: null, courseTitle: null, date: null, section: null, number: null, ref: null, detail: '', liveSeen: null,
    ...item,
  };
}
