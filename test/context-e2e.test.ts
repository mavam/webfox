import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable, Writable } from "node:stream";
import { afterEach, expect, it } from "vitest";
import { stringify } from "yaml";
import { createWebfox } from "../src/index.js";
import { runCli } from "../src/cli.js";

const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => {
  await Promise.all(cleanups.splice(0).map((cleanup) => cleanup()));
});
const key = 'synthetic-context-"key\\value';
const row = {
  url: "https://nodejs.org/api/globals.html",
  title: "Node.js",
  description: "Description fallback",
  relevance: "high",
  highlights: {
    code: "SUCCESS",
    highlights: ["AbortSignal docs", "Use AbortController"],
  },
};

async function fixture(
  respond: (body: Record<string, unknown>, res: ServerResponse) => void,
) {
  const calls: Array<{
    path: string;
    authorization?: string;
    body: Record<string, unknown>;
  }> = [];
  const server = createServer(
    async (req: IncomingMessage, res: ServerResponse) => {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk));
      const body = JSON.parse(Buffer.concat(chunks).toString()) as Record<
        string,
        unknown
      >;
      calls.push({
        path: req.url!,
        authorization: req.headers.authorization,
        body,
      });
      res.setHeader("content-type", "application/json");
      respond(body, res);
    },
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  cleanups.push(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("Missing fixture address");
  const baseUrl = `http://127.0.0.1:${address.port}/proxy`;
  const client = createWebfox({
    config: { providers: { context: { baseUrl } } },
    env: { CONTEXT_DEV_API_KEY: key },
  });
  return { calls, client, baseUrl };
}

it("runs native search over HTTP with bearer auth, exact count, default Highlights and metadata", async () => {
  const { client, calls } = await fixture((_body, res) =>
    res.end(
      JSON.stringify({
        results: [row, { title: "No URL" }],
        request_id: "req-search",
      }),
    ),
  );
  const output = await client.search({
    provider: "context",
    queries: ["node abort"],
    maxResults: 1,
  });
  expect(calls).toEqual([
    {
      path: "/proxy/v1/web/search",
      authorization: `Bearer ${key}`,
      body: {
        query: "node abort",
        numResults: 1,
        highlightsOptions: { enabled: true },
      },
    },
  ]);
  expect(output.status).toBe("ok");
  expect(output.results[0]).toMatchObject({
    ok: true,
    value: {
      results: [
        {
          title: "Node.js",
          url: row.url,
          snippet: "AbortSignal docs Use AbortController",
          metadata: {
            highlights: row.highlights.highlights,
            highlightsCode: "SUCCESS",
            requestId: "req-search",
            relevance: "high",
          },
        },
      ],
    },
  });
});

it("caps counts at 100 and forwards supported options without changing defaults", async () => {
  const { client, calls } = await fixture((_body, res) =>
    res.end('{"results":[]}'),
  );
  await client.search({
    provider: "context",
    queries: ["query"],
    maxResults: 101,
    options: {
      freshness: "last_week",
      includeDomains: ["nodejs.org"],
      excludeDomains: ["example.org"],
      highlightsOptions: { enabled: false, maxCharacters: 500 },
    },
  });
  expect(calls[0].body).toEqual({
    query: "query",
    numResults: 100,
    freshness: "last_week",
    includeDomains: ["nodejs.org"],
    excludeDomains: ["example.org"],
    highlightsOptions: { enabled: false, maxCharacters: 500 },
  });
  expect(client.inspectCapability("search").provider).toBeUndefined();
  expect(client.getProvider("context")?.id).toBe("context");
});

it.each(["ERROR", "TIMEOUT", "NOT_REQUESTED"])(
  "does not label description fallback as Highlights for %s",
  async (code) => {
    const { client } = await fixture((_body, res) =>
      res.end(
        JSON.stringify({
          results: [
            {
              ...row,
              highlights: {
                code,
                highlights: ["Must not use failed passages"],
              },
            },
          ],
        }),
      ),
    );
    const output = await client.search({
      provider: "context",
      queries: ["query"],
    });
    expect(output.results[0]).toMatchObject({
      ok: true,
      value: {
        results: [
          {
            snippet: "Description fallback",
            metadata: { highlightsCode: code },
          },
        ],
      },
    });
    expect(JSON.stringify(output)).not.toContain(
      "Must not use failed passages",
    );
  },
);

