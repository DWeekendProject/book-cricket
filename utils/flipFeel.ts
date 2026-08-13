export type FlipGesture = "tap" | "swipe";

export type FlipMotion = {
  gesture: FlipGesture;
  velocity: number;
  bend: number;
  lift: number;
  skew: number;
};

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export function flipMotionForGesture(
  gesture: FlipGesture,
  velocity = 0.55,
  verticalDirection = 0,
): FlipMotion {
  const safeVelocity = clamp(Number.isFinite(velocity) ? velocity : 0.55, 0.2, 2.4);
  const strength = (safeVelocity - 0.2) / 2.2;

  return {
    gesture,
    velocity: Number(safeVelocity.toFixed(2)),
    bend: Number((5 + strength * 13).toFixed(1)),
    lift: Number((5 + strength * 12).toFixed(1)),
    skew: Number((clamp(verticalDirection, -1, 1) * (2 + strength * 3)).toFixed(1)),
  };
}
