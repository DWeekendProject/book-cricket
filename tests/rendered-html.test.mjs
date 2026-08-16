import assert from "node:assert/strict";
import test from "node:test";

async function render(path = "/") {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}-${Math.random()}`);
  const { default: worker } = await import(workerUrl.href);
  return worker.fetch(new Request(`http://localhost${path}`, { headers: { accept: "text/html" } }), { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } }, { waitUntil() {}, passThroughOnException() {} });
}

test("server-renders the landing page with the rules and one way in", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /<title>Book Cricket/);
  assert.match(html, /Flip a page\. Make some runs\./);
  assert.match(html, /How it goes/);
  assert.match(html, /Invite a friend/);
  assert.doesNotMatch(html, /codex-preview|react-loading-skeleton/);
});

test("the only choice on the landing page is how long the match runs", async () => {
  const html = await render().then((response) => response.text());
  for (const format of [/Quick/, /Medium/, /Long/, /2 overs · 3 wickets/, /5 overs · 6 wickets/, /10 overs · 10 wickets/]) {
    assert.match(html, format, `${format} should be offered as an invite length`);
  }
  for (const gone of [/Choose your weapon/, /class nemesis/i, /Pick the match/, /Who are you playing/]) {
    assert.doesNotMatch(html, gone, `${gone} should no longer be rendered`);
  }
});

test("the three lengths are themselves the buttons, not options behind one", async () => {
  // Runtime behaviour (that clicking one sends the invite immediately) is
  // covered by the browser flow test; this just guards the markup shape.
  const html = await render().then((response) => response.text());
  const formatButtons = html.match(/<button class="format-invite">.*?<\/button>/gs) ?? [];
  assert.equal(formatButtons.length, 3);
});

test("a room link server-renders straight into the match", async () => {
  const html = await render("/?room=ABCDEF").then((response) => response.text());
  assert.match(html, /Finding the room|Waiting for them to open it/);
  assert.doesNotMatch(html, /How it goes/);
});

test("a room link carries its format into the waiting room", async () => {
  const html = await render("/?room=ABCDEF&format=long").then((response) => response.text());
  assert.match(html, /Long<!-- --> match|Long match/);
  assert.match(html, /10 overs · 10 wickets/);
});

test("a malformed room code falls back to the landing page rather than a broken room", async () => {
  const html = await render("/?room=zzz").then((response) => response.text());
  assert.match(html, /How it goes/);
});
