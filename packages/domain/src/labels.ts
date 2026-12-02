// Best to worst (also the page aggregation order).
export const LABEL_ORDER = ['checked', 'reviewed', 'not_reviewed', 'recheck', 'error'] as const;
export type Label = (typeof LABEL_ORDER)[number];

/** An empty search selection is unrestricted; recheck results always remain visible. */
export function matchesLabelSelection(label: Label, selected: ReadonlySet<Label>): boolean {
  return selected.size === 0 || selected.has(label) || label === 'recheck';
}

export type ReviewerKind = 'person' | 'agent';
export interface LabelDto {
  label: Label;
  since: string | null;
  reviewerKind: ReviewerKind | null;
  reason: string | null;
  /** Net confirmations (confirms − rejects) when the label is `checked` (*Confirmed*), else absent. */
  confirmedBy?: number;
}

/**
 * One person's latest ballot on a section version (Trust labels v2, D-254): an explicit
 * confirm/reject, a human approval of the proposal that published it, a human `supported` source
 * check or an owner confirmation (all count as confirm). Only the latest per voter counts.
 */
export interface Vote {
  id: string;
  voterId: string;
  vote: 'confirm' | 'reject';
  sectionHash: string;
  time: string;
}

const byTime = (votes: readonly Vote[]) =>
  [...votes].sort((a, b) =>
    timeKey(a.time) < timeKey(b.time) ? -1 : timeKey(a.time) > timeKey(b.time) ? 1 : 0,
  );

/** Latest vote per voter on `hash` and the net tally (confirms − rejects). */
export function tallyVotes(votes: readonly Vote[], hash: string) {
  const latest = new Map<string, Vote>();
  for (const v of votes) {
    if (v.sectionHash !== hash) continue;
    const prev = latest.get(v.voterId);
    if (
      !prev ||
      timeKey(v.time) > timeKey(prev.time) ||
      (timeKey(v.time) === timeKey(prev.time) && v.id > prev.id)
    )
      latest.set(v.voterId, v);
  }
  const current = [...latest.values()];
  const confirms = current.filter((v) => v.vote === 'confirm');
  const rejects = current.filter((v) => v.vote === 'reject');
  return { current, confirms, rejects, net: confirms.length - rejects.length };
}

interface Evidence {
  id: string;
  sectionHash: string;
  time: string; // ISO-8601 UTC, per system-logic §2
}
interface AttributedEvidence extends Evidence {
  kind: ReviewerKind;
  /** The accountable person, when known (votes are counted per person; defaults to the record id). */
  voterId?: string;
}
interface Issue extends AttributedEvidence {
  reason: string;
}
interface ReviewedVersion extends AttributedEvidence {
  reason?: 'source not checkable';
}
interface SourceCheck extends Evidence {
  checkerKind: ReviewerKind;
  result: 'supported' | 'not_supported' | 'unverifiable';
  valid: boolean;
  voterId?: string;
}

/**
 * Rule 4's calibrated threshold (system-logic §7.7.2, gate `label_threshold`). Off by default; when
 * on, a computed score must reach θ (θ − hysteresis while the section is already checked). A
 * missing score (`p: null`) leaves rule 4 evidence-only: a lagging score never makes a label false.
 */
export interface LabelThreshold {
  enabled: boolean;
  theta: number;
  hysteresis: number;
  p: number | null;
  previous: Label | null;
}

/** Evidence for one (path, anchor). Reviewed versions are published; issue lists contain only still-open issues. */
export interface SectionLabelInput {
  currentHash: string;
  confirmedErrors: readonly Issue[];
  openRecheckReasons: readonly Issue[];
  reviewedVersions: readonly ReviewedVersion[];
  sourceChecks: readonly SourceCheck[];
  ownerConfirmations: readonly (AttributedEvidence & { valid: boolean })[];
  /** Ballots (D-254). Net > 0 gives *Confirmed*, net < 0 gives *Under re-check*. */
  votes?: readonly Vote[];
  threshold?: LabelThreshold;
}

