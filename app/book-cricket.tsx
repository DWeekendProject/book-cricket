"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { BOOKS, getBook, type Book } from "../data/books";
import { FORMATS, type FormatId } from "../game/formats";
import { createGame, oversLabel, playBall, simulateTarget, totalRuns, verdictForScores, type GameState } from "../game/gameEngine";
import { flipPage, type BallResult } from "../game/scoring";
import { challengeUrl, makeChallenge, type Challenge } from "../utils/challenge";
import { createRoomCode, isRoomCode } from "../game/room";
import LiveMatch from "./live-match";
import { track } from "../utils/analytics";
import { flipMotionForGesture, type FlipMotion } from "../utils/flipFeel";
import { CLASSROOM_MURMURS, TEACHER_ALARM, TEACHER_ALL_CLEAR, giveBallHaptic, type ClassroomLine } from "../utils/sensory";
import {
  playBell, playBookThud, playFlick, playFour, playLine, playRuns, playSix, playTick, playVerdict, playWicket,
  setMuted, startAudio, startRoom, stopRoom,
} from "../utils/audio";

type LastFlip = { page: number; facingPage: number; result: BallResult } | null;
type Opponent = { name: string; target: number; kind: "nemesis" | "friend" };

const resultCopy = (result: BallResult) => result === "wicket" ? "OUT!" : result === 6 ? "SIX!" : result === 4 ? "FOUR!" : `${result} RUN${result === 1 ? "" : "S"}`;

/** The red stamp that used to land on a report card, and the line the class
 *  teacher wrote under it in the same three seconds. */
const REPORT = {
  "YOU DECIMATED THEM": { stamp: "DISTINCTION", remark: "Excellent. Kindly do this in the exam also." },
  "YOU WON": { stamp: "PASS", remark: "Satisfactory. Talks too much in class." },
  "DEAD EVEN": { stamp: "RE-CHECK", remark: "Answer incomplete. Show your working." },
  "SO CLOSE": { stamp: "JUST FAILED", remark: "Careless. Marks lost in the last over." },
  "YOU GOT SCHOOLED": { stamp: "FAIL", remark: "Poor. Parents are requested to meet the undersigned." },
} as const;

