// Socket probing for the bounded scanner.
import net from "node:net";

export type PortState = "open" | "closed" | "timeout";

export type ScanResult = {
  port: number;
  state: PortState;
  latencyMs: number;
};

export type ScanOptions = {
  host: string;
  concurrency: number;
  timeoutMs: number;
};

export type ScanSummary = {
  total: number;
  open: number;
  closed: number;
  timeout: number;
  elapsedMs: number;
};

function sinceMs(startedAt: bigint): number {
  return Number(process.hrtime.bigint() - startedAt) / 1e6;
}

export function probePort(host: string, port: number, timeoutMs: number): Promise<ScanResult> {
  const startedAt = process.hrtime.bigint();
  return new Promise<ScanResult>((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const settle = (state: PortState): void => {
      if (settled) {
        return;
      }
      settled = true;
      socket.destroy();
      resolve({ port, state, latencyMs: Math.round(sinceMs(startedAt) * 1000) / 1000 });
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => settle("open"));
    socket.once("timeout", () => settle("timeout"));
    socket.once("error", () => settle("closed"));
    socket.connect({ host, port });
  });
}

export async function scanPorts(ports: number[], options: ScanOptions): Promise<ScanResult[]> {
  const results: ScanResult[] = [];
  for (const port of ports) {
    results.push(await probePort(options.host, port, options.timeoutMs));
  }
  return results;
}
