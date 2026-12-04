import type { CategoryInput } from './types.js';

export function normaliseCategory({ name, colour }: CategoryInput): CategoryInput {
  return { name: name.trim(), colour: colour.toLowerCase() };
}