/** A kid's name on a label, without picking a name for them. */
function Scrawl() {
  return (
    <svg className="scrawl" viewBox="0 0 82 14" aria-hidden="true">
      <path d="M2 10c3-7 5-8 6-3s2 6 4 1 3-6 4-1 2 7 4 2 2-8 5-4 1 6 4 5 4-6 7-4 2 5 5 4 3-5 6-3 3 4 6 3 5-4 7-2 4 2 5 1" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

function SoundToggle({ on, onToggle, className = "" }: { on: boolean; onToggle: () => void; className?: string }) {
  return (
    <button className={`sound-toggle ${className}`} type="button" aria-pressed={on} aria-label={on ? "Turn the classroom off" : "Turn the classroom on"} onClick={onToggle}>
      <span className="bell-mark" aria-hidden="true">{on ? "🔔" : "🔕"}</span>
      <span className="toggle-label">{on ? "classroom on" : "classroom off"}</span>
    </button>
  );
}

function FormatSelector({ selected, locked, onSelect }: { selected: FormatId; locked: boolean; onSelect: (id: FormatId) => void }) {
  return (
    <div className="format-strip" aria-label="Choose match format">
      {Object.values(FORMATS).map((format) => (
        <button key={format.id} className={selected === format.id ? "format selected" : "format"} onClick={() => onSelect(format.id)} disabled={locked && selected !== format.id}>
          <strong>{format.label}</strong><span>{format.detail}</span>
        </button>
      ))}
    </div>
  );
}

function BookCover({ book, selected, onChoose }: { book: Book; selected: boolean; onChoose: (book: Book) => void }) {
  return (
    <button
      className={`book-cover ${book.className} ${selected ? "is-picked" : ""}`}
      aria-pressed={selected}
      onClick={() => onChoose(book)}
      aria-label={`Pick ${book.title}, ${book.pages} pages`}
    >
      <span className="book-spine" aria-hidden="true" />
      <span className="book-pages">{book.pages} pp</span>
      <span className="book-doodle">{book.doodle}</span>
      <span className="book-plate">
        <span className="book-title">{book.title}</span>
        <span className="book-mark" aria-hidden="true">✦</span>
        <span className="book-subtitle">{book.subtitle}</span>
      </span>
      {/* The white sticker every book got on day one of the school year, over
          the brown paper, before anybody had written a word inside it. */}
      <span className="name-label" aria-hidden="true">
        <span className="label-row"><b>Name</b><Scrawl /></span>
        <span className="label-row"><b>Class</b><i>{book.scribble}</i><b>Roll</b><i>{book.roll}</i></span>
      </span>
      {selected && <span className="picked-tick" aria-hidden="true">✓</span>}
    </button>
  );
}

/** Who you are playing, asked last.
 *
 *  This used to be two things fighting each other: a nemesis name in step one,
 *  before you had chosen anything, and a live-match block in step three that
 *  you could never reach because tapping a book launched you straight into a
 *  solo game. Both are the same question — who is at the other end — so they
 *  are now one step, asked after the book is in your hand. */
function Opponents({ picked, challenge, nemesisName, joinCode, onNemesisName, onJoinCode, onPlaySolo, onHost, onJoin }: {
  picked: Book | null; challenge: Challenge | null; nemesisName: string; joinCode: string;
  onNemesisName: (name: string) => void; onJoinCode: (code: string) => void;
  onPlaySolo: () => void; onHost: () => void; onJoin: (code: string) => void;
}) {
  const ready = Boolean(picked);
  const canJoin = isRoomCode(joinCode);

  if (challenge) {
    return (
      <div className="opponent-choice single">
        <section className="who-card">
          <b>Chasing a friend</b>
          <p>{challenge.target} to beat, set on {getBook(challenge.book)?.title ?? "their book"}.</p>
          <button className="primary-action" disabled={!ready} onClick={onPlaySolo}>
            {ready ? `Start the chase with ${picked?.title}` : "Pick a book first"}
          </button>
        </section>
      </div>
    );
  }

  return (
    <div className="opponent-choice">
      <section className={`who-card ${ready ? "" : "is-waiting"}`}>
        <b>Your class nemesis</b>
        <label className="nemesis-line">
          <span>They bat first</span>
          <input value={nemesisName} maxLength={18} onChange={(event) => onNemesisName(event.target.value)} aria-label="Name your class nemesis" />
        </label>
        <p>They set a target, you chase it. One flip, one ball.</p>
        <button className="primary-action" disabled={!ready} onClick={onPlaySolo}>
          {ready ? `Play ${nemesisName.trim() || "them"}` : "Pick a book first"}
        </button>
      </section>

      <section className={`who-card ${ready ? "" : "is-waiting"}`}>
        <b>A friend, right now</b>
        <p>Send a link and you both flip at the same desk, watching each other score.</p>
        <button className="host-action" disabled={!ready} onClick={onHost}>
          {ready ? "Invite a friend" : "Pick a book first"}
        </button>
        <form className="join-line" onSubmit={(event) => { event.preventDefault(); if (canJoin) onJoin(joinCode); }}>
          <span className="join-label">got a code?</span>
          <input
            value={joinCode}
            onChange={(event) => onJoinCode(event.target.value.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, "").slice(0, 6))}
            placeholder="CODE"
            aria-label="Room code from your friend"
            autoCapitalize="characters"
            spellCheck={false}
          />
          <button type="submit" disabled={!canJoin}>Join</button>
        </form>
      </section>
    </div>
  );
}

function Setup({ formatId, challenge, invalidChallenge, nemesisName, picked, joinCode, soundOn, classroomLine, onToggleSound, onNemesisName, onJoinCode, onFormat, onBook, onPlaySolo, onHost, onJoin }: { formatId: FormatId; challenge: Challenge | null; invalidChallenge: boolean; nemesisName: string; picked: Book | null; joinCode: string; soundOn: boolean; classroomLine: string; onToggleSound: () => void; onNemesisName: (name: string) => void; onJoinCode: (code: string) => void; onFormat: (id: FormatId) => void; onBook: (book: Book) => void; onPlaySolo: () => void; onHost: () => void; onJoin: (code: string) => void }) {
  const challengerBook = challenge ? getBook(challenge.book) : null;
  return (
    <main className="setup-shell">
      <SoundToggle on={soundOn} onToggle={onToggleSound} className="corner-toggle" />
      {classroomLine && <span className="chit setup-chit" role="status">{classroomLine}</span>}

      {/* Everything that is announced to a class is announced on the board. */}
      <header className="blackboard">
        <div className="board-face">
          <span className="board-date">Free period · no teachers · six balls an over</span>
          <h1>Book<br /><em>Cricket</em></h1>
          <p>Flip a page. Make some runs.</p>
          <span className="board-smudge" aria-hidden="true" />
        </div>
        <div className="board-tray" aria-hidden="true">
          <i className="chalk-stick" /><i className="chalk-stick short" /><i className="duster" />
        </div>
      </header>

      {challenge && (
        <section className="challenge-note" aria-label="Challenge details">
          <span className="pin" aria-hidden="true" />
          <strong>{challenge.target} to beat.</strong>
          <small>{challengerBook?.title} · {FORMATS[challenge.format].label} · code {challenge.code}</small>
        </section>
      )}
      {invalidChallenge && !challenge && <p className="expired-note">That challenge has expired. Start a fresh match below.</p>}

      <section className="setup-block format-block">
        <div className="section-heading"><b>01</b><h2>Pick the match</h2><span className="pencil-note">last bench rules apply</span></div>
        <FormatSelector selected={formatId} locked={Boolean(challenge)} onSelect={onFormat} />
      </section>

      <section className="setup-block books-block">
        <div className="section-heading"><b>02</b><h2>Choose your weapon</h2><span className="pencil-note">{picked ? `${picked.title} it is →` : "tap one to pick it →"}</span></div>
        <div className="book-shelf">{BOOKS.map((book) => <BookCover key={book.id} book={book} selected={picked?.id === book.id} onChoose={onBook} />)}</div>
        <div className="shelf-edge" aria-hidden="true" />
      </section>

      <section className="setup-block who-block">
        <div className="section-heading"><b>03</b><h2>Who are you playing?</h2><span className="pencil-note">{picked ? "go on then" : "after you pick a book"}</span></div>
        <Opponents
          picked={picked} challenge={challenge} nemesisName={nemesisName} joinCode={joinCode}
          onNemesisName={onNemesisName} onJoinCode={onJoinCode}
          onPlaySolo={onPlaySolo} onHost={onHost} onJoin={onJoin}
        />
      </section>

      <footer className="desk-footer"><span>Made for the backbenchers</span><span className="desk-doodle">4, 6, OUT?</span></footer>
    </main>
  );
}

function Scoreboard({ game }: { game: GameState }) {
  const score = game.innings[game.inningsIndex];
  return (
    <div className="scoreboard" aria-live="polite">
      <span className="score-main">{score.runs}<i>/</i>{score.wickets}</span>
      <span className="score-over">{oversLabel(score.balls)} overs</span>
      {FORMATS[game.formatId].innings > 1 && <span className="innings-label">innings {game.inningsIndex + 1} of 2</span>}
    </div>
  );
}

function ScoreCopy({ game, opponent }: { game: GameState; opponent: Opponent }) {
  return (
    <aside className="score-copy" aria-label="Handwritten innings scorecard">
      <span className="punch-holes" aria-hidden="true" />
      <div className="copy-heading"><strong>YOU</strong><span>{opponent.name} — {opponent.target} to beat</span></div>
      {game.innings.map((innings, inningsIndex) => (
        <section key={inningsIndex}>
          {game.innings.length > 1 && <b>Innings {inningsIndex + 1}</b>}
          {innings.wicketRuns.map((runs, wicketIndex) => {
            const subtotal = runs.reduce((sum, run) => sum + run, 0);
            const closed = wicketIndex < innings.wickets;
            return <p key={wicketIndex}>Wicket {wicketIndex + 1} — {runs.length ? `${runs.join(" + ")}${closed ? ` = ${subtotal}` : ""}` : closed ? "0 = 0" : "…"}</p>;
          })}
        </section>
      ))}
    </aside>
  );
}

function OpenBook({ book, game, lastFlip, flipping, motion, onFlip }: { book: Book; game: GameState; lastFlip: LastFlip; flipping: boolean; motion: FlipMotion; onFlip: (motion: FlipMotion) => void }) {
  const start = useRef<{ x: number; y: number; time: number } | null>(null);
  const score = game.innings[game.inningsIndex];
  const chapterIndex = Math.floor((lastFlip?.page ?? score.balls * 2) / 2) % book.chapters.length;
  const chapter = book.chapters[chapterIndex];
  const passage = book.passages[chapterIndex];
  const flipStyle = {
    "--flip-bend": `${motion.bend}deg`,
    "--flip-bend-back": `${motion.bend * -0.35}deg`,
    "--flip-lift": `${motion.lift}px`,
    "--flip-skew": `${motion.skew}deg`,
    "--flip-skew-back": `${motion.skew * -0.4}deg`,
  } as CSSProperties;
  return (
    <button
      className={`open-book ${book.className} ${flipping ? "is-flipping" : ""}`}
      style={flipStyle}
      data-flip-velocity={motion.velocity}
      data-flip-bend={motion.bend}
      onClick={() => onFlip(flipMotionForGesture("tap"))}
      onPointerDown={(event) => {
        start.current = { x: event.clientX, y: event.clientY, time: performance.now() };
        event.currentTarget.setPointerCapture(event.pointerId);
        event.currentTarget.dataset.dragging = "true";
      }}
      onPointerMove={(event) => {
        if (!start.current || flipping) return;
        const dx = Math.min(0, event.clientX - start.current.x);
        const dy = event.clientY - start.current.y;
        const progress = Math.min(1, Math.abs(dx) / Math.max(120, event.currentTarget.clientWidth * .32));
        event.currentTarget.style.setProperty("--drag-angle", `${progress * -82}deg`);
        event.currentTarget.style.setProperty("--drag-lift", `${Math.min(13, Math.abs(dx) * .06)}px`);
        event.currentTarget.style.setProperty("--drag-skew", `${Math.max(-5, Math.min(5, dy * .035))}deg`);
      }}
      onPointerUp={(event) => {
        if (!start.current) return;
        const dx = event.clientX - start.current.x;
        const dy = event.clientY - start.current.y;
        const distance = Math.hypot(dx, dy);
        const elapsed = Math.max(16, performance.now() - start.current.time);
        start.current = null;
        event.currentTarget.dataset.dragging = "false";
        event.currentTarget.style.removeProperty("--drag-angle");
        event.currentTarget.style.removeProperty("--drag-lift");
        event.currentTarget.style.removeProperty("--drag-skew");
        if (distance > 24) onFlip(flipMotionForGesture("swipe", distance / elapsed, dy / distance));
      }}
      onPointerCancel={(event) => {
        start.current = null;
        event.currentTarget.dataset.dragging = "false";
        event.currentTarget.style.removeProperty("--drag-angle");
        event.currentTarget.style.removeProperty("--drag-lift");
        event.currentTarget.style.removeProperty("--drag-skew");
      }}
      aria-label="Flip the book. Tap, click, swipe, or press space."
    >
      <span className="page-stack stack-left" /><span className="page-stack stack-right" />
      <span className="page left-page">
        <span className="running-head">{book.subtitle}</span>
        {lastFlip ? (
          <span className={`ball-result ${lastFlip.result === "wicket" ? "out" : "runs"}`}>
            <small>left page</small><b>{lastFlip.page}</b><em>{resultCopy(lastFlip.result)}</em>
          </span>
        ) : (
          <span className="flip-prompt left-prompt"><b>FLICK</b><small>the even page scores</small><i>↗</i></span>
        )}
        <span className="tiny-page">{lastFlip?.page ?? "—"}</span>
      </span>
      <span className="gutter" />
      <span className="page right-page">
        <span className="running-head">{book.title}</span>
        <span className="lesson-number">Chapter {chapterIndex + 1}</span>
        <span className="lesson-title">{chapter}</span>
        <span className="page-copy">{passage.map((line) => <span key={line}>{line}</span>)}</span>
        <span className="margin-scribble">home work?</span>
        <span className="tiny-page">{lastFlip?.facingPage ?? "—"}</span>
      </span>
      <span className="turning-page leaf-back" aria-hidden="true" />
      <span className="turning-page leaf-main" aria-hidden="true"><span>flip!</span></span>
      <span className="turning-page leaf-front" aria-hidden="true" />
    </button>
  );
}

/** Runs, balls, boundaries — the numbers a scorer would actually have kept. */
function readCard(game: GameState) {
  const shots = game.innings.flatMap((innings) => innings.wicketRuns.flat());
  const balls = game.innings.reduce((total, innings) => total + innings.balls, 0);
  const runs = totalRuns(game);
  return {
    runs, balls,
    fours: shots.filter((run) => run === 4).length,
    sixes: shots.filter((run) => run === 6).length,
    rate: balls ? Math.round((runs / balls) * 100) : 0,
  };
}

function GameOver({ game, book, opponent, shareState, soundOn, classroomLine, onReplay, onShare, onToggleSound }: { game: GameState; book: Book; opponent: Opponent; shareState: string; soundOn: boolean; classroomLine: string; onReplay: () => void; onShare: () => void; onToggleSound: () => void }) {
  const card = readCard(game);
  const wickets = game.innings.reduce((sum, score) => sum + score.wickets, 0);
  const verdict = verdictForScores(card.runs, opponent.target);
  const report = REPORT[verdict as keyof typeof REPORT] ?? REPORT["YOU WON"];
  const won = card.runs > opponent.target;
  return (
    <main className="gameover-shell">
      <SoundToggle on={soundOn} onToggle={onToggleSound} className="corner-toggle" />
      {classroomLine && <span className="chit gameover-chit" role="status">{classroomLine}</span>}

      <section className={`closed-book ${book.className}`}>
        <span className="book-spine" aria-hidden="true" /><span className="gameover-kicker">{verdict}</span>
        <span className="final-score-block">
          <strong>{card.runs}<i>/</i>{wickets}</strong>
          <span className="comparison">you {card.runs} · {opponent.name} {opponent.target}</span>
        </span>
        {FORMATS[game.formatId].innings === 2 && <span className="innings-breakdown">{game.innings[0].runs}/{game.innings[0].wickets} + {game.innings[1].runs}/{game.innings[1].wickets}</span>}
        {won && opponent.kind === "nemesis" && <span className="flames-prize">PRIZE UNLOCKED<br /><b>Do FLAMES with your school crush</b></span>}
        <span className="closed-mark">BOOK<br />CRICKET</span>
        <span className="verdict-stamp" aria-hidden="true"><i>{report.stamp}</i></span>
      </section>

      <div className="gameover-side">
        {/* Marks out of nothing in particular, signed by nobody. */}
        <section className="report-card" aria-label="Match report card">
          <span className="punch-holes" aria-hidden="true" />
          <h3>Progress Report</h3>
          <dl>
            <div><dt>Runs</dt><dd>{card.runs}</dd></div>
            <div><dt>Balls faced</dt><dd>{card.balls}</dd></div>
            <div><dt>Fours</dt><dd>{card.fours}</dd></div>
            <div><dt>Sixes</dt><dd>{card.sixes}</dd></div>
            <div><dt>Strike rate</dt><dd>{card.rate}</dd></div>
            <div><dt>Book</dt><dd>{book.title}</dd></div>
          </dl>
          <p className="remarks">{report.remark}</p>
          <span className="sign">Class teacher</span>
        </section>
        <div className="gameover-actions">
          <button className="primary-action" onClick={onReplay}>Play again</button>
          <button className="share-action" onClick={onShare}>Copy challenge link <span>⧉</span></button>
          {shareState && <p role="status">{shareState}</p>}
        </div>
      </div>
    </main>
  );
}

export default function BookCricket({ initialChallenge, invalidChallenge = false, initialRoom = null }: { initialChallenge: Challenge | null; invalidChallenge?: boolean; initialRoom?: string | null }) {
  const [formatId, setFormatId] = useState<FormatId>(initialChallenge?.format ?? "quick");
  const [challenge] = useState<Challenge | null>(initialChallenge);
  const [book, setBook] = useState<Book | null>(null);
  const [game, setGame] = useState<GameState | null>(null);
  const [lastFlip, setLastFlip] = useState<LastFlip>(null);
  const [flipping, setFlipping] = useState(false);
  const [flipMotion, setFlipMotion] = useState(() => flipMotionForGesture("tap"));
  const [soundOn, setSoundOn] = useState(false);
  const [shareState, setShareState] = useState("");
  const [nemesisName, setNemesisName] = useState("Akshay");
  const [soloTarget, setSoloTarget] = useState<number | null>(null);
  const [classroomLine, setClassroomLine] = useState("");
  const [roomCode, setRoomCode] = useState<string | null>(initialRoom);
  // Your own name, which is a different thing from your nemesis's. Read at
  // mount rather than in an effect so it is present on the first paint.
  const [pickedBook, setPickedBook] = useState<Book | null>(null);
  const [joinCode, setJoinCode] = useState("");
  const [playerName, setPlayerName] = useState(() => {
    try { return window.localStorage.getItem("book-cricket:name") ?? ""; } catch { return ""; }
  });
  const flipLock = useRef(false);

  useEffect(() => {
    if (initialChallenge) track("challenge_opened", initialChallenge);
    track("site_opened");
  }, [initialChallenge]);

  const nameMe = (next: string) => {
    setPlayerName(next);
    try { window.localStorage.setItem("book-cricket:name", next); } catch { /* storage off */ }
  };

  // The room runs from the moment sound is on, so the first flip already has
  // forty people talking behind it.
  useEffect(() => {
    if (!soundOn) return;
    startRoom();
    const timers: number[] = [];
    let murmurIndex = 0;

    const schedule = (callback: () => void, delay: number) => timers.push(window.setTimeout(callback, delay));
    const say = (line: ClassroomLine) => {
      setClassroomLine(line.text);
      playLine(line);
      schedule(() => setClassroomLine(""), 2800);
    };
    const keepMurmuring = () => {
      say(CLASSROOM_MURMURS[murmurIndex % CLASSROOM_MURMURS.length]);
      murmurIndex += 1;
      schedule(keepMurmuring, 9000 + Math.random() * 7000);
    };

    schedule(() => {
      say(TEACHER_ALARM);
      schedule(() => {
        say(TEACHER_ALL_CLEAR);
        schedule(keepMurmuring, 6500);
      }, 1900);
    }, 5200);

    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      stopRoom();
      setClassroomLine("");
    };
  }, [soundOn]);

  const chooseFormat = (id: FormatId) => {
    if (challenge) return;
    setFormatId(id);
    if (soundOn) playTick(1.2);
    track("format_selected", { format: id });
  };

  const chooseBook = (selected: Book) => {
    setPickedBook(selected);
    if (soundOn) playTick(1.1);
    track("book_selected", { book: selected.id });
  };

  /** Picking a book no longer starts a match — choosing an opponent does. */
  const startSolo = () => {
    if (!pickedBook) return;
    setBook(pickedBook); setGame(createGame(formatId)); setLastFlip(null); setShareState("");
    if (soundOn) playBookThud();
    if (!challenge) setSoloTarget(simulateTarget(formatId));
    track("game_started", { format: formatId, book: pickedBook.id });
  };

  const handleFlip = useCallback((motion: FlipMotion) => {
    if (!book || !game || game.complete || flipLock.current) return;
    flipLock.current = true; setFlipMotion(motion); setFlipping(true);
    const outcome = flipPage(book.pages);
    if (soundOn) playFlick(motion.velocity);
    window.setTimeout(() => {
      const next = playBall(game, outcome.result);
      setLastFlip(outcome); setGame(next); setFlipping(false); flipLock.current = false;
      giveBallHaptic(outcome.result);
      if (soundOn) {
        if (outcome.result === "wicket") playWicket();
        else if (outcome.result === 6) playSix();
        else if (outcome.result === 4) playFour();
        else playRuns(outcome.result);
        if (next.inningsIndex !== game.inningsIndex) window.setTimeout(() => playBell(2), 900);
      }
      track("ball_played", { page: outcome.page, result: outcome.result, gesture: motion.gesture, velocity: motion.velocity, responseMs: 300 });
      if (outcome.result === "wicket") track("wicket");
      if (next.complete) {
        const target = challenge ? challenge.target : soloTarget ?? 0;
        if (soundOn) window.setTimeout(() => playVerdict(totalRuns(next) > target), 1100);
        track("game_completed", { score: totalRuns(next) });
        if (challenge) track("challenge_completed", { score: totalRuns(next), target: challenge.target });
      }
    }, 300);
  }, [book, game, challenge, soundOn, soloTarget]);

  const replay = () => {
    setBook(null); setGame(null); setLastFlip(null); setShareState(""); setSoloTarget(null); flipLock.current = false;
    if (soundOn) playTick(0.8);
    if (challenge) setFormatId(challenge.format);
    track("replay_started");
  };

  const hostRoom = () => {
    if (!pickedBook) return;
    const code = createRoomCode();
    if (soundOn) playTick(1.2);
    window.history.replaceState(null, "", `?room=${code}`);
    setRoomCode(code);
    track("game_started", { format: formatId, book: "live" });
  };

  const joinRoom = (code: string) => {
    if (!isRoomCode(code)) return;
    if (soundOn) playTick(1.2);
    window.history.replaceState(null, "", `?room=${code}`);
    setRoomCode(code);
  };

  const toggleSound = () => {
    if (soundOn) {
      setMuted(true);
      setClassroomLine("");
      setSoundOn(false);
      return;
    }
    if (!startAudio()) return;
    setMuted(false);
    playTick();
    setSoundOn(true);
  };

  const share = async () => {
    if (!book || !game) return;
    if (soundOn) playTick(1.4);
    const freshChallenge = makeChallenge(totalRuns(game), game.formatId, book.id);
    const url = challengeUrl(window.location.href, freshChallenge);
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(url);
      else {
        const field = document.createElement("textarea");
        field.value = url;
        field.style.position = "fixed";
        field.style.opacity = "0";
        document.body.append(field);
        field.select();
        document.execCommand("copy");
        field.remove();
      }
      setShareState(`Unique 1-hour link copied · code ${freshChallenge.code}`);
      track("challenge_shared", { score: totalRuns(game), code: freshChallenge.code });
    } catch { setShareState("Could not copy. Please allow clipboard access and try again."); }
  };

  if (roomCode) {
    return (
      <LiveMatch
        code={roomCode}
        name={playerName}
        onName={nameMe}
        format={formatId}
        initialBook={pickedBook?.id ?? null}
        soundOn={soundOn}
        onLeave={() => {
          setRoomCode(null);
          if (typeof window !== "undefined") window.history.replaceState(null, "", window.location.pathname);
          if (soundOn) playTick(0.8);
        }}
      />
    );
  }
  if (!book || !game) return (
    <Setup
      formatId={formatId} challenge={challenge} invalidChallenge={invalidChallenge}
      nemesisName={nemesisName} picked={pickedBook} joinCode={joinCode}
      soundOn={soundOn} classroomLine={classroomLine}
      onToggleSound={toggleSound} onNemesisName={setNemesisName} onJoinCode={setJoinCode}
      onFormat={chooseFormat} onBook={chooseBook}
      onPlaySolo={startSolo} onHost={hostRoom} onJoin={joinRoom}
    />
  );
  const opponent: Opponent = challenge
    ? { name: "Friend", target: challenge.target, kind: "friend" }
    : { name: nemesisName.trim() || "Akshay", target: soloTarget ?? 0, kind: "nemesis" };
  if (game.complete) return <GameOver game={game} book={book} opponent={opponent} shareState={shareState} soundOn={soundOn} classroomLine={classroomLine} onReplay={replay} onShare={share} onToggleSound={toggleSound} />;
  return (
    <main className="play-shell">
      <div className="play-topline">
        <button onClick={replay} aria-label="Leave this game">← books</button>
        <span>{FORMATS[game.formatId].label}</span>
        <SoundToggle on={soundOn} onToggle={toggleSound} />
      </div>
      {classroomLine && <span className="chit play-chit" role="status">{classroomLine}</span>}
      <Scoreboard game={game} />
      <ScoreCopy game={game} opponent={opponent} />
      <OpenBook book={book} game={game} lastFlip={lastFlip} flipping={flipping} motion={flipMotion} onFlip={handleFlip} />
      <p className="play-hint">Tap, click or flick · even left page scores</p>
    </main>
  );
}
