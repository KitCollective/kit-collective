import type { Machine } from "../config.js";
import { writeScopesOverlap } from "./write-scope.js";

export const MAX_BUILDS_PER_MACHINE = 2;

export type Urgency = "urgent" | "normal" | "later";

export interface StartCandidate {
  readonly id: string;
  readonly status: string;
  readonly blockedBy: readonly string[];
  readonly writeScope: readonly string[];
  readonly urgency?: Urgency;
  readonly readySince: number;
  readonly held?: boolean;
  readonly risk?: "low" | "normal" | "high" | "attention";
}

export interface RunningRun {
  readonly ticketId: string;
  readonly machine: string;
  readonly writeScope: readonly string[];
  readonly waiting?: boolean;
}

export interface StartState {
  readonly enabled: boolean;
  readonly machines: readonly Machine[];
  readonly tickets: readonly StartCandidate[];
  readonly runs: readonly RunningRun[];
}

export type SkipReason =
  | { readonly kind: "switch-off" }
  | { readonly kind: "not-ready"; readonly status: string }
  | { readonly kind: "held" }
  | { readonly kind: "already-running" }
  | { readonly kind: "blocked"; readonly blockers: readonly string[] }
  | { readonly kind: "no-write-scope" }
  | { readonly kind: "write-scope-overlap"; readonly with: string }
  | { readonly kind: "no-capacity" };

export interface Start {
  readonly ticketId: string;
  readonly machine: string;
}

export interface Skip {
  readonly ticketId: string;
  readonly reason: SkipReason;
}

export interface StartDecision {
  readonly starts: readonly Start[];
  readonly skipped: readonly Skip[];
}

const URGENCY_RANK: Readonly<Record<Urgency, number>> = { urgent: 0, normal: 1, later: 2 };

/** Ready longest first after urgency; the id makes the order total, so the answer is the same each time. */
function byPriority(a: StartCandidate, b: StartCandidate): number {
  return (
    URGENCY_RANK[a.urgency ?? "normal"] - URGENCY_RANK[b.urgency ?? "normal"] ||
    a.readySince - b.readySince ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}

interface Holder {
  readonly ticketId: string;
  readonly writeScope: readonly string[];
}

/**
 * Which ready tickets start, and on which machine (ADR-0086). Tickets are taken in priority order,
 * and each start counts toward the places and write scopes of the tickets after it; a skipped
 * ticket holds nothing. The first failing check names the reason, in this order: switch-off,
 * not-ready, held, already-running, blocked, no-write-scope, write-scope-overlap, no-capacity.
 * Only work is started: a start carries no merge permission, whatever the ticket's risk.
 */
export function decideStarts(state: StartState): StartDecision {
  const ordered = [...state.tickets].sort(byPriority);
  if (!state.enabled) {
    return {
      starts: [],
      skipped: ordered.map((ticket) => ({ ticketId: ticket.id, reason: { kind: "switch-off" } })),
    };
  }

  const running = new Set(state.runs.map((run) => run.ticketId));
  const holders: Holder[] = [...state.runs];
  const free = new Map(
    state.machines.map((machine) => [
      machine.name,
      Math.min(machine.capacity, MAX_BUILDS_PER_MACHINE),
    ]),
  );
  for (const run of state.runs) {
    const places = free.get(run.machine);
    if (!run.waiting && places !== undefined) free.set(run.machine, places - 1);
  }

  const starts: Start[] = [];
  const skipped: Skip[] = [];
  for (const ticket of ordered) {
    const reason = firstFailingCheck(ticket);
    if (reason) {
      skipped.push({ ticketId: ticket.id, reason });
      continue;
    }
    const machine = mostFreePlaces();
    if (!machine) {
      skipped.push({ ticketId: ticket.id, reason: { kind: "no-capacity" } });
      continue;
    }
    free.set(machine, (free.get(machine) ?? 0) - 1);
    holders.push({ ticketId: ticket.id, writeScope: ticket.writeScope });
    starts.push({ ticketId: ticket.id, machine });
  }
  return { starts, skipped };

  function firstFailingCheck(ticket: StartCandidate): SkipReason | undefined {
    if (ticket.status !== "ready") return { kind: "not-ready", status: ticket.status };
    if (ticket.held) return { kind: "held" };
    if (running.has(ticket.id)) return { kind: "already-running" };
    if (ticket.blockedBy.length > 0) return { kind: "blocked", blockers: ticket.blockedBy };
    if (ticket.writeScope.length === 0) return { kind: "no-write-scope" };
    const holder = holders.find((h) => writeScopesOverlap(h.writeScope, ticket.writeScope));
    if (holder) return { kind: "write-scope-overlap", with: holder.ticketId };
    return undefined;
  }

  /** The machine with the most free places; a tie goes to the one listed first. */
  function mostFreePlaces(): string | undefined {
    let best: string | undefined;
    let bestPlaces = 0;
    for (const machine of state.machines) {
      const places = free.get(machine.name) ?? 0;
      if (places > bestPlaces) {
        best = machine.name;
        bestPlaces = places;
      }
    }
    return best;
  }
}
