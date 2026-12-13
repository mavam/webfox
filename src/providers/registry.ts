import { braveProvider } from "./brave/definition.js";
import { cloudflareProvider } from "./cloudflare/definition.js";
import { contextProvider } from "./context/definition.js";
import { customProvider } from "./custom/definition.js";
import { exaProvider } from "./exa/definition.js";
import { firecrawlProvider } from "./firecrawl/definition.js";
import { geminiProvider } from "./gemini/definition.js";
import { keenableProvider } from "./keenable/definition.js";
import { linkupProvider } from "./linkup/definition.js";
import { ollamaProvider } from "./ollama/definition.js";
import { openaiProvider } from "./openai/definition.js";
import { parallelProvider } from "./parallel/definition.js";
import { perplexityProvider } from "./perplexity/definition.js";
import { serpbaseProvider } from "./serpbase/definition.js";
import { serperProvider } from "./serper/definition.js";
import { sofyaProvider } from "./sofya/definition.js";
import { taplineProvider } from "./tapline/definition.js";
import { tavilyProvider } from "./tavily/definition.js";
import { valyuProvider } from "./valyu/definition.js";
import { youcomProvider } from "./youcom/definition.js";

export const providers = {
  brave: braveProvider,
  cloudflare: cloudflareProvider,
  context: contextProvider,
  custom: customProvider,
  exa: exaProvider,
  firecrawl: firecrawlProvider,
  gemini: geminiProvider,
  keenable: keenableProvider,
  linkup: linkupProvider,
  ollama: ollamaProvider,
  openai: openaiProvider,
  parallel: parallelProvider,
  perplexity: perplexityProvider,
  serpbase: serpbaseProvider,
  serper: serperProvider,
  sofya: sofyaProvider,
  tapline: taplineProvider,
  tavily: tavilyProvider,
  valyu: valyuProvider,
  youcom: youcomProvider,
} as const;
