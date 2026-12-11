export interface PullRequestEvent {
  deliveryId: string;
  action: string;
  number: number;
  headSha: string;
}

export interface FakeGitHub {
  emit(event: PullRequestEvent): void;
  /** Sends an earlier event again under the same delivery id, as a GitHub redelivery does. */
  redeliver(deliveryId: string): void;
  /** The events sent since the last call, oldest first. */
  takeEvents(): PullRequestEvent[];
}

export function fakeGitHub(): FakeGitHub {
  const sent = new Map<string, PullRequestEvent>();
  let pending: PullRequestEvent[] = [];
  return {
    emit: (event) => {
      sent.set(event.deliveryId, event);
      pending.push(event);
    },
    redeliver: (deliveryId) => {
      const event = sent.get(deliveryId);
      if (!event) throw new Error(`no delivery ${deliveryId}`);
      pending.push(event);
    },
    takeEvents: () => {
      const taken = pending;
      pending = [];
      return taken;
    },
  };
}
