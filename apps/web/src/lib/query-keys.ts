import type { SearchRequest } from '../features/search/model';

export const queryKeys = {
  session: ['session', {}],
  meta: ['meta', {}],
  tree: ['wiki.tree', {}],
  recent: ['wiki.recent', { scope: 'all' }],
  search: (request: SearchRequest) => ['search', request] as const,
  page: (path: string) => ['wiki.page', { path }] as const,
  topic: (topic: string) => ['wiki.tree', { topic }] as const,
  // D-256: under the `wiki.` family so page changes refresh it with the tree.
  graph: (params: { path?: string; depth?: number }) => ['wiki.graph', params] as const,
  history: (path: string) => ['wiki.history', { path }] as const,
  adminUsers: ['admin.users', {}],
  adminTeams: ['admin.teams', {}],
  adminTokens: ['admin.tokens', {}],
  draftOpen: (path: string, section: string | null) => ['draft.open', { path, section }] as const,
  draft: (id: string) => ['draft', id] as const,
  suggestions: ['me.suggestions', {}],
  // Phase 5 (system-logic §7.4.11): prefixes `['proposals']`, `['proposal', slug]`, `['ops', …]`.
  proposals: (params: { tab: string; limit?: number }) => ['proposals', params] as const,
  proposal: (slug: string) => ['proposal', slug] as const,
  proposalDiff: (slug: string, against: 'base' | 'current') =>
    ['proposal', slug, 'diff', against] as const,
  opsBlocked: ['ops', 'blocked'],
  audit: ['ops', 'audit'],
  // Phase 6 (system-logic §7.5.7): prefixes `['topics']`, `['topic', id]`, `['proposal-discussion', slug]`.
  topics: (params: { filter: string; limit: number }) => ['topics', params] as const,
  discussionTopic: (id: string) => ['topic', id] as const,
  proposalDiscussion: (slug: string) => ['proposal-discussion', slug] as const,
  // Phase 7 (system-logic §7.6.7): prefixes `['quality', slug]`, `['draft', id, 'self-check']`, `['ops', 'jobs']`.
  quality: (slug: string) => ['quality', slug] as const,
  selfCheck: (draftId: string) => ['draft', draftId, 'self-check'] as const,
  opsJobs: (params: { kind: string; status: string }) => ['ops', 'jobs', params] as const,
  adminModels: ['admin.models', {}],
  adminRules: ['admin.rules', {}],
  // Phase 8 (system-logic §7.8): prefixes `['inbox']`, `['escalation', slug]`, `['admin.review']`.
  inbox: (params: { tab: string }) => ['inbox', params] as const,
  inboxCounts: ['inbox', { tab: 'counts' }],
  escalation: (slug: string) => ['escalation', slug] as const,
  reviewSettings: ['admin.review', {}],
  agentMetrics: (days: number) => ['ops', 'agent', { days }] as const,
  // Phase 9 (system-logic §7.7.13).
  why: (path: string, anchor: string) => ['why', path, anchor] as const,
  people: (path: string, anchor: string, reveal: boolean) =>
    ['people', path, anchor, { reveal }] as const,
  // D-254: under the `['people', path]` prefix so every credibility write refreshes it.
  ballots: (path: string, anchor: string) => ['people', path, anchor, 'ballots'] as const,
  // D-253: under the `['people', path]` and `['topics']` prefixes so reader actions refresh them.
  pagePeople: (path: string) => ['people', path, 'page'] as const,
  pageTopics: (path: string) => ['topics', { path, filter: 'all' }] as const,
  follows: ['me.follows', {}],
  activity: (kind: string) => ['me.activity', { kind }] as const,
  summary: ['me.summary', {}],
  notificationPrefs: ['me.notification-preferences', {}],
  notices: ['me.notices', {}],
  recentMine: ['wiki.recent', { scope: 'mine' }],
  notifications: ['notifications', {}],
  credibilityQueue: (type: string) => ['credibility', 'queue', { type }] as const,
  credibilityItem: (type: string, id: string) => ['credibility', 'item', type, id] as const,
  credibilityPages: ['credibility', 'pages'],
  credibilitySources: ['credibility', 'sources'],
  credibilityGates: ['admin.credibility-gates', {}],
} as const;
