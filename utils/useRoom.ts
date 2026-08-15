"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { BookId } from "../data/books";
import type { FormatId } from "../game/formats";
import type { ClientMessage, RoomPlayer, RoomState, ServerMessage } from "../game/room";

export type Connection = "connecting" | "open" | "closed" | "full";

export type Ball = { playerId: string; page: number; facingPage: number; result: import("../game/scoring").BallResult };

/** Who you are in this room, remembered per room code.
 *
 *  Stored rather than generated per load, so locking your phone mid-over and
 *  coming back rejoins the innings you were already playing instead of being
 *  turned away by a room that thinks it is full. */
function playerIdFor(code: string): string {
  const key = `book-cricket:player:${code}`;
  try {
    const saved = window.localStorage.getItem(key);
    if (saved) return saved;
    const fresh = (globalThis.crypto?.randomUUID?.() ?? `p${Date.now()}${Math.random()}`).slice(0, 36);
    window.localStorage.setItem(key, fresh);
    return fresh;
  } catch {
    // Private mode, or storage disabled. A per-load identity still plays fine,
    // it just cannot survive a reload.
    return `p${Date.now()}${Math.random()}`.slice(0, 36);
  }
}

export function useRoom(code: string | null, name: string, format: FormatId) {
  const [state, setState] = useState<RoomState | null>(null);
  const [connection, setConnection] = useState<Connection>("connecting");
  const [lastBall, setLastBall] = useState<Ball | null>(null);
  // Resolved once per mount rather than in the socket effect: render needs it
  // to work out which desk is yours, and a room code never changes under a
  // mounted match — leaving unmounts the component.
  const [playerId] = useState(() => (code ? playerIdFor(code) : ""));
  const socket = useRef<WebSocket | null>(null);
  const retry = useRef(0);
  // Held in a ref so reconnecting does not need the effect to re-run and tear
  // the socket down every time somebody edits their name. Written in an effect
  // rather than during render, which is not a safe time to touch a ref.
  const nameRef = useRef(name);
  useEffect(() => { nameRef.current = name; }, [name]);

  useEffect(() => {
    if (!code) return;
    const id = playerId;
    let closed = false;
    let timer = 0;

    const connect = () => {
      if (closed) return;
      setConnection("connecting");
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(`${protocol}//${window.location.host}/api/room?code=${code}&format=${format}`);
      socket.current = ws;

      ws.addEventListener("open", () => {
        retry.current = 0;
        setConnection("open");
        ws.send(JSON.stringify({ type: "hello", playerId: id, name: nameRef.current } satisfies ClientMessage));
      });

      ws.addEventListener("message", (event) => {
        let message: ServerMessage;
        try { message = JSON.parse(event.data as string) as ServerMessage; } catch { return; }
        if (message.type === "state") setState(message.state);
        else if (message.type === "ball") setLastBall({ playerId: message.playerId, page: message.page, facingPage: message.facingPage, result: message.result });
        else if (message.type === "full") setConnection("full");
      });

      ws.addEventListener("close", () => {
        socket.current = null;
        if (closed) return;
        setConnection((current) => (current === "full" ? current : "closed"));
        // Back off, but never so far that a pocketed phone takes a minute to
        // rejoin when it comes back out.
        retry.current = Math.min(retry.current + 1, 5);
        timer = window.setTimeout(connect, 400 * retry.current);
      });

      ws.addEventListener("error", () => ws.close());
    };

    connect();
    // A phone that was asleep reports the socket as open long after it died.
    const wake = () => { if (socket.current?.readyState !== WebSocket.OPEN) { socket.current?.close(); connect(); } };
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") wake(); });

    return () => {
      closed = true;
      window.clearTimeout(timer);
      socket.current?.close();
      socket.current = null;
    };
  }, [code, format, playerId]);

  const send = useCallback((message: ClientMessage) => {
    if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(message));
  }, []);

  const me: RoomPlayer | null = state?.players.find((player) => player.id === playerId) ?? null;
  const opponent: RoomPlayer | null = state?.players.find((player) => player.id !== playerId) ?? null;

  return {
    state, connection, lastBall, me, opponent, playerId,
    pickBook: useCallback((book: BookId) => send({ type: "pickBook", book }), [send]),
    flip: useCallback(() => send({ type: "flip" }), [send]),
    rename: useCallback((next: string) => send({ type: "rename", name: next }), [send]),
  };
}
