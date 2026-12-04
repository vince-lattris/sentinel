export const manualValueKinds = ['asset', 'debt'] as const;
export type ManualValueKind = (typeof manualValueKinds)[number];

export interface ManualValueInput {
  readonly name: string;
  readonly kind: ManualValueKind;
  readonly value: string;
  readonly currency: string;
  readonly valuedOn: string;
  readonly note: string | null;
}

export interface ManualValue extends ManualValueInput {
  readonly id: number;
}
