export const CAPABILITIES = [
  "search",
  "contents",
  "answer",
  "research",
] as const;
export type Capability = (typeof CAPABILITIES)[number];
export const PROVIDER_IDS = [
  "brave",
  "cloudflare",
  "context",
  "custom",
  "exa",
  "firecrawl",
  "gemini",
  "keenable",
  "linkup",
  "ollama",
  "openai",
  "parallel",
  "perplexity",
  "serpbase",
  "serper",
  "sofya",
  "tapline",
  "tavily",
  "valyu",
  "youcom",
] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

export const WEBFOX_ERROR_CODES = [
  "INVALID_CONFIG",
  "INVALID_INPUT",
  "PROVIDER_UNAVAILABLE",
  "PROVIDER_FAILURE",
  "PARTIAL_BATCH",
  "TIMEOUT",
  "CANCELLED",
] as const;
export type WebfoxErrorCode = (typeof WEBFOX_ERROR_CODES)[number];
export interface SerializedError {
  code: WebfoxErrorCode;
  message: string;
  retryable?: boolean;
}
export type InputResult<T> =
  | { input: string; ok: true; value: T }
  | { input: string; ok: false; error: SerializedError };
export interface SearchResult {
  /** Omitted when the provider has no title; renderers fall back to the URL. */
  title?: string;
  url: string;
  snippet: string;
  score?: number;
  metadata?: Record<string, unknown>;
}
export interface ContentsAnswer {
  /** Final fetched URL; association with the requested URL is in InputResult.input. */
  url: string;
  /** Omitted when the page has no content; an empty page is still a result. */
  content?: string;
  summary?: unknown;
  metadata?: Record<string, unknown>;
}
/** A cited source with a nonblank URL, title, or both. */
export type Source = { url: string; title?: string } | { title: string };
export interface TextAnswer {
  /** Empty when the provider returned no text; an empty answer is still a result. */
  text: string;
  sources?: Source[];
  /** Number of sources, derived from `sources`. */
  itemCount?: number;
  metadata?: Record<string, unknown>;
}
export interface CapabilityValues {
  search: { results: SearchResult[] };
  contents: ContentsAnswer;
  answer: TextAnswer;
  research: TextAnswer;
}
export interface CapabilityDocument<T, C extends Capability = Capability> {
  schemaVersion: 1;
  capability: C;
  provider: ProviderId;
  status: "ok" | "partial";
  results: InputResult<T>[];
}
export type SearchDocument = CapabilityDocument<
  CapabilityValues["search"],
  "search"
>;
export type ContentsDocument = CapabilityDocument<ContentsAnswer, "contents">;
export type AnswerDocument = CapabilityDocument<TextAnswer, "answer">;
export type ResearchDocument = CapabilityDocument<TextAnswer, "research">;
export type WebDocument =
  | SearchDocument
  | ContentsDocument
  | AnswerDocument
  | ResearchDocument;

export interface ProgressEvent {
  capability: Capability;
  provider: ProviderId;
  message: string;
  /** Per-input lifecycle updates, indexed by original input order. */
  inputIndex?: number;
  input?: string;
  state?: "queued" | "running" | "done" | "failed" | "cancelled";
}
export interface RequestOptions {
  provider?: ProviderId;
  options?: Record<string, unknown>;
  /** Overall operation deadline, including preparation and retries. */
  timeoutMs?: number;
  signal?: AbortSignal;
  onProgress?: (event: ProgressEvent) => void;
}
export interface SearchOptions extends RequestOptions {
  queries: string[];
  maxResults?: number;
}
export interface ContentsOptions extends RequestOptions {
  urls: string[];
}
export interface AnswerOptions extends RequestOptions {
  queries: string[];
}
export interface ResearchOptions extends RequestOptions {
  input: string;
}
