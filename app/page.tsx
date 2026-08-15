import BookCricket from "./book-cricket";
import { parseChallenge } from "../utils/challenge";
import { isRoomCode } from "../game/room";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const values = await searchParams;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (typeof value === "string") params.set(key, value);
  }
  const initialChallenge = parseChallenge(params);
  const room = params.get("room");
  return (
    <BookCricket
      initialChallenge={initialChallenge}
      invalidChallenge={params.has("challenge") && !initialChallenge}
      initialRoom={isRoomCode(room) ? room : null}
    />
  );
}
