import type { components } from '@md-wiki/contracts';
import { formatDate } from '@md-wiki/domain';

type S = components['schemas'];
export type BallotsDto = S['BallotsDto'];
export type BallotItemDto = S['BallotItemDto'];
export type BallotInput = S['BallotInput'];
export type BallotVote = BallotInput['vote'];

const SOURCE_TEXT: Record<BallotItemDto['source'], string> = {
  ballot: '',
  approval: 'approved the change',
  source_check: 'checked a source',
  owner_confirmation: 'page author confirmation',
};

/** The vote card on a section (Trust labels v2, D-254): tally, every person's vote, the viewer's. */
export function ballotsModel(dto: BallotsDto) {
  const people = (n: number) => `${String(n)} ${n === 1 ? 'person' : 'people'}`;
  return {
    summary:
      dto.confirms || dto.rejects
        ? [
            dto.confirms && `Confirmed by ${people(dto.confirms)}`,
            dto.rejects && `rejected by ${people(dto.rejects)}`,
          ]
            .filter(Boolean)
            .join(', ')
        : 'Nobody has confirmed or rejected this section yet.',
    net: `Net ${dto.net > 0 ? '+' : ''}${String(dto.net)}`,
    items: dto.items.map((item) => ({
      key: item.id,
      name: item.mine ? `${item.name} (you)` : item.name,
      team: item.team,
      vote: item.vote,
      voteText: item.vote === 'confirm' ? 'Confirmed' : 'Rejected',
      how: SOURCE_TEXT[item.source],
      reason: item.reason,
      when: formatDate(new Date(item.at)),
      at: item.at,
    })),
    mine: dto.mine
      ? {
          vote: dto.mine.vote,
          text: `You ${dto.mine.vote === 'confirm' ? 'confirmed' : 'rejected'} this version`,
          withdrawId: dto.mine.source === 'ballot' ? dto.mine.id : null,
        }
      : null,
    canVote: dto.canVote,
  };
}

/** Validate the vote form; a reason is required (1–2000 chars after trimming). */
export function ballotInput(
  section: { path: string; anchor: string; sectionHash: string },
  vote: BallotVote,
  reason: string,
): { ok: true; input: BallotInput } | { ok: false; error: string } {
  const trimmed = reason.trim();
  if (!trimmed) return { ok: false, error: 'Say why, so others can follow your decision.' };
  if (trimmed.length > 2000) return { ok: false, error: 'Keep the reason under 2000 characters.' };
  return { ok: true, input: { ...section, vote, reason: trimmed } };
}
