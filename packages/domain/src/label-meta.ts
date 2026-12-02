import type { Label } from './labels.js';

// Reader-facing words for the system-logic §6 labels (design-system §3).
export const labelMeta = {
  checked: 'Confirmed',
  reviewed: 'Reviewed',
  not_reviewed: 'Initial',
  recheck: 'Under re-check',
  error: 'Confirmed error',
} as const satisfies Record<Label, string>;

/**
 * The words for one section label with its details (Trust labels v2, D-254): *Confirmed by N
 * people*, *Reviewed by Agent* / *Reviewed by a person*, otherwise the label words.
 */
export function labelText(label: {
  label: Label;
  reviewerKind?: 'person' | 'agent' | null;
  confirmedBy?: number;
}): string {
  if (label.label === 'checked') {
    const n = label.confirmedBy ?? 1;
    return `Confirmed by ${String(n)} ${n === 1 ? 'person' : 'people'}`;
  }
  if (label.label === 'reviewed')
    return label.reviewerKind === 'agent' ? 'Reviewed by Agent' : 'Reviewed by a person';
  return labelMeta[label.label];
}
