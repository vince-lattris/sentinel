import { AppError } from './app-error.js';
import { platformErrors } from './errors.js';

const decimalPattern = /^-?\d+(?:\.\d{1,8})?$/;
const numberPattern = /^(-?\d+)(?:\.(\d+))?(?:e([+-]?\d{1,3}))?$/i;
const places = 8;

export function isDecimal(value: unknown): value is string {
  return typeof value === 'string' && decimalPattern.test(value);
}

function absolute(value: bigint): bigint {
  return value < 0n ? -value : value;
}

function gcd(a: bigint, b: bigint): bigint {
  while (b !== 0n) {
    [a, b] = [b, a % b];
  }
  return absolute(a);
}

export class ExactDecimal {
  readonly #numerator: bigint;
  readonly #denominator: bigint;

  private constructor(numerator: bigint, denominator: bigint) {
    const divisor = gcd(numerator, denominator);
    const sign = denominator < 0n ? -1n : 1n;
    this.#numerator = (sign * numerator) / divisor;
    this.#denominator = (sign * denominator) / divisor;
  }

  static readonly zero = new ExactDecimal(0n, 1n);

  static parse(value: string): ExactDecimal | null {
    const match = numberPattern.exec(value);
    const whole = match?.[1];
    if (whole === undefined) {
      return null;
    }
    const fraction = match?.[2] ?? '';
    const exponent = Number(match?.[3] ?? '0') - fraction.length;
    const digits = BigInt(whole + fraction);
    return exponent < 0
      ? new ExactDecimal(digits, 10n ** BigInt(-exponent))
      : new ExactDecimal(digits * 10n ** BigInt(exponent), 1n);
  }

  static from(value: string): ExactDecimal {
    const parsed = ExactDecimal.parse(value);
    if (parsed === null) {
      throw new AppError(platformErrors.serverUnexpected);
    }
    return parsed;
  }

  get negative(): boolean {
    return this.#numerator < 0n;
  }

  get zero(): boolean {
    return this.#numerator === 0n;
  }

  plus(other: ExactDecimal): ExactDecimal {
    return new ExactDecimal(
      this.#numerator * other.#denominator + other.#numerator * this.#denominator,
      this.#denominator * other.#denominator,
    );
  }

  minus(other: ExactDecimal): ExactDecimal {
    return this.plus(new ExactDecimal(-other.#numerator, other.#denominator));
  }

  times(other: ExactDecimal): ExactDecimal {
    return new ExactDecimal(
      this.#numerator * other.#numerator,
      this.#denominator * other.#denominator,
    );
  }

  dividedBy(other: ExactDecimal): ExactDecimal {
    if (other.zero) {
      throw new AppError(platformErrors.serverUnexpected);
    }
    return new ExactDecimal(
      this.#numerator * other.#denominator,
      this.#denominator * other.#numerator,
    );
  }

  toText(): string {
    return this.#format(places);
  }

  toExactText(): string {
    let denominator = this.#denominator;
    let twos = 0;
    let fives = 0;
    while (denominator % 2n === 0n) {
      denominator /= 2n;
      twos += 1;
    }
    while (denominator % 5n === 0n) {
      denominator /= 5n;
      fives += 1;
    }
    if (denominator !== 1n) {
      throw new AppError(platformErrors.serverUnexpected);
    }
    return this.#format(Math.max(twos, fives));
  }

  #format(precision: number): string {
    const scale = 10n ** BigInt(precision);
    const scaled = absolute(this.#numerator) * scale;
    let rounded = scaled / this.#denominator;
    const twiceRemainder = (scaled % this.#denominator) * 2n;
    if (
      twiceRemainder > this.#denominator ||
      (twiceRemainder === this.#denominator && rounded % 2n === 1n)
    ) {
      rounded += 1n;
    }
    const sign = this.negative && rounded !== 0n ? '-' : '';
    const whole = rounded / scale;
    const fraction = String(rounded % scale)
      .padStart(precision, '0')
      .replace(/0+$/, '');
    return fraction === '' ? `${sign}${whole}` : `${sign}${whole}.${fraction}`;
  }
}