it.each([{}, { results: null }, { results: [], partial: true }])(
  "rejects invalid or partial search envelopes: %j",
  async (payload) => {
    const { client } = await fixture((_body, res) =>
      res.end(JSON.stringify(payload)),
    );
    const output = await client.search({
      provider: "context",
      queries: ["query"],
    });
    expect(output.results[0]).toMatchObject({
      ok: false,
      error: { code: "PROVIDER_FAILURE", retryable: false },
    });
  },
);

it.each([401, 403, 402, 429, 500])(
  "classifies HTTP %s safely without retry or credential leakage",
  async (status) => {
    const { client, calls } = await fixture((_body, res) => {
      res.statusCode = status;
      res.end(
        JSON.stringify({ message: `Echo ${key} / ${JSON.stringify(key)}` }),
      );
    });
    const output = await client.search({
      provider: "context",
      queries: ["query"],
    });
    expect(calls).toHaveLength(1);
    expect(output.results[0]).toMatchObject({
      ok: false,
      error: {
        code: "PROVIDER_FAILURE",
        message: `Context request failed (HTTP ${status}).`,
      },
    });
    expect(JSON.stringify(output)).not.toContain("synthetic-context");
  },
);

it.each(["", `not JSON synthetic-context-\\\"key`])(
  "rejects empty/non-JSON response bodies safely",
  async (body) => {
    const { client } = await fixture((_body, res) => res.end(body));
    const output = await client.search({
      provider: "context",
      queries: ["query"],
    });
    expect(output.results[0]).toMatchObject({
      ok: false,
      error: { code: "PROVIDER_FAILURE", message: "Context request failed." },
    });
  },
);

it("reads redirected Markdown and retains per-input failures from HTTP 200", async () => {
  const { client, calls } = await fixture((body, res) =>
    res.end(
      JSON.stringify(
        body.url === "https://bad.example/"
          ? {
              url: body.url,
              markdown: {
                success: false,
                error_code: "WEBSITE_BLOCKED",
                message: key,
              },
            }
          : {
              url: "https://nodejs.org/final",
              markdown: { success: true, data: "# AbortSignal" },
              metadata: { title: "Node.js" },
              request_id: "req-contents",
            },
      ),
    ),
  );
  const output = await client.contents({
    provider: "context",
    urls: ["https://nodejs.org/", "https://bad.example/"],
    options: { mainContentOnly: true },
  });
  expect(calls.map((call) => call.body)).toContainEqual({
    url: "https://nodejs.org/",
    formats: { markdown: true },
    sharedParams: { mainContentOnly: true },
  });
  expect(output.status).toBe("partial");
  expect(output.results[0]).toMatchObject({
    input: "https://nodejs.org/",
    ok: true,
    value: { url: "https://nodejs.org/final", content: "# AbortSignal" },
  });
  expect(output.results[1]).toMatchObject({
    input: "https://bad.example/",
    ok: false,
    error: { code: "PROVIDER_FAILURE" },
  });
  expect(JSON.stringify(output)).not.toContain("synthetic-context");
});

it.each([
  {},
  { markdown: { success: true, data: null } },
  { markdown: { success: null, data: "wrong" } },
])("rejects malformed scrape outputs: %j", async (payload) => {
  const { client } = await fixture((_body, res) =>
    res.end(JSON.stringify(payload)),
  );
  const output = await client.contents({
    provider: "context",
    urls: ["https://example.org/"],
  });
  expect(output.results[0]).toMatchObject({
    ok: false,
    error: { code: "PROVIDER_FAILURE" },
  });
});

it("keeps empty Markdown valid and preserves completed inputs at the deadline", async () => {
  const { client } = await fixture((body, res) => {
    if (body.url === "https://slow.example/") return;
    res.end(
      JSON.stringify({ url: body.url, markdown: { success: true, data: "" } }),
    );
  });
  const output = await client.contents({
    provider: "context",
    urls: ["https://fast.example/", "https://slow.example/"],
    timeoutMs: 200,
  });
  expect(output.results[0]).toMatchObject({
    ok: true,
    value: { url: "https://fast.example/" },
  });
  expect(output.results[1]).toMatchObject({
    ok: false,
    error: { code: "TIMEOUT" },
  });
});

