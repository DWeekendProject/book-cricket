import BookCricket from "./book-cricket";
import { isRoomCode } from "../game/room";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const values = await searchParams;
  const room = typeof values.room === "string" ? values.room : null;
  return <BookCricket initialRoom={isRoomCode(room) ? room : null} />;
}
