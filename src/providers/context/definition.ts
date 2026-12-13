import { defineProvider } from "../definition.js";

const domains = {
  type: "array",
  maxItems: 100,
  items: { type: "string", minLength: 3 },
};

export const contextProvider = defineProvider({
  id: "context",
  label: "Context.dev",
  docsUrl: "https://docs.context.dev",
  local: false,
  credentials: [{ name: "api", environmentVariable: "CONTEXT_DEV_API_KEY" }],
  fields: ["credentials", "baseUrl", "options"],
  defaults: { search: { highlightsOptions: { enabled: true } } },
  credentialDefaults: {},
  capabilities: {
    search: {
      limits: { maxResults: 100 },
      options: {
        type: "object",
        properties: {
          freshness: {
            type: "string",
            enum: ["last_24_hours", "last_week", "last_month", "last_year"],
            description: "Restrict results to this publication window.",
          },
          includeDomains: {
            ...domains,
            description: "Only search these domains.",
          },
          excludeDomains: { ...domains, description: "Exclude these domains." },
          highlightsOptions: {
            type: "object",
            properties: {
              enabled: {
                type: "boolean",
                description:
                  "Return query-relevant passages (enabled by default; uses additional credits).",
              },
              maxCharacters: {
                type: "integer",
                minimum: 100,
                maximum: 20000,
                description: "Maximum combined passage length per result.",
              },
            },
          },
        },
        description: "Context.dev search options.",
      },
      promptGuidelines: [
        "Context.dev returns source URLs and query-relevant Highlights by default; metadata.highlights retains the full passages.",
        "A description snippet is used when Highlights are unavailable. Check metadata.highlightsCode and use web_contents for full page text.",
      ],
      retrySafe: false,
    },
    contents: {
      options: {
        type: "object",
        properties: {
          mainContentOnly: {
            type: "boolean",
            description: "Extract only the main page content.",
          },
          includeLinks: {
            type: "boolean",
            description: "Keep links in the returned Markdown.",
          },
          includeImages: {
            type: "boolean",
            description: "Keep images in the returned Markdown.",
          },
        },
        description: "Context.dev Markdown extraction options.",
      },
      retrySafe: false,
    },
  },
  load: async () => (await import("./adapter.js")).adapter,
});
