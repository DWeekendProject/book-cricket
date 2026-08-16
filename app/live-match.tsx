"use client";

import { useEffect, useRef, useState } from "react";
import { getBook, type Book } from "../data/books";
import { FORMATS } from "../game/formats";
import type { FormatId } from "../game/formats";
import { oversLabel } from "../game/gameEngine";
import type { RoomPlayer } from "../game/room";
import type { BallResult } from "../game/scoring";
import { useRoom } from "../utils/useRoom";
import { flipMotionForGesture, type FlipMotion } from "../utils/flipFeel";
import { giveBallHaptic } from "../utils/sensory";
import { playBell, playDistantBall, playFlick, playFour, playRuns, playSix, playVerdict, playWicket } from "../utils/audio";
import { track } from "../utils/analytics";

const resultCopy = (result: BallResult) => result === "wicket" ? "OUT!" : result === 6 ? "SIX!" : result === 4 ? "FOUR!" : `${result} RUN${result === 1 ? "" : "S"}`;

/** The opponent, as a strip. On a phone this is all you see of them, so it has
 *  to carry the whole story: score, wickets, whether they are still there, and
 *  their last ball loud enough to sting. */
function OpponentStrip({ player, format }: { player: RoomPlayer | null; format: FormatId }) {
  if (!player) return null;
  const book = getBook(player.book ?? "");
  return (
    <aside className={`opponent-strip ${player.done ? "is-done" : ""}`} aria-label={`${player.name}'s innings`}>
      <span className="opp-who">
        <b>{player.name}</b>
        <small>{book?.title ?? "choosing…"}</small>
      </span>
      <span className="opp-score">{player.runs}<i>/</i>{player.wickets}</span>
      <span className="opp-meta">
        <span>{oversLabel(player.balls)} ov</span>
        {player.done
          ? <span className="opp-flag">innings closed</span>
          : !player.connected && <span className="opp-flag opp-gone">reconnecting…</span>}
      </span>
      {player.lastFlip && (
        <span key={`${player.balls}-${player.lastFlip.page}`} className={`opp-ball ${player.lastFlip.result === "wicket" ? "out" : "runs"}`}>
          <b>{player.lastFlip.page}</b>
          <em>{resultCopy(player.lastFlip.result)}</em>
        </span>
      )}
      <span className="opp-wickets" aria-hidden="true">
        {Array.from({ length: FORMATS[format].wickets }, (_, index) => (
          <i key={index} className={index < player.wickets ? "gone" : ""} />
        ))}
      </span>
    </aside>
  );
}

/** In solo play the name field is your nemesis. Here it is you, so it has to
 *  be asked for separately and remembered between matches. */
/** The book the room dealt you. Nobody chose it, so it is news rather than a
 *  control — and it gives the person waiting something to look at. */
function DealtBook({ book }: { book: Book | undefined }) {
  if (!book) return null;
  return (
    <div className="dealt">
      <span className="dealt-label">You have been given</span>
      <span className={`book-cover ${book.className}`} aria-label={`Your book: ${book.title}`}>
        <span className="book-spine" aria-hidden="true" />
        <span className="book-pages">{book.pages} pp</span>
        <span className="book-doodle">{book.doodle}</span>
        <span className="book-plate">
          <span className="book-title">{book.title}</span>
          <span className="book-mark" aria-hidden="true">✦</span>
          <span className="book-subtitle">{book.subtitle}</span>
        </span>
        <span className="name-label" aria-hidden="true">
          <span className="label-row"><b>Name</b><Scrawl /></span>
          <span className="label-row"><b>Class</b><i>{book.scribble}</i><b>Roll</b><i>{book.roll}</i></span>
        </span>
      </span>
    </div>
  );
}

