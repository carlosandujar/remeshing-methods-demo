# Static distribution

The application uses local ES modules, Workers and bundled third-party assets. It needs an HTTP(S) static host; `file://` is unsupported. No backend, external CDN, API key or installation is required to use the distributed app.

## Package

From the project root, run:

```sh
npm run package:static
```

This regenerates only the project's `dist/` directory, copies application assets and license notices, and writes `manifest.json` with file sizes and SHA-256 hashes. The packaging script checks the absolute destination and refuses a symlink at `dist/`. The generated directory is excluded from Git. Source files and the companion barycentric application are not changed.

Upload the **contents** of `dist/` to any static host. `index.html` belongs at the chosen URL root. All application URLs are relative, so hosting under a path such as `/teaching/remeshing/` is supported. Preserve directory names and letter case.

The `.nojekyll` file supports plain GitHub Pages distribution. Select the appropriate static publication method in your hosting service; packaging does not publish automatically.

## GitHub Pages

The repository includes [Deploy to GitHub Pages](../.github/workflows/pages.yml), following the companion Barycentric weights demo's workflow. It runs on pushes to `main` that change application assets, packaging, package metadata, license notices or the workflow itself. It can also be started manually from the Actions tab with `main` selected.

1. In [repository settings](https://github.com/carlosandujar/remeshing-methods-demo/settings/pages), open **Pages** and set **Build and deployment > Source** to **GitHub Actions**.
2. Commit and push the workflow and application files to `main`.
3. Open **Actions > Deploy to GitHub Pages** and wait for the deployment to finish. For a manual deployment, choose **Run workflow** on `main`.

After a successful deployment, the site is available at [Remeshing Lab](https://carlosandujar.github.io/remeshing-methods-demo/). The workflow exposes the actual deployment URL through the `github-pages` environment.

The workflow uses Node.js 24 to run `npm run package:static`, uploads only `dist/`, and deploys it with the official GitHub Pages actions. Dependencies are already vendored, so it does not install npm packages or rebuild the Delaunay bundle. Source code, tests, local settings and temporary files are not copied into the site. `dist/` remains ignored by Git; the workflow creates it on the runner.

Workflow permissions are limited to reading repository contents and the Pages/OIDC permissions required for deployment. No personal access token or custom secret is needed. Deployment runs share one concurrency group and allow an in-progress publication to finish.

## Preview the package

PowerShell:

```powershell
$env:STATIC_ROOT = 'dist'
$env:BASE_PATH = '/teaching/remeshing'
$env:PORT = '4175'
node scripts/serve.js
```

Open the URL printed by the server. Stop it with Ctrl+C. For later source development, clear the three task-local environment variables or use a new terminal before `npm start`.

Serve JavaScript as `text/javascript` and JSON as `application/json`. Keep module and worker paths intact. If a host adds a Content Security Policy, it must permit the application's local scripts and import map, its isolated evaluator iframe, blob Worker creation and editable-function evaluation in that sandbox. Do not apply an untested blanket CSP that disables these features.

## Release checks

```sh
npm test
npm run check
npm run verify:matrix
npm run test:browser
npm run profile:browser
npm run package:static
```

Only browser development checks need `npm ci` and Chrome/Playwright Chromium. The browser distribution test regenerates the package, serves it below a URL prefix, checks manifest hashes, runs all four methods and imports the exported OBJ to verify real quad faces.

See `THIRD_PARTY_NOTICES.md`, the included vendor licenses and the MakeHuman CC0 attribution before redistribution. Project-local example files added by the owner are included when packaging `app/`; review their rights before publishing them.
