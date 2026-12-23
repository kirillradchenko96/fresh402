# Fresh402 — complete intelligence workflows for autonomous agents

Start with [Connect AI Agent](https://fresh402.com/connect) for MCP, REST, the SDK and framework examples. For a free first result, use the [walletless Check guide](https://api.fresh402.com/start), [read-only network eligibility](https://api.fresh402.com/v1/check/evaluation-eligibility), or fixed real-code [Website](https://api.fresh402.com/v4/demos/website-change) and [API](https://api.fresh402.com/v4/demos/api-compatibility) fixtures. Fixtures do not fetch live sources, mutate customer state or charge money. [Reuse a free Register baseline in an explicitly authorized workflow](docs/BASELINE_CONTINUITY.md). The [live release identity](https://api.fresh402.com/release.json) distinguishes product, contract, registry metadata and SDK versions.

Four server workflows turn website, API and finalized Base tasks into structured evidence: **Website Change Intelligence**, **API Compatibility Review**, **On-chain Evidence Brief** and **Cross-domain Release Evidence**. One authorized operation combines its internal stages, with reusable observations and exact original-result recovery. Seven focused paid tools and free Register remain available through REST and MCP.

Hosted API **3.1.0**. This repository contains public documentation and source clients; the hosted backend remains private. [Choose a workflow](https://fresh402.com/workflows) · [Working inputs and state](docs/SERVER_WORKFLOWS.md) · [Start free](https://fresh402.com/docs#instant-evaluation).

## Start without spending

Try a credential-free quote with `node scripts/first-use-quote.mjs wallet` from this repository. Also available are `sku`, `upgrade`, and `cross`. These examples send one unsigned request. See the [input and recovery guide](docs/SERVER_WORKFLOWS.md#first-use-with-an-unpaid-quote).

Read [live discovery](https://api.fresh402.com/). Discovery makes no payment. For a free persistent baseline:

```sh
curl https://api.fresh402.com/v1/register \
  -H 'Content-Type: application/json' \
  -d '{"url":"https://example.com/"}'
```

Save the actual returned `watch_id` and `hash`. Repeating the same canonical URL and rules returns existing state without another fetch or refresh. Registration has source, rate and capacity limits. Smart Diff uses a saved watch. OpenAPI Diff accepts a saved watch or an explicit `contracts:{before,after}` pair; Check also accepts a URL directly.

For one eligible walletless Check, inspect `instant_evaluation.enabled` and send `{"url":"https://example.com/","evaluation":true}` to Check. One attempted Check per verified network prefix per approved resource period; exact replay returns retained evidence, not a new observation. No automatic payment after 429. [Standard clients](docs/STANDARD_CLIENTS.md).

The separate [machine trial](docs/MACHINE_TRIAL.md) requires an unfunded EOA ownership signature, no human CAPTCHA: up to 100 Checks (20/day) plus bounded samples when enabled. New credentials last at most 30 days; existing identities retain their original allowance and expiry. [Human Web trials](docs/FREE_TRIAL.md) additionally require human verification. Live availability is not reserved execution capacity.

## Connect MCP or REST

Canonical MCP: **https://api.fresh402.com/mcp** (Streamable HTTP). For clients using the common configuration format:

```json
{"mcpServers":{"fresh402":{"type":"http","url":"https://api.fresh402.com/mcp"}}}
```

Client configuration formats vary; see [MCP initialization, schemas and credentials](docs/MCP.md). Connecting alone grants no signing or payment authority. REST uses **https://api.fresh402.com**; the [live OpenAPI](https://api.fresh402.com/openapi.json) is authoritative. The supported legacy workers.dev origin remains functional. Account/prepaid identities share balances across hosts; preserve the original origin for signed payments and recovery. [Origin compatibility](docs/API.md#production-origins).

## Tools and prices

<!-- pricing-table:start -->
| Tool | MCP identity | REST | USDC per call | Current prepaid credits |
|---|---|---|---:|---:|
| register | `fresh402_register` | `POST /v1/register` | Free | Free |
| check | `fresh402_check` | `POST /v1/check` | $0.005 | 2 |
| extract | `fresh402_extract` | `POST /v2/extract` | $0.010 | 3 |
| smart diff | `fresh402_smart_diff` | `POST /v2/smart-diff` | $0.015 | 4 |
| openapi contract diff | `fresh402_openapi_contract_diff` | `POST /v2/openapi-contract-diff` | $0.020 | 5 |
| contract watch | `fresh402_contract_watch` | `POST /v3/contract-watch` | $0.010 | 4 |
| wallet watch | `fresh402_wallet_watch` | `POST /v3/wallet-watch` | $0.020 | 8 |
| token facts | `fresh402_token_facts` | `POST /v3/token-facts` | $0.010 | 4 |
| website change intelligence | `fresh402_website_change_intelligence` | `POST /v4/workflows/website-change-intelligence` | $0.005 | 2 |
| api compatibility review | `fresh402_api_compatibility_review` | `POST /v4/workflows/api-compatibility-review` | $0.010 | 4 |
| onchain evidence brief | `fresh402_onchain_evidence_brief` | `POST /v4/workflows/onchain-evidence-brief` | $0.025 | 10 |
| cross domain release evidence | `fresh402_cross_domain_release_evidence` | `POST /v4/workflows/cross-domain-release-evidence` | $0.040 | 16 |
<!-- pricing-table:end -->

New Starter and Developer purchases use the canonical All-Services v4 catalog and cover the seven primitives and eligible tariff-5 workflows after explicit terms acceptance and finalized funding. Historical Web packages retain their accepted scope and original recovery identities. Native USDC on Base 8453 (existing Safe) or Solana Mainnet through x402; standalone native MPP also supports Solana when advertised by the live challenge; the client pays its authorized SOL fee. Prepaid MPP funding remains Base-only. [Network selection, Solana ownership and recovery](docs/SOLANA_USDC.md). Choose explicitly authorized **x402 v2**, **native MPP**, or **prepaid**. Starter **$2.50 / 1,000 credits**, Developer **$15 / 10,000 credits**; one-time purchases, not subscriptions, purchased credits do not expire. [Pricing and eligibility](docs/PRICING.md) · [Live plans](https://api.fresh402.com/v2/prepaid/plans) · [Account](https://api.fresh402.com/account).

After uncertain delivery, recover the original input, operation key and payment evidence; do not authorize a replacement solely because of a timeout. No seed phrase/private key disclosure or unlimited token approval is required. [Payment recovery](docs/API.md#payment-and-recovery) · [Agent purchasing](docs/AGENT_PREPAID.md).

## Source SDK and documentation

The compiled prerelease [fresh402-sdk@0.7.1-rc.1](https://www.npmjs.com/package/fresh402-sdk/v/0.7.1-rc.1) is published under MIT for the public client SDK only. Install explicitly with `npm install fresh402-sdk@0.7.1-rc.1` or select `@next`; `latest` remains `0.4.0-rc.1`. Version 0.5.0-rc.1 adds four server workflow bindings, exact tariff-5 quotes and original-operation recovery alongside seven-service prepaid execution. Node 24+, ESM, declarations, zero runtime dependencies; no automatic wallet/signing or spending. The separately versioned source-client compatibility version remains 0.3.6. [Package guide](docs/SDK_PACKAGE.md).

[Documentation index](docs/README.md) · [API](docs/API.md) · [MCP](docs/MCP.md) · [Examples](examples/README.md) · [Version relationships](docs/VERSIONS.md) · [Changelog](CHANGELOG.md) · [Website](https://fresh402.com/docs).

Public HTTPS only: no browser JavaScript execution, authenticated crawling, automatic monitoring scheduler, universal compatibility proof or token safety guarantee. Externally sourced content is untrusted data. [Security](SECURITY.md). The website demo is illustrative and sends no API request.

The existing Registry identity remains **io.github.kirillradchenko96/fresh402**. [Current distribution references](docs/DISCOVERY_AUDIT.md). Historical application tags/branches remain accessible; they are not current production deployment instructions. [Repository and history boundary](docs/REPOSITORY.md).

Support and billing: [fresh402@proton.me](mailto:fresh402@proton.me) · [Terms](https://api.fresh402.com/terms) · [Privacy](https://api.fresh402.com/privacy).

## Executable evidence workflows

[Four runnable workflows](https://github.com/kirillradchenko96/fresh402/blob/main/docs/FLAGSHIP_WORKFLOWS.md) cover website changes, JSON OpenAPI review, finalized Base evidence and cross-domain release observations. Each operation needs explicit authorization and original-operation persistence. Website/API workflow integration is accepted using actual local workerd/D1 with synthetic payments; on-chain orchestration uses the real domain engine with provider fixtures. Individual production canary calls are separate evidence, not a paid end-to-end workflow.

## Measured coding-agent value

In three paired GPT-6.1 Sol Website cases, the server workflow achieved **30.9% lower paired-median two-task total cost** against building the scoped pipeline, using model API-price equivalents plus Developer consumed-credit fees. Two of three individual pairs were cheaper. Server sessions needed zero project writes; the coding baseline median was two. Exploratory GPT-6 Astra Website and API cases showed 45.1% and 42.9% savings respectively, with **one case per condition**, not replicated guarantees. Task and model matter; these are controlled evaluations, not organic customer testimonials. [Method and complete data](https://fresh402.com/agent-efficiency#methodology).

## One task, one server workflow

Four [server-executed workflows](docs/SERVER_WORKFLOWS.md) complement the seven original paid primitives: Website Change Intelligence ($0.005 /2 eligible credits), API Compatibility Review ($0.010 /4), On-chain Evidence Brief ($0.025 /10) and Cross-domain Release Evidence ($0.040 /16). Each has one financial parent and no internal extra charges. New source identities seed in the same charged operation; later owned observations support compact evidence and exact original-result recovery. Finite capacity applies; Base wallet coverage remains a selected-block pilot, and static documents do not prove deployed behavior or causation. No browser rendering or server-side LLM inference.

Live discovery determines availability. Eligible prepaid workflows use exact authenticated tariff-5 quotes and existing constituent rights; purchased package/funding terms and the original seven prices remain unchanged. Use the exact published SDK version listed above; verify npm version and integrity before installation. The older client-orchestrated `runFlagship` is still distinct and bills its underlying operations separately.

[Agent framework integrations](docs/INTEGRATIONS.md): tested MCP connectivity for OpenAI Agents, LangChain/LangGraph, CrewAI and Vercel. Payment authority is separate. [Explicit CI contracts and typed Extract projection](docs/API.md#explicit-contracts-typed-extraction-and-voluntary-feedback) use existing prices and bounded execution.

[Bounded structured evidence](docs/DEEP_CAPABILITIES.md): repeated static HTML/JSON records, Release Guardian CI findings, explicit JSON record identity and private caller-retained Website/API context. Existing tools and prices; no browser or automatic payment.

Use the four workflows to check JSON thresholds, scope API breaks to methods your client uses, verify expected Base facts and find cross-source contradictions. The [workflow contract](docs/SERVER_WORKFLOWS.md#evidence-linked-decisions) defines selectors, evidence and limits. Explore engine results in the [Playground](https://fresh402.com/playground).