/** A kid's name on a label, without picking a name for them. */
function Scrawl() {
  return (
    <svg className="scrawl" viewBox="0 0 82 14" aria-hidden="true">
      <path d="M2 10c3-7 5-8 6-3s2 6 4 1 3-6 4-1 2 7 4 2 2-8 5-4 1 6 4 5 4-6 7-4 2 5 5 4 3-5 6-3 3 4 6 3 5-4 7-2 4 2 5 1" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

function NameTag({ name, onName }: { name: string; onName: (name: string) => void }) {
  return (
    <label className="name-tag">
      <span>You are</span>
      <input
        value={name}
        suppressHydrationWarning
        maxLength={18}
        placeholder="your name"
        aria-label="Your name in this match"
        onChange={(event) => onName(event.target.value)}
      />
    </label>
  );
}

function LiveBook({ book, player, flipping, motion, onFlip }: { book: Book; player: RoomPlayer; flipping: boolean; motion: FlipMotion; onFlip: (motion: FlipMotion) => void }) {
  const start = useRef<{ x: number; y: number; time: number } | null>(null);
  const chapterIndex = Math.floor((player.lastFlip?.page ?? player.balls * 2) / 2) % book.chapters.length;
  const flipStyle = {
    "--flip-bend": `${motion.bend}deg`,
    "--flip-bend-back": `${motion.bend * -0.35}deg`,
    "--flip-lift": `${motion.lift}px`,
    "--flip-skew": `${motion.skew}deg`,
    "--flip-skew-back": `${motion.skew * -0.4}deg`,
  } as React.CSSProperties;
  return (
    <button
      className={`open-book ${book.className} ${flipping ? "is-flipping" : ""}`}
      style={flipStyle}
      disabled={player.done}
      onClick={() => onFlip(flipMotionForGesture("tap"))}
      onPointerDown={(event) => {
        start.current = { x: event.clientX, y: event.clientY, time: performance.now() };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerUp={(event) => {
        if (!start.current) return;
        const dx = event.clientX - start.current.x;
        const dy = event.clientY - start.current.y;
        const distance = Math.hypot(dx, dy);
        const elapsed = Math.max(16, performance.now() - start.current.time);
        start.current = null;
        if (distance > 24) onFlip(flipMotionForGesture("swipe", distance / elapsed, dy / distance));
      }}
      onPointerCancel={() => { start.current = null; }}
      aria-label={player.done ? "Your innings is over" : "Flip the book"}
    >
      <span className="page-stack stack-left" /><span className="page-stack stack-right" />
      <span className="page left-page">
        <span className="running-head">{book.subtitle}</span>
        {player.lastFlip ? (
          <span className={`ball-result ${player.lastFlip.result === "wicket" ? "out" : "runs"}`}>
            <small>left page</small><b>{player.lastFlip.page}</b><em>{resultCopy(player.lastFlip.result)}</em>
          </span>
        ) : (
          <span className="flip-prompt left-prompt"><b>FLICK</b><small>the even page scores</small><i>↗</i></span>
        )}
        <span className="tiny-page">{player.lastFlip?.page ?? "—"}</span>
      </span>
      <span className="gutter" />
      <span className="page right-page">
        <span className="running-head">{book.title}</span>
        <span className="lesson-number">Chapter {chapterIndex + 1}</span>
        <span className="lesson-title">{book.chapters[chapterIndex]}</span>
        <span className="page-copy">{book.passages[chapterIndex].map((line) => <span key={line}>{line}</span>)}</span>
        <span className="tiny-page">{player.lastFlip?.facingPage ?? "—"}</span>
      </span>
      <span className="turning-page leaf-back" aria-hidden="true" />
      <span className="turning-page leaf-main" aria-hidden="true"><span>flip!</span></span>
      <span className="turning-page leaf-front" aria-hidden="true" />
    </button>
  );
}

export default function LiveMatch({ code, name, format, soundOn, classroomLine, onName, onToggleSound, onLeave }: { code: string; name: string; format: FormatId; soundOn: boolean; classroomLine: string; onName: (name: string) => void; onToggleSound: () => void; onLeave: () => void }) {
  const room = useRoom(code, name, format);
  const [flipping, setFlipping] = useState(false);
  const [motion, setMotion] = useState(() => flipMotionForGesture("tap"));
  const soundToggle = (
    <button className="sound-toggle corner-toggle" type="button" aria-pressed={soundOn} aria-label={soundOn ? "Turn the classroom off" : "Turn the classroom on"} onClick={onToggleSound}>
      <span className="bell-mark" aria-hidden="true">{soundOn ? "🔔" : "🔕"}</span>
      <span className="toggle-label">{soundOn ? "classroom on" : "classroom off"}</span>
    </button>
  );
  const [copyState, setCopyState] = useState<"idle" | "done" | "manual">("idle");
  // Built once on the client; the server has no origin to build it from.
  const [inviteUrl] = useState(() => (typeof window === "undefined" ? "" : `${window.location.origin}/?room=${code}`));
  const pending = useRef(false);
  const seenBalls = useRef({ me: -1, opponent: -1 });
  const announced = useRef(false);

  const { me, opponent, state, connection } = room;

  const rename = (next: string) => { onName(next); room.rename(next); };

  // The room's own report of its format is authoritative — it lands within a
  // beat of connecting. The prop is only the guess used to draw the very
  // first frame, and to create the room in the first place.
  const live = state?.format ?? format;

  // Sound for both desks: yours in full, theirs small and dry.
  useEffect(() => {
    if (!soundOn) return;
    if (me && me.balls !== seenBalls.current.me) {
      const first = seenBalls.current.me === -1;
      seenBalls.current.me = me.balls;
      const result = me.lastFlip?.result;
      if (!first && result !== undefined) {
        if (result === "wicket") playWicket();
        else if (result === 6) playSix();
        else if (result === 4) playFour();
        else playRuns(result);
        giveBallHaptic(result);
      }
    }
    if (opponent && opponent.balls !== seenBalls.current.opponent) {
      const first = seenBalls.current.opponent === -1;
      seenBalls.current.opponent = opponent.balls;
      if (!first && opponent.lastFlip) playDistantBall(opponent.lastFlip.result);
    }
  }, [me, opponent, soundOn]);

  useEffect(() => {
    if (state?.status !== "complete" || announced.current) return;
    announced.current = true;
    track("game_completed", { score: me?.runs ?? 0 });
    if (soundOn) playVerdict(state.winner === room.playerId);
  }, [state?.status, state?.winner, room.playerId, me?.runs, soundOn]);

  // Both players present: ring them in.
  const started = useRef(false);
  useEffect(() => {
    if (state?.status === "playing" && !started.current) {
      started.current = true;
      if (soundOn) playBell(2);
    }
  }, [state?.status, soundOn]);

  const doFlip = (next: FlipMotion) => {
    if (!me || me.done || pending.current || flipping) return;
    pending.current = true;
    setMotion(next);
    setFlipping(true);
    if (soundOn) playFlick(next.velocity);
    room.flip();
    // The page turns for a beat whatever the network does; the result is
    // already on its way and lands under the animation.
    window.setTimeout(() => { setFlipping(false); pending.current = false; }, 320);
  };

  const linkField = useRef<HTMLInputElement>(null);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopyState("done");
      window.setTimeout(() => setCopyState("idle"), 1800);
    } catch {
      // Blocked: an insecure origin, a denied permission, or a browser that
      // wants a closer gesture. Select the whole link so the shortcut or a
      // long-press works straight away, rather than leaving the button inert.
      linkField.current?.select();
      setCopyState("manual");
    }
  };

  // navigator.share exists mainly on phones, where it is strictly better than
  // copying — it drops the link straight into WhatsApp instead of making
  // someone switch apps and paste. It is absent on most desktop browsers,
  // where copy is the only real option anyway, so this never shows the OS
  // share sheet on a laptop the way the old single button did.
  //
  // Chrome treats localhost (and any https origin) as secure, so it defines
  // navigator.share there even though the server never can — the same
  // client/server split as inviteUrl below, and given the same answer:
  // compute the real value on the client and mark the node that shows it.
  // The onClick handler is unaffected either way (nothing about hydration
  // freezes event handlers), and this component's own socket typically
  // delivers its first "state" message within milliseconds of mounting,
  // which re-renders the label to match well before anyone could click it.
  const [canShare] = useState(() => typeof navigator !== "undefined" && typeof navigator.share === "function");
  const shareNative = async () => {
    try { await navigator.share({ title: "Book Cricket", text: "Play me at Book Cricket", url: inviteUrl }); }
    catch { /* the sheet was cancelled, or the call was refused; the link is still on screen below */ }
  };
  const heroLabel = canShare
    ? "Share the invite"
    : copyState === "done" ? "Copied — go paste it in"
    : copyState === "manual" ? "Tap the link below"
    : "Copy the invite link";

  if (connection === "full") {
    return (
      <main className="live-shell live-notice">
        <h2>That desk is taken</h2>
        <p>Two people are already playing in room {code}. Start your own match instead.</p>
        <button className="primary-action" onClick={onLeave}>Back to the books</button>
      </main>
    );
  }

  // Waiting for the second player. Everything that matters lives in one card
  // — a single obvious action at the top, the raw link always visible under
  // it as a fallback, and an explicit answer to "wait or leave": wait, here,
  // this tab, it will start itself.
  if (!state || state.status === "waiting") {
    return (
      <main className="live-shell live-waiting">
        <button className="live-leave" onClick={onLeave}>← back</button>
        {soundToggle}

        <section className="invite-card">
          <span className="invite-kicker">{FORMATS[format].label} match · {FORMATS[format].detail}</span>

          <button className="invite-hero" onClick={canShare ? shareNative : copy} suppressHydrationWarning>{heroLabel}</button>

          {/* The link itself, never hidden behind the hero button — tapping the
              field selects the whole thing, so there is a way through even
              where the clipboard API is blocked or Share was dismissed. */}
          <div className="invite-link">
            <input
              ref={linkField}
              readOnly
              value={inviteUrl}
              suppressHydrationWarning
              aria-label="Invite link"
              onFocus={(event) => event.currentTarget.select()}
            />
            <button className={copyState === "done" ? "is-copied" : ""} onClick={copy}>
              {copyState === "done" ? "Copied" : copyState === "manual" ? "Copy it" : "Copy"}
            </button>
          </div>

          <p className="invite-wait">
            {connection === "open" ? "Waiting for them to open it" : "Finding the room"}
            <span className="waiting-dots" aria-hidden="true"><i /><i /><i /></span>
          </p>
          <small className="invite-keepopen">Keep this tab open — the match starts itself the moment they arrive.</small>
        </section>

        <div className="invite-meta">
          <DealtBook book={getBook(me?.book ?? "")} />
          <NameTag name={name} onName={rename} />
        </div>
      </main>
    );
  }

  const myBook = getBook(me?.book ?? "");

  if (state.status === "complete" && me && opponent) {
    const won = state.winner === room.playerId;
    const tie = state.winner === "tie";
    return (
      <main className="live-shell live-result">
        <span className={`live-verdict ${won ? "won" : tie ? "tie" : "lost"}`}>{tie ? "DEAD EVEN" : won ? "YOU WON" : `${opponent.name.toUpperCase()} WON`}</span>
        <div className="result-pair">
          {[me, opponent].map((player, index) => (
            <section key={player.id} className={`result-card ${index === 0 ? "mine" : "theirs"} ${state.winner === player.id ? "is-winner" : ""}`}>
              <b>{index === 0 ? "You" : player.name}</b>
              <strong>{player.runs}<i>/</i>{player.wickets}</strong>
              <span>{oversLabel(player.balls)} overs · {getBook(player.book ?? "")?.title}</span>
            </section>
          ))}
        </div>
        <div className="gameover-actions">
          <button className="primary-action" onClick={onLeave}>Back to the books</button>
        </div>
      </main>
    );
  }

  return (
    <main className="live-shell live-playing">
      {classroomLine && <span className="chit play-chit" role="status">{classroomLine}</span>}
      <div className="play-topline">
        <button onClick={onLeave} aria-label="Leave this match">← back</button>
        <span>{FORMATS[live].label} · {code}</span>
        {soundToggle}
        <span className={`live-dot ${connection === "open" ? "on" : "off"}`} title={connection === "open" ? "connected" : "reconnecting"} />
      </div>
      <OpponentStrip player={opponent} format={live} />
      <div className="my-side">
        <div className="scoreboard">
          <span className="score-main">{me?.runs ?? 0}<i>/</i>{me?.wickets ?? 0}</span>
          <span className="score-over">{oversLabel(me?.balls ?? 0)} overs</span>
        </div>
        {myBook && me && <LiveBook book={myBook} player={me} flipping={flipping} motion={motion} onFlip={doFlip} />}
        <p className="play-hint">
          {me?.done
            ? opponent?.done ? "Both innings closed." : `Innings closed. ${opponent?.name ?? "They"} is still batting…`
            : "Tap, click or flick · even left page scores"}
        </p>
      </div>
    </main>
  );
}
