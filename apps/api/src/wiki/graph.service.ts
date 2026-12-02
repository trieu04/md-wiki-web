import { Inject, Injectable } from '@nestjs/common';
import {
  buildLinkGraph,
  extractPageLinks,
  graphNeighbourhood,
  parseStatusBlock,
  type LinkGraph,
} from '@md-wiki/domain';
import { AppError } from '../common/app-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { WikiIndexer } from './indexer/wiki-indexer.js';
import type { GraphDto, GraphInput, Wire } from './read.dto.js';
import { decodeMarkdown, wikiPath } from './storage/wiki-storage.js';

const CHUNK = 250;

/**
 * Read-only page link graph (D-256). Nodes are the pages `/wiki/tree` lists to the same caller
 * (`wiki.read`); links are extracted from each page's current snapshot by the domain rules and
 * cached per path + content hash, so a request only parses pages that changed since the last one.
 */
@Injectable()
export class WikiGraphService {
  private cache = new Map<string, { sha256: string; links: readonly string[] }>();

  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(WikiIndexer) private readonly indexer: WikiIndexer,
  ) {}

  async graph({ path, depth }: GraphInput): Promise<Wire<GraphDto>> {
    const center = path === undefined ? undefined : wikiPath(path).path;
    const pages = await this.db.page.findMany({
      select: {
        path: true,
        title: true,
        topic: true,
        currentVersionLabel: true,
        currentSha256: true,
      },
    });
    if (center !== undefined && !pages.some((page) => page.path === center)) {
      throw new AppError('NOT_FOUND');
    }
    const misses = pages.filter((page) => this.cache.get(page.path)?.sha256 !== page.currentSha256);
    for (let i = 0; i < misses.length; i += CHUNK) {
      const chunk = misses.slice(i, i + CHUNK);
      const rows = await this.db.snapshot.findMany({
        where: { OR: chunk.map((page) => ({ path: page.path, label: page.currentVersionLabel })) },
        select: { path: true, label: true, sha256: true, content: true },
      });
      for (const row of rows) {
        this.cache.set(row.path, { sha256: row.sha256, links: this.links(row.path, row.content) });
      }
    }
    // Forget deleted pages so the cache is bounded by the wiki.
    const current = new Set(pages.map((page) => page.path));
    for (const key of this.cache.keys()) if (!current.has(key)) this.cache.delete(key);
    const links = new Map<string, readonly string[]>();
    for (const [key, entry] of this.cache) links.set(key, entry.links);
    const full = buildLinkGraph(
      pages.map(({ path, title, topic }) => ({ path, title, topic })),
      links,
    );
    const graph: LinkGraph =
      center === undefined ? full : (graphNeighbourhood(full, center, depth ?? 1) ?? full);
    const names = new Map<string, string>();
    const topicName = (id: string) => {
      const name = names.get(id) ?? this.indexer.topicName(id);
      names.set(id, name);
      return name;
    };
    return {
      nodes: graph.nodes.map(({ path, title, topic, linksIn, linksOut, unresolved }) => ({
        path,
        title,
        topic: { id: topic, name: topicName(topic) },
        linksOut,
        linksIn,
        unresolved,
      })),
      edges: graph.edges.map(({ source, target }) => ({ source, target })),
      unresolved: graph.unresolvedLinks.map(({ source, target }) => ({ source, target })),
    };
  }

  private links(path: string, content: Uint8Array): readonly string[] {
    try {
      return extractPageLinks(parseStatusBlock(decodeMarkdown(Buffer.from(content))).body, path);
    } catch {
      // An undecodable snapshot has no readable links; the page stays a node.
      return [];
    }
  }
}
