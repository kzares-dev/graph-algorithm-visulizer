import {
  Activity,
  ChevronDown,
  FastForward,
  GitBranch,
  HelpCircle,
  LocateFixed,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Timer,
  Turtle,
  Waypoints,
  X
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { ConnectionData } from "nodes-connector/core";
import {
  Board,
  type ElementRenderItem,
  type NodeRenderItem,
  type RenderContextMenuProps,
  type RenderNodeProps
} from "nodes-connector/react";

type Algorithm = "bfs" | "dfs" | "dijkstra" | "bellman-ford" | "a-star" | "floyd-warshall";
type NodeStatus = "idle" | "frontier" | "current" | "visited" | "path" | "target";
type WeightedConnection = ConnectionData<{ weight: number }>;
type GraphItem = Pick<NodeRenderItem | ElementRenderItem, "id" | "label" | "x" | "y" | "width" | "height">;

type Step = {
  title: string;
  detail: string;
  current?: string;
  frontier: string[];
  visited: string[];
  path: string[];
  activeEdge?: string;
  visitedEdges: string[];
  distances: Record<string, number>;
};

const NODE_SIZE = 76;
const MOBILE_NODE_SIZE = 58;
const BOARD_MIN = 0;
const BOARD_MAX = 7800;
const DEFAULT_NODE_TEMPLATE = {
  width: NODE_SIZE,
  height: NODE_SIZE,
  meta: { source: "custom-menu" }
};

const initialNodes: NodeRenderItem[] = [
  { id: "A", label: "A", x: 70, y: 120, width: NODE_SIZE, height: NODE_SIZE },
  { id: "B", label: "B", x: 310, y: 70, width: NODE_SIZE, height: NODE_SIZE },
  { id: "C", label: "C", x: 310, y: 220, width: NODE_SIZE, height: NODE_SIZE },
  { id: "D", label: "D", x: 560, y: 70, width: NODE_SIZE, height: NODE_SIZE },
  { id: "E", label: "E", x: 560, y: 230, width: NODE_SIZE, height: NODE_SIZE },
  { id: "F", label: "F", x: 810, y: 145, width: NODE_SIZE, height: NODE_SIZE }
];

const initialConnections: WeightedConnection[] = [
  { from: "A", to: "B" },
  { from: "A", to: "C" },
  { from: "B", to: "D" },
  { from: "B", to: "E" },
  { from: "C", to: "E" },
  { from: "C", to: "B" },
  { from: "D", to: "F" },
  { from: "E", to: "D" },
  { from: "E", to: "F" }
];

const initialElements: ElementRenderItem[] = [];

const speedOptions = [
  { label: "Slow", value: 1200, icon: Turtle },
  { label: "Normal", value: 750, icon: Timer },
  { label: "Fast", value: 350, icon: FastForward }
];

const algorithmOptions: Array<{ value: Algorithm; label: string }> = [
  { value: "bfs", label: "Breadth-first search" },
  { value: "dfs", label: "Depth-first search" },
  { value: "dijkstra", label: "Dijkstra" },
  { value: "bellman-ford", label: "Bellman-Ford" },
  { value: "a-star", label: "A* shortest path" },
  { value: "floyd-warshall", label: "Floyd-Warshall" }
];

const algorithmHelp: Record<Algorithm, { title: string; summary: string; bestFor: string; appNote: string }> = {
  bfs: {
    title: "Breadth-first search",
    summary: "Explores the graph by layers from the start node. It finds the path with the fewest edges when all edges have the same cost.",
    bestFor: "Reachability, unweighted shortest paths, and seeing how a graph expands level by level.",
    appNote: "In this app BFS ignores edge weights and treats every connection as one step."
  },
  dfs: {
    title: "Depth-first search",
    summary: "Follows one branch as far as possible before backtracking. It is useful for exploring structure, but it does not guarantee the shortest path.",
    bestFor: "Connectivity checks, traversal order, and understanding branches or dead ends.",
    appNote: "DFS uses the current connection order and highlights the route it used to reach the target."
  },
  dijkstra: {
    title: "Dijkstra",
    summary: "Repeatedly settles the nearest unvisited node and relaxes its outgoing edges. It guarantees shortest paths when weights are non-negative.",
    bestFor: "Shortest distance from one start node to one target, or to every reachable node.",
    appNote: "Weights are calculated from the visual distance between connected nodes."
  },
  "bellman-ford": {
    title: "Bellman-Ford",
    summary: "Relaxes every edge over multiple rounds. It is slower than Dijkstra, but it is designed for graphs that may include negative edge weights.",
    bestFor: "Shortest paths when edge weights can be unusual or when you want to see relaxation rounds clearly.",
    appNote: "Your current visual weights are positive, so it should match Dijkstra while showing a different process."
  },
  "a-star": {
    title: "A* shortest path",
    summary: "Prioritizes nodes using distance so far plus an estimate of the remaining distance to the target.",
    bestFor: "Fast target-focused shortest path search when node positions give a meaningful hint.",
    appNote: "The heuristic is the straight-line visual distance from each node to the target."
  },
  "floyd-warshall": {
    title: "Floyd-Warshall",
    summary: "Computes shortest paths between every pair of nodes by testing each node as an intermediate stop.",
    bestFor: "Small graphs where you want all-pairs shortest distances, not just one source.",
    appNote: "The panel displays the computed shortest path from the selected Start to Target."
  }
};

function edgeId(from: string, to: string) {
  return `${from}->${to}`;
}

function getGraphItemCenter(node: GraphItem) {
  return {
    x: node.x + (node.width ?? NODE_SIZE) / 2,
    y: node.y + (node.height ?? NODE_SIZE) / 2
  };
}

function getDistanceWeight(from: GraphItem | undefined, to: GraphItem | undefined) {
  if (!from || !to) {
    return 1;
  }

  const fromCenter = getGraphItemCenter(from);
  const toCenter = getGraphItemCenter(to);
  return Math.max(1, Math.round(Math.hypot(toCenter.x - fromCenter.x, toCenter.y - fromCenter.y)));
}

function syncConnectionWeights(graphItems: GraphItem[], connections: ConnectionData[]): WeightedConnection[] {
  const itemById = new Map(graphItems.map((node) => [node.id, node]));

  return connections.map((connection) => {
    const weight = getDistanceWeight(itemById.get(connection.from), itemById.get(connection.to));

    return {
      ...connection,
      label: String(weight),
      meta: { ...(connection.meta as object), weight }
    };
  });
}

function getNextNodeId(graphItems: GraphItem[]) {
  const used = new Set(graphItems.map((node) => node.id));

  for (let index = 0; index < 26; index += 1) {
    const id = String.fromCharCode(65 + index);
    if (!used.has(id)) {
      return id;
    }
  }

  let index = graphItems.length + 1;
  while (used.has(`N${index}`)) {
    index += 1;
  }

  return `N${index}`;
}

function clampGraphItem<T extends GraphItem>(node: T): T {
  const width = node.width ?? NODE_SIZE;
  const height = node.height ?? NODE_SIZE;

  return {
    ...node,
    width,
    height,
    x: Math.min(Math.max(node.x, BOARD_MIN), BOARD_MAX - width),
    y: Math.min(Math.max(node.y, BOARD_MIN), BOARD_MAX - height)
  } as T;
}

function createNodeFromTemplate(id: string, x: number, y: number): NodeRenderItem {
  return clampGraphItem({
    ...DEFAULT_NODE_TEMPLATE,
    id,
    label: id,
    x,
    y
  });
}

function normalizeBoardNodes(previousNodes: NodeRenderItem[], elements: ElementRenderItem[], nextNodes: NodeRenderItem[]) {
  const previousIds = new Set(previousNodes.map((node) => node.id));
  const normalized: NodeRenderItem[] = [];

  for (const node of nextNodes) {
    if (previousIds.has(node.id)) {
      normalized.push(clampGraphItem(node));
      continue;
    }

    const id = getNextNodeId([...previousNodes, ...elements, ...normalized]);
    normalized.push(clampGraphItem({
      ...node,
      id,
      label: id,
      width: node.width ?? NODE_SIZE,
      height: node.height ?? NODE_SIZE
    }));
  }

  return normalized;
}

function normalizeBoardElements(nodes: NodeRenderItem[], previousElements: ElementRenderItem[], nextElements: ElementRenderItem[]) {
  const previousIds = new Set(previousElements.map((element) => element.id));
  const normalized: ElementRenderItem[] = [];

  for (const element of nextElements) {
    if (previousIds.has(element.id)) {
      normalized.push(clampGraphItem(element));
      continue;
    }

    const id = getNextNodeId([...nodes, ...previousElements, ...normalized]);
    normalized.push(clampGraphItem({
      ...element,
      id,
      label: id,
      width: element.width ?? NODE_SIZE,
      height: element.height ?? NODE_SIZE
    }));
  }

  return normalized;
}

function buildAdjacency(graphItems: GraphItem[], connections: WeightedConnection[]) {
  const adjacency = new Map<string, Array<{ to: string; edge: WeightedConnection; weight: number }>>();

  for (const node of graphItems) {
    adjacency.set(node.id, []);
  }

  for (const connection of connections) {
    const weight = connection.meta?.weight ?? Number(connection.label ?? 1);

    adjacency.get(connection.from)?.push({
      to: connection.to,
      edge: connection,
      weight
    });

    adjacency.get(connection.to)?.push({
      to: connection.from,
      edge: connection,
      weight
    });
  }

  return adjacency;
}

function buildWeightedEdges(connections: WeightedConnection[]) {
  return connections.flatMap((connection) => {
    const weight = connection.meta?.weight ?? Number(connection.label ?? 1);

    return [
      { from: connection.from, to: connection.to, weight },
      { from: connection.to, to: connection.from, weight }
    ];
  });
}

function getHeuristic(graphItems: GraphItem[], from: string, to: string) {
  const itemById = new Map(graphItems.map((item) => [item.id, item]));
  return getDistanceWeight(itemById.get(from), itemById.get(to));
}

function reconstructPath(parent: Record<string, string | undefined>, start: string, target: string) {
  const path: string[] = [];
  let cursor: string | undefined = target;

  while (cursor) {
    path.unshift(cursor);
    if (cursor === start) {
      return path;
    }
    cursor = parent[cursor];
  }

  return [];
}

function makeStep(
  base: Omit<Step, "frontier" | "visited" | "path" | "visitedEdges" | "distances"> & {
    frontier?: string[];
    visited?: string[];
    path?: string[];
    visitedEdges?: string[];
    distances?: Record<string, number>;
  }
): Step {
  return {
    frontier: [],
    visited: [],
    path: [],
    visitedEdges: [],
    distances: {},
    ...base
  };
}

function buildBfsSteps(graphItems: GraphItem[], connections: WeightedConnection[], start: string, target: string): Step[] {
  const adjacency = buildAdjacency(graphItems, connections);
  const queue = [start];
  const seen = new Set([start]);
  const visited = new Set<string>();
  const parent: Record<string, string | undefined> = {};
  const visitedEdges: string[] = [];
  const steps: Step[] = [
    makeStep({
      title: "Initialize BFS",
      detail: `Queue starts with ${start}. BFS explores by layers.`,
      frontier: [...queue],
      visited: [...visited]
    })
  ];

  while (queue.length) {
    const current = queue.shift()!;
    visited.add(current);
    steps.push(makeStep({
      title: `Visit ${current}`,
      detail: `Remove ${current} from the queue and inspect its outgoing edges.`,
      current,
      frontier: [...queue],
      visited: [...visited],
      visitedEdges: [...visitedEdges]
    }));

    if (current === target) {
      break;
    }

    for (const next of adjacency.get(current) ?? []) {
      const id = edgeId(current, next.to);
      visitedEdges.push(id);

      if (!seen.has(next.to)) {
        seen.add(next.to);
        parent[next.to] = current;
        queue.push(next.to);
        steps.push(makeStep({
          title: `Discover ${next.to}`,
          detail: `${next.to} was not visited, so it is added to the queue.`,
          current,
          frontier: [...queue],
          visited: [...visited],
          activeEdge: id,
          visitedEdges: [...visitedEdges]
        }));
      }
    }
  }

  const path = reconstructPath(parent, start, target);
  steps.push(makeStep({
    title: path.length ? "Shortest unweighted path found" : "No path found",
    detail: path.length ? path.join(" -> ") : `${target} is not reachable from ${start}.`,
    frontier: [],
    visited: [...visited],
    path,
    visitedEdges
  }));

  return steps;
}

function buildDfsSteps(graphItems: GraphItem[], connections: WeightedConnection[], start: string, target: string): Step[] {
  const adjacency = buildAdjacency(graphItems, connections);
  const stack = [start];
  const seen = new Set<string>();
  const visited = new Set<string>();
  const parent: Record<string, string | undefined> = {};
  const visitedEdges: string[] = [];
  const steps: Step[] = [
    makeStep({
      title: "Initialize DFS",
      detail: `Stack starts with ${start}. DFS follows one branch before backtracking.`,
      frontier: [...stack]
    })
  ];

  while (stack.length) {
    const current = stack.pop()!;

    if (seen.has(current)) {
      continue;
    }

    seen.add(current);
    visited.add(current);
    steps.push(makeStep({
      title: `Visit ${current}`,
      detail: `Pop ${current} from the stack.`,
      current,
      frontier: [...stack],
      visited: [...visited],
      visitedEdges: [...visitedEdges]
    }));

    if (current === target) {
      break;
    }

    const neighbors = [...(adjacency.get(current) ?? [])].reverse();

    for (const next of neighbors) {
      const id = edgeId(current, next.to);
      visitedEdges.push(id);

      if (!seen.has(next.to)) {
        parent[next.to] ??= current;
        stack.push(next.to);
        steps.push(makeStep({
          title: `Push ${next.to}`,
          detail: `${next.to} is placed on top of the stack.`,
          current,
          frontier: [...stack],
          visited: [...visited],
          activeEdge: id,
          visitedEdges: [...visitedEdges]
        }));
      }
    }
  }

  const path = reconstructPath(parent, start, target);
  steps.push(makeStep({
    title: path.length ? "DFS reached the target" : "No path found",
    detail: path.length ? path.join(" -> ") : `${target} is not reachable from ${start}.`,
    frontier: [],
    visited: [...visited],
    path,
    visitedEdges
  }));

  return steps;
}

function buildDijkstraSteps(graphItems: GraphItem[], connections: WeightedConnection[], start: string, target: string): Step[] {
  const adjacency = buildAdjacency(graphItems, connections);
  const unvisited = new Set(graphItems.map((node) => node.id));
  const distances = Object.fromEntries(graphItems.map((node) => [node.id, Number.POSITIVE_INFINITY]));
  const parent: Record<string, string | undefined> = {};
  const visited = new Set<string>();
  const visitedEdges: string[] = [];
  distances[start] = 0;

  const steps: Step[] = [
    makeStep({
      title: "Initialize Dijkstra",
      detail: `Distance to ${start} is 0. Other distances are infinity.`,
      frontier: [start],
      distances: { ...distances }
    })
  ];

  while (unvisited.size) {
    const current = [...unvisited].sort((a, b) => distances[a] - distances[b])[0];

    if (!Number.isFinite(distances[current])) {
      break;
    }

    unvisited.delete(current);
    visited.add(current);
    steps.push(makeStep({
      title: `Settle ${current}`,
      detail: `${current} now has final distance ${distances[current]}.`,
      current,
      frontier: [...unvisited].filter((id) => Number.isFinite(distances[id])),
      visited: [...visited],
      visitedEdges: [...visitedEdges],
      distances: { ...distances }
    }));

    if (current === target) {
      break;
    }

    for (const next of adjacency.get(current) ?? []) {
      if (!unvisited.has(next.to)) {
        continue;
      }

      const id = edgeId(current, next.to);
      visitedEdges.push(id);
      const candidate = distances[current] + next.weight;

      if (candidate < distances[next.to]) {
        distances[next.to] = candidate;
        parent[next.to] = current;
        steps.push(makeStep({
          title: `Relax ${current} -> ${next.to}`,
          detail: `New best distance for ${next.to}: ${candidate}.`,
          current,
          frontier: [...unvisited].filter((nodeId) => Number.isFinite(distances[nodeId])),
          visited: [...visited],
          activeEdge: id,
          visitedEdges: [...visitedEdges],
          distances: { ...distances }
        }));
      }
    }
  }

  const path = reconstructPath(parent, start, target);
  steps.push(makeStep({
    title: path.length ? "Shortest weighted path found" : "No path found",
    detail: path.length ? `${path.join(" -> ")} - cost ${distances[target]}` : `${target} is not reachable from ${start}.`,
    frontier: [],
    visited: [...visited],
    path,
    visitedEdges,
    distances: { ...distances }
  }));

  return steps;
}

function buildBellmanFordSteps(graphItems: GraphItem[], connections: WeightedConnection[], start: string, target: string): Step[] {
  const nodeIds = graphItems.map((node) => node.id);
  const edges = buildWeightedEdges(connections);
  const distances = Object.fromEntries(nodeIds.map((node) => [node, Number.POSITIVE_INFINITY]));
  const parent: Record<string, string | undefined> = {};
  const visitedEdges: string[] = [];
  const steps: Step[] = [
    makeStep({
      title: "Initialize Bellman-Ford",
      detail: `Distance to ${start} is 0. Relax every edge up to ${Math.max(0, nodeIds.length - 1)} rounds.`,
      frontier: [start],
      distances: { ...distances }
    })
  ];
  distances[start] = 0;

  for (let round = 1; round < nodeIds.length; round += 1) {
    let changed = false;

    for (const edge of edges) {
      if (!Number.isFinite(distances[edge.from])) {
        continue;
      }

      const id = edgeId(edge.from, edge.to);
      visitedEdges.push(id);
      const candidate = distances[edge.from] + edge.weight;

      if (candidate < distances[edge.to]) {
        distances[edge.to] = candidate;
        parent[edge.to] = edge.from;
        changed = true;
        steps.push(makeStep({
          title: `Round ${round}: relax ${edge.from} -> ${edge.to}`,
          detail: `Best distance for ${edge.to} becomes ${candidate}.`,
          current: edge.from,
          frontier: [edge.to],
          activeEdge: id,
          visitedEdges: [...visitedEdges],
          distances: { ...distances }
        }));
      }
    }

    if (!changed) {
      steps.push(makeStep({
        title: "Bellman-Ford converged",
        detail: `Round ${round} made no changes, so all shortest distances are stable.`,
        frontier: [],
        visitedEdges: [...visitedEdges],
        distances: { ...distances }
      }));
      break;
    }
  }

  const path = reconstructPath(parent, start, target);
  steps.push(makeStep({
    title: path.length ? "Shortest path found" : "No path found",
    detail: path.length ? `${path.join(" -> ")} - cost ${distances[target]}` : `${target} is not reachable from ${start}.`,
    frontier: [],
    path,
    visitedEdges,
    distances: { ...distances }
  }));

  return steps;
}

function buildAStarSteps(graphItems: GraphItem[], connections: WeightedConnection[], start: string, target: string): Step[] {
  const adjacency = buildAdjacency(graphItems, connections);
  const open = new Set([start]);
  const closed = new Set<string>();
  const parent: Record<string, string | undefined> = {};
  const gScore = Object.fromEntries(graphItems.map((node) => [node.id, Number.POSITIVE_INFINITY]));
  const fScore = Object.fromEntries(graphItems.map((node) => [node.id, Number.POSITIVE_INFINITY]));
  const visitedEdges: string[] = [];
  gScore[start] = 0;
  fScore[start] = getHeuristic(graphItems, start, target);

  const steps: Step[] = [
    makeStep({
      title: "Initialize A*",
      detail: `Start at ${start}. A* prioritizes nodes by distance so far plus geometric estimate to ${target}.`,
      frontier: [...open],
      distances: { ...gScore }
    })
  ];

  while (open.size) {
    const current = [...open].sort((a, b) => fScore[a] - fScore[b])[0];
    open.delete(current);
    closed.add(current);
    steps.push(makeStep({
      title: `Expand ${current}`,
      detail: `${current} has the lowest estimated total cost: ${Math.round(fScore[current])}.`,
      current,
      frontier: [...open],
      visited: [...closed],
      visitedEdges: [...visitedEdges],
      distances: { ...gScore }
    }));

    if (current === target) {
      break;
    }

    for (const next of adjacency.get(current) ?? []) {
      if (closed.has(next.to)) {
        continue;
      }

      const id = edgeId(current, next.to);
      visitedEdges.push(id);
      const candidate = gScore[current] + next.weight;

      if (candidate < gScore[next.to]) {
        parent[next.to] = current;
        gScore[next.to] = candidate;
        fScore[next.to] = candidate + getHeuristic(graphItems, next.to, target);
        open.add(next.to);
        steps.push(makeStep({
          title: `Score ${next.to}`,
          detail: `Distance so far is ${candidate}; estimated total is ${Math.round(fScore[next.to])}.`,
          current,
          frontier: [...open],
          visited: [...closed],
          activeEdge: id,
          visitedEdges: [...visitedEdges],
          distances: { ...gScore }
        }));
      }
    }
  }

  const path = reconstructPath(parent, start, target);
  steps.push(makeStep({
    title: path.length ? "A* path found" : "No path found",
    detail: path.length ? `${path.join(" -> ")} - cost ${gScore[target]}` : `${target} is not reachable from ${start}.`,
    frontier: [],
    visited: [...closed],
    path,
    visitedEdges,
    distances: { ...gScore }
  }));

  return steps;
}

function reconstructFloydPath(next: Record<string, Record<string, string | undefined>>, start: string, target: string) {
  if (!next[start]?.[target]) {
    return [];
  }

  const path = [start];
  let current = start;

  while (current !== target) {
    current = next[current][target]!;
    path.push(current);
  }

  return path;
}

function buildFloydWarshallSteps(graphItems: GraphItem[], connections: WeightedConnection[], start: string, target: string): Step[] {
  const nodeIds = graphItems.map((node) => node.id);
  const dist: Record<string, Record<string, number>> = {};
  const next: Record<string, Record<string, string | undefined>> = {};
  const visitedEdges: string[] = [];

  for (const from of nodeIds) {
    dist[from] = {};
    next[from] = {};
    for (const to of nodeIds) {
      dist[from][to] = from === to ? 0 : Number.POSITIVE_INFINITY;
      next[from][to] = from === to ? to : undefined;
    }
  }

  for (const edge of buildWeightedEdges(connections)) {
    if (edge.weight < dist[edge.from][edge.to]) {
      dist[edge.from][edge.to] = edge.weight;
      next[edge.from][edge.to] = edge.to;
    }
  }

  const steps: Step[] = [
    makeStep({
      title: "Initialize Floyd-Warshall",
      detail: "Build a distance table for every pair of nodes.",
      frontier: [start],
      distances: { ...dist[start] }
    })
  ];

  for (const via of nodeIds) {
    for (const from of nodeIds) {
      for (const to of nodeIds) {
        const candidate = dist[from][via] + dist[via][to];
        if (candidate < dist[from][to]) {
          dist[from][to] = candidate;
          next[from][to] = next[from][via];
          visitedEdges.push(edgeId(from, to));

          if (from === start || to === target) {
            steps.push(makeStep({
              title: `Use ${via} as an intermediate`,
              detail: `Improved ${from} -> ${to} to cost ${candidate}.`,
              current: via,
              frontier: [from, to].filter((node, index, list) => list.indexOf(node) === index),
              activeEdge: edgeId(from, to),
              visitedEdges: [...visitedEdges],
              distances: { ...dist[start] }
            }));
          }
        }
      }
    }
  }

  const path = reconstructFloydPath(next, start, target);
  steps.push(makeStep({
    title: path.length ? "All-pairs shortest path ready" : "No path found",
    detail: path.length ? `${path.join(" -> ")} - cost ${dist[start][target]}` : `${target} is not reachable from ${start}.`,
    frontier: [],
    path,
    visitedEdges,
    distances: { ...dist[start] }
  }));

  return steps;
}

function buildSteps(algorithm: Algorithm, graphItems: GraphItem[], connections: WeightedConnection[], start: string, target: string) {
  if (!graphItems.some((node) => node.id === start) || !graphItems.some((node) => node.id === target)) {
    return [makeStep({ title: "Select nodes", detail: "Choose a valid start and target node." })];
  }

  if (algorithm === "dfs") {
    return buildDfsSteps(graphItems, connections, start, target);
  }

  if (algorithm === "dijkstra") {
    return buildDijkstraSteps(graphItems, connections, start, target);
  }

  if (algorithm === "bellman-ford") {
    return buildBellmanFordSteps(graphItems, connections, start, target);
  }

  if (algorithm === "a-star") {
    return buildAStarSteps(graphItems, connections, start, target);
  }

  if (algorithm === "floyd-warshall") {
    return buildFloydWarshallSteps(graphItems, connections, start, target);
  }

  return buildBfsSteps(graphItems, connections, start, target);
}

function getNodeStatus(nodeId: string, step: Step, target: string): NodeStatus {
  if (step.path.includes(nodeId)) {
    return "path";
  }

  if (step.current === nodeId) {
    return "current";
  }

  if (nodeId === target) {
    return "target";
  }

  if (step.frontier.includes(nodeId)) {
    return "frontier";
  }

  if (step.visited.includes(nodeId)) {
    return "visited";
  }

  return "idle";
}

function formatDistance(value: number | undefined) {
  if (value == null || !Number.isFinite(value)) {
    return "inf";
  }

  return String(value);
}

function NodeView({
  node,
  width,
  height,
  status,
  distance,
  showDistance
}: RenderNodeProps & { status: NodeStatus; distance?: number; showDistance: boolean }) {
  return (
    <div className={`graph-node graph-node-${status}`} style={{ width, height }}>
      <span className="graph-node-id">{node.label ?? node.id}</span>
      {showDistance ? <span className="graph-node-distance">d: {formatDistance(distance)}</span> : null}
    </div>
  );
}

export function App() {
  const [graphNodes, setGraphNodes] = useState(() => initialNodes);
  const [graphElements, setGraphElements] = useState<ElementRenderItem[]>(() => initialElements);
  const [graphConnections, setGraphConnections] = useState<WeightedConnection[]>(() => syncConnectionWeights([...initialNodes, ...initialElements], initialConnections));
  const [algorithm, setAlgorithm] = useState<Algorithm>("bfs");
  const [start, setStart] = useState("A");
  const [target, setTarget] = useState("F");
  const [stepIndex, setStepIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(750);
  const [helpOpen, setHelpOpen] = useState(false);
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth);

  const graphItems = useMemo(() => [...graphNodes, ...graphElements], [graphNodes, graphElements]);
  const nodeIds = useMemo(() => graphItems.map((node) => node.id), [graphItems]);
  const viewportPreset = viewportWidth < 700 ? "mobile" : viewportWidth < 1000 ? "tablet" : "desktop";
  const defaultViewport = useMemo(() => {
    if (viewportPreset === "mobile") {
      return { x: 10, y: 24, zoom: 0.42 };
    }

    if (viewportPreset === "tablet") {
      return { x: 36, y: 46, zoom: 0.68 };
    }

    return { x: 42, y: 54, zoom: 1 };
  }, [viewportPreset]);
  const steps = useMemo(
    () => buildSteps(algorithm, graphItems, graphConnections, start, target),
    [algorithm, graphItems, graphConnections, start, target]
  );
  const step = steps[Math.min(stepIndex, steps.length - 1)];
  const currentAlgorithmHelp = algorithmHelp[algorithm];

  useEffect(() => {
    setStepIndex(0);
    setPlaying(false);
  }, [algorithm, start, target, graphItems, graphConnections]);

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (!playing) {
      return;
    }

    const timer = window.setTimeout(() => {
      setStepIndex((current) => {
        if (current >= steps.length - 1) {
          setPlaying(false);
          return current;
        }

        return current + 1;
      });
    }, speed);

    return () => window.clearTimeout(timer);
  }, [playing, speed, stepIndex, steps.length]);

  useEffect(() => {
    if (!nodeIds.includes(start)) {
      setStart(nodeIds[0] ?? "");
    }

    if (!nodeIds.includes(target)) {
      setTarget(nodeIds[nodeIds.length - 1] ?? "");
    }
  }, [nodeIds, start, target]);

  function handleNodesChange(nextNodes: NodeRenderItem[]) {
    const normalizedNodes = normalizeBoardNodes(graphNodes, graphElements, nextNodes);
    setGraphNodes(normalizedNodes);
    setGraphConnections((current) => syncConnectionWeights([...normalizedNodes, ...graphElements], current));
  }

  function handleElementsChange(nextElements: ElementRenderItem[]) {
    const normalizedElements = normalizeBoardElements(graphNodes, graphElements, nextElements);
    setGraphElements(normalizedElements);
    setGraphConnections((current) => syncConnectionWeights([...graphNodes, ...normalizedElements], current));
  }

  function handleConnectionsChange(nextConnections: ConnectionData[]) {
    setGraphConnections(syncConnectionWeights(graphItems, nextConnections));
  }

  function addNode() {
    const id = getNextNodeId(graphItems);
    const row = Math.floor(graphItems.length / 4);
    const column = graphItems.length % 4;
    const node = createNodeFromTemplate(id, 160 + column * 170, 360 + row * 140);

    setGraphNodes((current) => [...current, node]);
  }

  function addNodeAt(x: number, y: number) {
    const id = getNextNodeId(graphItems);
    const node = createNodeFromTemplate(id, x - DEFAULT_NODE_TEMPLATE.width / 2, y - DEFAULT_NODE_TEMPLATE.height / 2);

    setGraphNodes((current) => [...current, node]);
  }

  function renderContextMenu({ context, actions }: RenderContextMenuProps) {
    if (context.scope === "board") {
      return (
        <button type="button" role="menuitem" onClick={() => addNodeAt(context.world.x, context.world.y)}>
          Crear nodo
        </button>
      );
    }

    return (
      <>
        {actions.map((action) => (
          <button
            key={action.id}
            type="button"
            role="menuitem"
            className={action.danger ? "is-danger" : undefined}
            disabled={action.disabledValue}
            onClick={() => action.onSelect(context)}
          >
            {action.label}
          </button>
        ))}
      </>
    );
  }

  function resetGraph() {
    setGraphNodes(initialNodes);
    setGraphElements(initialElements);
    setGraphConnections(syncConnectionWeights([...initialNodes, ...initialElements], initialConnections));
    setStart("A");
    setTarget("F");
    setStepIndex(0);
    setPlaying(false);
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <GitBranch size={22} />
          <div>
            <h1>Graph Visualizer</h1>
            <p>{algorithm.toUpperCase()} - {start} to {target}</p>
          </div>
        </div>

        <section className="panel control-panel">
          <label>
            <span className="field-label-row">
              Algorithm
              <button
                type="button"
                className="icon-help"
                title="Explain current algorithm"
                aria-label="Explain current algorithm"
                onClick={() => setHelpOpen(true)}
              >
                <HelpCircle size={15} />
              </button>
            </span>
            <span className="select-shell">
              <select value={algorithm} onChange={(event) => setAlgorithm(event.target.value as Algorithm)}>
                {algorithmOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
              <ChevronDown size={16} aria-hidden="true" />
            </span>
          </label>

          <div className="control-grid">
            <label>
              Start
              <span className="select-shell">
                <select value={start} onChange={(event) => setStart(event.target.value)}>
                  {nodeIds.map((id) => (
                    <option key={id} value={id}>{id}</option>
                  ))}
                </select>
                <ChevronDown size={16} aria-hidden="true" />
              </span>
            </label>
            <label>
              Target
              <span className="select-shell">
                <select value={target} onChange={(event) => setTarget(event.target.value)}>
                  {nodeIds.map((id) => (
                    <option key={id} value={id}>{id}</option>
                  ))}
                </select>
                <ChevronDown size={16} aria-hidden="true" />
              </span>
            </label>
          </div>

          <div className="icon-group" aria-label="Speed">
            {speedOptions.map((option) => {
              const Icon = option.icon;
              return (
                <button
                  key={option.value}
                  type="button"
                  className={speed === option.value ? "is-active" : ""}
                  title={option.label}
                  aria-label={option.label}
                  onClick={() => setSpeed(option.value)}
                >
                  <Icon size={17} />
                </button>
              );
            })}
          </div>
        </section>

        <section className="panel action-panel">
          <button type="button" className="primary" onClick={() => setPlaying((value) => !value)} title={playing ? "Pause" : "Run"}>
            {playing ? <Pause size={18} /> : <Play size={18} />}
            <span>{playing ? "Pause" : "Run"}</span>
          </button>
          <button type="button" onClick={() => setStepIndex((value) => Math.min(value + 1, steps.length - 1))} title="Step">
            <SkipForward size={18} />
            <span>Step</span>
          </button>
          <button type="button" onClick={() => { setStepIndex(0); setPlaying(false); }} title="Restart algorithm">
            <LocateFixed size={18} />
            <span>Restart</span>
          </button>
          <button type="button" onClick={addNode} title="Add node">
            <Plus size={18} />
            <span>Add node</span>
          </button>
          <button type="button" onClick={resetGraph} title="Reset graph">
            <RotateCcw size={18} />
            <span>Reset graph</span>
          </button>
        </section>

        <section className="panel step-panel">
          <div className="step-title">
            <Activity size={18} />
            <h2>{step.title}</h2>
          </div>
          <p>{step.detail}</p>
          <div className="progress">
            <span>{stepIndex + 1}/{steps.length}</span>
            <progress value={stepIndex + 1} max={steps.length} />
          </div>
        </section>

        <section className="panel graph-summary">
          <span><Waypoints size={16} /> {graphItems.length} nodes</span>
          <span>{graphConnections.length} edges</span>
          <p>Drag nodes to update edge weights. Right-click nodes to connect or delete. Algorithms traverse connections both ways.</p>
        </section>
      </aside>

      <section className="workspace">
        <Board
          key={viewportPreset}
          nodes={graphNodes}
          elements={graphElements}
          connections={graphConnections}
          defaultViewport={defaultViewport}
          editable
          nodeWidth={viewportPreset === "mobile" ? MOBILE_NODE_SIZE : NODE_SIZE}
          nodeHeight={viewportPreset === "mobile" ? MOBILE_NODE_SIZE : NODE_SIZE}
          showNavigationControls
          pannable
          zoomable
          onNodesChange={handleNodesChange}
          onElementsChange={handleElementsChange}
          onConnectionsChange={handleConnectionsChange}
          renderContextMenu={renderContextMenu}
          onDelete={(id) => {
            setGraphNodes((current) => current.filter((node) => node.id !== id));
            setGraphElements((current) => current.filter((element) => element.id !== id));
            setGraphConnections((current) => current.filter((connection) => connection.from !== id && connection.to !== id));
          }}
          renderNode={(props) => (
            <NodeView
              {...props}
              status={getNodeStatus(props.node.id, step, target)}
              distance={step.distances[props.node.id]}
              showDistance={algorithm === "dijkstra"}
            />
          )}
        />
      </section>

      {helpOpen ? (
        <div className="modal-backdrop" role="presentation" onClick={() => setHelpOpen(false)}>
          <section
            className="algorithm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="algorithm-help-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header>
              <div>
                <span>Algorithm</span>
                <h2 id="algorithm-help-title">{currentAlgorithmHelp.title}</h2>
              </div>
              <button type="button" className="modal-close" title="Close" aria-label="Close" onClick={() => setHelpOpen(false)}>
                <X size={18} />
              </button>
            </header>
            <p>{currentAlgorithmHelp.summary}</p>
            <dl>
              <div>
                <dt>Best for</dt>
                <dd>{currentAlgorithmHelp.bestFor}</dd>
              </div>
              <div>
                <dt>In this visualizer</dt>
                <dd>{currentAlgorithmHelp.appNote}</dd>
              </div>
            </dl>
          </section>
        </div>
      ) : null}
    </main>
  );
}
