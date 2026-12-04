import { setTimeout as delay } from 'node:timers/promises';
import type { Clock } from '../../ports/clock.js';

function calendarDate(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export class SystemClock implements Clock {
  now(): string {
    return new Date().toISOString();
  }

  unixSeconds(): number {
    return Math.floor(Date.now() / 1000);
  }

  utcMidnightSeconds(date: string): number {
    return Date.parse(`${date}T00:00:00Z`) / 1000;
  }

  localDateRange(days: number): { from: string; to: string } {
    const date = new Date();
    const to = calendarDate(date);
    date.setDate(date.getDate() - (days - 1));
    return { from: calendarDate(date), to };
  }

  monotonicMilliseconds(): number {
    return performance.now();
  }

  millisecondsUntil(timestamp: string): number {
    return Date.parse(timestamp) - Date.now();
  }

  sleep(milliseconds: number): Promise<void> {
    return delay(milliseconds);
  }
}
