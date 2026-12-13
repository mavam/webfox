# Provider guide

Choose a provider for each capability, then supply its credentials. Save your
choices with `web config default`, or select a provider for one request with
`--provider`.

```sh
web providers
web providers brave
web search --provider brave --help
web config default search brave
```

`web providers <id>` shows setup guidance and supported capabilities. Configured
means local settings or credential sources exist—not that credentials or
connectivity have been verified. Inspection and help don't run credential commands
or make provider requests.

Use `web <capability> --provider <id> --help` for the full list of supported
options. To save options or read credentials from a password manager, see the
[configuration reference](./reference.md#configuration).

## Brave

Supports search, answers, and research. Set `BRAVE_SEARCH_API_KEY` for search and
`BRAVE_ANSWERS_API_KEY` for answers and research. The keys are separate; configuring
one doesn't configure the other capabilities.

```sh
web search "Node.js release notes" --provider brave
```

## Cloudflare

Supports page extraction through Cloudflare Browser Rendering. Set both
`CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.

```sh
web contents https://example.com --provider cloudflare
```

## Context.dev

Supports search and Markdown page extraction. Set `CONTEXT_DEV_API_KEY`, or
configure `providers.context.credentials.api` with a credential source. No
defaults change unless you select Context.dev.

```sh
web search "Node.js cancellation" --provider context
web contents https://nodejs.org/api/globals.html --provider context
web config default search context
```

Search enables query-relevant Highlights by default and retains the complete
passages in result metadata. When Highlights are unavailable, snippets use the
search descriptions and metadata records the Highlights status. Search is
limited to 500 characters and 100 results; domain filters and relative freshness
windows are supported. Set `highlightsOptions.enabled` to `false` to use only
basic descriptions.

Search, Highlights and page extraction use your Context.dev account credits.
See the [API reference](https://docs.context.dev/api-reference) and
[credit usage](https://docs.context.dev/account/credits). Contents returns page
Markdown; `mainContentOnly`, `includeLinks` and `includeImages` control extraction.
Failed credentials do not trigger anonymous search or another provider.

## Custom

Connect your own command for any of the four capabilities. Configure
`providers.custom.commands.<capability>.argv`, optionally with `cwd` and
credential-source `env` entries. Only configured commands are available.

The process receives one JSON request:

```json
{
  "schemaVersion": 1,
  "capability": "search",
  "input": { "query": "example", "maxResults": 5 },
  "options": {},
  "cwd": "/working/directory"
}
```

Write one normalized result object to stdout and newline-delimited progress to
stderr. A nonzero exit signals failure. Contents answers must include a zero-based
`inputIndex` relative to the process request; `url` separately represents the final
URL. Errors are structured `{ "code": "PROVIDER_FAILURE", "message": "..." }`
objects. See the [custom-provider example](../examples/custom/README.md) for a
working command and the complete request/response contract.

## Exa

Supports search, page extraction, answers, and research. Set `EXA_API_KEY`.
Research returns a synthesized report with source links.

```sh
web search "Node.js release notes" --provider exa
web research "Compare databases for an analytics service" --provider exa --timeout 20m
```

Use [Exa Snapshot](https://exa.ai/docs/search/snapshot) to retrieve the newest
stored page version at or before an ISO datetime. For search, set
`options.contents.snapshotAsOf`; for page extraction, set `options.snapshotAsOf`.
Both options are also exposed to the model when Exa is selected in pi.

```sh
web search "Python release notes" --provider exa \
  --options-json '{"contents":{"snapshotAsOf":"2026-07-01T00:00:00Z"}}'
web contents https://docs.python.org/3/whatsnew/ --provider exa \
  --options-json '{"snapshotAsOf":"2026-07-01T00:00:00Z","text":true}'
```

Snapshot search supports `auto`, `fast`, and `instant`, without `category`.
Do not combine snapshots with `maxAgeHours`, `livecrawl`, `livecrawlTimeout`, or
`subpages`, including saved defaults. Pages without an eligible snapshot are
omitted by Exa; page extraction reports those URLs as failures. The cutoff bounds
page content, not ranking: Exa still discovers candidate URLs using current
retrieval signals. Snapshot is a research preview with limited access and
lookback; consult Exa's documentation for current limits.

## Firecrawl

Supports search, page extraction, and page-scoped answers. Set `FIRECRAWL_API_KEY`
for the hosted service. A self-hosted `providers.firecrawl.baseUrl` can work
without an API key.

Answers require a page URL, supplied through provider defaults or `--url`:

```sh
web contents https://example.com --provider firecrawl
web answer "What does this page explain?" --provider firecrawl --url https://example.com
```

## Gemini

Supports grounded answers and research, not standalone search. Set
`GOOGLE_API_KEY`. Google's Search tool runs inside a model interaction; Webfox
does not discard the generated answer and present its sources as ordinary search
results.

Answers default to `gemini-3.8-flash`. Override the model with
`providers.gemini.options.answer.model` or the answer command's `--model` flag.
Research uses `deep-research-preview-04-2026`, Google's standard
[Deep Research agent](https://ai.google.dev/gemini-api/docs/deep-research).
The research agent is fixed; answer model settings don't affect it.

If you previously selected Gemini for search, choose a search-capable provider
and remove `providers.gemini.options.search` from your configuration.

## Keenable

Supports search. Set `KEENABLE_API_KEY`, or configure
`providers.keenable.credentials.api` with a credential source. No defaults change
unless you select Keenable.

```sh
web search "Node.js release notes" --provider keenable \
  --site nodejs.org --published-after 30d
web config default search keenable
```

Keenable caps `maxResults` at 50. Native options include `mode` (`pro` or
`realtime`), `site`, `published_after`/`published_before`,
`acquired_after`/`acquired_before`, `query_time`, and `snippet_max_length`.
Time filters accept dates, ISO 8601 timestamps, or relative deltas such as `7d`.

## Linkup

Supports search, page extraction, and research. Set `LINKUP_API_KEY`.

```sh
web search "Node.js release notes" --provider linkup
```

## Ollama

Supports search and page extraction through **hosted web APIs** at
`https://ollama.com`, not through the local Ollama model server. Set
`OLLAMA_API_KEY` from your Ollama account; no model download or local daemon is
required.

```sh
web search "Node.js streams documentation" --provider ollama --max-results 5
web contents https://example.com --provider ollama
```

Search supports up to 10 results. The `contents` capability uses Ollama's web
fetch endpoint. `providers.ollama.baseUrl` can point to a compatible proxy; it
does not turn the local inference API into a web search service.

## OpenAI

Supports search, grounded answers, and research. Set `OPENAI_API_KEY`.

```sh
web answer "What is MCP?" --provider openai --model gpt-6-astra
web search --provider openai --help
```

## Parallel

Supports search and page extraction. Set `PARALLEL_API_KEY`.

Search defaults to `advanced`. Choose `fast` for interactive lookups, or see
[Parallel's search modes](https://docs.parallel.ai/search/modes) for the available
tradeoffs:

```sh
web search "Node.js release notes" --provider parallel --mode fast
```

Limit a query to particular sources with `advanced_settings.source_policy`.
Use Webfox's `--max-results` to control the number of results:

```sh
web search "Node.js release notes" --provider parallel --mode fast --max-results 3 \
  --options-json '{"advanced_settings":{"source_policy":{"include_domains":["nodejs.org"]}}}'
```

To reuse Fast mode, merge this into your [configuration](./reference.md#configuration):

```yaml
providers:
  parallel:
    options:
      search:
        mode: fast
```

Provider options don't select a provider. Continue to pass `--provider parallel`
or use your saved Parallel search default. A request's `--mode` overrides the
saved mode.

For known URLs, use page extraction instead of another search. Parallel returns
full page content by default:

```sh
web contents https://nodejs.org/en/about/previous-releases --provider parallel
```

To request only excerpts relevant to a question, disable full content and enable
excerpts with an objective:

```sh
web contents https://nodejs.org/en/about/previous-releases --provider parallel \
  --no-full-content --excerpts --objective "Which Node.js releases are supported?"
```

## Perplexity

Supports search, grounded answers, and research. Set `PERPLEXITY_API_KEY`.

```sh
web answer "What is MCP?" --provider perplexity
```

## SerpBase

Supports all six Google endpoints through the existing `search` capability and
Pi's `web_search` tool. Set `SERPBASE_API_KEY`, or configure
`providers.serpbase.credentials.api` with a credential source. No defaults change
unless you select SerpBase.

```sh
web search "Node.js release notes" --provider serpbase --gl us --hl en --device pc
web config default search serpbase
```

Choose a mode with `--mode` in the CLI or `options.mode` in the library and Pi:

| Mode | Input | Results and controls |
| --- | --- | --- |
| `search` (default) | Search text | Organic results; `device` is `default`, `pc`, or `mobile`. |
| `images` | Search text | Image URLs, source pages, and thumbnails. |
| `news` | Search text | Articles, publishers, and published-time text. |
| `videos` | Search text | Videos, sources, durations, and published-time text. |
| `maps` | Place search text | Places, addresses, ratings, and feature IDs; optional `lat`, `lng`, and `zoom`. |
| `maps-detail` | Feature IDs from `maps` | One place's details per input, including contact information and hours when available. |

SerpBase has a 120-second overall deadline by default because some endpoints can
exceed the usual 30-second search deadline. An explicit CLI `--timeout`, library
`timeoutMs`, or YAML `execution.timeoutMs` takes precedence. This deadline includes
all inputs and retries; it isn't a separate allowance per request. Other providers
keep their existing defaults.

Every mode accepts `hl` (language, default `en`) and `gl` (country, default `us`).
All modes except `maps-detail` accept `page` (1-based, default `1`). Maps Search
requires `lat` and `lng` together. `zoom` requires coordinates, ranges from `1` to
`21`, and defaults to `14` upstream when coordinates are supplied. Device
selection applies only to organic search; `default` lets SerpBase choose.

```sh
web search "architecture diagrams" --provider serpbase --mode images
web search "Node.js releases" --provider serpbase --mode news
web search "Node.js tutorials" --provider serpbase --mode videos
web search "coffee" --provider serpbase --mode maps --lat 52.52 --lng 13.405 --zoom 14
```

For place enrichment, copy a `feature_id` from a Maps result and pass it as the
search input. Don't use a place name, `place_id`, CID, or Maps URL:

```sh
web search '0x...:0x...' --provider serpbase --mode maps-detail
```

Replace the placeholder with an actual returned ID. The model follows the same
sequence using the same tool, with one feature ID per `queries` entry:

```json
{
  "queries": ["0x...:0x..."],
  "options": { "mode": "maps-detail" }
}
```

Save provider-specific defaults under `providers.serpbase.options.search`:

```yaml
providers:
  serpbase:
    options:
      search:
        gl: de
        hl: de
        device: pc
```

Changing modes drops incompatible inherited defaults. For example, a request
with `mode: images` doesn't inherit the configured `device: pc`. Explicitly
supplying incompatible options is an error, not a silently ignored setting.
Coordinate dependencies are checked after merging defaults and request options.

Each input fetches only the selected page or place, preserving result order.
`maxResults` trims that page locally; it doesn't increase the upstream page size
or fetch additional pages. Use `--page 2` to request another page explicitly.
Requests can incur charges, including retries after transient failures. See the
[SerpBase API reference](https://serpbase.dev/docs) for per-endpoint pricing.

Text and model-visible output include actionable fields: image/source URLs,
news/video sources and time text, and place feature IDs, addresses, contact
information, ratings, and hours when returned. Images aren't downloaded. Published
times and opening status are upstream observations, not independently verified.
Ambiguous clock-like video times are labeled `Time (upstream)`, not publication
dates or inferred durations. The known Google navigation-logo artifact is
excluded from image results; other results retain their upstream order.

JSON output retains original ranks, aliases, sitelinks, media fields, and place
data in `metadata`, alongside the selected `mode`. Ranks are page-relative, not
calculated absolute positions. `metadata.searchContext` includes the returned
page, query, request ID, charged credits, and rich SERP modules when available.
Context is attached to results, so an empty results list has no context metadata.
Rich modules aren't mixed into the primary result ordering.

The provider uses the JSON API directly, without an SDK dependency.
`providers.serpbase.baseUrl` can replace the API origin for a compatible proxy;
webfox appends the selected endpoint, such as `/google/images` or
`/google/maps/detail`.

## Serper

Supports search. Set `SERPER_API_KEY`.

```sh
web search "Node.js release notes" --provider serper
```

## Sofya

Supports search, page extraction, answers, and research. Set `SOFYA_API_KEY`,
or configure `providers.sofya.credentials.api` with a credential source. No
defaults change unless you select Sofya.

```sh
web search "Node.js release notes" --provider sofya --freshness month
web contents https://nodejs.org/en/blog --provider sofya
web answer "What is the latest Node.js LTS?" --provider sofya
web research "State of WebAssembly outside the browser" --provider sofya
web config default search sofya
```

Search caps `maxResults` at 20 and defaults to `search_depth: "snippets"`;
`basic` also reads each page and returns its text in `metadata.content`. Native
options include `topic` (`general` or `news`), `freshness` (`day`, `week`,
`month`, `year`, or a `YYYY-MM-DD:YYYY-MM-DD` range), and
`include_domains`/`exclude_domains`. Answers come from a search with
`include_answer` and report Sofya's `altered_query` or `relaxed_query` in
metadata. Contents accepts `include_raw_html`. Research accepts `topic`,
`freshness`, and `max_sources` (5-30) and usually takes 20-60 seconds.

Sofya calls can take up to 60 seconds, so search, contents, and answers have a
90-second overall deadline by default. An explicit CLI `--timeout`, library
`timeoutMs`, or YAML `execution.timeoutMs` takes precedence.

## Tapline

Supports search. Set `TAPLINE_API_KEY`, or configure
`providers.tapline.credentials.api` with a credential source. No defaults change
unless you select Tapline.

```sh
web search "Node.js release notes" --provider tapline --freshness past_month
web config default search tapline
```

Search returns [Brave](https://search.brave.com) web results through
[Tapline](https://tapline.sh) and caps `maxResults` at 20, one Tapline page.
Native options include `country` (a lowercase country code such as `us` or
`de`), `search_language`, `safe_search` (`strict`, `moderate`, or `off`),
`freshness` (`any`, `past_day`, `past_week`, `past_month`, or `past_year`), a
published-date range with `date_from` and `date_to` (`YYYY-MM-DD`, set both),
`goggle_url` to re-rank results with a [Brave Goggle](https://search.brave.com/goggles),
and `spellcheck`. Each search spends Tapline credits; the
[API reference](https://tapline.sh/docs/brave-search) lists the costs.

```sh
web search "WebAssembly runtimes" --provider tapline \
  --date-from 2026-01-01 --date-to 2026-03-31
```

## You.com

Supports search. Set `YDC_API_KEY`; the library, CLI, and Pi extension use the
same credential. No defaults change unless you select You.com.

```sh
web search "Node.js release notes" --provider youcom \
  --freshness week --country US --language EN --include-domains nodejs.org
web config default search youcom
```

You.com returns separate web and news sections. Webfox alternates results from
these sections, starting with web and preserving each section's order, up to
`maxResults` (capped at 100 overall). If one section is exhausted, the other fills
the remaining slots. With `maxResults: 1`, web takes precedence. The `offset`
option selects pages from each section independently, using the capped
`maxResults` as the upstream page size.

Use `include_domains` to restrict sources, or combine `exclude_domains` with
`boost_domains` to exclude some sources and favor others. Don't combine
`include_domains` with either of the other domain lists. Each list supports up to
500 domains. Country and language codes use the API's uppercase spelling, such
as `US`, `EN`, and `EN-GB`. Run `web search --provider youcom --help` for supported
values and all native options.

Search snippets already contain query-relevant passages. For full page content,
enable live crawling:

```sh
web search "Node.js cancellation" --provider youcom \
  --livecrawl web --livecrawl-formats markdown --crawl-timeout 10 --format json
```

Live crawling adds latency and per-page charges, including pages that don't fit
within the final result limit. By default, it returns HTML; request `markdown` or
both formats as needed. Full content is preserved in each result's
`metadata.contents`; text output shows snippets rather than full pages. See
[You.com's API reference](https://you.com/docs/api-reference/search/v1-search-post)
for current pricing and filter behavior.

Provider-specific defaults belong under `providers.youcom.options.search`:

```yaml
defaults:
  search:
    provider: youcom
providers:
  youcom:
    options:
      search:
        country: US
        language: EN
        safesearch: moderate
```

`providers.youcom.baseUrl` optionally replaces the API origin for a proxy; webfox
appends `/v1/search`. Credential overrides use `providers.youcom.credentials.api`.
For example, `{env: MY_YOUCOM_KEY}` selects another environment variable.

The TypeScript library accepts the same native option names:

```ts
import { createWebfox } from "webfox";

const result = await createWebfox().search({
  provider: "youcom",
  queries: ["Node.js release notes"],
  maxResults: 5,
  options: { freshness: "week", include_domains: ["nodejs.org"] },
});
```

The provider uses the JSON POST API directly, like the HTTP-based Brave and
Serper providers. Option names follow the wire contract rather than the official
You.com SDK's camelCase names. Selecting You.com as the search default exposes
these options through the existing `web_search` Pi tool; no separate tool is
needed.

## Tavily

Supports search and page extraction. Set `TAVILY_API_KEY`.

```sh
web contents https://example.com --provider tavily
```

## Valyu

Supports search, page extraction, answers, and research. Set `VALYU_API_KEY`.

Valyu deprecated its Answer API (retires 2026-12-17); prefer `research` with
`--mode instant` or `search` for new workflows.

```sh
web search "Node.js release notes" --provider valyu
```
