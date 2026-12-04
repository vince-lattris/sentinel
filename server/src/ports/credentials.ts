export type CredentialName = 'redbarkApiKey';

const hidden = '[secret]';

export class Secret {
  readonly #value: string;

  constructor(value: string) {
    this.#value = value;
  }

  reveal(): string {
    return this.#value;
  }

  toString(): string {
    return hidden;
  }

  toJSON(): string {
    return hidden;
  }

  [Symbol.for('nodejs.util.inspect.custom')](): string {
    return hidden;
  }
}

export interface Credentials {
  read(name: CredentialName): Promise<Secret | undefined>;
}

export const credentialsToken = Symbol('Credentials');
