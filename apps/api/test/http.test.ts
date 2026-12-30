import { describe, expect, it, vi } from "vitest";
import { fetchJsonDocument } from "../src/connectors/http";

const url = "https://source.example/feed.json";
const respond = (response: Response) =>
  vi.fn<typeof fetch>(() => Promise.resolve(response));

describe("source fetching", () => {
  it("does not follow redirects", async () => {
    const fetchImpl = respond(
      new Response(null, {
        status: 302,
        headers: { location: "http://169.254.169.254/" },
      }),
    );
    await expect(fetchJsonDocument(url, fetchImpl)).rejects.toThrow(
      "redirects are not followed",
    );
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0]?.[1]?.redirect).toBe("manual");
  });

  it("stops reading a response that is too large", async () => {
    let pulled = 0;
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled += 1;
        controller.enqueue(new Uint8Array(1_000));
      },
    });
    await expect(
      fetchJsonDocument(url, respond(new Response(endless)), 5_000),
    ).rejects.toThrow("larger than 5000 bytes");
    expect(pulled).toBeLessThan(20);
  });

  it("keeps multi-byte text that arrives in separate chunks", async () => {
    const bytes = new TextEncoder().encode('{"name":"é"}');
    const split = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
        controller.close();
      },
    });
    const document = await fetchJsonDocument(url, respond(new Response(split)));
    expect(document.payload).toEqual({ name: "é" });
  });
});
