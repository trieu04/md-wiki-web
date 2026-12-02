import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type Simulation,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from 'd3-force';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../../ui/Button';
import {
  DEFAULT_GRAPH_SETTINGS,
  TOPIC_COLOURS,
  approach,
  arrowHead,
  fitView,
  graphForces,
  hubDegree,
  labelOpacity,
  neighbourhood,
  nodeAt,
  nodeDetails,
  pan,
  toWorld,
  zoomAt,
  type GraphLinkView,
  type GraphNodeView,
  type GraphSettings,
  type Point,
  type View,
} from './model';

/** `newTab`: Cmd/Ctrl-click or middle click. */
export type OpenOptions = { newTab: boolean };
/** Fraction of the remaining fade done per frame (~150 ms at 60 fps). */
const FADE_RATE = 0.25;
/** Arrow heads only once links are long enough on screen to carry them. */
const ARROW_MIN_ZOOM = 0.4;

type SimNode = GraphNodeView & SimulationNodeDatum & { x: number; y: number; baseRadius: number };
type SimLink = SimulationLinkDatum<SimNode> & { source: SimNode; target: SimNode; mutual: boolean };
type Drag =
  | { type: 'node'; node: SimNode; start: Point; moved: boolean; pointer: number }
  | { type: 'pan'; start: Point; view: View; moved: boolean; pointer: number };

const ZOOM_STEP = 1.25;
const PAN_STEP = 48;
const CLICK_SLOP = 4;
const paletteVars = [
  ...TOPIC_COLOURS,
  '--color-control',
  '--color-accent',
  '--color-primary',
  '--color-secondary',
  '--color-surface',
  '--font-ui',
] as const;

function readPalette(element: Element) {
  const style = getComputedStyle(element);
  return Object.fromEntries(
    paletteVars.map((name) => [name, style.getPropertyValue(name).trim()]),
  ) as Record<(typeof paletteVars)[number], string>;
}

/**
 * Force-directed page graph on a canvas (performant for ~1000 nodes): drag pages, drag the
 * background to pan, wheel or +/− to zoom, arrows to pan, 0 to fit. Hovering a page highlights it
 * and its neighbours; a click (or Enter on the focused page in the list beside it) opens it.
 * With `onSelect` (Graph screen, D-257) a click selects the page and a double click opens it;
 * `frame` names the pages the camera fits (the tree selection) until the reader pans or zooms.
 */
