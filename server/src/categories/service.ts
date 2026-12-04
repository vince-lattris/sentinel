import { Injectable } from '@nestjs/common';
import { AppError } from '../platform/app-error.js';
import { categoryErrors } from './errors.js';
import { CategoriesRepository } from './repository.js';
import { normaliseCategory } from './rules.js';
import type { Category, CategoryInput } from './types.js';

@Injectable()
export class CategoriesService {
  readonly #repository: CategoriesRepository;

  constructor(repository: CategoriesRepository) {
    this.#repository = repository;
  }

  list(): Promise<Category[]> {
    return this.#repository.list();
  }

  create(input: CategoryInput): Promise<Category> {
    return this.#repository.insert(normaliseCategory(input));
  }

  async update({ id, input }: { id: number; input: CategoryInput }): Promise<Category> {
    const category = await this.#repository.update({ id, input: normaliseCategory(input) });
    if (category === null) {
      throw new AppError(categoryErrors.notFound, { id });
    }
    return category;
  }

  async remove(id: number): Promise<void> {
    if (!(await this.#repository.delete(id))) {
      throw new AppError(categoryErrors.notFound, { id });
    }
  }
}
