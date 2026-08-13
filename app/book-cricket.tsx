"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BOOKS, getBook, type Book } from "../data/books";
import { FORMATS, type FormatId } from "../game/formats";
import { createGame, oversLabel, playBall, totalRuns, type GameState } from "../game/gameEngine";
import { flipPage, type BallResult } from "../game/scoring";
import { challengeUrl, type Challenge } from "../utils/challenge";
import { track } from "../utils/analytics";

type LastFlip = { page: number; result: BallResult } | null;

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

function Setup({ formatId, challenge, onFormat, onBook }: { formatId: FormatId; challenge: Challenge | null; onFormat: (id: FormatId) => void; onBook: (book: Book) => void }) {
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
          <small>{challengerBook?.title} · {FORMATS[challenge.format].label}</small>
        </section>
      )}
      <section className="setup-block format-block">
        <div className="section-heading"><b>01</b><h2>Pick the match</h2><span className="pencil-note">six balls an over</span></div>
        <FormatSelector selected={formatId} locked={Boolean(challenge)} onSelect={onFormat} />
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

function OpenBook({ book, game, lastFlip, flipping, onFlip }: { book: Book; game: GameState; lastFlip: LastFlip; flipping: boolean; onFlip: () => void }) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const score = game.innings[game.inningsIndex];
  return (
    <button
      className={`open-book ${book.className} ${flipping ? "is-flipping" : ""}`}
      onClick={onFlip}
      onPointerDown={(event) => { start.current = { x: event.clientX, y: event.clientY }; }}
      onPointerUp={(event) => {
        if (!start.current) return;
        const distance = Math.hypot(event.clientX - start.current.x, event.clientY - start.current.y);
        start.current = null;
        if (distance > 28) onFlip();
      }}
      aria-label="Flip the book. Tap, click, swipe, or press space."
    >
      <span className="page-stack stack-left" /><span className="page-stack stack-right" />
      <span className="page left-page">
        <span className="running-head">{book.subtitle}</span>
        <span className="lesson-title">Chapter {((lastFlip?.page ?? score.balls + 1) % 9) + 1}</span>
        <span className="text-lines" aria-hidden="true" />
        <span className="margin-scribble">home work?</span>
        <span className="tiny-page">{lastFlip ? Math.max(1, lastFlip.page - 1) : "—"}</span>
      </span>
      <span className="gutter" />
      <span className="page right-page">
        <span className="running-head">{book.title}</span>
        {lastFlip ? (
          <span className={`ball-result ${lastFlip.result === "wicket" ? "out" : "runs"}`}>
            <small>page</small><b>{lastFlip.page}</b><em>{resultCopy(lastFlip.result)}</em>
          </span>
        ) : (
          <span className="flip-prompt"><b>FLICK</b><small>tap or swipe the page</small><i>↗</i></span>
        )}
        <span className="tiny-page">{lastFlip?.page ?? "—"}</span>
      </span>
      <span className="turning-page" aria-hidden="true"><span>flip!</span></span>
    </button>
  );
}

function GameOver({ game, book, challenge, shareState, onReplay, onShare }: { game: GameState; book: Book; challenge: Challenge | null; shareState: string; onReplay: () => void; onShare: () => void }) {
  const runs = totalRuns(game);
  const wickets = game.innings.reduce((sum, score) => sum + score.wickets, 0);
  const verdict = challenge ? runs > challenge.target ? "YOU WON" : runs === challenge.target ? "TIED" : "SO CLOSE" : "THAT'S STUMPS";
  return (
    <main className="gameover-shell">
      <section className={`closed-book ${book.className}`}>
        <span className="book-spine" /><span className="gameover-kicker">{verdict}</span>
        <strong>{runs}<i>/</i>{wickets}</strong>
        {challenge && <span className="comparison">you {runs} · them {challenge.target}</span>}
        {FORMATS[game.formatId].innings === 2 && <span className="innings-breakdown">{game.innings[0].runs}/{game.innings[0].wickets} + {game.innings[1].runs}/{game.innings[1].wickets}</span>}
        <span className="closed-mark">BOOK<br />CRICKET</span>
      </section>
      <div className="gameover-actions">
        <button className="primary-action" onClick={onReplay}>Play again</button>
        <button className="share-action" onClick={onShare}>Challenge a friend <span>↗</span></button>
        {shareState && <p role="status">{shareState}</p>}
      </div>
    </main>
  );
}

export default function BookCricket({ initialChallenge }: { initialChallenge: Challenge | null }) {
  const [formatId, setFormatId] = useState<FormatId>(initialChallenge?.format ?? "quick");
  const [challenge] = useState<Challenge | null>(initialChallenge);
  const [book, setBook] = useState<Book | null>(null);
  const [game, setGame] = useState<GameState | null>(null);
  const [lastFlip, setLastFlip] = useState<LastFlip>(null);
  const [flipping, setFlipping] = useState(false);
  const [shareState, setShareState] = useState("");
  const flipLock = useRef(false);

  useEffect(() => {
    if (initialChallenge) track("challenge_opened", initialChallenge);
    track("site_opened");
  }, [initialChallenge]);

  const chooseFormat = (id: FormatId) => { if (!challenge) { setFormatId(id); track("format_selected", { format: id }); } };
  const chooseBook = (selected: Book) => {
    setBook(selected); setGame(createGame(formatId)); setLastFlip(null); setShareState("");
    track("book_selected", { book: selected.id }); track("game_started", { format: formatId, book: selected.id });
  };

  const handleFlip = useCallback(() => {
    if (!book || !game || game.complete || flipLock.current) return;
    flipLock.current = true; setFlipping(true);
    const outcome = flipPage(book.pages);
    window.setTimeout(() => {
      const next = playBall(game, outcome.result);
      setLastFlip(outcome); setGame(next); setFlipping(false); flipLock.current = false;
      track("ball_played", { page: outcome.page, result: outcome.result });
      if (outcome.result === "wicket") track("wicket");
      if (next.complete) { track("game_completed", { score: totalRuns(next) }); if (challenge) track("challenge_completed", { score: totalRuns(next), target: challenge.target }); }
    }, 300);
  }, [book, game, challenge]);

  const replay = () => {
    setBook(null); setGame(null); setLastFlip(null); setShareState(""); flipLock.current = false;
    if (challenge) setFormatId(challenge.format);
    track("replay_started");
  };

  const share = async () => {
    if (!book || !game) return;
    const url = challengeUrl(window.location.href, { target: totalRuns(game), format: game.formatId, book: book.id });
    try {
      if (navigator.share) await navigator.share({ title: "Book Cricket", text: `${totalRuns(game)} to beat. Pick any book.`, url });
      else { await navigator.clipboard.writeText(url); setShareState("Challenge link copied!"); }
      track("challenge_shared", { score: totalRuns(game) });
    } catch (error) { if ((error as DOMException).name !== "AbortError") setShareState("Copy this page's URL to share the challenge."); }
  };

  if (!book || !game) return <Setup formatId={formatId} challenge={challenge} onFormat={chooseFormat} onBook={chooseBook} />;
  if (game.complete) return <GameOver game={game} book={book} challenge={challenge} shareState={shareState} onReplay={replay} onShare={share} />;
  return (
    <main className="play-shell">
      <div className="play-topline"><button onClick={replay} aria-label="Leave this game">← books</button><span>{FORMATS[game.formatId].label}</span></div>
      <Scoreboard game={game} />
      <OpenBook book={book} game={game} lastFlip={lastFlip} flipping={flipping} onFlip={handleFlip} />
      <p className="play-hint">Tap, click or flick · one page = one ball</p>
    </main>
  );
}
