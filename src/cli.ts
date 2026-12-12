// Command line front end for the bounded scanner.
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { expandPortSpecs } from "./ports.ts";
import { formatLine, scanPorts, summarize } from "./scan.ts";
import type { ScanResult } from "./scan.ts";

export type CliOptions = {
  host: string;
  ports: number[];
  concurrency: number;
  timeoutMs: number;
  json: boolean;
};

const MAX_CONCURRENCY = 256;
const MIN_TIMEOUT = 50;
const MAX_TIMEOUT = 10000;

function boundedInt(name: string, raw: string, min: number, max: number): number {
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be an integer in ${min}..${max}`);
  }
  return value;
}

export function parseCli(argv: string[]): CliOptions {
  const parsed = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      ports: { type: "string", default: "1-1024" },
      concurrency: { type: "string", default: "32" },
      timeout: { type: "string", default: "750" },
      json: { type: "boolean", default: false },
    },
  });
  if (parsed.positionals.length !== 1) {
    throw new Error("usage: cli.ts <host> [--ports 8000-8100] [--concurrency 32]");
  }
  const ports = expandPortSpecs([parsed.values.ports]);
  if (ports.length === 0) {
    throw new Error("port spec expanded to zero ports");
  }
  return {
    host: parsed.positionals[0],
    ports,
    concurrency: boundedInt("concurrency", parsed.values.concurrency, 1, MAX_CONCURRENCY),
    timeoutMs: boundedInt("timeout", parsed.values.timeout, MIN_TIMEOUT, MAX_TIMEOUT),
    json: parsed.values.json,
  };
}

export function renderReport(host: string, results: ScanResult[], elapsedMs: number): string {
  const summary = summarize(results, elapsedMs);
  const lines = results.map((result) => formatLine(result));
  lines.push(`${summary.open} open of ${summary.total} probed in ${summary.elapsedMs} ms`);
  return `${lines.join("\n")}\n`;
}

export async function main(argv: string[]): Promise<number> {
  let options: CliOptions;
  try {
    options = parseCli(argv);
  } catch (error) {
    process.stderr.write(`${(error as Error).message}\n`);
    return 1;
  }
  const startedAt = process.hrtime.bigint();
  const results = await scanPorts(options.ports, {
    host: options.host,
    concurrency: options.concurrency,
    timeoutMs: options.timeoutMs,
  });
  const elapsedMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
  if (options.json) {
    const document = { host: options.host, summary: summarize(results, elapsedMs), results };
    process.stdout.write(`${JSON.stringify(document, null, 2)}\n`);
  } else {
    process.stdout.write(renderReport(options.host, results, elapsedMs));
  }
  return 0;
}

const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(entry).href) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
