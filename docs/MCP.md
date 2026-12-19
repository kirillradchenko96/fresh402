# Fresh402 3.1 MCP integration

Canonical endpoint: **https://api.fresh402.com/mcp**.
Transport: **Streamable HTTP**. Official Registry identity: **io.github.kirillradchenko96/fresh402**.

Add the canonical URL through your client's remote HTTP MCP connector. A client configuration that supports URL-based remote servers can use:

```json
{"mcpServers":{"fresh402":{"url":"https://api.fresh402.com/mcp"}}}
```

Clients that accept only local stdio commands need a compatible HTTP connector. Discovery and Register are free; paid calls require a configured x402 payment client, a native MPP client when enabled, or an existing prepaid API key with per-call metadata. MCP support alone does not provide a wallet or spending permission.

## Nonpaying handshake and discovery

Send JSON-RPC POST requests with `Content-Type: application/json` and `Accept: application/json, text/event-stream`. A response may be JSON or SSE; parse the JSON-RPC envelope rather than relying only on the HTTP code.

```json
{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{"name":"my-agent","version":"1.0.0"}}}
```

Inspect the negotiated protocol version and `serverInfo.version`. The official MCP TypeScript SDK handshake and discovery were verified against the hosted service. Use the MCP client's normal initialization and notification sequence.

For a legacy Streamable HTTP client, send the protocol version returned by `initialize` in `MCP-Protocol-Version` on subsequent HTTP requests, rather than assuming the requested version was accepted. If the server returns a session ID, preserve it. To diagnose handshake compatibility without spending or invoking tools, run `node scripts/mcp-legacy-probe.mjs https://api.fresh402.com` only when authorized to probe that origin. The manual probe compares the 2025-06-18 and 2025-11-25 initialization sequences, including notification and discovery, and stops on a failed or out-of-scope negotiation. It does not assert support for either version in production.

```json
{"jsonrpc":"2.0","id":2,"method":"tools/list"}
```

The service is sessionless. GET/HEAD `/mcp` return HTTP 405; this server does not offer a standalone SSE session. Nonpaying discovery and JSON-RPC execution use POST with the required Accept headers. Unsupported content negotiation can legitimately return 406. Follow the live tool schemas, including any metadata required by your negotiated MCP version.

| Tool | Purpose | Price |
|---|---|---:|
| fresh402_register | Create/retrieve a persistent baseline; existing watches do not refetch | Free |
| fresh402_check | URL/watch freshness, filtering and optional compact text diff | $0.005 USDC |
| fresh402_extract | Text, metadata, headings, links and JSON-LD extraction | $0.01 USDC |
| fresh402_smart_diff | Structural changes and explained deterministic significance | $0.015 USDC |
| fresh402_openapi_contract_diff | Bounded JSON OpenAPI changes, classifications and provenance | $0.020 USDC |
| fresh402_contract_watch | Selected finalized Base contract/proxy/storage/event observations | $0.010 USDC |
| fresh402_wallet_watch | Bounded finalized Base balance/selected ERC-20 transfer pages | $0.020 USDC |
| fresh402_token_facts | Contract-reported token identity, supply and selected controls | $0.010 USDC |

When all four workflow products are enabled, there are twelve tools: free Register, the original seven paid primitives and four separately billed server workflows. Read live tools/list for actual availability. The current new-payment merchant is Safe `0xFAC492A8D7843C9aFCCa6A1691BCCB5425ab14F3`, Base 8453/native USDC. Validate this pinned policy against the challenge; do not silently accept another recipient. A separate [machine trial](MACHINE_TRIAL.md) is enabled under finite quotas and expiry, with an EOA ownership message and no CAPTCHA; it is not the human Turnstile trial.

## Walletless first Check

Read root `instant_evaluation.enabled`. When true, call `fresh402_check` with `{"url":"https://example.com/","evaluation":true}` through an ordinary MCP client. No wallet, API key, custom header or Fresh402 SDK is required. This is one attempted Check per verified network prefix per approved period, not per unique agent; shared admission may deny earlier. Identical input from that network replays its retained result for at most seven days. Default Check remains paid, and free exhaustion never initiates payment. [Official-client examples and recovery limits](STANDARD_CLIENTS.md).

## Calls

Free registration:

```json
{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"fresh402_register","arguments":{"url":"https://example.com/"}}}
```

Unsigned extraction challenge (no payment is made):

```json
{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"fresh402_extract","arguments":{"url":"https://example.com/","max_chars":20000}}}
```

All tool names, input schemas and descriptions are returned by `tools/list`. Use a real Register result for a `watch_id`; do not treat example IDs as existing watches.

OpenAPI Contract Diff alternatively accepts `contracts:{before,after}` containing serialized JSON OpenAPI documents; omit `watch_id` in this mode. API Compatibility Review accepts the same pair instead of `url`, `source_watch_id` or `observation_id`. These immediate CI comparisons fetch nothing and save no observation state, but still require one authorized paid operation. Extract's optional `fields` selects and validates named typed values from JSON after exclusions; it is exclusive with `json_pointer`, `json_pointers` and feed projection. Exact bounds, defaults and missing/type-mismatch behavior are part of each live input schema. See [API](API.md) and [workflow examples](SERVER_WORKFLOWS.md).

