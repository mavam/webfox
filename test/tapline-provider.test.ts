import { afterEach, describe, expect, it, vi } from "vitest";
import { createWebfox } from "../src/index.js";
import { PACKAGE_VERSION } from "../src/package-metadata.js";
import { adapter } from "../src/providers/tapline/adapter.js";

const payload = {
  results: [
    {
      title: "Node.js",
      url: "https://nodejs.org/api/globals.html",
      description: "AbortSignal docs",
      description_html: "<strong>AbortSignal</strong> docs",
      published_at: "2026-01-15T10:30:00Z",
    },
    {
      title: "Long",
      url: "https://example.org/",
      description: "x".repeat(900),
    },
    { title: "No URL", description: "dropped" },
  ],
  pagination: { next_cursor: "abc" },
};
const request = {
  capability: "search",
  query: "node abort",
  maxResults: 5,
} as const;
const config = { credentials: { api: "test-key" } };
const providerContext = { cwd: process.cwd() };
afterEach(() => vi.unstubAllGlobals());

function stubFetch(response: () => Response) {
  const fetch = vi.fn().mockImplementation(async () => response());
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

describe("Tapline search", () => {
  it("gets Brave results with X-API-Key and maps snippets and metadata", async () => {
    const fetch = stubFetch(() => Response.json(payload));

    const response = await adapter.search(request, config, providerContext);

    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe(
      "https://api.tapline.sh/v1/brave-search/search?query=node+abort",
    );
    expect(init.method).toBe("GET");
    expect(init.headers["X-API-Key"]).toBe("test-key");
    expect(init.headers["User-Agent"]).toBe(`webfox/${PACKAGE_VERSION}`);
    expect(response.results.map((r) => [r.url, r.snippet])).toEqual([
      ["https://nodejs.org/api/globals.html", "AbortSignal docs"],
      ["https://example.org/", `${"x".repeat(299)}…`],
    ]);
    expect(response.results[0].metadata).toEqual({
      published_at: "2026-01-15T10:30:00Z",
    });
  });

  it("caps results at 20 and forwards native options", async () => {
    const many = {
      results: Array.from({ length: 25 }, (_, i) => ({
        title: `R${i}`,
        url: `https://example.org/${i}`,
        description: "d",
      })),
    };
    const fetch = stubFetch(() => Response.json(many));

    const response = await adapter.search(
      {
        ...request,
        maxResults: 80,
        options: { country: "de", freshness: "past_week", spellcheck: false },
      },
      { ...config, baseUrl: "https://proxy.example/tapline/" },
      providerContext,
    );

    const url = new URL(fetch.mock.calls[0][0]);
    expect(`${url.origin}${url.pathname}`).toBe(
      "https://proxy.example/tapline/v1/brave-search/search",
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      query: "node abort",
      country: "de",
      freshness: "past_week",
      spellcheck: "false",
    });
    expect(response.results).toHaveLength(20);
  });

  it("reports HTTP and shape failures", async () => {
    stubFetch(() =>
      Response.json(
        { code: "insufficient_credits", message: "Not enough credits." },
        { status: 402 },
      ),
    );
    await expect(
      adapter.search(request, config, providerContext),
    ).rejects.toThrow(/HTTP 402\): Not enough credits\./);
    stubFetch(() => Response.json({}, { status: 401 }));
    await expect(
      adapter.search(request, config, providerContext),
    ).rejects.toThrow(/HTTP 401/);
    stubFetch(() => Response.json({ nope: 1 }));
    await expect(
      adapter.search(request, config, providerContext),
    ).rejects.toThrow(/invalid search response/);
  });

  it("is registered and keyed by TAPLINE_API_KEY", () => {
    const webfox = createWebfox({
      config: {},
      env: { TAPLINE_API_KEY: "test-key" },
    });
    expect(webfox.getProvider("tapline")).toMatchObject({ id: "tapline" });
  });
});
