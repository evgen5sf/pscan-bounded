// Port spec parsing for the bounded scanner.
// Accepts "443", "8000-8100" and comma separated mixes of both.

export type PortRange = {
  start: number;
  end: number;
};

const MIN_PORT = 1;
const MAX_PORT = 65535;
const SPEC = /^(\d+)(?:-(\d+))?$/;

function checkPort(value: number, raw: string): number {
  if (!Number.isInteger(value) || value < MIN_PORT || value > MAX_PORT) {
    throw new Error(`port out of range: ${raw}`);
  }
  return value;
}

export function parsePortRange(spec: string): PortRange {
  const text = spec.trim();
  const match = SPEC.exec(text);
  if (match === null) {
    throw new Error(`bad port spec: ${spec}`);
  }
  const start = checkPort(Number(match[1]), text);
  const end = match[2] === undefined ? start : checkPort(Number(match[2]), text);
  if (end < start) {
    throw new Error(`inverted port range: ${spec}`);
  }
  return { start, end };
}

export function expandPortSpecs(specs: string[]): number[] {
  const seen = new Set<number>();
  const ports: number[] = [];
  for (const spec of specs) {
    for (const part of spec.split(",")) {
      if (part.trim() === "") {
        continue;
      }
      const range = parsePortRange(part);
      for (let port = range.start; port <= range.end; port += 1) {
        if (!seen.has(port)) {
          seen.add(port);
          ports.push(port);
        }
      }
    }
  }
  return ports;
}
