/**
 * One classroom desk shared by two people, living in a single Durable Object.
 *
 * The object owns the dice. A browser can ask to flip, but it cannot decide
 * what the page said — otherwise the first person to open devtools wins every
 * match. It also owns the clock on the match: an innings ends here, not on the
 * client, and both innings have to finish before anyone is told who won.
 *
 * Sockets are accepted through the hibernation API, so a room where both
 * players are staring at the screen between balls costs nothing to keep open.
 */

import { BOOKS } from "../data/books";
import { createGame, playBall, type GameState } from "../game/gameEngine";
import { FORMATS, isFormatId, type FormatId } from "../game/formats";
import { flipPage } from "../game/scoring";
import { ROOM_LIFETIME_MS, decideWinner, type ClientMessage, type RoomPlayer, type RoomState, type RoomStatus, type ServerMessage } from "../game/room";

type StoredPlayer = RoomPlayer & { game: GameState };
type StoredRoom = { code: string; format: FormatId; status: RoomStatus; players: StoredPlayer[]; winner: string | null; createdAt: number };

const MAX_PLAYERS = 2;
const MAX_NAME = 18;

const cleanName = (raw: unknown, fallback: string) => {
  const name = typeof raw === "string" ? raw.trim().slice(0, MAX_NAME) : "";
  return name || fallback;
};

export class MatchRoom {
  private room: StoredRoom | null = null;

  constructor(private state: DurableObjectState) {}

  private async load(): Promise<StoredRoom | null> {
    this.room ??= (await this.state.storage.get<StoredRoom>("room")) ?? null;
    return this.room;
  }

  private async save() {
    if (this.room) await this.state.storage.put("room", this.room);
  }

  /** What goes over the wire: the game engine's internals stay here. */
  private publicState(room: StoredRoom): RoomState {
    return {
      code: room.code,
      format: room.format,
      status: room.status,
      winner: room.winner,
      // Listed field by field rather than spread-minus-game, so a field added
      // to the stored player never leaks over the wire by accident.
      players: room.players.map((player) => ({
        id: player.id, name: player.name, book: player.book,
        runs: player.runs, wickets: player.wickets, balls: player.balls,
        lastFlip: player.lastFlip, done: player.done, connected: player.connected,
      })),
    };
  }