## x402 tool payments

An unpaid call returns a tool error: `result.isError` is true and `result.structuredContent` contains x402 PaymentRequired. **HTTP 200 does not prove payment or success.**

Validate the exact USDC amount, selected advertised network, native USDC asset, recipient and resource before a payer-controlled wallet signs. Base uses its EIP-3009 authorization; Solana requires a compatible Solana x402 transaction client. MPP remains Base-only. The client retries the same `tools/call` with the PaymentPayload in `params._meta["x402/payment"]`, preserving advertised resource and extensions. No Fresh402-specific token is required for first execution. Optional recovery protection is described below.

Successful settlement exposes `result._meta["x402/payment-response"]`; inspect the structured result and receipt. Retrying identical input/payment/token recovers a retained result without a second settlement. If settlement is pending, retain those same values and do not sign a replacement. Never log the token or authorization signature.

Nonpayment tool errors include their numeric HTTP-equivalent `status` in `structuredContent`, alongside `error` and `message`; for example a changed recovery request is 409. x402 challenges retain the standard PaymentRequired shape. Inspect `isError` and the structured status instead of treating every HTTP 200 tool response as success or every tool error as temporary. A runnable [TypeScript customer integration](../examples/knowledge-base/README.md) demonstrates both transports and safe recovery.

The API processes public HTTPS HTML, JSON and text on demand. Extraction does not render a browser or execute JavaScript, and Smart Diff uses deterministic rules rather than an LLM. See [API.md](API.md) and [PRICING.md](PRICING.md).


## Native MPP

When root `mpp_payments.enabled` is true, enabled paid tools accept official MPP EVM charge on Base native USDC at the same prices. Use `mppx/mcp/client`, `org.paymentauth/credential` and `org.paymentauth/receipt`; the existing x402 challenge envelope remains compatible. Explicit MPP selection uses standard JSON-RPC payment errors. Persist the original credential, input and private recovery token before submission; never mix billing credentials or sign another payment after uncertainty. See [MPP setup, tested SDKs and recovery](MPP.md).

## Optional prepaid customer accounts

With workflows enabled the canonical MCP URL exposes twelve tools; the five established Web tool identities remain unchanged. Standalone x402 needs no customer signup. Wallet ownership, package funding, API-key claim/recovery and credit execution use the [REST self-service contract](SELF_SERVICE.md) and [CustomerClient](../examples/knowledge-base/onboarding.ts). Public signup and one-time purchasing are available when enabled in the live `/v2/prepaid/plans` response. For prepaid MCP calls, pass X-Fresh402-API-Key in HTTP and params._meta["fresh402/prepaid"] containing idempotency_key, tariff_version and max_credits. Use the same 2/3/4/5 Web tariff and durable operation identity as REST. Blockchain products cost 4/8/4 under explicit tariff 4 metadata and eligible all-service credits or original grants. Never combine prepaid and x402 or automatically fall back to a new payment. See [the complete agent guide](AGENT_PREPAID.md) for signing, early-credit limits, key recovery and exact examples.


## 2.8 compatibility and gated trials

The live service supports modern protocol discovery and legacy Streamable HTTP clients. Tools are static: `tools.listChanged=false`. An honored empty subscription subset acknowledges `notifications:{}` and completes; it does not retain an open subscription. Unsupported filters and real capacity errors remain errors.

A normal client can list the released tools and register a baseline. Paid execution requires x402, enabled native MPP or authenticated prepaid metadata. HTTP200 alone is not a successful paid result: inspect `isError` and structured content.

The separate Web free-trial pilot is enabled when live discovery says so within finite shared capacity. Read root `free_trial.enabled` or `GET /v2/trial` before use. Send `X-Fresh402-Trial-Key` and a persisted per-call `Idempotency-Key` in HTTP transport headers. Exact input/key replay shares the REST result and quota; there is no automatic payment fallback. Do not mix trial and financial credentials. [Trial guide](FREE_TRIAL.md).

## Finalized Base intelligence

