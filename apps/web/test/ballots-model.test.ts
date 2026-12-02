import { describe, expect, it } from 'vitest';
import { ballotInput, ballotsModel, type BallotsDto } from '../src/features/ballots/model';

const base: BallotsDto = {
  sectionHash: 'a'.repeat(64),
  confirms: 0,
  rejects: 0,
  net: 0,
  items: [],
  mine: null,
  canVote: true,
};
const item = (over: Partial<BallotsDto['items'][number]>): BallotsDto['items'][number] => ({
  id: 'b1',
  name: 'Ana',
  team: null,
  vote: 'confirm',
  source: 'ballot',
  reason: 'Matches the datasheet',
  at: '2026-11-25T10:00:00.000Z',
  mine: false,
  ...over,
});

describe('ballotsModel (D-254)', () => {
  it('says nobody voted yet when empty', () => {
    expect(ballotsModel(base)).toMatchObject({
      summary: 'Nobody has confirmed or rejected this section yet.',
      mine: null,
    });
  });
  it('summarises confirms and rejects and the net', () => {
    const m = ballotsModel({ ...base, confirms: 2, rejects: 1, net: 1 });
    expect(m.summary).toBe('Confirmed by 2 people, rejected by 1 person');
    expect(m.net).toBe('Net +1');
    expect(ballotsModel({ ...base, rejects: 1, net: -1 }).summary).toBe('rejected by 1 person');
  });
  it('marks the viewer and how an implicit vote came about', () => {
    const mine = item({ mine: true, vote: 'reject' });
    const approval = item({ id: 'p:a', source: 'approval', name: 'Rev' });
    const m = ballotsModel({ ...base, items: [mine, approval], mine });
    expect(m.items.map((i) => [i.name, i.voteText, i.how])).toEqual([
      ['Ana (you)', 'Rejected', ''],
      ['Rev', 'Confirmed', 'approved the change'],
    ]);
    expect(m.mine).toEqual({ vote: 'reject', text: 'You rejected this version', withdrawId: 'b1' });
    // an approval cannot be withdrawn as a ballot; the reviewer votes again instead
    expect(ballotsModel({ ...base, mine: approval }).mine?.withdrawId).toBeNull();
  });
});

describe('ballotInput', () => {
  const s = { path: 'a.md', anchor: 'x', sectionHash: 'a'.repeat(64) };
  it('requires a reason and trims it', () => {
    expect(ballotInput(s, 'confirm', '   ').ok).toBe(false);
    expect(ballotInput(s, 'reject', 'x'.repeat(2001)).ok).toBe(false);
    expect(ballotInput(s, 'confirm', '  ok  ')).toEqual({
      ok: true,
      input: { ...s, vote: 'confirm', reason: 'ok' },
    });
  });
});