export function GraphCanvas({
  nodes,
  links,
  matches = null,
  focusId = null,
  pinFocus = false,
  frame: frameIds = null,
  settings = DEFAULT_GRAPH_SETTINGS,
  label,
  className = '',
  onOpen,
  onSelect,
}: {
  /** Display and force settings (Graph screen panel); defaults elsewhere. */
  settings?: GraphSettings;
  nodes: readonly GraphNodeView[];
  links: readonly GraphLinkView[];
  matches?: ReadonlySet<string> | null;
  /** The current page: ringed, and pinned at the centre when `pinFocus`. */
  focusId?: string | null;
  pinFocus?: boolean;
  /** Pages the camera fits instead of the whole graph; `null` = everything. */
  frame?: ReadonlySet<string> | null;
  label: string;
  className?: string;
  /** Not called for ghost nodes (unresolved targets): there is no page to open. */
  onOpen: (node: GraphNodeView, options: OpenOptions) => void;
  onSelect?: (node: GraphNodeView) => void;
}) {
  const options = useRef(settings);
  options.current = settings;
  /** Current (animated) opacity of each node and label, eased toward the target each frame. */
  const fades = useRef(new Map<string, { node: number; label: number }>());
  const open = (node: GraphNodeView, newTab: boolean) => {
    if (!node.ghost) onOpen(node, { newTab });
  };
  const wrapper = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const simulation = useRef<Simulation<SimNode, SimLink> | null>(null);
  const simNodes = useRef<SimNode[]>([]);
  const simLinks = useRef<SimLink[]>([]);
  const positions = useRef(new Map<string, { x: number; y: number }>());
  const view = useRef<View>({ x: 0, y: 0, k: 1 });
  const size = useRef({ width: 0, height: 0, dpr: 1 });
  const userMoved = useRef(false);
  const drag = useRef<Drag | null>(null);
  const frame = useRef(0);
  const palette = useRef<ReturnType<typeof readPalette> | null>(null);
  const [hover, setHover] = useState<{ node: GraphNodeView; at: Point } | null>(null);
  const hoverId = useRef<string | null>(null);
  const emphasis = useRef({ matches, focusId });
  emphasis.current = { matches, focusId };
  const framing = useRef(frameIds);
  framing.current = frameIds;
  const pinnedId = pinFocus ? focusId : null;
  /** The nodes the camera fits: the framed ones when any is drawn, else all. */
  const framed = useCallback(() => {
    const ids = framing.current;
    const picked = ids ? simNodes.current.filter(({ id }) => ids.has(id)) : [];
    return picked.length ? picked : simNodes.current;
  }, []);
  const hubs = useMemo(() => hubDegree(nodes), [nodes]);
  const adjacency = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const { source, target } of links) {
      map.set(source, (map.get(source) ?? new Set()).add(target));
      map.set(target, (map.get(target) ?? new Set()).add(source));
    }
    return map;
  }, [links]);

  const draw = useCallback(() => {
    frame.current = 0;
    const element = canvas.current;
    const context = element?.getContext('2d');
    if (!element || !context) return;
    palette.current ??= readPalette(element);
    const colours = palette.current;
    const { width, height, dpr } = size.current;
    const { x, y, k } = view.current;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, width * dpr, height * dpr);
    context.setTransform(dpr * k, 0, 0, dpr * k, dpr * x, dpr * y);
    const { matches: found, focusId: focus } = emphasis.current;
    const { linkWidth, arrows, labelZoom } = options.current;
    const highlight = neighbourhood({ adjacency }, hoverId.current);
    const dimmed = (id: string) =>
      highlight ? !highlight.has(id) : found ? !found.has(id) && id !== focus : false;
    const emphasisedIds = (node: SimNode) =>
      node.id === focus || !!highlight?.has(node.id) || (!!found?.has(node.id) && found.size <= 40);

    // Ease every node and label toward its target opacity; keep drawing until all settle.
    let animating = false;
    const fade = new Map<string, { node: number; label: number }>();
    for (const node of simNodes.current) {
      const dim = dimmed(node.id);
      const emphasised = emphasisedIds(node);
      const nodeTarget = dim ? 0.18 : 1;
      const zoomed = labelOpacity(node, k, emphasised, hubs, labelZoom);
      const labelTarget = emphasised ? (dim ? 0.35 : 1) : dim ? 0 : zoomed;
      const previous = fades.current.get(node.id) ?? { node: nodeTarget, label: labelTarget };
      const next = {
        node: approach(previous.node, nodeTarget, FADE_RATE),
        // Zooming changes label targets every wheel step: follow zoom at once, ease the rest.
        label: highlight || found ? approach(previous.label, labelTarget, FADE_RATE) : labelTarget,
      };
      if (next.node !== nodeTarget || next.label !== labelTarget) animating = true;
      fade.set(node.id, next);
    }
    fades.current = fade;
    const alphaOf = (id: string) => fade.get(id)?.node ?? 1;

    // Links: batched per opacity step, then the hovered page's links on top in accent.
    const stroke = linkWidth / k;
    const showArrows = arrows && k >= ARROW_MIN_ZOOM;
    const arrowSize = (4 + 2 * linkWidth) / Math.max(k, 1);
    const head = (from: SimNode, to: SimNode) => {
      const tip = arrowHead(from, to, arrowSize);
      if (!tip) return;
      context.moveTo(tip.tip.x, tip.tip.y);
      context.lineTo(tip.left.x, tip.left.y);
      context.lineTo(tip.right.x, tip.right.y);
      context.closePath();
    };
    const strokeLinks = (group: readonly SimLink[], colour: string, lineWidth: number) => {
      context.strokeStyle = colour;
      context.fillStyle = colour;
      context.lineWidth = lineWidth;
      context.setLineDash([]);
      context.beginPath();
      for (const link of group) {
        context.moveTo(link.source.x, link.source.y);
        context.lineTo(link.target.x, link.target.y);
      }
      context.stroke();
      if (!showArrows) return;
      context.beginPath();
      for (const link of group) {
        head(link.source, link.target);
        if (link.mutual) head(link.target, link.source);
      }
      context.fill();
    };
    const quiet = new Map<number, SimLink[]>();
    const strong: SimLink[] = [];
    for (const link of simLinks.current) {
      const incident =
        hoverId.current !== null &&
        (link.source.id === hoverId.current || link.target.id === hoverId.current);
      if (incident) {
        strong.push(link);
        continue;
      }
      const base = highlight || found ? 0.25 : 0.9;
      const step =
        Math.round(base * Math.min(alphaOf(link.source.id), alphaOf(link.target.id)) * 20) / 20;
      const group = quiet.get(step);
      if (group) group.push(link);
      else quiet.set(step, [link]);
    }
    for (const [alpha, group] of quiet) {
      context.globalAlpha = Math.max(alpha, 0.05);
      strokeLinks(group, colours['--color-control'], stroke);
    }
    if (strong.length) {
      context.globalAlpha = 1;
      strokeLinks(strong, colours['--color-accent'], 1.6 * stroke);
    }

    for (const node of simNodes.current) {
      context.globalAlpha = alphaOf(node.id);
      context.beginPath();
      context.arc(node.x, node.y, node.radius, 0, 2 * Math.PI);
      if (node.ghost) {
        // Not created yet: hollow, dashed outline.
        context.fillStyle = colours['--color-surface'];
        context.fill();
        context.setLineDash([2 / k, 2 / k]);
        context.lineWidth = 1.2 / k;
        context.strokeStyle = colours['--color-muted'];
        context.stroke();
        context.setLineDash([]);
      } else {
        context.fillStyle = colours[node.colour] || colours['--color-accent'];
        context.fill();
      }
      const ringed = node.id === focus || node.id === hoverId.current || !!found?.has(node.id);
      if (ringed) {
        context.lineWidth = 2 / k;
        context.strokeStyle =
          node.id === focus ? colours['--color-primary'] : colours['--color-accent'];
        context.beginPath();
        context.arc(node.x, node.y, node.radius + 2.5 / k, 0, 2 * Math.PI);
        context.stroke();
      }
    }

    const fontSize = 11 / k;
    context.font = `500 ${String(fontSize)}px ${colours['--font-ui'] || 'sans-serif'}`;
    context.textAlign = 'center';
    context.textBaseline = 'top';
    context.lineJoin = 'round';
    for (const node of simNodes.current) {
      const alpha = fade.get(node.id)?.label ?? 0;
      if (alpha <= 0.02) continue;
      context.globalAlpha = alpha;
      const top = node.y + node.radius + 3 / k;
      context.lineWidth = 3 / k;
      context.strokeStyle = colours['--color-surface'];
      context.strokeText(node.title, node.x, top);
      context.fillStyle = node.ghost ? colours['--color-muted'] : colours['--color-secondary'];
      context.fillText(node.title, node.x, top);
    }
    context.globalAlpha = 1;
    if (animating) frame.current = requestAnimationFrame(redraw.current);
  }, [adjacency, hubs]);
  const redraw = useRef(draw);
  redraw.current = draw;

  const schedule = useCallback(() => {
    if (!frame.current) frame.current = requestAnimationFrame(draw);
  }, [draw]);

  const fit = useCallback(() => {
    const { width, height } = size.current;
    view.current = fitView(framed(), width, height);
    schedule();
  }, [schedule, framed]);

  // Rebuild the simulation when the data changes; keep positions of pages already placed.
  useEffect(() => {
    const placed = positions.current;
    const count = nodes.length;
    simNodes.current = nodes.map((node, i) => {
      const old = placed.get(node.id);
      // Phyllotaxis start: deterministic and already spread out.
      const angle = i * Math.PI * (3 - Math.sqrt(5));
      const radius = 10 * Math.sqrt(i + 0.5);
      const pinned = node.id === pinnedId;
      return {
        ...node,
        baseRadius: node.radius,
        radius: node.radius * options.current.nodeSize,
        x: pinned ? 0 : (old?.x ?? radius * Math.cos(angle)),
        y: pinned ? 0 : (old?.y ?? radius * Math.sin(angle)),
        ...(pinned && { fx: 0, fy: 0 }),
      };
    });
    const byId = new Map(simNodes.current.map((node) => [node.id, node]));
    simLinks.current = links.flatMap(({ source, target, mutual }) => {
      const s = byId.get(source);
      const t = byId.get(target);
      return s && t ? [{ source: s, target: t, mutual }] : [];
    });
    const forces = graphForces(options.current, count);
    const sim = forceSimulation<SimNode, SimLink>(simNodes.current)
      .force(
        'link',
        forceLink<SimNode, SimLink>(simLinks.current)
          .distance(forces.distance)
          .strength(forces.link),
      )
      .force(
        'charge',
        forceManyBody<SimNode>()
          .strength(-forces.repel)
          .theta(0.9)
          .distanceMax(forces.repelDistance),
      )
      .force('x', forceX<SimNode>(0).strength(forces.center))
      .force('y', forceY<SimNode>(0).strength(forces.center))
      .force(
        'collide',
        forceCollide<SimNode>((node) => node.radius + 2),
      )
      .alphaDecay(forces.decay)
      .on('tick', () => {
        for (const node of simNodes.current) placed.set(node.id, { x: node.x, y: node.y });
        // The camera follows the layout until the reader pans or zooms.
        if (!userMoved.current) {
          const { width, height } = size.current;
          view.current = fitView(framed(), width, height);
        }
        schedule();
      });
    simulation.current = sim;
    schedule();
    return () => {
      sim.stop();
      sim.on('tick', null);
    };
  }, [nodes, links, pinnedId, schedule, framed]);

  useEffect(schedule, [matches, focusId, schedule]);

  // Settings change the running layout in place: sizes, then forces, then a gentle re-heat.
  const { nodeSize, centerForce, repelForce, linkForce, linkDistance } = settings;
  useEffect(() => {
    const sim = simulation.current;
    if (!sim) return;
    for (const node of simNodes.current) node.radius = node.baseRadius * nodeSize;
    const forces = graphForces(
      { ...options.current, nodeSize, centerForce, repelForce, linkForce, linkDistance },
      simNodes.current.length,
    );
    sim
      .force<ReturnType<typeof forceLink<SimNode, SimLink>>>('link')
      ?.distance(forces.distance)
      .strength(forces.link);
    sim.force<ReturnType<typeof forceManyBody<SimNode>>>('charge')?.strength(-forces.repel);
    sim.force<ReturnType<typeof forceX<SimNode>>>('x')?.strength(forces.center);
    sim.force<ReturnType<typeof forceY<SimNode>>>('y')?.strength(forces.center);
    sim
      .force<ReturnType<typeof forceCollide<SimNode>>>('collide')
      ?.radius((node) => node.radius + 2);
    sim.alpha(Math.max(sim.alpha(), 0.3)).restart();
  }, [nodeSize, centerForce, repelForce, linkForce, linkDistance]);

  // Display-only settings just redraw.
  useEffect(schedule, [settings.arrows, settings.linkWidth, settings.labelZoom, schedule]);

  // A new selection re-frames the camera (and it keeps following the layout again).
  useEffect(() => {
    userMoved.current = false;
    fit();
  }, [frameIds, fit]);

  // Canvas size follows its box (device-pixel sharp).
  useEffect(() => {
    const box = wrapper.current;
    const element = canvas.current;
    if (!box || !element) return;
    const resize = () => {
      const { width, height } = box.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      size.current = { width, height, dpr };
      element.width = Math.max(1, Math.round(width * dpr));
      element.height = Math.max(1, Math.round(height * dpr));
      if (!userMoved.current) view.current = fitView(framed(), width, height);
      schedule();
    };
    resize();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(resize);
    observer.observe(box);
    return () => {
      observer.disconnect();
    };
  }, [schedule, framed]);

  // Wheel zoom needs a non-passive listener to keep the page from scrolling.
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      userMoved.current = true;
      view.current = zoomAt(
        view.current,
        { x: event.clientX - rect.left, y: event.clientY - rect.top },
        Math.exp(-event.deltaY * 0.0015),
      );
      schedule();
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => {
      element.removeEventListener('wheel', wheel);
    };
  }, [schedule]);

  useEffect(
    () => () => {
      if (frame.current) cancelAnimationFrame(frame.current);
      // Reset so a remount (React StrictMode) can schedule frames again.
      frame.current = 0;
    },
    [],
  );

  const local = (event: { clientX: number; clientY: number }): Point => {
    const rect = canvas.current?.getBoundingClientRect();
    return { x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0) };
  };
  const pick = (point: Point) =>
    nodeAt(simNodes.current, toWorld(view.current, point), view.current.k);
  const setHovered = (node: SimNode | null, point: Point) => {
    if (hoverId.current === (node?.id ?? null)) return;
    hoverId.current = node?.id ?? null;
    setHover(node ? { node, at: point } : null);
    schedule();
  };
  const zoomBy = (factor: number) => {
    const { width, height } = size.current;
    userMoved.current = true;
    view.current = zoomAt(view.current, { x: width / 2, y: height / 2 }, factor);
    schedule();
  };

  return (
    <div ref={wrapper} className={`relative min-w-0 overflow-hidden ${className}`}>
      <canvas
        ref={canvas}
        role="img"
        aria-label={label}
        tabIndex={0}
        className="absolute inset-0 size-full cursor-grab touch-none"
        onPointerDown={(event) => {
          const point = local(event);
          const node = pick(point);
          event.currentTarget.setPointerCapture(event.pointerId);
          if (node) {
            drag.current = {
              type: 'node',
              node,
              start: point,
              moved: false,
              pointer: event.pointerId,
            };
            node.fx = node.x;
            node.fy = node.y;
          } else {
            drag.current = {
              type: 'pan',
              start: point,
              view: view.current,
              moved: false,
              pointer: event.pointerId,
            };
          }
        }}
        onPointerMove={(event) => {
          const point = local(event);
          const current = drag.current;
          if (!current || current.pointer !== event.pointerId) {
            setHovered(pick(point), point);
            return;
          }
          const dx = point.x - current.start.x;
          const dy = point.y - current.start.y;
          if (!current.moved && Math.hypot(dx, dy) < CLICK_SLOP) return;
          current.moved = true;
          if (current.type === 'pan') {
            userMoved.current = true;
            view.current = pan(current.view, dx, dy);
            schedule();
          } else {
            const world = toWorld(view.current, point);
            current.node.fx = world.x;
            current.node.fy = world.y;
            simulation.current?.alphaTarget(0.3).restart();
          }
        }}
        onPointerUp={(event) => {
          const current = drag.current;
          drag.current = null;
          if (!current || current.pointer !== event.pointerId) return;
          if (current.type === 'node') {
            simulation.current?.alphaTarget(0);
            if (current.node.id !== pinnedId) {
              current.node.fx = null;
              current.node.fy = null;
            }
            if (!current.moved) {
              const newTab = event.metaKey || event.ctrlKey;
              if (newTab || !onSelect) open(current.node, newTab);
              else onSelect(current.node);
            }
          }
        }}
        onDoubleClick={(event) => {
          if (!onSelect) return;
          const node = pick(local(event));
          if (node) open(node, false);
        }}
        onAuxClick={(event) => {
          if (event.button !== 1) return;
          const node = pick(local(event));
          if (node) {
            event.preventDefault();
            open(node, true);
          }
        }}
        onPointerLeave={() => {
          if (!drag.current) setHovered(null, { x: 0, y: 0 });
        }}
        onKeyDown={(event) => {
          const moves: Record<string, [number, number]> = {
            ArrowLeft: [PAN_STEP, 0],
            ArrowRight: [-PAN_STEP, 0],
            ArrowUp: [0, PAN_STEP],
            ArrowDown: [0, -PAN_STEP],
          };
          const move = moves[event.key];
          if (move) {
            userMoved.current = true;
            view.current = pan(view.current, move[0], move[1]);
            schedule();
          } else if (event.key === '+' || event.key === '=') zoomBy(ZOOM_STEP);
          else if (event.key === '-' || event.key === '_') zoomBy(1 / ZOOM_STEP);
          else if (event.key === '0') {
            userMoved.current = false;
            fit();
          } else return;
          event.preventDefault();
        }}
      />
      {hover && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute flex max-w-rail-page flex-col gap-2px rounded-8 border border-edge bg-surface px-10px py-7px text-12"
          style={{ left: hover.at.x + 12, top: hover.at.y + 12 }}
        >
          <strong className="text-13">{hover.node.title}</strong>
          <span className="text-muted">{nodeDetails(hover.node)}</span>
        </div>
      )}
      <div className="absolute top-8px right-8px flex gap-4px">
        <Button
          variant="secondary-compact"
          aria-label="Zoom in"
          onClick={() => {
            zoomBy(ZOOM_STEP);
          }}
        >
          +
        </Button>
        <Button
          variant="secondary-compact"
          aria-label="Zoom out"
          onClick={() => {
            zoomBy(1 / ZOOM_STEP);
          }}
        >
          −
        </Button>
        <Button
          variant="secondary-compact"
          onClick={() => {
            userMoved.current = false;
            fit();
          }}
        >
          Fit
        </Button>
      </div>
    </div>
  );
}
