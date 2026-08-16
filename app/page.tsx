import BookCricket from "./book-cricket";
import { isRoomCode } from "../game/room";
import { isFormatId } from "../game/formats";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const values = await searchParams;
  const room = typeof values.room === "string" ? values.room : null;
  const format = typeof values.format === "string" ? values.format : null;
  return (
    <BookCricket
      initialRoom={isRoomCode(room) ? room : null}
      initialFormat={isFormatId(format) ? format : null}
    />
  );
}
