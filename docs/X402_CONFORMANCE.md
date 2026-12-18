# Independent unpaid x402 checks

Fresh402's public repository can attest to protocol discovery and unpaid payment challenges without a wallet, a funded key or any payment. This is a manual, opt-in check, not certification, paid execution evidence or an endorsement.

## Preconditions

- The private hosted-backend owner must separately review and release the canonical `https://api.fresh402.com/.well-known/x402` manifest. Preserve its existing version, networks, resource metadata and compatibility; add the top-level field `"repository": "github.com/kirillradchenko96/fresh402"` (no scheme).
- For POST-only routes, the pinned suite reads `post_body` from matching objects inside `resources`. The current public manifest uses URL strings. Keep those strings until existing consumers accept a migration or the suite supports a compatible form. The separate repository field alone does not enable POST checks.
- An approved POST declaration should use an empty JSON object once verified. It must never contain trial, evaluation or prepaid controls, private inputs or a credential. Distinguish ordinary request counters from payment, result and source-fetch state.
- Validate staging first: inspect GET and unpaid JSON POST behavior for the four Web routes, and check that existing consumers can parse the manifest. Do not deploy from this public repository. Obtain separate approval for the production change.
- The public CI artifact and any listed evidence may contain public protocol metadata and check results; review the [data licence](https://github.com/atsp-protocol/x402-conformance/blob/a2431035795d74e026b817169971910b9d60285c/DATA-LICENSE) and [matrix terms](https://github.com/atsp-protocol/x402-conformance/blob/a2431035795d74e026b817169971910b9d60285c/docs/MATRIX.md#url-mode-your-own-deployed-url-unpaid) before dispatch. Do not include private reports, customer inputs or secrets.

## Manual run

After the prerequisites and review, use the [Actions workflow](https://github.com/kirillradchenko96/fresh402/actions/workflows/x402-unpaid-conformance.yml) on the default branch. Choose one of four allowlisted routes:

- `/v1/check`
- `/v2/extract`
- `/v2/smart-diff`
- `/v2/openapi-contract-diff`

Start with Check. The workflow pins x402-conformance v1.7.2 to its reviewed release commit, grants only read access and the permissions necessary for GitHub artifact attestation, and passes no secrets. The upstream workflow still uses its own dependencies/actions; review those before dispatch. No scheduled, push or pull-request trigger is enabled for this workflow.

The upstream URL-mode runner verifies the repository binding first, never follows redirects or sends credentials, and limits requests to the same public host (at most eight, at least five seconds apart). It sends one GET to the selected paid URL and, with consent and the manifest's declared JSON body, at most one unpaid POST. A 2xx response stops the run. HEAD and malformed signature probes are not enabled.

The draft workflow must remain undispatched until the manifest compatibility gate and the upstream provenance review both pass. The pinned reusable workflow currently selects nested actions by mutable major tags and resolves a build dependency when installing the suite. Confirm an immutable, upstream-accepted signing path before granting the signing job OIDC access.

A completed Actions job alone is not evidence of passing checks: inspect the run artifact and attestation, including applicable results and exact URL. Do not submit a failing or incomplete run. Keep detailed private operational diagnostics out of this repository. After a passing run and owner review, use the upstream [matrix form](https://github.com/atsp-protocol/x402-conformance/issues/new?template=matrix-row.yml) with slug `fresh402`, the exact tested URL, repository, the required consents and the GitHub Actions run link. Do not claim a full-suite result, or claim all four routes passed based on one route. Confirm the listing is merged before using its official badge.

## External directory status

The [x402apis provider page](https://x402apis.com/providers/api.fresh402.com) is an independent availability listing, not proof of paid execution. Verify the live page and official ownership procedure before publishing a status badge or making any DNS change. Do not claim a provider-verified badge until verification succeeds.
