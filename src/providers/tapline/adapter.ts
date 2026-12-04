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

export const adapter = {
  async search(
    request: ProviderRequest<"search">,
    config: HttpProvider,
    context: ProviderContext,
  ): Promise<SearchResponse> {
    const options = request.options ?? {};
    // Tool schemas cannot portably express dependent fields, so reject a
    // half-open range before the request.
    if ((options.date_from === undefined) !== (options.date_to === undefined)) {
      throw new WebfoxError(
        "INVALID_INPUT",
        "Tapline search needs both date_from and date_to for a published-date range.",
      );
    }
    const apiKey = requireApiKey(config, "api", "Tapline search");
    const url = new URL(
      joinUrl(config.baseUrl ?? DEFAULT_BASE_URL, "v1/brave-search/search"),
    );
    url.searchParams.set("query", request.query);
    // The runtime validates options against the definition's closed schema,
    // whose scalar properties map one-to-one to query parameters.
    for (const [key, value] of Object.entries(options)) {
      if (value !== undefined) url.searchParams.set(key, String(value));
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
      .map(toSearchResult)
      .filter((result): result is SearchResult => result !== undefined);
    // No upstream count parameter: one fixed page, limited locally. The
    // definition's maxResults limit caps request.maxResults centrally.
    return { results: results.slice(0, request.maxResults) };
  },
};

function toSearchResult(entry: unknown): SearchResult | undefined {
  const record = asRecord(entry);
  const url = text(record?.url);
  if (!record || !url) return undefined;
  const {
    title,
    url: _url,
    description,
    description_html: _descriptionHtml,
    ...rest
  } = record;
  // Brave rows carry dozens of always-present, mostly null rich-result slots.
  const metadata = Object.fromEntries(
    Object.entries(rest).filter(([, value]) => value !== null),
  );
  return {
    title: text(title),
    url,
    snippet: trimSnippet(text(description)),
    ...(Object.keys(metadata).length > 0 ? { metadata } : {}),
  };
}
