import assert from "node:assert/strict";
import test from "node:test";
import { build } from "esbuild";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const temp = await mkdtemp(join(tmpdir(), "book-cricket-room-"));
const outfile = join(temp, "rules.mjs");
await build({ entryPoints: [new URL("./rules-entry.ts", import.meta.url).pathname], bundle: true, platform: "node", format: "esm", outfile });
const { createRoomCode, decideWinner, isRoomCode, ROOM_CODE_LENGTH } = await import(pathToFileURL(outfile));

const player = (id, runs, done = true) => ({ id, name: id, book: "maths", runs, wickets: 0, balls: 12, lastFlip: null, done, connected: true });

test("room codes avoid characters that get misheard when read aloud", () => {
  for (let i = 0; i < 200; i += 1) {
    const code = createRoomCode();
    assert.equal(code.length, ROOM_CODE_LENGTH);
    assert.ok(isRoomCode(code), `${code} should be valid`);
    assert.doesNotMatch(code, /[OI01]/, `${code} contains an ambiguous character`);
  }
});

test("only well-formed codes are accepted", () => {
  for (const bad of ["", "ABC", "ABCDEFG", "ABCDEO", "abcdef", "ABCD1F", "../../etc"]) {
    assert.equal(isRoomCode(bad), false, `${bad} should be rejected`);
  }
  assert.equal(isRoomCode("ABCDEF"), true);
});

test("nobody wins until both innings are closed", () => {
  assert.equal(decideWinner([player("a", 40), player("b", 20, false)]), null);
  assert.equal(decideWinner([player("a", 40)]), null);
});

test("the higher score wins, and equal scores tie", () => {
  assert.equal(decideWinner([player("a", 40), player("b", 20)]), "a");
  assert.equal(decideWinner([player("a", 12), player("b", 31)]), "b");
  assert.equal(decideWinner([player("a", 25), player("b", 25)]), "tie");
});
