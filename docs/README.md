# Setup Manager HUD Package Docs

This repository contains the source for the
`@motionbug/setupmanagerhud-core` npm package.

Looking to deploy Setup Manager HUD? Use the starter repository instead:
[motionbug/setupmanagerhud-starter](https://github.com/motionbug/setupmanagerhud-starter).
Deployment, configuration, security, troubleshooting, and upgrade docs live
there.

| Page | Description |
|------|-------------|
| [Design Principles](design-principles.md) | UI/UX guidelines for dashboard development |

## Publishing to npm

The package is published by the GitHub Actions workflow when a version tag is
pushed. The workflow first checks whether that version already exists on npm; if
it does, publishing is skipped.

### Release checklist

1. Confirm the repo is clean and tests pass:
   ```bash
   npm run test:all
   ```
2. Bump the package version. Use `major` for any change that breaks existing
   deployments (new required config, removed routes, changed auth behaviour):
   ```bash
   npm version patch   # or minor / major
   ```
3. Push the commit and tag:
   ```bash
   git push origin main --tags
   ```
4. Confirm the GitHub Action published the package.
5. Create a GitHub Release for the tag with user-facing notes. For major
   versions, lead with the breaking change and the upgrade steps.
6. Update the starter repo dependency, and for breaking changes its
   `docs/upgrading.md` and README notice.

### Manual publishing

Manual publishing is not recommended. npm now enforces stricter account and
2FA rules for this package, so a repository owner may need to run the publish
commands from an authenticated local Terminal. If you must publish manually, do
not push a matching version tag afterward unless you expect the publish workflow
to skip because the npm version already exists.
