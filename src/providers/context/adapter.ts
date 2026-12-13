import { WebfoxError } from "../../errors.js";
import type { ContentsAnswer } from "../../domain.js";
import type {
  HttpProvider,
  ProviderContext,
  ProviderRequest,
  SearchResponse,
  SearchResult,
} from "../contract.js";
import {
  asRecord,
  joinUrl,
  readNonEmptyString,
  readString,
  readStringArray,
  requestJson,
  requireApiKey,
  trimSnippet,
} from "../shared.js";

export const adapter = {
  async search(
    request: ProviderRequest<"search">,
    config: HttpProvider,
    context: ProviderContext,
  ): Promise<SearchResponse> {
    const query = request.query.trim();
    if (!query || Array.from(query).length > 500) {
      throw new WebfoxError(
        "INVALID_INPUT",
        "Context queries must contain 1–500 characters.",
      );
    }
    const payload = await post(
      config,
      "search",
      {
        ...request.options,
        query,
        numResults: request.maxResults,
      },
      context,
    );
    if (
      !Array.isArray(payload.results) ||
      (payload.partial !== undefined && payload.partial !== false) ||
      payload.error !== undefined ||
      payload.error_code !== undefined
    ) {
      throw new WebfoxError(
        "PROVIDER_FAILURE",
        "Context returned incomplete or invalid search results.",
        { retryable: false },
      );
    }
    return {
      results: payload.results
        .map((entry) => toSearchResult(entry, readString(payload.request_id)))
        .filter((entry): entry is SearchResult => entry !== undefined)
        .slice(0, request.maxResults),
    };
  },
  async contents(
    request: ProviderRequest<"contents">,
    config: HttpProvider,
    context: ProviderContext,
  ): Promise<ContentsAnswer> {
    const url = safeUrl(request.url);
    if (!url || url.length > 2048)
      throw new WebfoxError(
        "INVALID_INPUT",
        "Context contents requires an HTTP(S) URL of at most 2048 characters without embedded credentials.",
      );
    const { mainContentOnly, includeLinks, includeImages } =
      request.options ?? {};
    const payload = await post(
      config,
      "scrape",
      {
        url,
        formats: { markdown: true },
        ...(mainContentOnly === undefined
          ? {}
          : { sharedParams: { mainContentOnly } }),
        ...(includeLinks === undefined && includeImages === undefined
          ? {}
          : { markdownParams: { includeLinks, includeImages } }),
      },
      context,
    );
    const markdown = asRecord(payload.markdown);
    if (markdown?.success !== true || typeof markdown.data !== "string") {
      throw new WebfoxError(
        "PROVIDER_FAILURE",
        "Context did not return Markdown for this URL.",
        { retryable: false },
      );
    }
    const finalUrl = payload.url === undefined ? url : safeUrl(payload.url);
    if (!finalUrl)
      throw new WebfoxError(
        "PROVIDER_FAILURE",
        "Context returned an invalid page URL.",
        { retryable: false },
      );
    return {
      url: finalUrl,
      content: markdown.data,
      metadata: {
        ...asRecord(payload.metadata),
        ...(typeof payload.request_id === "string"
          ? { requestId: payload.request_id }
          : {}),
      },
    };
  },
};

async function post(
  config: HttpProvider,
  path: "search" | "scrape",
  body: Record<string, unknown>,
  context: ProviderContext,
): Promise<Record<string, unknown>> {
  const apiKey = requireApiKey(config, "api", "Context");
  let status: number | undefined;
  let payload: unknown;
  try {
    payload = await requestJson(
      joinUrl(config.baseUrl ?? "https://api.context.dev", `v1/web/${path}`),
      {
        headers: { Authorization: `Bearer ${apiKey}` },
        body,
        signal: context.signal,
      },
      (_payload, response) => {
        status = response.status;
        return `Context request failed (HTTP ${status}).`;
      },
    );
  } catch {
    if (context.signal?.aborted)
      throw new WebfoxError("CANCELLED", "Context request cancelled.");
    throw new WebfoxError(
      "PROVIDER_FAILURE",
      status
        ? `Context request failed (HTTP ${status}).`
        : "Context request failed.",
      {
        retryable:
          status !== undefined &&
          [408, 429, 500, 502, 503, 504].includes(status),
      },
    );
  }
  const record = asRecord(payload);
  if (!record)
    throw new WebfoxError(
      "PROVIDER_FAILURE",
      "Context returned an invalid response.",
      { retryable: false },
    );
  return record;
}

function safeUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? value
      : undefined;
  } catch {
    return undefined;
  }
}

function toSearchResult(
  value: unknown,
  requestId: string | undefined,
): SearchResult | undefined {
  const row = asRecord(value);
  const url = safeUrl(row?.url);
  if (!row || !url) return undefined;
  const highlights = asRecord(row.highlights);
  const code = readString(highlights?.code);
  const passages =
    code === "SUCCESS" ? readStringArray(highlights?.highlights) : undefined;
  return {
    title: readNonEmptyString(row.title),
    url,
    snippet: trimSnippet(passages?.join(" ") ?? readString(row.description)),
    metadata: {
      ...(passages ? { highlights: passages } : {}),
      ...(code ? { highlightsCode: code } : {}),
      ...(requestId ? { requestId } : {}),
      ...(typeof row.relevance === "string"
        ? { relevance: row.relevance }
        : {}),
    },
  };
}
