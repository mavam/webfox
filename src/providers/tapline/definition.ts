import { defineProvider } from "../definition.js";

// Wire names and enums follow GET /v1/brave-search/search in
// https://api.tapline.sh/openapi.json.
const COUNTRIES = [
  "ar",
  "at",
  "au",
  "be",
  "br",
  "ca",
  "ch",
  "cl",
  "cn",
  "de",
  "dk",
  "es",
  "fi",
  "fr",
  "gb",
  "gr",
  "hk",
  "id",
  "in",
  "it",
  "jp",
  "kr",
  "mx",
  "my",
  "nl",
  "no",
  "nz",
  "ph",
  "pl",
  "pt",
  "ru",
  "sa",
  "se",
  "sg",
  "tr",
  "tw",
  "us",
  "za",
];
const publishedDate = (description: string) => ({
  type: "string",
  pattern: "^\\d{4}-\\d{2}-\\d{2}$",
  description,
});

export const taplineProvider = defineProvider({
  id: "tapline",
  label: "Tapline",
  docsUrl: "https://tapline.sh/docs/brave-search",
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
            enum: COUNTRIES,
            description:
              "Lowercase country code to search from, e.g. 'us' (default) or 'de'.",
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
          date_from: publishedDate(
            "Start of a published-date range as YYYY-MM-DD; requires date_to.",
          ),
          date_to: publishedDate(
            "End of a published-date range as YYYY-MM-DD; requires date_from.",
          ),
          goggle_url: {
            type: "string",
            pattern:
              "^https://(raw\\.githubusercontent\\.com/\\S{1,480}\\.goggles?|gist\\.githubusercontent\\.com/\\S{1,480}|gitlab\\.com/\\S{1,480}\\.goggles?)$",
            description:
              "Brave Goggle URL that re-ranks results: a .goggle file on raw.githubusercontent.com or gitlab.com, or a gist.githubusercontent.com URL. Goggles that Brave has not indexed are ignored.",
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
        "Use Tapline freshness (e.g. 'past_week') for recent results, date_from with date_to for a published-date range, and country for regional results.",
      ],
      retrySafe: true,
    },
  },
  load: async () => (await import("./adapter.js")).adapter,
});
