"use client";

/**
 * The one control every screen has to offer without ever pushing on someone.
 *
 * Sound never starts itself — a room full of murmurs and a school bell
 * arriving with no warning is exactly the kind of surprise a phone speaker
 * makes worse, not better. So the only lever is discoverability: while it is
 * off, the button asks to be noticed — a headphone icon rather than a muted
 * bell, an invitation ("hear the classroom") instead of a status report
 * ("classroom off"), and a slow breathing glow that stops the instant it is
 * turned on. Once it is on, it goes quiet and just confirms — the glow was
 * never meant to keep asking after somebody already answered.
 */
export default function SoundToggle({ on, onToggle, className = "" }: { on: boolean; onToggle: () => void; className?: string }) {
  return (
    <button
      className={`sound-toggle ${on ? "" : "is-inviting"} ${className}`}
      type="button"
      aria-pressed={on}
      aria-label={on ? "Turn the classroom off" : "Turn on the classroom, with sound"}
      onClick={onToggle}
    >
      <span className="bell-mark" aria-hidden="true">{on ? "🔔" : "🎧"}</span>
      <span className="toggle-label">{on ? "classroom on" : "hear the classroom"}</span>
    </button>
  );
}
