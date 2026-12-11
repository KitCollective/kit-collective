import type { Machine } from "../../src/config.js";

export interface Session {
  id: string;
  machine: string;
  ticket: string;
}

export interface FakeT3 {
  machines(): readonly Machine[];
  startSession(request: { machine: string; ticket: string }): Promise<{ id: string }>;
  sessions(): readonly Session[];
}

/** Records the sessions Sam starts. It checks the machine exists and nothing else. */
export function fakeT3(machines: readonly Machine[]): FakeT3 {
  const sessions: Session[] = [];
  return {
    machines: () => machines,
    startSession: async ({ machine, ticket }) => {
      if (!machines.some((candidate) => candidate.name === machine)) {
        throw new Error(`no machine ${machine}`);
      }
      const session = { id: `session-${sessions.length + 1}`, machine, ticket };
      sessions.push(session);
      return { id: session.id };
    },
    sessions: () => sessions,
  };
}
