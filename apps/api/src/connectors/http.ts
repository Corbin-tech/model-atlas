export type FetchLike = typeof fetch;

const DEFAULT_MAX_BYTES = 25_000_000;

export class DomainRateLimiter {
  private readonly lastRequestAt = new Map<string, number>();

  constructor(private readonly minIntervalMs: number) {}

  async throttle(url: string): Promise<void> {
    if (this.minIntervalMs <= 0) return;
    const host = new URL(url).hostname.toLowerCase();
    const now = Date.now();
    const slot = Math.max(
      now,
      (this.lastRequestAt.get(host) ?? 0) + this.minIntervalMs,
    );
    this.lastRequestAt.set(host, slot);
    if (slot > now)
      await new Promise((resolve) => setTimeout(resolve, slot - now));
  }
}

export interface FetchedJson {
  rawText: string;
  payload: unknown;
  status: number;
}

async function readLimitedText(
  response: Response,
  maxBytes: number,
): Promise<string> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body ?? []) {
    size += chunk.byteLength;
    if (size > maxBytes)
      throw new Error(`source response is larger than ${maxBytes} bytes`);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export async function fetchJsonDocument(
  url: string,
  fetchImpl: FetchLike = fetch,
  maxBytes = DEFAULT_MAX_BYTES,
): Promise<FetchedJson> {
  const response = await fetchImpl(url, {
    signal: AbortSignal.timeout(20_000),
    // A redirect could leave the reviewed or allowlisted host.
    redirect: "manual",
    headers: {
      accept: "application/json",
      "user-agent":
        "AtlasEvidenceBot/0.1 (+https://github.com/Corbin-tech/model-atlas)",
    },
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(
      response.status >= 300 && response.status < 400
        ? `source redirected with HTTP ${response.status}; redirects are not followed`
        : `source returned HTTP ${response.status}`,
    );
  }
  const rawText = await readLimitedText(response, maxBytes);
  return { rawText, payload: JSON.parse(rawText), status: response.status };
}