it("rejects invalid native options and overlong queries before networking", async () => {
  const { client, calls } = await fixture((_body, res) =>
    res.end('{"results":[]}'),
  );
  for (const options of [
    { freshness: "yesterday" },
    { highlightsOptions: { maxCharacters: 99 } },
    { includeDomains: ["x"] },
    { invented: true },
  ]) {
    await expect(
      client.search({ provider: "context", queries: ["query"], options }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
  }
  const output = await client.search({
    provider: "context",
    queries: ["x".repeat(501)],
  });
  expect(output.results[0]).toMatchObject({
    ok: false,
    error: { code: "INVALID_INPUT" },
  });
  expect(calls).toHaveLength(0);
});

it("requires the configured credential and never falls back to another provider", async () => {
  const client = createWebfox({ config: {}, env: {} });
  await expect(
    client.search({ provider: "context", queries: ["query"] }),
  ).rejects.toMatchObject({ code: "PROVIDER_UNAVAILABLE" });
  await expect(
    client.answer({ provider: "context", queries: ["query"] }),
  ).rejects.toMatchObject({ code: "PROVIDER_UNAVAILABLE" });
});

it("saves and uses Context through the native CLI config/search/contents path", async () => {
  const { baseUrl, calls } = await fixture((body, res) =>
    res.end(
      JSON.stringify(
        body.query
          ? { results: [row] }
          : { url: body.url, markdown: { success: true, data: "# Page" } },
      ),
    ),
  );
  const cwd = await mkdtemp(join(tmpdir(), "webfox-context-e2e-"));
  cleanups.push(() => rm(cwd, { recursive: true, force: true }));
  const config = join(cwd, "webfox.yaml");
  await writeFile(config, stringify({ providers: { context: { baseUrl } } }));
  async function cli(args: string[]) {
    let stdout = "";
    let stderr = "";
    const code = await runCli(args, {
      stdin: Readable.from([]),
      stdout: new Writable({
        write(chunk, _encoding, done) {
          stdout += chunk;
          done();
        },
      }),
      stderr: new Writable({
        write(chunk, _encoding, done) {
          stderr += chunk;
          done();
        },
      }),
      cwd,
      env: { WEBFOX_CONFIG: config, CONTEXT_DEV_API_KEY: key },
    });
    return { code, stdout, stderr };
  }
  expect((await cli(["config", "default", "search", "context"])).code).toBe(0);
  const search = await cli([
    "search",
    "node abort",
    "--max-results",
    "1",
    "--format",
    "json",
  ]);
  expect(search.code).toBe(0);
  expect(JSON.parse(search.stdout)).toMatchObject({
    provider: "context",
    status: "ok",
  });
  const contents = await cli([
    "contents",
    "https://nodejs.org/",
    "--provider",
    "context",
    "--format",
    "json",
  ]);
  expect(contents.code).toBe(0);
  expect(JSON.parse(contents.stdout).results[0].value.content).toBe("# Page");
  const help = await cli(["search", "--provider", "context", "--help"]);
  expect(help.stdout).toContain("--highlights-options-enabled");
  expect(calls).toHaveLength(2);
});

it.each([
  { results: [], error_code: "INPUT_VALIDATION_ERROR" },
  { results: [], partial: "false" },
  { results: [], partial: 0 },
])("rejects an error or malformed partial envelope: %j", async (payload) => {
  const { client } = await fixture((_body, res) =>
    res.end(JSON.stringify(payload)),
  );
  const output = await client.search({
    provider: "context",
    queries: ["query"],
  });
  expect(output.results[0]).toMatchObject({
    ok: false,
    error: { code: "PROVIDER_FAILURE" },
  });
});

it("drops unsafe URLs and never exposes failed or malformed Highlights", async () => {
  const { client } = await fixture((_body, res) =>
    res.end(
      JSON.stringify({
        results: [
          { ...row, url: `https://user:${key}@example.org` },
          { ...row, url: "file:///etc/passwd" },
          { ...row, highlights: { code: "SUCCESS", highlights: [42] } },
        ],
      }),
    ),
  );
  const output = await client.search({
    provider: "context",
    queries: ["query"],
  });
  expect(output.results[0]).toMatchObject({
    ok: true,
    value: { results: [{ url: row.url, snippet: "Description fallback" }] },
  });
  expect(JSON.stringify(output)).not.toContain("synthetic-context");
});
