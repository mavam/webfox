import { WebfoxError } from "../../errors.js";
import { PACKAGE_VERSION } from "../../package-metadata.js";
import type {
  HttpProvider,
  ProviderContext,
  ProviderRequest,
  SearchResponse,
  SearchResult,
} from "../contract.js";
import {
  asRecord,
  describeHttpError,
  joinUrl,
  readNonEmptyString as text,
  requestJson,
  requireApiKey,
  trimSnippet,
} from "../shared.js";

const DEFAULT_BASE_URL = "https://api.tapline.sh";
// One page of /v1/brave-search/search holds 20 web results.
const MAX_RESULTS = 20;
const FORWARDED_OPTIONS = [
  "country",
  "search_language",
  "safe_search",
  "freshness",
  "spellcheck",
] as const;

export const adapter = {
  async search(
    request: ProviderRequest<"search">,
    config: HttpProvider,
    context: ProviderContext,
  ): Promise<SearchResponse> {
    const apiKey = requireApiKey(config, "api", "Tapline search");
    const maxResults = Math.max(
      1,
      Math.min(MAX_RESULTS, Math.trunc(request.maxResults || 0)),
    );
    const options = asRecord(request.options) ?? {};
    const url = new URL(
      joinUrl(config.baseUrl ?? DEFAULT_BASE_URL, "v1/brave-search/search"),
    );
    url.searchParams.set("query", request.query);
    for (const key of FORWARDED_OPTIONS) {
      if (options[key] !== undefined)
        url.searchParams.set(key, String(options[key]));
    }

    const payload = asRecord(
      await requestJson(
        url.toString(),
        {
          headers: {
            "X-API-Key": apiKey,
            "User-Agent": `webfox/${PACKAGE_VERSION}`,
          },
          signal: context.signal,
        },
        (body, response) => describeHttpError("Tapline search", body, response),
      ),
    );
    const entries = payload?.results;
    if (!payload || !Array.isArray(entries)) {
      throw new WebfoxError(
        "PROVIDER_FAILURE",
        "Tapline returned an invalid search response.",
        { retryable: false },
      );
    }

    const results = entries
      .map(buildSearchResult)
      .filter((result): result is SearchResult => result !== undefined);
    return { results: results.slice(0, maxResults) };
  },
};

function buildSearchResult(entry: unknown): SearchResult | undefined {
  const record = asRecord(entry);
  const url = text(record?.url);
  if (!record || !url) return undefined;
  const {
    title,
    url: _url,
    description,
    description_html: _descriptionHtml,
    ...metadata
  } = record;
  return {
    title: text(title),
    url,
    snippet: trimSnippet(text(description)),
    metadata,
  };
}
