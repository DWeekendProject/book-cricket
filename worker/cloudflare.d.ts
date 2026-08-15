/**
 * The slice of the Workers runtime this project actually touches.
 *
 * Pulling in @cloudflare/workers-types wholesale would redefine Request,
 * Response and WebSocket for the React app too, which shares this tsconfig and
 * wants the DOM versions. These few declarations keep the worker type-checked
 * without the app inheriting a different global platform.
 */

interface Fetcher {
  fetch(input: Request | string, init?: RequestInit): Promise<Response>;
}

interface D1Database {
  prepare(query: string): unknown;
}

/** Returned as `{ 0: client, 1: server }` — the server half is the one the
 *  Durable Object keeps. */
declare class WebSocketPair {
  0: WebSocket;
  1: WebSocket;
}

/** Only meaningful in a 101 response from a Worker. */
interface ResponseInit {
  webSocket?: WebSocket | null;
}

/** The hibernation API: attachments survive the object being evicted from
 *  memory, which is how a socket still knows whose desk it is after the room
 *  has been asleep. */
interface WebSocket {
  serializeAttachment(value: unknown): void;
  deserializeAttachment(): unknown;
  accept(): void;
}

interface DurableObjectStorage {
  get<T>(key: string): Promise<T | undefined>;
  put(key: string, value: unknown): Promise<void>;
  deleteAll(): Promise<void>;
  setAlarm(scheduledTime: number | Date): Promise<void>;
}

interface DurableObjectState {
  storage: DurableObjectStorage;
  acceptWebSocket(ws: WebSocket, tags?: string[]): void;
  getWebSockets(tag?: string): WebSocket[];
  blockConcurrencyWhile<T>(callback: () => Promise<T>): Promise<T>;
}

interface DurableObjectId {
  toString(): string;
}

interface DurableObjectStub {
  fetch(input: Request | string, init?: RequestInit): Promise<Response>;
}

interface DurableObjectNamespace {
  idFromName(name: string): DurableObjectId;
  get(id: DurableObjectId): DurableObjectStub;
}
