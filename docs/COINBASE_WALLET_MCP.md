# Fresh402 and Coinbase Wallet MCP

Fresh402 exposes the 12 intelligence tools and their schemas over Streamable HTTP. Coinbase Wallet MCP connects to a Coinbase Wallet or an eligible agent wallet and provides a separate way to discover, inspect and pay compatible HTTP x402 endpoints. A framework MCP connection grants access to tool metadata. A wallet session requires its own authorization and spending limits. [Connect AI Agent](https://fresh402.com/connect#coinbase-wallet) · [Official Wallet MCP setup](https://docs.cdp.coinbase.com/ai-agents/coinbase-for-agents/wallet-mcp).

| Server | Remote HTTP MCP URL | Typical use |
| --- | --- | --- |
| Fresh402 | `https://api.fresh402.com/mcp` | Discover tools, validate inputs, get permitted results, recover original operations |
| Coinbase Wallet MCP | `https://wallet-mcp.coinbase.com/` | Wallet OAuth, Bazaar search, unsigned HTTP probes and eligible x402 payments |

Coinbase MCP for trading and CDP MCP for developers have separate credentials and capabilities. Coinbase documents the retirement of Payments MCP and the `awal` CLI and gives **January 15, 2027** as the old-wallet withdrawal deadline. Connecting Wallet MCP establishes a separate wallet relationship and leaves old balances where they are. Use Coinbase's migration guidance for any old wallet you actually hold. [Coinbase agent products](https://docs.cdp.coinbase.com/ai-agents/overview) · [Official migration instructions](https://docs.cdp.coinbase.com/ai-agents/coinbase-for-agents/wallet-mcp#migrate-from-payments-mcp).

## First result and first quote

1. Open a fixed JSON result for Website Change, API Compatibility, or typed Extract. The fixture evaluates an embedded example and identifies its provenance. For one Check on your own URL, use the walletless eligibility endpoint. An exhausted shared network can still use the fixtures. [Website changes](https://api.fresh402.com/v4/demos/website-change) · [API compatibility](https://api.fresh402.com/v4/demos/api-compatibility) · [Typed extraction](https://api.fresh402.com/v4/demos/structured-extraction) · [Eligibility](https://api.fresh402.com/v1/check/evaluation-eligibility).
2. In an authorized Coinbase Wallet MCP session, use `search_x402_services` with the exact provider name **Fresh402**. Specify Base or Solana one at a time. For a broader task search, refine by the exact tool or category. A catalog match indicates discovery. Inspect the live offer to decide whether to pay. [Bazaar and unsigned probes](https://docs.cdp.coinbase.com/ai-agents/coinbase-for-agents/wallet-mcp#discover-and-inspect).
3. For a normal paid Check, call `probe_x402_response` with HTTPS `POST https://api.fresh402.com/v1/check`, `Content-Type: application/json` and your target URL in the JSON body. Use the ordinary paid input shown below. An unsigned request receives HTTP 402. Review the resource, exact scheme, native USDC asset, recipient and `5000` atomic units ($0.005). An evaluation request is a separate explicit free operation and can consume the available allowance.

```json
{"url":"https://example.com/"}
```

The documented Coinbase modes determine which Fresh402 offers a session can use. For Base, approval mode returns an approval link and a `requestId`. After the owner approves, use `complete_x402_request` with that ID. An eligible agent-wallet session can pay inline within its saved budget and a tight `maxPayment` for the one quote. Solana x402 requires an eligible agent wallet on that network. Local Agent Wallet can search and probe. Its supported tool set excludes x402 payment. [Coinbase execution-mode matrix](https://docs.cdp.coinbase.com/ai-agents/coinbase-for-agents/wallet-mcp#x402-payment-schemes).

Keep wallet credentials in the wallet client. If an authorized attempt disconnects or returns an uncertain result, retain the original `requestId` and use `get_request_status` with the original. Verify the original transaction and delivery evidence before treating it as complete. A fresh initiation can create another authorization. Preserve any Fresh402 recovery capability and exact original input privately. [Wallet status and safe retries](https://docs.cdp.coinbase.com/ai-agents/coinbase-for-agents/wallet-mcp#track-actions-and-retry-safely) · [Fresh402 original-operation recovery](API.md).

Fresh402's Base and Solana v2 exact offers and the public Bazaar listing have been checked with unsigned requests. Actual payment support depends on the Coinbase Wallet MCP session, eligibility and owner controls. The Node SDK and framework examples leave that authority with the caller. [Framework examples](INTEGRATIONS.md) · [Stable Node SDK](SDK_PACKAGE.md).
