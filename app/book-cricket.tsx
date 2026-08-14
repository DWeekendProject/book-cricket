"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { BOOKS, getBook, type Book } from "../data/books";
import { FORMATS, type FormatId } from "../game/formats";
import { createGame, oversLabel, playBall, simulateTarget, totalRuns, verdictForScores, type GameState } from "../game/gameEngine";
import { flipPage, type BallResult } from "../game/scoring";
import { challengeUrl, makeChallenge, type Challenge } from "../utils/challenge";
import { track } from "../utils/analytics";
import { flipMotionForGesture, type FlipMotion } from "../utils/flipFeel";
import { CLASSROOM_MURMURS, giveBallHaptic, playPageRustle, speakClassroomLine, startClassroomDin, type ClassroomDin } from "../utils/sensory";

type LastFlip = { page: number; facingPage: number; result: BallResult } | null;
type Opponent = { name: string; target: number; kind: "nemesis" | "friend" };

const resultCopy = (result: BallResult) => result === "wicket" ? "OUT!" : result === 6 ? "SIX!" : result === 4 ? "FOUR!" : `${result} RUN${result === 1 ? "" : "S"}`;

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

function BookCover({ book, onChoose }: { book: Book; onChoose: (book: Book) => void }) {
  return (
    <button className={`book-cover ${book.className}`} onClick={() => onChoose(book)} aria-label={`Play with ${book.title}, ${book.pages} pages`}>
      <span className="book-spine" />
      <span className="book-grade">{book.scribble}</span>
      <span className="book-title">{book.title}</span>
      <span className="book-mark" aria-hidden="true">✦</span>
      <span className="book-subtitle">{book.subtitle}</span>
      <span className="book-pages">{book.pages} pages</span>
    </button>
  );
}

