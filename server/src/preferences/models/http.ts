import { IsBoolean } from 'class-validator';
import type { Preferences } from '../types.js';

export class SavePreferencesBody {
  @IsBoolean()
  readonly redbarkCategories!: boolean;
}

export class PreferencesResponse {
  readonly redbarkCategories: boolean;

  constructor(preferences: Preferences) {
    this.redbarkCategories = preferences.redbarkCategories;
  }
}
