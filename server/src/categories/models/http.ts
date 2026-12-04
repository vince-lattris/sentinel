import { IsString, Matches, MaxLength } from 'class-validator';
import { PositiveIdFromText } from '../../platform/validators.js';
import type { Category } from '../types.js';

export class CategoryParams {
  @PositiveIdFromText()
  readonly id!: number;
}

export class SaveCategoryBody {
  @IsString()
  @Matches(/\S/)
  @MaxLength(80)
  readonly name!: string;

  @IsString()
  @Matches(/^#[0-9a-fA-F]{6}$/)
  readonly colour!: string;
}

export class CategoryResponse {
  readonly id: number;
  readonly name: string;
  readonly colour: string;

  constructor(category: Category) {
    this.id = category.id;
    this.name = category.name;
    this.colour = category.colour;
  }
}
