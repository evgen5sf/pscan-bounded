// Socket probing plus a fixed-size worker pool.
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

// Workers pull from a shared cursor so the socket count never exceeds the cap
// and results stay in the order the ports were requested.
export async function scanPorts(ports: number[], options: ScanOptions): Promise<ScanResult[]> {
  const results: ScanResult[] = [];
  const workerCount = Math.max(1, Math.min(options.concurrency, ports.length));
  let cursor = 0;
  const worker = async (): Promise<void> => {
    while (true) {
      const index = cursor;
      cursor += 1;
      if (index >= ports.length) {
        return;
      }
      results[index] = await probePort(options.host, ports[index], options.timeoutMs);
    }
  };
  const workers: Promise<void>[] = [];
  for (let i = 0; i < workerCount; i += 1) {
    workers.push(worker());
  }
  await Promise.all(workers);
  return results;
}

export function summarize(results: ScanResult[], elapsedMs: number): ScanSummary {
  const summary: ScanSummary = {
    total: results.length,
    open: 0,
    closed: 0,
    timeout: 0,
    elapsedMs: Math.round(elapsedMs * 100) / 100,
  };
  for (const result of results) {
    summary[result.state] += 1;
  }
  return summary;
}

export function formatLine(result: ScanResult): string {
  return `${result.port} ${result.state} ${result.latencyMs.toFixed(3)}`;
}
