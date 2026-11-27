import { describe, expect, it } from 'vitest';
import { labelMeta, labelText } from '../src/index.js';

it('maps every section label to the exact reader-facing words', () => {
  expect(labelMeta).toEqual({
    checked: 'Confirmed',
    reviewed: 'Reviewed',
    not_reviewed: 'Initial',
    recheck: 'Under re-check',
    error: 'Confirmed error',
  });
});

describe('labelText (D-254)', () => {
  it('names the count, the reviewer kind, or the label', () => {
    expect(labelText({ label: 'checked', confirmedBy: 1 })).toBe('Confirmed by 1 person');
    expect(labelText({ label: 'checked', confirmedBy: 3 })).toBe('Confirmed by 3 people');
    expect(labelText({ label: 'reviewed', reviewerKind: 'agent' })).toBe('Reviewed by Agent');
    expect(labelText({ label: 'reviewed', reviewerKind: 'person' })).toBe('Reviewed by a person');
    expect(labelText({ label: 'not_reviewed' })).toBe('Initial');
    expect(labelText({ label: 'recheck' })).toBe('Under re-check');
  });
});
