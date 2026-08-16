"use client";

import { useEffect, useState } from "react";
import { createRoomCode, isRoomCode } from "../game/room";
import { FORMATS, type FormatId } from "../game/formats";
import { track } from "../utils/analytics";
import { CLASSROOM_MURMURS, TEACHER_ALARM, TEACHER_ALL_CLEAR, type ClassroomLine } from "../utils/sensory";
import { playLine, playTick, setMuted, startAudio, startRoom, stopRoom } from "../utils/audio";
import LiveMatch from "./live-match";

/** Four lines, because anybody who played this at school already knows them and
 *  anybody who did not can learn them in the time it takes to send a link. */
const RULES = [
  "You each get a textbook off the shelf.",
  "Flip to any page. The number on the left page is your score.",
  "A page ending in 0 is out. Three outs and your innings is done.",
  "Most runs when both innings close wins.",
] as const;

function SoundToggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button className="sound-toggle corner-toggle" type="button" aria-pressed={on} aria-label={on ? "Turn the classroom off" : "Turn the classroom on"} onClick={onToggle}>
      <span className="bell-mark" aria-hidden="true">{on ? "🔔" : "🔕"}</span>
      <span className="toggle-label">{on ? "classroom on" : "classroom off"}</span>
    </button>
  );
}

/** The one decision on this page that actually changes the game: how long it
 *  runs. Each button both picks the length and sends the invite — a length
 *  chosen but not shared would just be a second screen nobody asked for. */
function InviteFormats({ onInvite }: { onInvite: (format: FormatId) => void }) {
  return (
    <section className="invite-formats" aria-label="Invite a friend">
      <span className="invite-formats-kicker">Invite a friend — pick the length</span>
      <div className="format-invite-row">
        {Object.values(FORMATS).map((format) => (
          <button key={format.id} className="format-invite" onClick={() => onInvite(format.id)}>
            <strong>{format.label}</strong>
            <span>{format.detail}</span>
          </button>
        ))}
      </div>
      <p className="landing-hint">You get a link. They open it. That is the whole thing.</p>
    </section>
  );
}

function Landing({ soundOn, classroomLine, onToggleSound, onInvite }: { soundOn: boolean; classroomLine: string; onToggleSound: () => void; onInvite: (format: FormatId) => void }) {
  return (
    <main className="landing-shell">
      <SoundToggle on={soundOn} onToggle={onToggleSound} />
      {classroomLine && <span className="chit setup-chit" role="status">{classroomLine}</span>}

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

      <section className="rules-note" aria-label="How to play">
        <span className="pin" aria-hidden="true" />
        <b>How it goes</b>
        <ol>{RULES.map((rule) => <li key={rule}>{rule}</li>)}</ol>
      </section>

      <InviteFormats onInvite={onInvite} />

      <footer className="desk-footer"><span>Made for the backbenchers</span><span className="desk-doodle">4, 6, OUT?</span></footer>
    </main>
  );
}

export default function BookCricket({ initialRoom = null, initialFormat = null }: { initialRoom?: string | null; initialFormat?: FormatId | null }) {
  const [roomCode, setRoomCode] = useState<string | null>(initialRoom);
  const [format, setFormat] = useState<FormatId>(initialFormat ?? "quick");
  const [soundOn, setSoundOn] = useState(false);
  const [classroomLine, setClassroomLine] = useState("");
  const [playerName, setPlayerName] = useState(() => {
    try { return window.localStorage.getItem("book-cricket:name") ?? ""; } catch { return ""; }
  });

  useEffect(() => { track("site_opened"); }, []);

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

  const nameMe = (next: string) => {
    setPlayerName(next);
    try { window.localStorage.setItem("book-cricket:name", next); } catch { /* storage off */ }
  };

  const invite = (chosenFormat: FormatId) => {
    const code = createRoomCode();
    if (soundOn) playTick(1.2);
    window.history.replaceState(null, "", `?room=${code}&format=${chosenFormat}`);
    setFormat(chosenFormat);
    setRoomCode(code);
    track("game_started", { format: chosenFormat });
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

  if (roomCode && isRoomCode(roomCode)) {
    return (
      <LiveMatch
        code={roomCode}
        name={playerName}
        format={format}
        soundOn={soundOn}
        classroomLine={classroomLine}
        onName={nameMe}
        onToggleSound={toggleSound}
        onLeave={() => {
          setRoomCode(null);
          window.history.replaceState(null, "", window.location.pathname);
          if (soundOn) playTick(0.8);
        }}
      />
    );
  }

  return <Landing soundOn={soundOn} classroomLine={classroomLine} onToggleSound={toggleSound} onInvite={invite} />;
}
