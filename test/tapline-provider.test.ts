import { afterEach, describe, expect, it, vi } from "vitest";
import { createWebfox } from "../src/index.js";
import { PACKAGE_VERSION } from "../src/package-metadata.js";
import { adapter } from "../src/providers/tapline/adapter.js";
import { jsonResponse, stubFetch } from "./fetch-stub.js";

const payload = {
  results: [
    {
      title: "Node.js",
      url: "https://nodejs.org/api/globals.html",
      description: "AbortSignal docs",
      description_html: "<strong>AbortSignal</strong> docs",
      published_at: "2026-01-15T10:30:00Z",
      deep_links: null,
      movie: null,
    },
    {
      title: "Long",
      url: "https://example.org/",
      description: "x".repeat(900),
      rating: null,
    },
    { title: "No URL", description: "dropped" },
  ],
  pagination: { next_cursor: "abc" },
};
const page = {
  results: Array.from({ length: 25 }, (_, i) => ({
    title: `R${i}`,
    url: `https://example.org/${i}`,
    description: "d",
  })),
};
const request = {
  capability: "search",
  query: "node abort",
  maxResults: 5,
} as const;
const config = { credentials: { api: "test-key" } };
const providerContext = { cwd: process.cwd() };
afterEach(() => vi.unstubAllGlobals());

describe("Tapline search", () => {
  it("gets Brave results with X-API-Key and maps snippets and metadata", async () => {
    const calls = stubFetch(() => payload);

    const response = await adapter.search(request, config, providerContext);

    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      url: "https://api.tapline.sh/v1/brave-search/search?query=node+abort",
      method: "GET",
      headers: {
        "x-api-key": "test-key",
        "user-agent": `webfox/${PACKAGE_VERSION}`,
      },
    });
    expect(response.results).toEqual([
      {
        title: "Node.js",
        url: "https://nodejs.org/api/globals.html",
        snippet: "AbortSignal docs",
        metadata: { published_at: "2026-01-15T10:30:00Z" },
      },
      {
        title: "Long",
        url: "https://example.org/",
        snippet: `${"x".repeat(299)}…`,
      },
    ]);
  });

  it("forwards native options and limits one page locally", async () => {
    const calls = stubFetch(() => page);

    const response = await adapter.search(
      {
        ...request,
        maxResults: 3,
        options: {
          country: "de",
          spellcheck: false,
          date_from: "2026-01-01",
          date_to: "2026-03-31",
          goggle_url:
            "https://raw.githubusercontent.com/brave/goggles-quickstart/main/goggles/tech_blogs.goggle",
        },
      },
      { ...config, baseUrl: "https://proxy.example/tapline/" },
      providerContext,
    );

    const url = new URL(calls[0].url);
    expect(`${url.origin}${url.pathname}`).toBe(
      "https://proxy.example/tapline/v1/brave-search/search",
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      query: "node abort",
      country: "de",
      spellcheck: "false",
      date_from: "2026-01-01",
      date_to: "2026-03-31",
      goggle_url:
        "https://raw.githubusercontent.com/brave/goggles-quickstart/main/goggles/tech_blogs.goggle",
    });
    expect(response.results.map((result) => result.url)).toEqual([
      "https://example.org/0",
      "https://example.org/1",
      "https://example.org/2",
    ]);
  });

  it.each([{ date_from: "2026-01-01" }, { date_to: "2026-03-31" }])(
    "rejects a half-open date range before the request: %o",
    async (options) => {
      const calls = stubFetch(() => page);
      await expect(
        adapter.search({ ...request, options }, config, providerContext),
      ).rejects.toMatchObject({
        code: "INVALID_INPUT",
        message: expect.stringMatching(/both date_from and date_to/),
      });
      expect(calls).toHaveLength(0);
    },
  );

  it("caps maxResults at one page through the provider limit", async () => {
    stubFetch(() => page);
    const webfox = createWebfox({
      config: {},
      env: { TAPLINE_API_KEY: "test-key" },
    });

    const document = await webfox.search({
      provider: "tapline",
      queries: ["node abort"],
      maxResults: 80,
    });

    const [result] = document.results;
    if (!result?.ok) throw new Error("expected a successful search");
    expect(result.value.results).toHaveLength(20);
  });

  it("reports HTTP and shape failures", async () => {
    stubFetch(() =>
      jsonResponse(
        { code: "insufficient_credits", message: "Not enough credits." },
        402,
      ),
    );
    await expect(
      adapter.search(request, config, providerContext),
    ).rejects.toThrow(/HTTP 402\): Not enough credits\./);
    stubFetch(() => jsonResponse({}, 401));
    await expect(
      adapter.search(request, config, providerContext),
    ).rejects.toThrow(/HTTP 401/);
    stubFetch(() => ({ nope: 1 }));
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