export function meetsThreshold(threshold: LabelThreshold | undefined): boolean {
  if (!threshold?.enabled || threshold.p === null) return true;
  const floor =
    threshold.previous === 'checked' ? threshold.theta - threshold.hysteresis : threshold.theta;
  return threshold.p >= floor;
}

// Compare UTC instants, not timestamp spelling (fractional precision can vary).
function timeKey(time: string): string {
  const [seconds = '', fraction = ''] = time.slice(0, -1).split('.');
  return `${seconds}.${fraction.replace(/0+$/, '')}`;
}

function pick<T extends AttributedEvidence>(
  records: readonly T[],
  hash: string,
  order: 'earliest' | 'latest',
): T | undefined {
  let best: T | undefined;
  let bestTime = '';
  for (const record of records) {
    if (record.sectionHash !== hash) continue;
    const time = timeKey(record.time);
    if (
      !best ||
      (order === 'earliest' ? time < bestTime : time > bestTime) ||
      (time === bestTime &&
        (record.kind !== best.kind ? record.kind === 'person' : record.id < best.id))
    ) {
      best = record;
      bestTime = time;
    }
  }
  return best;
}

/**
 * Every vote of a section (D-254): explicit ballots plus the accountable human acts that count as a
 * confirm: a person's approval of the proposal that published the version, a person's valid
 * `supported` source check, a valid owner confirmation.
 */
export function implicitVotes(input: SectionLabelInput): Vote[] {
  const confirm = (r: {
    id: string;
    sectionHash: string;
    time: string;
    voterId?: string;
  }): Vote => ({
    id: r.id,
    voterId: r.voterId ?? r.id,
    vote: 'confirm',
    sectionHash: r.sectionHash,
    time: r.time,
  });
  return [
    ...input.reviewedVersions.filter((r) => r.kind === 'person').map(confirm),
    ...input.sourceChecks
      .filter((c) => c.valid && c.result === 'supported' && c.checkerKind === 'person')
      .map(confirm),
    ...input.ownerConfirmations.filter((c) => c.valid).map(confirm),
    ...(input.votes ?? []),
  ];
}

export function computeSectionLabel(input: SectionLabelInput): LabelDto {
  const hash = input.currentHash;
  const tally = tallyVotes(implicitVotes(input), hash);
  const rejected: Issue[] =
    tally.net < 0
      ? [
          {
            id: tally.rejects[0]?.id ?? 'votes',
            sectionHash: hash,
            time: byTime(tally.rejects)[0]?.time ?? '',
            kind: 'person',
            reason: `Rejected by ${String(tally.rejects.length)} ${tally.rejects.length === 1 ? 'person' : 'people'}${tally.confirms.length ? `, confirmed by ${String(tally.confirms.length)}` : ''}`,
          },
        ]
      : [];
  for (const [label, issues] of [
    ['error', input.confirmedErrors],
    ['recheck', [...input.openRecheckReasons, ...rejected]],
  ] as const) {
    const issue = pick(issues, hash, 'earliest');
    if (issue) return { label, since: issue.time, reviewerKind: null, reason: issue.reason };
  }

  if (tally.net > 0 && meetsThreshold(input.threshold)) {
    const since = byTime(tally.confirms).at(-1)?.time ?? null;
    return {
      label: 'checked',
      since,
      reviewerKind: 'person',
      reason: null,
      confirmedBy: tally.net,
    };
  }

  const review = pick(input.reviewedVersions, hash, 'latest');
  if (!review) return { label: 'not_reviewed', since: null, reviewerKind: null, reason: null };
  return {
    label: 'reviewed',
    since: review.time,
    reviewerKind: review.kind,
    reason: review.reason ?? null,
  };
}

export function pageLabel(sections: readonly LabelDto[]): {
  label: Label;
  spread: Record<Label, number>;
} {
  const spread = { checked: 0, reviewed: 0, not_reviewed: 0, recheck: 0, error: 0 };
  let worst: Label = sections.length ? 'checked' : 'not_reviewed';
  for (const { label } of sections) {
    spread[label]++;
    if (LABEL_ORDER.indexOf(label) > LABEL_ORDER.indexOf(worst)) worst = label;
  }
  return { label: worst, spread };
}
