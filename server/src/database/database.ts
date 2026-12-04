import type { EntityManager } from 'typeorm';
import { translateDriverError } from './constraint-violation.js';

class DatabaseQueue {
  #pending: Promise<unknown> = Promise.resolve();

  run<T>(work: () => Promise<T>): Promise<T> {
    const run = this.#pending.then(work);
    this.#pending = run.catch(() => undefined);
    return run;
  }
}

export class Database {
  readonly #manager: EntityManager;
  readonly #queue: DatabaseQueue | null;

  constructor({
    manager,
    inTransaction = false,
  }: {
    manager: EntityManager;
    inTransaction?: boolean;
  }) {
    this.#manager = manager;
    this.#queue = inTransaction ? null : new DatabaseQueue();
  }

  async query(sql: string, parameters: readonly unknown[] = []): Promise<unknown> {
    try {
      return await this.#run(async (): Promise<unknown> =>
        this.#manager.query(sql, [...parameters]),
      );
    } catch (error) {
      throw translateDriverError(error);
    }
  }

  transaction<T>(work: (database: Database) => Promise<T>): Promise<T> {
    return this.#run(() =>
      this.#manager.transaction((manager) => work(new Database({ manager, inTransaction: true }))),
    );
  }

  #run<T>(work: () => Promise<T>): Promise<T> {
    return this.#queue === null ? work() : this.#queue.run(work);
  }
}
