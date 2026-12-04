import { Injectable } from '@nestjs/common';
import { AppError } from '../platform/app-error.js';
import { manualValueErrors } from './errors.js';
import { ManualValuesRepository } from './repository.js';
import { normaliseManualValue } from './rules.js';
import type { ManualValue, ManualValueInput } from './types.js';

@Injectable()
export class ManualValuesService {
  readonly #repository: ManualValuesRepository;

  constructor(repository: ManualValuesRepository) {
    this.#repository = repository;
  }

  list(): Promise<ManualValue[]> {
    return this.#repository.list();
  }

  async get(id: number): Promise<ManualValue> {
    return this.#found(id, await this.#repository.find(id));
  }

  async create(input: ManualValueInput): Promise<ManualValue> {
    return this.#repository.insert(normaliseManualValue(input));
  }

  async update({ id, input }: { id: number; input: ManualValueInput }): Promise<ManualValue> {
    return this.#found(
      id,
      await this.#repository.update({ id, input: normaliseManualValue(input) }),
    );
  }

  async remove(id: number): Promise<void> {
    if (!(await this.#repository.delete(id))) {
      throw new AppError(manualValueErrors.notFound, { id });
    }
  }

  #found(id: number, value: ManualValue | null): ManualValue {
    if (value === null) {
      throw new AppError(manualValueErrors.notFound, { id });
    }
    return value;
  }
}
