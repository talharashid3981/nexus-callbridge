import type { RealtimeNotification } from "@/lib/realtime/contracts";

type EventPayloads = {
  poll: undefined;
  notification: RealtimeNotification;
};

type EventName = keyof EventPayloads;
type EventHandler<K extends EventName> = EventPayloads[K] extends undefined
  ? () => void
  : (event: EventPayloads[K]) => void;

export class PollingRealtimeClient {
  private readonly listeners = new Map<
    EventName,
    Map<unknown, (event: unknown) => void>
  >();

  on<K extends EventName>(event: K, handler: EventHandler<K>) {
    const listeners = this.listeners.get(event) ?? new Map();
    listeners.set(handler, (payload: unknown) => {
      if (event === "poll") {
        (handler as () => void)();
      } else {
        (handler as (event: EventPayloads[K]) => void)(
          payload as EventPayloads[K],
        );
      }
    });
    this.listeners.set(event, listeners);
    return this;
  }

  off<K extends EventName>(event: K, handler: EventHandler<K>) {
    const listeners = this.listeners.get(event);
    listeners?.delete(handler);
    if (listeners?.size === 0) this.listeners.delete(event);
    return this;
  }

  notifyPoll() {
    this.dispatch("poll", undefined);
  }

  notifyNotification(notification: RealtimeNotification) {
    this.dispatch("notification", notification);
  }

  private dispatch<K extends EventName>(event: K, payload: EventPayloads[K]) {
    for (const listener of this.listeners.get(event)?.values() ?? []) {
      listener(payload);
    }
  }
}
