import { Injectable } from '@nestjs/common';
import { PreferencesRepository } from './repository.js';
import type { Preferences } from './types.js';

@Injectable()
export class PreferencesService {
  readonly #repository: PreferencesRepository;

  constructor(repository: PreferencesRepository) {
    this.#repository = repository;
  }

  read(): Promise<Preferences> {
    return this.#repository.read();
  }

  write(preferences: Preferences): Promise<Preferences> {
    return this.#repository.write(preferences);
  }
}
