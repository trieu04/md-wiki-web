import { Inject, Injectable } from '@nestjs/common';
import {
  implicitVotes,
  labelInputFromEvidence,
  tallyVotes,
  type BallotVote,
} from '@md-wiki/domain';
import type { Identity } from '../auth/auth.service.js';
import { audit } from '../auth/credentials.js';
import { AppError } from '../common/app-error.js';
import { currentSection } from '../wiki/current-sections.js';
import type { Wire } from '../wiki/read.dto.js';
import type { SectionKey } from '../wiki/section-evidence.js';
import { wikiPath } from '../wiki/storage/wiki-storage.js';
import { AttestationsService } from './attestations.service.js';
import { CredibilityCore, type Db } from './credibility-core.js';
import type { BallotInput, BallotItemDto, BallotResultDto, BallotsDto } from './credibility.dto.js';

type Source = BallotItemDto['source'];

/**
 * Confirm/reject ballots (Trust labels v2, D-254). Any signed-in person except the submitter of the
 * section version votes once per version with a reason; a new vote replaces their previous one (the
 * old ballot gets a `withdrawn` event, history is kept). The label counts each person's latest vote,
 * including a person's approval of the publishing proposal, their source checks and owner
 * confirmations: net > 0 is *Confirmed*, net < 0 is *Under re-check*.
 */
@Injectable()
export class BallotsService {
  constructor(
    @Inject(CredibilityCore) private readonly core: CredibilityCore,
    @Inject(AttestationsService) private readonly attestations: AttestationsService,
  ) {}

  private get db() {
    return this.core.db;
  }

  private async section(rawPath: string, anchor: string, db: Db) {
    const path = wikiPath(rawPath).path;
    const found = await currentSection(db, { path, anchor }).catch((error: unknown) => {
      if (error instanceof AppError && error.code === 'VALIDATION_FAILED')
        throw new AppError('NOT_FOUND', 'No such section');
      throw error;
    });
    return { ...found, key: { path, anchor, sectionHash: found.section.sectionHash } };
  }

  async list(
    identity: Identity,
    rawPath: string,
    anchor: string,
    db: Db = this.db,
  ): Promise<Wire<BallotsDto>> {
    const { key } = await this.section(rawPath, anchor, db);
    return this.forKey(identity, key, db);
  }

  async forKey(identity: Identity, key: SectionKey, db: Db = this.db): Promise<Wire<BallotsDto>> {
    const [detailed] = await this.core.labels.detailed([key], db);
    if (!detailed) throw new AppError('INTERNAL');
    const e = detailed.evidence;
    const tally = tallyVotes(implicitVotes(labelInputFromEvidence(e)), key.sectionHash);

    // where each counting vote came from, and its reason
    const origin = new Map<string, { source: Source; reason: string }>();
    for (const b of e.ballots) origin.set(b.id, { source: 'ballot', reason: b.reason });
    for (const c of e.sourceChecks)
      origin.set(c.id, {
        source: 'source_check',
        reason: `Checked against ${c.sourceTitle ?? c.sourceRef}${c.location ? ` (${c.location})` : ''}`,
      });
    for (const o of e.ownerConfirmations)
      origin.set(o.id, { source: 'owner_confirmation', reason: o.note });
    const reviewIds = e.reviews.filter((r) => r.kind === 'person').map((r) => r.id);
    if (reviewIds.length) {
      const publications = await db.publication.findMany({
        where: { id: { in: reviewIds.map((id) => id.split(':')[0] ?? '') } },
        select: { id: true, decision: { select: { reason: true } } },
      });
      for (const id of reviewIds) {
        const p = publications.find((x) => x.id === id.split(':')[0]);
        origin.set(id, { source: 'approval', reason: p?.decision.reason || 'Approved the change' });
      }
    }

    const users = new Map(
      (
        await db.user.findMany({
          where: { id: { in: tally.current.map((v) => v.voterId) } },
          select: { id: true, name: true, team: { select: { name: true } } },
        })
      ).map((u) => [u.id, u]),
    );
    const me = identity.user.id;
    const items = tally.current
      .map((v): Wire<BallotItemDto> => {
        const o = origin.get(v.id) ?? { source: 'ballot' as const, reason: '' };
        const u = users.get(v.voterId);
        return {
          id: v.id,
          name: u?.name ?? 'Unknown person',
          team: u?.team?.name ?? null,
          vote: v.vote,
          source: o.source,
          reason: o.reason,
          at: v.time,
          mine: v.voterId === me,
        };
      })
      .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
    const { submitters } = await this.core.authorship(key, db);
    return {
      sectionHash: key.sectionHash,
      confirms: tally.confirms.length,
      rejects: tally.rejects.length,
      net: tally.net,
      items,
      mine: items.find((i) => i.mine) ?? null,
      canVote: identity.kind === 'session' && identity.user.kind === 'human' && !submitters.has(me),
    };
  }

  async vote(identity: Identity, input: BallotInput): Promise<Wire<BallotResultDto>> {
    this.core.requireRole(identity, 'attest');
    if (identity.kind !== 'session') throw new AppError('FORBIDDEN');
    const path = wikiPath(input.path).path;
    const key = { path, anchor: input.anchor, sectionHash: input.sectionHash };
    const { page } = await currentSection(this.db, key);
    const { submitters } = await this.core.authorship(key);
    const me = identity.user.id;
    if (submitters.has(me)) throw new AppError('FORBIDDEN', 'You proposed this version');
    const reason = input.reason.trim();
    if (!reason)
      throw new AppError('VALIDATION_FAILED', 'A reason is required', [
        { path: 'reason', code: 'REQUIRED', message: 'A reason is required' },
      ]);
    const vote: BallotVote = input.vote;

    await this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`ballot|${me}|${path}|${key.anchor}|${key.sectionHash}`}))`;
      const previous = await tx.attestation.findMany({
        where: { ...key, actorId: me, kind: { in: ['confirm', 'reject'] } },
        orderBy: { createdAt: 'asc' },
      });
      const withdrawn = new Set(
        (
          await tx.attestationEvent.findMany({
            where: { attestationId: { in: previous.map((p) => p.id) }, status: 'withdrawn' },
            select: { attestationId: true },
          })
        ).map((x) => x.attestationId),
      );
      const active = previous.filter((p) => !withdrawn.has(p.id));
      if (active.some((a) => a.kind === vote && a.note === reason))
        throw new AppError('ALREADY_EXISTS', 'You already voted this way for this version');
      for (const a of active)
        await this.attestations.appendEvent(tx, a.id, me, 'withdrawn', `Changed vote to ${vote}`);
      const row = await tx.attestation.create({
        data: {
          ...key,
          versionLabel: page.versionLabel,
          actorId: me,
          teamId: identity.user.teamId,
          role: identity.user.roles[0] ?? 'reader',
          kind: vote,
          details: {},
          sawCounts: true,
          note: reason,
        },
      });
      await audit(tx, identity.user, 'ballot.cast', 'attestation', row.id, {
        vote,
        replaced: active.map((a) => a.id),
        ...key,
      });
    });
    this.core.emitPages([path]);
    const [ballots, label] = await Promise.all([
      this.forKey(identity, key),
      this.core.labelOf(key),
    ]);
    return { ballots, label };
  }
}