`fresh402_contract_watch`, `fresh402_wallet_watch` and `fresh402_token_facts` add three paid tools, alongside four server workflows and four Web tools, for twelve total including free Register. Prices are $0.010 / $0.020 / $0.010 USDC. Read their live schemas and the [Base scope reference](API.md#finalized-base-intelligence). They use finalized, hash-pinned single-provider observations with bounded scope; no safety score, trading or full-history guarantee. Existing finalized payment and original-result recovery evidence covers the current resources; published discovery does not authorize another payment.

Standard first purchases need no Fresh402 recovery header or preflight. On success, save the optional private capability from `X-Fresh402-Recovery-Token` (REST) or `result._meta["fresh402/recovery-token"]` (raw MCP). For protection if the **entire response is lost**, generate and privately persist a random 32-byte hex/base64url token before submission and send it as that header/metadata. Recover using the exact original input, proof, transport, origin and private token for at most seven days. A public signature/nonce/transaction hash is not recovery authorization. Proof-only replay of the same recorded operation returns 409 without another settlement or private result.

If both the response and the private capability are lost, authenticate the original payer through the customer ownership challenge/session flow (a free ownership signature, never a payment authorization). With `X-Fresh402-Customer-Session`, use `GET /v2/payments/recovery/{claim}` for the original operation ID on either payment network, or, for a Base authorization only, `POST /v2/payments/recovery` with only `{"nonce":"0x<original 64 hexadecimal digits>"}`. Recovery returns only that payer's original retained result and receipt, without another execution, settlement or credit charge; pending settlement returns 409 and seven-day result expiry returns 410. If neither the original claim nor an applicable Base nonce is available, or required ownership access is unavailable, preserve the evidence and contact support; never sign a replacement. This is not a universal exactly-once guarantee across new authorizations.

Provider failure/partial scans are not paid successes. Existing prepaid packages do not automatically grant these services: eligible all-service credits or separate original tariff 4 grants cost 4/8/4. The separate machine trial can admit bounded blockchain work; the human Web trial does not. Existing Web tool names, paths, prices and credits are unchanged.

Separate machine-agent trial access is advertised by root `machine_trial.enabled` and `/v3/agent-trial`. When enabled, use its privately stored `fm_` credential in the existing trial HTTP header and one persisted `Idempotency-Key` per logical operation. Read live `tools/list` for enabled tool identities and the trial contract for eligible operations; workflow availability does not imply trial admission. See [machine trial](MACHINE_TRIAL.md). [All-service packages and controlled replenishment](AUTO_REPLENISH.md) are independently gated; existing package rights and payment safeguards remain unchanged.

## Maintained third-party clients

Verified in an isolated synthetic server: `@x402/mcp@2.29.0`, `agents@0.32.0` `withX402Client`, `@x402/fetch@2.29.0`, `mppx@0.17.0`, and MCP SDK `1.32.2`, across all seven services. This is not fresh mainnet settlement evidence. The standard object PaymentPayload remains accepted; the Agents encoded envelope and `_meta["x402/error"]` quote alias are additionally supported. The official x402 wrapper uses `callTool(name, arguments)` and returns its payment receipt separately; its `onAfterPayment` callback exposes the raw result metadata for optional recovery storage. Generic MCP clients can use free evaluation but need a payment-capable wallet/client and spending authorization to pay.

## First-class server workflows (API 3.1)

| MCP tool | Fixed direct USDC | Eligible prepaid credits |
|---|---:|---:|
| `fresh402_website_change_intelligence` | 0.005 | 2 |
| `fresh402_api_compatibility_review` | 0.010 | 4 |
| `fresh402_onchain_evidence_brief` | 0.025 | 10 |
| `fresh402_cross_domain_release_evidence` | 0.040 | 16 |

Each is one server-executed and financially journaled operation, not a sequence of paid public calls. Use the [exact inputs, ownership, retained-state, scope and recovery guide](SERVER_WORKFLOWS.md). Website/API/Cross use returned owned `observation_id`, not primitive `watch_id`; on-chain comparison uses a compatible owned `contract_snapshot_id`. A new source seeds within one paid operation; unchanged observations retain the fixed charge. `detail` defaults to compact, and all evidence remains bounded. No workflow free trial or paid fallback is implied.

For prepaid, first read `/v4/prepaid/workflows/quote/{underscored_workflow_id}` with the existing private API key, then pass `fresh402/prepaid` metadata containing the original `idempotency_key`, `tariff_version:5` and exact `max_credits`. Existing accepted constituent rights and finalized eligible credits are required; quotes do not create them. Keep a finite private client budget. Exact original replay preserves the original input/quote and performs no new work or debit, including after new workflow execution is disabled. Normal new observations need new operation identities. Do not replace uncertain payments. The previous seven tool names, prices and existing recovery contracts remain supported.

## Native USDC on Solana

The existing paid resources also support explicitly selected native Circle USDC on Solana Mainnet where the live unpaid challenge advertises it. Base stays first, all current service prices/credit costs stay the same, and MPP remains Base-only. Payment network does not change the chain observed by the product. Solana package funding requires matching Solana wallet ownership, network-specific terms and finalized native-USDC evidence, with no provisional credits. Distinct chain wallets are not automatically linked. Existing credentials retain their accepted rights. [Network selection, compatible client requirements and original recovery](SOLANA_USDC.md).

The workflow names and prices are unchanged. The input schemas expose conditions for Website, On-chain and Cross-domain or the exact method/path scope for supplied API Review pairs. Inspect `structuredContent.assessment` or `structuredContent.consumer_review` for a delivered result. See [workflow contracts](SERVER_WORKFLOWS.md#evidence-linked-decisions).