  private broadcast(room: StoredRoom, extra?: ServerMessage) {
    const state: ServerMessage = { type: "state", state: this.publicState(room) };
    for (const socket of this.state.getWebSockets()) {
      try {
        if (extra) socket.send(JSON.stringify(extra));
        socket.send(JSON.stringify(state));
      } catch { /* the socket is going away; close will tidy up */ }
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const code = url.searchParams.get("code") ?? "";
    const format = url.searchParams.get("format");

    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Expected websocket", { status: 426 });
    }

    let room = await this.load();
    if (!room) {
      room = { code, format: isFormatId(format) ? format : "quick", status: "waiting", players: [], winner: null, createdAt: Date.now() };
      this.room = room;
      await this.save();
      // Rooms nobody came back to should not live in storage forever.
      await this.state.storage.setAlarm(Date.now() + ROOM_LIFETIME_MS);
    }

    const pair = new WebSocketPair();
    this.state.acceptWebSocket(pair[1]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (typeof raw !== "string") return;
    let message: ClientMessage;
    try { message = JSON.parse(raw) as ClientMessage; } catch { return; }

    const room = await this.load();
    if (!room) return;

    switch (message.type) {
      case "hello": return this.onHello(ws, room, message);
      case "flip": return this.onFlip(ws, room);
      case "rename": return this.onRename(ws, room, message);
    }
  }

  /** Identity comes from the client and is remembered, so a locked phone or a
   *  dropped tunnel reconnects into the same innings instead of a new one. */
  private async onHello(ws: WebSocket, room: StoredRoom, message: Extract<ClientMessage, { type: "hello" }>) {
    const playerId = String(message.playerId ?? "").slice(0, 40);
    if (!playerId) return;

    const existing = room.players.find((player) => player.id === playerId);
    if (existing) {
      existing.connected = true;
      existing.name = cleanName(message.name, existing.name);
    } else {
      if (room.players.length >= MAX_PLAYERS) {
        ws.send(JSON.stringify({ type: "full" } satisfies ServerMessage));
        return;
      }
      // Dealt, not chosen. Every book scores identically — the page count
      // changes nothing about the odds — so picking one was a decision with no
      // consequence, which is the worst kind to put in front of somebody.
      const taken = new Set(room.players.map((player) => player.book));
      const available = BOOKS.filter((book) => !taken.has(book.id));
      const dealt = available[Math.floor(Math.random() * available.length)] ?? BOOKS[0];
      room.players.push({
        id: playerId,
        name: cleanName(message.name, `Player ${room.players.length + 1}`),
        book: dealt.id, runs: 0, wickets: 0, balls: 0, lastFlip: null, done: false, connected: true,
        game: createGame(room.format),
      });
    }

    // The socket carries its player, so later messages need no lookup and the
    // pairing survives hibernation.
    ws.serializeAttachment(playerId);
    if (room.status === "waiting" && room.players.length === MAX_PLAYERS) room.status = "playing";
    await this.save();
    this.broadcast(room);
  }

  private who(ws: WebSocket, room: StoredRoom): StoredPlayer | undefined {
    const id = ws.deserializeAttachment?.() as string | undefined;
    return id ? room.players.find((player) => player.id === id) : undefined;
  }

  private async onRename(ws: WebSocket, room: StoredRoom, message: Extract<ClientMessage, { type: "rename" }>) {
    const player = this.who(ws, room);
    if (!player) return;
    player.name = cleanName(message.name, player.name);
    await this.save();
    this.broadcast(room);
  }

  /** The only place a page number is ever decided. */
  private async onFlip(ws: WebSocket, room: StoredRoom) {
    const player = this.who(ws, room);
    if (!player || room.status !== "playing" || player.done || !player.book) return;
    const book = BOOKS.find((entry) => entry.id === player.book);
    if (!book) return;

    const outcome = flipPage(book.pages);
    player.game = playBall(player.game, outcome.result);
    const innings = player.game.innings[player.game.inningsIndex];
    player.runs = player.game.innings.reduce((total, score) => total + score.runs, 0);
    player.wickets = player.game.innings.reduce((total, score) => total + score.wickets, 0);
    player.balls = player.game.innings.reduce((total, score) => total + score.balls, 0);
    player.lastFlip = { page: outcome.page, facingPage: outcome.facingPage, result: outcome.result };
    player.done = player.game.complete
      || innings.wickets >= FORMATS[room.format].wickets
      || innings.balls >= FORMATS[room.format].overs * 6;

    // Nobody is told the result until both innings are closed. A player who
    // finishes first watches the other's last balls, which is the good bit.
    const winner = decideWinner(room.players);
    if (winner && room.players.length === MAX_PLAYERS) {
      room.status = "complete";
      room.winner = winner;
    }

    await this.save();
    this.broadcast(room, { type: "ball", playerId: player.id, ...player.lastFlip });
  }

  async webSocketClose(ws: WebSocket) {
    const room = await this.load();
    if (!room) return;
    const player = this.who(ws, room);
    if (!player) return;
    // Not removed: they may be walking between classrooms. The seat is held
    // until the room expires, so reconnecting resumes the same innings.
    player.connected = false;
    await this.save();
    this.broadcast(room);
  }

  async webSocketError(ws: WebSocket) {
    await this.webSocketClose(ws);
  }

  async alarm() {
    await this.state.storage.deleteAll();
    this.room = null;
    for (const socket of this.state.getWebSockets()) {
      try { socket.close(1000, "room expired"); } catch { /* already gone */ }
    }
  }
}
