# Future SDK releases

The stable `latest` release is `fresh402-sdk@0.7.2` under client-only MIT. The `next` tag retains `0.7.2-rc.1`. [Installation and migration](SDK_PACKAGE.md) · [Registry integrity and acceptance](SDK_RELEASE.json).

The manual npm-sdk-stage.yml workflow verifies the reviewed commit and immutable sdk-v tag, runs the public clients and docs checks, and stages the client-only archive. The reviewed release definition selects `latest` for a stable release and `next` for a prerelease. A maintainer approves the stage using npm 2FA. Existing versions are immutable. The workflow requires no long-lived npm token, backend source, Cloudflare permission or wallet authority.

One-time owner setup before enabling this optional path:

1. Protect the GitHub environment `npm-sdk-release` with an owner reviewer and prevent self-review. Limit it to the main release workflow.
2. In npm settings for **fresh402-sdk**, configure a GitHub Actions trusted publisher for owner `kirillradchenko96`, repository `fresh402`, workflow filename `npm-sdk-stage.yml`, environment `npm-sdk-release`.
3. Permit staged publishing only. Leave direct publishing and dist-tag management disabled unless separately reviewed. Use npm CLI 11.15 or later. Do not add an npm token secret.
4. Supply the immutable tag and exact commit SHA through workflow_dispatch. Review the archive and approve the stage with 2FA in npm. Verify the intended tag, the preserved other tags, registry integrity and clean installation before changing installation instructions.

The optional OIDC workflow has not been run for this release. The stable version was staged with the npm CLI and approved by the maintainer.