function Setup({ formatId, challenge, invalidChallenge, nemesisName, onNemesisName, onFormat, onBook }: { formatId: FormatId; challenge: Challenge | null; invalidChallenge: boolean; nemesisName: string; onNemesisName: (name: string) => void; onFormat: (id: FormatId) => void; onBook: (book: Book) => void }) {
  const challengerBook = challenge ? getBook(challenge.book) : null;
  return (
    <main className="setup-shell">
      <header className="masthead">
        <div className="rule-line"><span>FREE PERIOD</span><span>NO TEACHERS</span></div>
        <h1>Book<br /><em>Cricket</em></h1>
        <p>Flip a page. Make some runs.</p>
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
        <div className="section-heading"><b>01</b><h2>Pick the match</h2><span className="pencil-note">six balls an over</span></div>
        <FormatSelector selected={formatId} locked={Boolean(challenge)} onSelect={onFormat} />
        {!challenge && (
          <label className="nemesis-line">
            <span>Your class nemesis</span>
            <input value={nemesisName} maxLength={18} onChange={(event) => onNemesisName(event.target.value)} aria-label="Name your class nemesis" />
            <small>They bat first. You get their target.</small>
          </label>
        )}
      </section>
      <section className="setup-block books-block">
        <div className="section-heading"><b>02</b><h2>Choose your weapon</h2><span className="pencil-note">tap a book to play →</span></div>
        <div className="book-shelf">{BOOKS.map((book) => <BookCover key={book.id} book={book} onChoose={onBook} />)}</div>
        <div className="shelf-edge" aria-hidden="true" />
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

function GameOver({ game, book, opponent, shareState, soundOn, classroomLine, onReplay, onShare, onToggleSound }: { game: GameState; book: Book; opponent: Opponent; shareState: string; soundOn: boolean; classroomLine: string; onReplay: () => void; onShare: () => void; onToggleSound: () => void }) {
  const runs = totalRuns(game);
  const wickets = game.innings.reduce((sum, score) => sum + score.wickets, 0);
  const verdict = verdictForScores(runs, opponent.target);
  const won = runs > opponent.target;
  return (
    <main className="gameover-shell">
      <button className="gameover-sound" type="button" aria-pressed={soundOn} onClick={onToggleSound}>{soundOn ? "classroom on" : "classroom off"}</button>
      {classroomLine && <span className="classroom-callout gameover-callout" role="status">{classroomLine}</span>}
      <section className={`closed-book ${book.className}`}>
        <span className="book-spine" /><span className="gameover-kicker">{verdict}</span>
        <span className="final-score-block">
          <strong>{runs}<i>/</i>{wickets}</strong>
          <span className="comparison">you {runs} · {opponent.name} {opponent.target}</span>
        </span>
        {FORMATS[game.formatId].innings === 2 && <span className="innings-breakdown">{game.innings[0].runs}/{game.innings[0].wickets} + {game.innings[1].runs}/{game.innings[1].wickets}</span>}
        {won && opponent.kind === "nemesis" && <span className="flames-prize">PRIZE UNLOCKED<br /><b>Do FLAMES with your school crush</b></span>}
        <span className="closed-mark">BOOK<br />CRICKET</span>
      </section>
      <div className="gameover-actions">
        <button className="primary-action" onClick={onReplay}>Play again</button>
        <button className="share-action" onClick={onShare}>Copy challenge link <span>⧉</span></button>
        {shareState && <p role="status">{shareState}</p>}
      </div>
    </main>
  );
}

export default function BookCricket({ initialChallenge, invalidChallenge = false }: { initialChallenge: Challenge | null; invalidChallenge?: boolean }) {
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
  const flipLock = useRef(false);
  const audioContext = useRef<AudioContext | null>(null);
  const classroomDin = useRef<ClassroomDin | null>(null);

  useEffect(() => {
    if (initialChallenge) track("challenge_opened", initialChallenge);
    track("site_opened");
  }, [initialChallenge]);

  useEffect(() => {
    if (!soundOn || !book) return;
    const AudioContextClass = window.AudioContext;
    if (typeof AudioContextClass !== "function") return;
    audioContext.current ??= new AudioContextClass();
    const context = audioContext.current;
    if (context.state === "suspended") void context.resume();
    classroomDin.current = startClassroomDin(context);
    const timers: number[] = [];
    let murmurIndex = 0;

    const schedule = (callback: () => void, delay: number) => timers.push(window.setTimeout(callback, delay));
    const say = (line: string) => {
      setClassroomLine(line);
      speakClassroomLine(line);
      schedule(() => setClassroomLine(""), 2800);
    };
    const keepMurmuring = () => {
      say(CLASSROOM_MURMURS[murmurIndex % CLASSROOM_MURMURS.length]);
      murmurIndex += 1;
      schedule(keepMurmuring, 7000 + Math.random() * 5000);
    };

    schedule(() => {
      say("Oye, madam aa gayi!");
      schedule(() => {
        say("Nahi nahi, aayi nahi abhi.");
        schedule(keepMurmuring, 6500);
      }, 1700);
    }, 4200);

    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      classroomDin.current?.stop();
      classroomDin.current = null;
      window.speechSynthesis?.cancel();
      setClassroomLine("");
    };
  }, [soundOn, book]);

  const chooseFormat = (id: FormatId) => { if (!challenge) { setFormatId(id); track("format_selected", { format: id }); } };
  const chooseBook = (selected: Book) => {
    setBook(selected); setGame(createGame(formatId)); setLastFlip(null); setShareState("");
    if (!challenge) setSoloTarget(simulateTarget(formatId));
    track("book_selected", { book: selected.id }); track("game_started", { format: formatId, book: selected.id });
  };

  const handleFlip = useCallback((motion: FlipMotion) => {
    if (!book || !game || game.complete || flipLock.current) return;
    flipLock.current = true; setFlipMotion(motion); setFlipping(true);
    const outcome = flipPage(book.pages);
    if (soundOn) {
      const AudioContextClass = window.AudioContext;
      if (typeof AudioContextClass === "function") {
        audioContext.current ??= new AudioContextClass();
        if (audioContext.current.state === "suspended") void audioContext.current.resume();
        playPageRustle(audioContext.current);
      }
    }
    window.setTimeout(() => {
      const next = playBall(game, outcome.result);
      setLastFlip(outcome); setGame(next); setFlipping(false); flipLock.current = false;
      giveBallHaptic(outcome.result);
      track("ball_played", { page: outcome.page, result: outcome.result, gesture: motion.gesture, velocity: motion.velocity, responseMs: 300 });
      if (outcome.result === "wicket") track("wicket");
      if (next.complete) { track("game_completed", { score: totalRuns(next) }); if (challenge) track("challenge_completed", { score: totalRuns(next), target: challenge.target }); }
    }, 300);
  }, [book, game, challenge, soundOn]);

  const replay = () => {
    setBook(null); setGame(null); setLastFlip(null); setShareState(""); setSoloTarget(null); flipLock.current = false;
    if (challenge) setFormatId(challenge.format);
    track("replay_started");
  };

  const toggleSound = () => {
    if (!soundOn) {
      const AudioContextClass = window.AudioContext;
      if (typeof AudioContextClass === "function") {
        audioContext.current ??= new AudioContextClass();
        if (audioContext.current.state === "suspended") void audioContext.current.resume();
      }
    }
    if (soundOn) setClassroomLine("");
    setSoundOn((enabled) => !enabled);
  };

  const share = async () => {
    if (!book || !game) return;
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

  if (!book || !game) return <Setup formatId={formatId} challenge={challenge} invalidChallenge={invalidChallenge} nemesisName={nemesisName} onNemesisName={setNemesisName} onFormat={chooseFormat} onBook={chooseBook} />;
  const opponent: Opponent = challenge
    ? { name: "Friend", target: challenge.target, kind: "friend" }
    : { name: nemesisName.trim() || "Akshay", target: soloTarget ?? 0, kind: "nemesis" };
  if (game.complete) return <GameOver game={game} book={book} opponent={opponent} shareState={shareState} soundOn={soundOn} classroomLine={classroomLine} onReplay={replay} onShare={share} onToggleSound={toggleSound} />;
  return (
    <main className="play-shell">
      <div className="play-topline">
        <button onClick={replay} aria-label="Leave this game">← books</button>
        <span>{FORMATS[game.formatId].label}</span>
        <button className="sound-toggle" type="button" aria-pressed={soundOn} onClick={toggleSound}>{soundOn ? "classroom on" : "classroom off"}</button>
      </div>
      {classroomLine && <span className="classroom-callout" role="status">{classroomLine}</span>}
      <Scoreboard game={game} />
      <ScoreCopy game={game} opponent={opponent} />
      <OpenBook book={book} game={game} lastFlip={lastFlip} flipping={flipping} motion={flipMotion} onFlip={handleFlip} />
      <p className="play-hint">Tap, click or flick · even left page scores</p>
    </main>
  );
}
