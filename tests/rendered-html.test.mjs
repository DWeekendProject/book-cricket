import assert from "node:assert/strict";
import test from "node:test";

async function render(path = "/") {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}-${Math.random()}`);
  const { default: worker } = await import(workerUrl.href);
  return worker.fetch(new Request(`http://localhost${path}`, { headers: { accept: "text/html" } }), { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } }, { waitUntil() {}, passThroughOnException() {} });
}

test("server-renders the Book Cricket selection screen", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /<title>Book Cricket/);
  assert.match(html, /Flip a page\. Make some runs\./);
  assert.match(html, /Choose your weapon/);
  assert.match(html, /Social Studies/);
  assert.match(html, /ROUGH/);
  assert.match(html, /Notebook/);
  assert.doesNotMatch(html, /codex-preview|react-loading-skeleton/);
});

test("challenge query survives server rendering", async () => {
  const response = await render("/?challenge=68&format=t5&book=social-studies&code=ABCD2345&expires=4102444800");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /68(?:<!-- -->)? to beat/);
  assert.match(html, /Social Studies/);
  assert.match(html, /T5/);
  assert.match(html, /ABCD2345/);
});

test("expired challenge links fail closed with a useful recovery", async () => {
  const response = await render("/?challenge=68&format=t5&book=social-studies&code=ABCD2345&expires=1700000000");
  assert.equal(response.status, 200);
  assert.match(await response.text(), /challenge has expired/i);
});
