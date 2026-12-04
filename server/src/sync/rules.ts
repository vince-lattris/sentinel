import { nextCalendarDate } from '../platform/calendar-date.js';
import type { SyncedRange } from '../records/index.js';

const transactionWindowDays = 90;

export function transactionWindows(range: SyncedRange): SyncedRange[] {
  const windows: SyncedRange[] = [];
  let from = range.from;
  for (;;) {
    let to = from;
    for (let day = 1; day < transactionWindowDays && to < range.to; day += 1) {
      to = nextCalendarDate(to);
    }
    windows.push({ from, to });
    if (to === range.to) {
      return windows;
    }
    from = nextCalendarDate(to);
  }
}
