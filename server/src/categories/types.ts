export interface Category {
  readonly id: number;
  readonly name: string;
  readonly colour: string;
}

export interface CategoryInput {
  readonly name: string;
  readonly colour: string;
}
