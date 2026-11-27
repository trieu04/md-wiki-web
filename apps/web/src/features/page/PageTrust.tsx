import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { labelMeta } from '@md-wiki/domain';
import { useMemo, useState } from 'react';
import { useApi } from '../../lib/api';
import { messageForError } from '../../lib/error-copy';
import { Button } from '../../ui/Button';
import { statusTones } from '../../ui/StatusDot';
import { TrustIcon } from '../../ui/TrustIcon';
import { askHref, pageTopicRow } from '../discussions/model';
import { LocalGraphCard } from '../graph/LocalGraphCard';
import { userInitials } from '../navigation/model';
import type { PageDto } from '../markdown/model';
import { whyModel, type SectionTarget, type TrustMode } from '../trust/model';
import { followsQueryOptions, useFollowMutations, whyQueryOptions } from '../trust/queries';
import { ballotInput, ballotsModel, type BallotVote } from '../ballots/model';
import { ballotsQueryOptions, useBallotMutations } from '../ballots/queries';
import { isFollowing, pagePeopleModel } from './model';
import { pagePeopleQueryOptions, pageTopicsQueryOptions } from './queries';

const cardClass = 'flex flex-col gap-10px rounded-12 border border-edge bg-surface px-18px py-16px';
const chipClass =
  'rounded-7 border border-control bg-surface px-10px py-5px text-13 text-primary hover:bg-nav-current active:bg-nav-current aria-pressed:border-accent aria-pressed:bg-selected';

/** F-03 *Follow* in the action row (D-171). */
export function FollowButton({ path }: { path: string }) {
  const follows = useQuery(followsQueryOptions(useApi()));
  const { follow, unfollow } = useFollowMutations();
  const following = isFollowing(follows.data?.items ?? [], path);
  const busy = follow.isPending || unfollow.isPending;
  return (
    <button
      type="button"
      aria-pressed={following}
      disabled={busy || follows.isPending}
      onClick={() => {
        if (following) unfollow.mutate({ path });
        else follow.mutate({ path, muted: false });
      }}
      className={`rounded-8 border px-12px py-7px font-medium text-primary hover:bg-nav-current ${following ? 'border-accent bg-selected' : 'border-control bg-surface'}`}
    >
      {following ? 'Following' : 'Follow'}
    </button>
  );
}

