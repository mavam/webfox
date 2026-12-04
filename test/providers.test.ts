import { readFile } from "node:fs/promises";
import { expect, it, vi } from "vitest";
import { createWebfox } from "../src/index.js";
import { providers } from "../src/providers/registry.js";

it("validates every lightweight definition and default without loading adapters", () => {
  const fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  try {
    const client = createWebfox({ config: {}, env: {} });
    for (const provider of client.listProviders()) {
      for (const capability of provider.capabilities) {
        expect(client.inspectCapability(capability, provider.id).provider).toBe(
          provider.id,
        );
      }
    }
    expect(client.getProvider("cloudflare")?.configurationRequirements).toEqual(
      {
        accountId: "CLOUDFLARE_ACCOUNT_ID",
      },
    );
    expect(fetchMock).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});
it("maps every built-in provider credential in the live smoke workflow", async () => {
  const workflow = await readFile(
    new URL("../.github/workflows/live-smoke.yaml", import.meta.url),
    "utf8",
  );
  const mapped = new Set(
    Array.from(
      workflow.matchAll(/^\s+([A-Z0-9_]+): \$\{\{ secrets\.\1 \}\}$/gm),
      (match) => match[1],
    ),
  );
  const names = Object.values(providers).flatMap((provider) =>
    provider.credentials.map((credential) => credential.environmentVariable),
  );
  expect(names.filter((name) => !mapped.has(name))).toEqual([]);
});
it("inspects supported providers and exact schemas without loading their SDKs", () => {
  const client = createWebfox({
    config: { defaults: { search: { provider: "openai" } } },
    env: {},
  });
  expect(client.getProvider("openai")).toMatchObject({
    selectedDefaults: ["search"],
    configured: [],
  });
  expect(
    client.inspectCapability("search").optionSchema?.properties,
  ).toHaveProperty("searchContextSize");
  expect(client.inspectCapability("answer").provider).toBeUndefined();
});
it("still redacts credentials from inspected default values", () => {
  const secret = "inspection-test-secret";
  const client = createWebfox({
    config: {
      providers: {
        openai: { options: { answer: { model: secret } } },
      },
    },
    env: { OPENAI_API_KEY: secret },
  });
  const inspection = client.inspectCapability("answer", "openai");
  expect(inspection.defaults.options.model).toBe("[redacted]");
  expect(JSON.stringify(inspection)).not.toContain(secret);
});
it("keeps token-budget option schemas intact during inspection", () => {
  const client = createWebfox({
    config: { defaults: { search: { provider: "brave" } } },
    env: { BRAVE_SEARCH_API_KEY: "brave-search-secret" },
  });
  expect(client.inspectCapability("search").optionSchema).toMatchObject({
    properties: {
      llmContext: {
        properties: {
          maximum_number_of_tokens: { type: "integer", minimum: 1 },
          maximum_number_of_tokens_per_url: {
            type: "integer",
            minimum: 1,
          },
        },
      },
    },
  });
});
