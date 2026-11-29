/**
 * WebSocket stand-in for the serverless runtime.
 *
 * Vercel Functions cannot hold a WebSocket open, so `/sockets/session/{id}`
 * is emulated by polling the event log and replaying each new event as a
 * `durable` frame of the session protocol.
 */

const POLL_INTERVAL_MS = 1500;

type Frame = {
  type: string;
  seq?: number;
  event?: unknown;
  from_seq?: number;
  through_seq?: number;
};

function authToken(): string | null {
  if (typeof localStorage === "undefined") return null;
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key?.startsWith("sb-") || !key.endsWith("-auth-token")) continue;
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as {
        access_token?: string;
        currentSession?: { access_token?: string };
      };
      const token = parsed.access_token ?? parsed.currentSession?.access_token;
      if (token) return token;
    }
  } catch {
    return null;
  }
  return null;
}

export class ServerlessSessionSocket {
  onopen: ((event: Event) => void) | null = null;

  onclose: ((event: CloseEvent) => void) | null = null;

  onmessage: ((event: MessageEvent) => void) | null = null;

  onerror: ((event: Event) => void) | null = null;

  readyState = 0;

  private timer: ReturnType<typeof setTimeout> | null = null;

  private cursor = 0;

  private seeded = false;

  private closed = false;

  private readonly endpoint: string;

  constructor(url: string) {
    const parsed = new URL(url);
    const match = parsed.pathname.match(/\/sockets\/(?:session|events)\/([^/]+)/);
    const conversationId = match ? decodeURIComponent(match[1]) : "";
    this.endpoint = `${parsed.origin}/api/conversations/${encodeURIComponent(conversationId)}/events/search`;
    setTimeout(() => {
      if (this.closed) return;
      this.readyState = 1;
      this.onopen?.(new Event("open"));
      void this.poll();
    }, 0);
  }

  private emit(frame: Frame) {
    this.onmessage?.(
      new MessageEvent("message", { data: JSON.stringify(frame) }),
    );
  }

  private schedule() {
    if (this.closed) return;
    this.timer = setTimeout(() => void this.poll(), POLL_INTERVAL_MS);
  }

  private async poll() {
    this.timer = null;
    if (this.closed) return;
    const token = authToken();
    try {
      const response = await fetch(this.endpoint, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (response.status === 401) {
        this.fail();
        return;
      }
      if (response.ok) {
        const payload = (await response.json()) as { events?: unknown[] };
        const events = payload.events ?? [];
        if (!this.seeded) {
          this.seeded = true;
          this.cursor = events.length;
          this.emit({ type: "sync", from_seq: 0, through_seq: events.length });
        } else if (events.length > this.cursor) {
          for (let index = this.cursor; index < events.length; index += 1) {
            this.emit({ type: "durable", seq: index, event: events[index] });
          }
          this.cursor = events.length;
        }
      }
    } catch {
      this.fail();
      return;
    }
    this.schedule();
  }

  private fail() {
    if (this.closed) return;
    this.onerror?.(new Event("error"));
    this.close();
  }

  send() {}

  close() {
    if (this.closed) return;
    this.closed = true;
    this.readyState = 3;
    if (this.timer) clearTimeout(this.timer);
    this.onclose?.(new CloseEvent("close"));
  }

  addEventListener() {}

  removeEventListener() {}
}

/** Returns the polling socket only for serverless deployments. */
export function maybeCreateServerlessSocket(url: string): WebSocket | null {
  if (import.meta.env.VITE_SERVERLESS_RUNTIME !== "true") return null;
  if (!/\/sockets\//.test(url)) return null;
  return new ServerlessSessionSocket(url) as unknown as WebSocket;
}
