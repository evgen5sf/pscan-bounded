import test from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import { expandPortSpecs, parsePortRange } from "../src/ports.ts";
import { formatLine, probePort, scanPorts, summarize } from "../src/scan.ts";
import { parseCli } from "../src/cli.ts";

async function withServer(
  handler: (socket: net.Socket) => void,
  body: (port: number) => Promise<void>,
): Promise<void> {
  const server = net.createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const port = address !== null && typeof address === "object" ? address.port : 0;
  try {
    await body(port);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test("parses a single port", () => {
  assert.deepEqual(parsePortRange("443"), { start: 443, end: 443 });
});

test("parses an inclusive range with padding", () => {
  assert.deepEqual(parsePortRange(" 8000-8100 "), { start: 8000, end: 8100 });
});

test("rejects inverted, out of bounds, and junk specs", () => {
  assert.throws(() => parsePortRange("900-800"), /inverted/);
  assert.throws(() => parsePortRange("70000"), /out of range/);
  assert.throws(() => parsePortRange("http"), /bad port spec/);
});

test("dedupes overlapping specs", () => {
  assert.deepEqual(expandPortSpecs(["80,80-82", "81"]), [80, 81, 82]);
});

test("probe reports open on a listening socket", async () => {
  await withServer(
    (socket) => socket.end(),
    async (port) => {
      const result = await probePort("127.0.0.1", port, 500);
      assert.equal(result.state, "open");
      assert.equal(result.port, port);
    },
  );
});

test("scanPorts returns one result per requested port", async () => {
  await withServer(
    (socket) => socket.end(),
    async (port) => {
      const results = await scanPorts([port], { host: "127.0.0.1", concurrency: 4, timeoutMs: 500 });
      assert.equal(results.length, 1);
      assert.equal(results[0].state, "open");
    },
  );
});

test("summarize counts every state", () => {
  const summary = summarize(
    [
      { port: 1, state: "open", latencyMs: 0.2 },
      { port: 2, state: "closed", latencyMs: 0.3 },
      { port: 3, state: "timeout", latencyMs: 750 },
    ],
    12.5,
  );
  assert.equal(summary.total, 3);
  assert.equal(summary.open, 1);
  assert.equal(summary.closed, 1);
  assert.equal(summary.timeout, 1);
});

test("cli applies defaults and validates bounds", () => {
  const options = parseCli(["127.0.0.1"]);
  assert.equal(options.concurrency, 32);
  assert.equal(options.ports.length, 1024);
  assert.throws(() => parseCli(["127.0.0.1", "--concurrency", "0"]), /concurrency/);
  assert.throws(() => parseCli([]), /usage/);
});

test("formatLine renders port, state, and latency", () => {
  assert.equal(formatLine({ port: 8000, state: "open", latencyMs: 0.412 }), "8000 open 0.412");
});
