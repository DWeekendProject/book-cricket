import assert from "node:assert/strict";
import test from "node:test";
import { build } from "esbuild";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const temp = await mkdtemp(join(tmpdir(), "book-cricket-tests-"));
const outfile = join(temp, "rules.mjs");
await build({ entryPoints: [new URL("./rules-entry.ts", import.meta.url).pathname], bundle: true, platform: "node", format: "esm", outfile });
const rules = await import(pathToFileURL(outfile));

test("maps every final digit to the configured result", () => {
  assert.deepEqual(Array.from({ length: 10 }, (_, digit) => rules.scoreForDigit(digit)), ["wicket", 1, 2, 3, 4, 5, 6, 1, 2, 3]);
});

test("selects each valid even final digit uniformly before choosing a left page", () => {
  for (const [index, digit] of rules.SCORING_PAGE_DIGITS.entries()) {
    const values = [index / rules.SCORING_PAGE_DIGITS.length + 0.001, 0.42];
    const flip = rules.flipPage(96, () => values.shift());
    assert.equal(flip.digit, digit);
    assert.equal(flip.page % 10, digit);
    assert.equal(flip.page % 2, 0);
    assert.equal(flip.facingPage, flip.page + 1);
    assert.ok(flip.page >= 2 && flip.facingPage <= 96);
  }
});

test("generates valid even left pages and complete spreads for every book", () => {
  for (const book of rules.BOOKS) for (const digit of rules.SCORING_PAGE_DIGITS) {
    const pages = rules.validPagesForDigit(book.pages, digit);
    assert.ok(pages.length > 0);
    assert.ok(pages.every((page) => page >= 2 && page + 1 <= book.pages && page % 2 === 0 && page % 10 === digit));
  }
});

test("scores the even left page, never its odd facing page", () => {
  assert.equal(rules.scoreForLeftPage(194), 4);
  assert.throws(() => rules.scoreForLeftPage(195), /even-numbered left page/);
  for (const digit of [1, 3, 5, 7, 9]) assert.deepEqual(rules.validPagesForDigit(312, digit), []);
});

test("wickets, balls, overs and completed games are exact", () => {
  let game = rules.createGame("quick");
  game = rules.playBall(game, "wicket");
  assert.deepEqual(game.innings[0], { runs: 0, wickets: 1, balls: 1, wicketRuns: [[], []] });
  assert.equal(rules.oversLabel(11), "1.5");
  game = rules.playBall(game, "wicket");
  game = rules.playBall(game, "wicket");
  assert.equal(game.complete, true);
  assert.equal(game.innings[0].balls, 3);
});

for (const [format, balls] of [["quick", 12], ["t5", 30], ["t10", 60]]) {
  test(`${format} ends at its exact ball limit`, () => {
    let game = rules.createGame(format);
    for (let i = 0; i < balls; i++) game = rules.playBall(game, 1);
    assert.equal(game.complete, true);
    assert.equal(game.innings[0].balls, balls);
    assert.equal(rules.playBall(game, 6), game);
  });
}

test("test format transitions innings and aggregates the score", () => {
  let game = rules.createGame("test");
  for (let i = 0; i < 5; i++) game = rules.playBall(game, "wicket");
  assert.equal(game.complete, false);
  assert.equal(game.inningsIndex, 1);
  for (let i = 0; i < 4; i++) game = rules.playBall(game, 6);
  for (let i = 0; i < 5; i++) game = rules.playBall(game, "wicket");
  assert.equal(game.complete, true);
  assert.equal(rules.totalRuns(game), 24);
});

test("createGame provides a clean replay reset", () => {
  let game = rules.playBall(rules.createGame("t5"), 6);
  game = rules.createGame(game.formatId);
  assert.deepEqual(game.innings, [{ runs: 0, wickets: 0, balls: 0, wicketRuns: [[]] }]);
});

test("score history remains grouped by wicket like a school copy", () => {
  let game = rules.createGame("quick");
  for (const result of [2, 4, 2, 6, 2, "wicket", 4]) game = rules.playBall(game, result);
  assert.deepEqual(game.innings[0].wicketRuns, [[2, 4, 2, 6, 2], [4]]);
  assert.equal(game.innings[0].runs, 20);
});

test("a nemesis target is produced by the same complete match rules", () => {
  assert.equal(rules.simulateTarget("quick", () => 0), 6);
  assert.equal(rules.simulateTarget("quick", () => 0.99), 24);
});

test("match verdicts respond to the winning margin", () => {
  assert.equal(rules.verdictForScores(46, 12), "YOU DECIMATED THEM");
  assert.equal(rules.verdictForScores(25, 22), "YOU WON");
  assert.equal(rules.verdictForScores(22, 22), "DEAD EVEN");
  assert.equal(rules.verdictForScores(19, 22), "SO CLOSE");
  assert.equal(rules.verdictForScores(12, 24), "YOU GOT SCHOOLED");
});

test("challenge URLs use a fresh code, expire, and malformed challenges fail closed", () => {
  const parsed = rules.parseChallenge("?challenge=68&format=t5&book=social-studies&code=ABCD2345&expires=4102444800", 1_800_000_000_000);
  assert.deepEqual(parsed, { target: 68, format: "t5", book: "social-studies", code: "ABCD2345", expires: 4102444800 });
  assert.equal(rules.parseChallenge("?challenge=-1&format=t5&book=social-studies"), null);
  assert.equal(rules.parseChallenge("?challenge=68&format=t500&book=social-studies"), null);
  assert.equal(rules.parseChallenge("?challenge=68&format=t5&book=not-a-book"), null);
  assert.equal(rules.parseChallenge("?challenge=68&format=t5&book=social-studies&code=ABCD2345&expires=1700000000", 1_800_000_000_000), null);
  const url = rules.challengeUrl("https://example.com/old?x=1", parsed);
  assert.equal(new URL(url).search, "?challenge=68&format=t5&book=social-studies&code=ABCD2345&expires=4102444800");
  const made = rules.makeChallenge(22, "quick", "hindi", 1_800_000_000_000, () => 0);
  assert.deepEqual(made, { target: 22, format: "quick", book: "hindi", code: "AAAAAAAA", expires: 1800003600 });
  const firstCode = rules.createChallengeCode();
  const secondCode = rules.createChallengeCode();
  assert.match(firstCode, /^[A-HJ-NP-Z2-9]{8}$/);
  assert.notEqual(firstCode, secondCode);
});

test("the rules bundle stays free of hidden I/O", async () => {
  assert.doesNotMatch(await readFile(outfile, "utf8"), /fetch\(|localStorage|indexedDB/);
});

test("faster flicks bend and lift the page more without changing game timing", () => {
  const slow = rules.flipMotionForGesture("swipe", 0.25, -0.5);
  const fast = rules.flipMotionForGesture("swipe", 2.2, 0.5);
  const tap = rules.flipMotionForGesture("tap");
  assert.ok(fast.bend > slow.bend);
  assert.ok(fast.lift > slow.lift);
  assert.ok(slow.skew < 0 && fast.skew > 0);
  assert.equal(tap.gesture, "tap");
  assert.ok(fast.bend <= 18 && slow.bend >= 5);
});
