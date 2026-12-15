# Developing Trigger List

[Back to Trigger List](README.md)

Use Node.js 22 or later. Run `npm run build` to generate `main.js` from a source checkout. To test the build in Obsidian, follow the [manual installation instructions](README.md#manual-installation) using the files from your checkout.

## Building and testing

To reproduce the CI build from a clean checkout, run `npm ci` followed by `npm run release`. The build has no external npm dependencies. The lockfile records this for automated build verification.

Run `npm run check` to rebuild and run the tests. The `npm run release` command also checks that the package and manifest versions match and stages the three files in a versioned directory under `dist/`. This command does not publish a release.

The mind map uses [Cytoscape.js](https://js.cytoscape.org/) under the MIT license. See [third-party notices](THIRD_PARTY_NOTICES.txt) and [vendor details](vendor/README.md).

Build before running `npm test` separately. The interface tests load the generated `main.js` and use a small DOM harness with a mock Obsidian API. The map tests run Cytoscape.js in headless mode. Visual checks in Obsidian and on a physical phone are still pending.

## Publishing a release

CI builds and tests branch pushes and pull requests with Node.js 22. It also checks the task form in Chrome at desktop and mobile widths in English and Russian.

To publish a patch from a clean, up-to-date `main` branch, commit your changes first, then run:

```sh
npm version patch
git push --follow-tags
```

Use `minor` for a feature release or `major` for a major release. npm updates `package.json` and `package-lock.json`, and the version hook updates `manifest.json`. npm commits all three files and creates an annotated tag without a leading `v`.

Pushing a version tag starts the **Release** workflow. It checks the tag against both version files, runs CI, and attests the tested build before publishing `main.js`, `manifest.json`, and `styles.css` with generated release notes. Check the run under **Actions → Release**.

To verify an existing release, select **Actions → Release → Run workflow** on `main` and enter its exact version. This run rebuilds the tag and creates attestations only if all three files match the published assets byte for byte. It leaves the release unchanged.
