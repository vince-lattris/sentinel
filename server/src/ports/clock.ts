export interface Clock {
  now(): string;
  unixSeconds(): number;
  utcMidnightSeconds(date: string): number;
  localDateRange(days: number): { from: string; to: string };
  monotonicMilliseconds(): number;
  millisecondsUntil(timestamp: string): number;
  sleep(milliseconds: number): Promise<void>;
}

export const clockToken = Symbol('Clock');
