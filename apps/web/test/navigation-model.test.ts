import { expect, it } from 'vitest';
import { browseHref, userInitials, wikiPageHref } from '../src/features/navigation/model';

it.each([
  ['Mai Nguyen', 'MN'],
  ['m.nguyen', 'MN'],
  ['  Le Thu  ', 'LT'],
  [' Ada ', 'A'],
  ['Élodie 王', 'É王'],
  ['...', ''],
  [undefined, ''],
])('derives initials from %s', (name, expected) => {
  expect(userInitials(name)).toBe(expected);
});

it('keeps nested wiki paths and encodes path segments and section fragments', () => {
  expect(wikiPageHref('methods/Objective & lens.md', 'size #1')).toBe(
    '/wiki/methods/Objective%20%26%20lens.md#size%20%231',
  );
});

it('Browse opens the first page of the first topic that has pages, else keeps the default', () => {
  expect(browseHref(undefined)).toBeUndefined();
  expect(browseHref({ topics: [] })).toBeUndefined();
  expect(browseHref({ topics: [{ pages: [] }] })).toBeUndefined();
  expect(
    browseHref({
      topics: [
        { pages: [] },
        { pages: [{ path: 'stroke/abcd2_score.md' }, { path: 'stroke/x.md' }] },
      ],
    }),
  ).toBe('/wiki/stroke/abcd2_score.md');
});