/** *This section:* row under the selected section (F-03; Trust labels v2, D-254). */
export function SectionActions({
  section,
  onOpen,
}: {
  section: SectionTarget;
  onOpen: (mode: Exclude<TrustMode, 'why'>, trigger: HTMLElement, quote: string) => void;
  sawCounts: boolean;
}) {
  const ballots = useQuery(ballotsQueryOptions(useApi(), section.path, section.anchor));
  const { vote, withdraw } = useBallotMutations(section.path);
  const model = ballots.data && ballotsModel(ballots.data);
  const [draft, setDraft] = useState<BallotVote | null>(null);
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const error = vote.error ?? withdraw.error;
  const busy = vote.isPending || withdraw.isPending;
  const start = (v: BallotVote) => () => {
    setDraft(v);
    setReason('');
    setFormError(null);
  };
  const report = (event: { currentTarget: HTMLElement }) => {
    const selection = globalThis.getSelection()?.toString().trim() ?? '';
    onOpen('report', event.currentTarget, selection.slice(0, 2000));
  };
  return (
    <div className="flex flex-col gap-6px pt-4px font-ui">
      <div
        role="group"
        aria-label={`This section: ${section.title}`}
        className="flex flex-wrap items-center gap-6px text-13"
      >
        <span className="mr-4px text-muted">This section:</span>
        {model?.canVote !== false && (
          <>
            <button
              type="button"
              className={chipClass}
              aria-pressed={draft === 'confirm' || model?.mine?.vote === 'confirm'}
              disabled={busy || ballots.isPending}
              onClick={start('confirm')}
            >
              Confirm
            </button>
            <button
              type="button"
              className={chipClass}
              aria-pressed={draft === 'reject' || model?.mine?.vote === 'reject'}
              disabled={busy || ballots.isPending}
              onClick={start('reject')}
            >
              Reject
            </button>
          </>
        )}
        <button type="button" className={chipClass} onClick={report}>
          Report a problem
        </button>
        {model?.mine && !draft && (
          <span className="text-12 text-muted">
            {model.mine.text}
            {model.mine.withdrawId && (
              <>
                {' · '}
                <button
                  type="button"
                  className="text-accent underline"
                  disabled={busy}
                  onClick={() => {
                    if (model.mine?.withdrawId) withdraw.mutate(model.mine.withdrawId);
                  }}
                >
                  Withdraw
                </button>
              </>
            )}
          </span>
        )}
        {model?.canVote === false && (
          <span className="text-12 text-muted">
            You proposed this version, so others confirm it.
          </span>
        )}
      </div>
      {draft && (
        <form
          className="flex flex-col gap-6px rounded-10 border border-edge bg-surface px-12px py-10px"
          onSubmit={(event) => {
            event.preventDefault();
            const checked = ballotInput(section, draft, reason);
            if (!checked.ok) {
              setFormError(checked.error);
              return;
            }
            vote.mutate(checked.input, {
              onSuccess: () => {
                setDraft(null);
              },
            });
          }}
        >
          <label className="flex flex-col gap-4px text-13">
            <span className="font-semibold">
              {draft === 'confirm'
                ? 'Why do you confirm this section?'
                : 'Why do you reject this section?'}
            </span>
            <textarea
              className="min-h-64px rounded-7 border border-control px-8px py-6px text-13"
              value={reason}
              maxLength={2000}
              aria-invalid={!!formError}
              onChange={(event) => {
                setReason(event.target.value);
              }}
            />
          </label>
          <span className="text-12 text-muted">
            Your name and reason are shown with your vote. You can change it later.
          </span>
          {formError && <p className="text-12 text-trust-error-fg">{formError}</p>}
          <div className="flex gap-8px">
            <Button type="submit" loading={vote.isPending}>
              {draft === 'confirm' ? 'Confirm' : 'Reject'}
            </Button>
            <Button
              variant="secondary"
              type="button"
              onClick={() => {
                setDraft(null);
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}
      {error && <p className="text-12 text-trust-error-fg">{messageForError(error)}</p>}
    </div>
  );
}

/** Every person's vote on the selected section, with names and reasons (D-254). */
function BallotsCard({ section }: { section: SectionTarget }) {
  const query = useQuery(ballotsQueryOptions(useApi(), section.path, section.anchor));
  const model = query.data && ballotsModel(query.data);
  return (
    <section aria-label="Confirmations" className={cardClass}>
      <h2 className="text-15 font-bold">Confirmations</h2>
      {query.isPending ? (
        <p className="text-13 text-muted">Loading…</p>
      ) : query.isError ? (
        <p className="text-13 text-trust-error-fg">{messageForError(query.error)}</p>
      ) : (
        model && (
          <>
            <span className="text-13 text-secondary" aria-live="polite">
              {model.summary}
              {model.items.length > 0 && <span className="text-muted"> · {model.net}</span>}
            </span>
            {model.items.length > 0 && (
              <ul className="flex flex-col gap-10px">
                {model.items.map((item) => (
                  <li key={item.key} className="flex items-start gap-10px">
                    <Avatar name={item.name} />
                    <span className="flex min-w-0 flex-col">
                      <span>
                        {item.name}
                        {item.team && <span className="text-muted"> · {item.team}</span>}
                      </span>
                      <span
                        className={`text-12 font-semibold ${item.vote === 'confirm' ? 'text-trust-checked-fg' : 'text-trust-error-fg'}`}
                      >
                        {item.voteText}
                        {item.how && <span className="font-normal text-muted"> · {item.how}</span>}
                        <span className="font-normal text-muted">
                          {' · '}
                          <time dateTime={item.at}>{item.when}</time>
                        </span>
                      </span>
                      {item.reason && <span className="text-13 wrap-anywhere">{item.reason}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <span className="text-12 text-muted">
              Label = confirms − rejects: above zero is Confirmed, below zero is Under re-check.
            </span>
          </>
        )
      )}
    </section>
  );
}

function WhyCard({
  section,
  onFull,
}: {
  section: SectionTarget;
  onFull: (trigger: HTMLElement) => void;
}) {
  const why = useQuery(whyQueryOptions(useApi(), section.path, section.anchor));
  const model = why.data && whyModel(why.data);
  return (
    <section aria-label="Why this label" className={cardClass}>
      <h2 className="text-15 font-bold">Why “{section.title}” has this label</h2>
      {why.isPending ? (
        <p className="text-13 text-muted">Loading…</p>
      ) : why.isError ? (
        <p className="text-13 text-trust-error-fg">{messageForError(why.error)}</p>
      ) : (
        model && (
          <>
            <span className="inline-flex items-center gap-8px font-semibold">
              <TrustIcon label={model.label} size={14} />
              {labelMeta[model.label]}
            </span>
            {model.evidence.length ? (
              <ul className="flex flex-col gap-9px">
                {model.evidence.slice(0, 3).map((row) => (
                  <li key={row.key} className="flex flex-col text-13">
                    <span>{row.what}</span>
                    <span className="text-12 text-muted">
                      {row.when}
                      {row.meta && ` · ${row.meta}`}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-13 text-muted">No evidence recorded yet.</p>
            )}
            {model.changeIt[0] && (
              <span className="border-t border-row pt-8px text-12 text-muted">
                {model.changeIt[0]}
              </span>
            )}
          </>
        )
      )}
      <Button
        variant="link"
        className="self-start"
        onClick={(event) => {
          onFull(event.currentTarget);
        }}
      >
        Full evidence and history
      </Button>
    </section>
  );
}

function Avatar({ name }: { name: string }) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex size-28px shrink-0 items-center justify-center rounded-14 bg-avatar text-11 font-semibold text-accent-hover"
    >
      {userInitials(name)}
    </span>
  );
}

/** *People on this page* (D-253): who reviewed, edited, checked, used or discussed it, by name. */
function PagePeopleCard({ path }: { path: string }) {
  const query = useQuery(pagePeopleQueryOptions(useApi(), path));
  const model = useMemo(() => query.data && pagePeopleModel(query.data), [query.data]);
  return (
    <section aria-label="People on this page" className={cardClass}>
      <h2 className="text-15 font-bold">People on this page</h2>
      {query.isPending ? (
        <p className="text-13 text-muted">Loading…</p>
      ) : query.isError ? (
        <p className="text-13 text-trust-error-fg">{messageForError(query.error)}</p>
      ) : model?.people.length ? (
        <>
          <ul className="flex flex-col gap-10px">
            {model.people.map((person) => (
              <li key={person.key} className="flex items-start gap-10px">
                <Avatar name={person.name} />
                <span className="flex min-w-0 flex-col">
                  <span>
                    {person.name}
                    {person.team && <span className="text-muted"> · {person.team}</span>}
                  </span>
                  <span className="text-12 text-muted">
                    {person.roles} · <time dateTime={person.lastAt}>{person.last}</time>
                  </span>
                </span>
              </li>
            ))}
          </ul>
          {model.more && <span className="text-12 text-muted">{model.more}</span>}
        </>
      ) : (
        <p className="text-13 text-muted">
          Nobody has reviewed, checked or discussed this page yet.
        </p>
      )}
    </section>
  );
}

/** *Discussions* on the page (D-253): open and closed topics, newest activity first. */
function PageTopicsCard({ path }: { path: string }) {
  const query = useInfiniteQuery(pageTopicsQueryOptions(useApi(), path));
  const rows = useMemo(() => {
    const now = new Date();
    return (query.data?.pages ?? []).flatMap((page) =>
      page.items.map((item) => pageTopicRow(item, now)),
    );
  }, [query.data]);
  const total = query.data?.pages[0]?.counts.all;
  return (
    <section aria-label="Discussions" className={cardClass}>
      <h2 className="text-15 font-bold">
        Discussions{total ? <span className="font-normal text-muted"> · {total}</span> : null}
      </h2>
      {query.isPending ? (
        <p className="text-13 text-muted">Loading…</p>
      ) : query.isError && !query.data ? (
        <p className="text-13 text-trust-error-fg">{messageForError(query.error)}</p>
      ) : rows.length ? (
        <ul className="flex flex-col">
          {rows.map((row) => (
            <li key={row.id} className="border-b border-row py-8px first:pt-0 last:border-b-0">
              <a
                href={row.href}
                className="flex flex-col gap-2px text-primary no-underline hover:text-accent-hover"
              >
                <span className="font-semibold wrap-anywhere">{row.title}</span>
                <span className="flex flex-wrap items-center gap-x-8px text-12 text-muted">
                  <span className="inline-flex items-center gap-6px">
                    <span
                      aria-hidden="true"
                      className={`size-8px rounded-4 ${statusTones[row.tone]}`}
                    />
                    {row.status}
                  </span>
                  <span className="wrap-anywhere">{row.where}</span>
                  <span>{row.meta}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-13 text-muted">No discussions on this page yet.</p>
      )}
      <div className="flex flex-wrap items-center gap-12px">
        {query.hasNextPage && (
          <Button
            variant="link"
            loading={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          >
            Show more
          </Button>
        )}
        <a className="text-13" href={askHref({ path })}>
          Ask a question
        </a>
      </div>
    </section>
  );
}

function MaintainersCard({ page }: { page: PageDto }) {
  return (
    <section aria-label="Maintained by" className={cardClass}>
      <h2 className="text-15 font-bold">Maintained by</h2>
      {page.maintainers.length ? (
        <ul className="flex flex-col gap-8px">
          {page.maintainers.map(({ name }) => (
            <li key={name} className="flex items-center gap-10px">
              <span
                aria-hidden="true"
                className="inline-flex size-28px items-center justify-center rounded-14 bg-avatar text-11 font-semibold text-accent-hover"
              >
                {userInitials(name)}
              </span>
              {name}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-13 text-muted">No page authors listed.</p>
      )}
      <dl className="flex gap-10px border-t border-row pt-8px text-13">
        <dt className="text-muted">Version</dt>
        <dd>{page.versionLabel}</dd>
      </dl>
    </section>
  );
}

export function PageRail({
  page,
  section,
  onFull,
}: {
  page: PageDto;
  section: SectionTarget | null;
  revealed: boolean;
  onReveal: (revealed: boolean) => void;
  onFull: (trigger: HTMLElement) => void;
}) {
  return (
    <aside
      aria-label="About this page"
      className="flex min-w-0 max-w-rail-page grow basis-rail-page flex-col gap-14px"
    >
      {section && <WhyCard key={section.anchor} section={section} onFull={onFull} />}
      {section && <BallotsCard key={`ballots:${section.anchor}`} section={section} />}
      <LocalGraphCard path={page.path} />
      <MaintainersCard page={page} />
      <PagePeopleCard path={page.path} />
      <PageTopicsCard path={page.path} />
    </aside>
  );
}
