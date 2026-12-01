import { defineProvider } from "../definition.js";

// Wire names follow the Brave search endpoint:
// https://api.tapline.sh/openapi.json (GET /v1/brave-search/search)
export const taplineProvider = defineProvider({
  id: "tapline",
  label: "Tapline",
  docsUrl: "https://tapline.sh",
  local: false,
  credentials: [{ name: "api", environmentVariable: "TAPLINE_API_KEY" }],
  fields: ["credentials", "baseUrl", "options"],
  defaults: {},
  credentialDefaults: {},
  capabilities: {
    search: {
      limits: { maxResults: 20 },
      options: {
        type: "object",
        properties: {
          country: {
            type: "string",
            pattern: "^[a-z]{2}$",
            description:
              "Two-letter lowercase country code to search from, e.g. 'us' (default) or 'de'.",
          },
          search_language: {
            type: "string",
            enum: ["en", "de", "es", "fr", "it", "ja", "pt", "zh"],
            description: "Language to rank results toward.",
          },
          safe_search: {
            type: "string",
            enum: ["strict", "moderate", "off"],
            description: "Adult-content filter.",
          },
          freshness: {
            type: "string",
            enum: ["any", "past_day", "past_week", "past_month", "past_year"],
            description: "Only pages from the past day, week, month, or year.",
          },
          spellcheck: {
            type: "boolean",
            description: "Correct misspelt queries (default true).",
          },
        },
        description: "Tapline search options.",
      },
      promptGuidelines: [
        "Tapline returns ranked Brave web results with page excerpts; use web_contents to read selected sources in full.",
        "Use Tapline freshness (e.g. 'past_week') for recent results and country for regional results.",
      ],
      retrySafe: true,
    },
  },
  load: async () => (await import("./adapter.js")).adapter,
});
