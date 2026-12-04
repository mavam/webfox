Webfox now searches Brave results through Tapline, with country, language, safe-search, freshness, and published-date filters and Brave Goggles re-ranking.

## 🚀 Features

### Tapline search provider

You can now use a Tapline API key for web search through the existing CLI, TypeScript library, and Pi `web_search` tool. Set `TAPLINE_API_KEY` or configure `providers.tapline.credentials.api`, then select it:

```sh
web search "Node.js release notes" --provider tapline --freshness past_month
web config default search tapline
```

Tapline returns Brave web results and can filter by country, language, safe-search level, freshness, and published-date range. A Brave Goggle URL can re-rank the results.

No defaults change unless you select Tapline.

*By @bibbycodes.*
