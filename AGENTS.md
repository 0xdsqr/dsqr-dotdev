# Project context

dsqr-dotdev: the dsqr.dev site, Labs, and Studio, developed directly on `master`.

## Scope standards

- Keep the starter minimal. Implement only the current request; record future
  standards here without building that infrastructure ahead of time.
- Current scope: the Dotdev server room and terminal, the Labs page, a hello-world Studio app, shared Effect UI
  and API packages, an Effect HttpApi per app, Nix app/Linux image builds,
  a local PostgreSQL/Drizzle subscription schema, and Dotdev's newsletter signup
  (stores the address only), and CI that checks, scans, and publishes images to
  GHCR, and a hardened shared Helm chart for Indigo. Successful trusted `master`
  CI dispatches a private, independently verified promotion workflow that opens a
  reviewed deployment-state pull request; CI never changes the cluster directly.
- Keep guidance in this file. Do not create `docs/` or speculative packages.
- Commit and push straight to `master`; no feature branches or PRs unless asked.
- Work in this checkout; no worktrees unless requested. Leave unrelated changes
  alone. The deferred deployment setup is saved on `codex/deployment-baseline`.
- Keep Dotdev on port 3030, Labs on 3031, and Studio on 3032. Keep hot updates
  working for app components, shared components, and CSS tokens.

## Nix standards

- Nix owns the toolchain, builds, and checks. Keep `flake.lock` committed; update
  pins intentionally. Pinning enables repeatability, not automatic security fixes.
- Flake inputs come from FlakeHub (`nixpkgs` 0.1 is the rolling unstable channel)
  for semver-resolved, fast tarball fetches. A weekly workflow opens a
  `flake.lock` update PR and dispatches CI on its branch (PRs opened with
  `GITHUB_TOKEN` never trigger `pull_request` runs); review it like any dependency bump.
- CI tooling lives in `nix/ci.nix` as `writeShellApplication` apps
  (`ci-image-scan`, `ci-image-push`, `ci-image-index`): shellchecked, pinned by
  `flake.lock`, and runnable locally. Workflows stay thin and call them.
- Compose with flake-parts. Keep inputs, supported systems, and module imports in
  `flake.nix`; system outputs belong in each module's `perSystem`.
- Keep tools in `nix/devshell.nix`, formatting in `nix/treefmt.nix`, checks in `nix/checks.nix`, package
  registration in `nix/packages/default.nix`, and ordinary callPackage derivations
  in `nix/packages/app.nix` and `nix/packages/image.nix`, parameterized by app name.
  All three apps share these builders. Avoid per-app copies or speculative helpers.
- Keep dependency fetching separate from application builds internally. Define
  the manifest-only npm cache inside `app.nix`; it does not need its own file
  or public package output. Component edits must not invalidate its derivation.
- Pin direct npm dependencies exactly and commit `package-lock.json` (`.npmrc` sets
  `save-exact` and `engine-strict`; `devEngines` pins Node 26 and npm 11.20+). After any
  lockfile change run `nix run .#update-npm-hash`, which rewrites the hash in
  `nix/packages/app.nix`. Nix and npm lockfiles are complementary, not replacements.
- Keep `fetchNpmDeps` over `importNpmLock`: the latter copies workspace packages into
  the store instead of linking them, so shared `packages/*` source would not resolve.
- Resolve vulnerable transitive dependencies with exact `overrides` in the root
  `package.json` (currently esbuild under drizzle-kit's `@esbuild-kit`), never `--force`.
  `npm audit` must report zero; CI scans dev dependencies too (`ci-deps-scan`).
- `nix fmt` runs treefmt: nixfmt, deadnix, statix, and oxfmt (TypeScript, CSS, JSON,
  Markdown, YAML; style in `.oxfmtrc.json`). `checks.treefmt` fails on drift. oxlint
  (`.oxlintrc.json`, with import, unicorn and TypeScript rules) runs as `checks.lint`.
- `nix run .#dev*` installs npm dependencies whenever `package-lock.json` changed, so a
  fresh clone needs no other setup. Node is 26 (Active LTS) everywhere.
- Install from the fixed-output npm cache offline during builds. Dependency
  lifecycle scripts are disabled; review any dependency requiring them explicitly.
- Select source inputs in `nix/packages/app.nix`. Exclude secrets, node_modules,
  generated output, and unrelated files. Add asset types/workspaces deliberately.
- Require sandboxing for reproducibility verification; do not silently fall back.
  `--offline` is not a network sandbox. A cold machine must first fetch or receive
  the complete build closure and flake inputs; keep these rooted against GC.
- Force repeat builds with `--rebuild` and compare outputs. A warm cache hit alone
  does not demonstrate reproducibility. Exclude timestamps and local build paths
  from outputs. The Vite builds are reproducible without patches; keep them so.
- Keep checks independent of secrets, external services, and local node_modules.
  Report actual builds/tests separately from cross-platform evaluation.
- Cache support should use ordinary Nix outputs and signed substitutes. Configure
  Cachix or a self-hosted cache only when requested, using real URLs/public keys.
  Never put cache write/signing credentials in source or derivations.

## Directory and dependency standards

```text
apps/
  dotdev/              Public website; development port 3030
  labs/                Labs placeholder; development port 3031
  studio/              Studio placeholder; development port 3032
packages/
  api/                 Shared server procedures, API client factory, and types
  database/            Drizzle schema, server connection factory, local CLI config
  ui/                  Shared Effect UI view functions, CSS tokens, head, theme, server runtime
nix/
  packages/            Application and image derivations
  checks/              Runtime/build checks
  ci.nix               CI apps for image scan, push, and index
helm/
  dsqr-app/            One chart, separate Dotdev/Labs/Studio releases
.github/
  actions/setup-nix/   Determinate Nix + FlakeHub Cache
  workflows/           CI and weekly flake.lock updates
```

- `apps/*` are deployable applications; `packages/*` are reusable source packages.
  Use direct names (`api`, `ui`, `database`), not a generic `core/` layer.
- Apps may import shared packages. Packages must not import apps or create cyclic
  dependencies. UI components remain independent of API/database runtime code.
- Consumers use package exports, never reach into another package's `src/`.
  Browser-safe types and server runtime code have separate exports. Name server
  implementation files `*.server.ts`; only server entries import them.
- Every workspace owns a complete `tsconfig.json` (no shared base): strict,
  `noUncheckedIndexedAccess`, `noImplicitOverride`, `verbatimModuleSyntax`,
  `isolatedModules`, Bundler resolution, `noEmit`, plus only the libs and ambient
  types it needs. Each has a `typecheck` script covering its entire source. The root command checks all workspaces, not
  just files reached through app imports. TypeScript is pinned once at the root;
  packages declare their own dependencies and required ambient type packages.
- Shared packages compile with their consuming app; a type-check config does not
  imply a separate emitted library build. Keep browser and Node ambient types local
  to the workspaces that need them.
- `packages/database` owns its schema, connection factory, and migrations.
  API code may depend on it; it must not depend
  on API or UI. Add folders/modules only when real code needs them.

## Database standards

- PostgreSQL 18 matches Knox. Local tooling lives in `nix/database.nix`; run
  `nix run .#db-start` / `.#db-stop` from the repository root. Data is ignored
  under `.local/postgres`, outside the Nix store. Stop preserves the data.
- Development PostgreSQL listens only on a private Unix socket, with trust auth
  gated by owner-only directory permissions. No TCP listener or production secrets.
- The pool sets a 10 s statement and idle-in-transaction timeout and recycles
  connections after 30 min; `ping(db)` backs health checks. On SIGTERM/SIGINT the shared
  runner (`packages/ui/src/server/serve.ts`) stops accepting requests, lets in-flight
  ones finish, and disposes the app's Effect runtime, which closes the pool. Imports are extensionless.
- `packages/database` owns schema and the server-only connection factory. It has
  its own TypeScript config; no emitted library build or eager connection on import.
  API code owns subscription behavior and email delivery; UI never imports DB code.
- `app.subscriptions` is independent of accounts: UUIDv7 key (PostgreSQL 18
  `uuidv7()`), unique normalized email,
  pending/subscribed/unsubscribed status, and timezone-aware timestamps. Validate
  email syntax in the future API; the DB enforces nonempty lowercase/trimmed values,
  uniqueness, allowed statuses, and a timestamp for unsubscribed records.
  Drizzle updates `updated_at`; raw SQL must update it explicitly.
- Repeated signup must not reactivate unsubscribed people without new confirmation.
  Preserve opt-outs during import; do not invent confirmation dates.
  Confirmation, unsubscribe, sending, and Resend contact sync are future work.
- Existing `public` tables stay intact. Create only `app` now; `auth` arrives with
  sign-in. Scope Drizzle push to `app`, never implicitly manage every schema.
- The npm DB scripts use the local socket, ignoring DATABASE_URL. Do not
  repoint `drizzle.config.ts` at Knox.
  Starting PostgreSQL or a dev shell never applies schema changes automatically.
- Production uses `nix run .#db-migrate-production -- --check` first, then
  `--apply` with interactive confirmation. This packages the checked-in migrations
  and pinned Drizzle runner, builds the Linux closure on Khaos, copies it to Knox,
  and executes it through SSH/passwordless sudo as OS postgres. It connects only
  to Knox's Unix socket, verifies PostgreSQL 18/database/owner, then drops database
  privileges to `dsqr-dotdev` before running Drizzle. No password, `.envrc`, TCP
  access change, or production secret in a derivation is needed. Application TCP
  connections still require verified TLS and the separate runtime login.
- The wrapper evaluates locally with `--eval-store auto` and builds using
  `--store ssh-ng://srv-lx-khaos`, then copies from that store to Knox. Do not
  substitute daemon-managed `--builders`: that would require separate SSH
  credentials/configuration for the local Nix daemon rather than the caller.
- The Knox copy uses its existing passwordless sudo access to `nix-daemon` and
  `--no-check-sigs` for that transfer only. This explicitly trusts the freshly built
  Khaos closure over authenticated SSH; it does not change global signature policy
  or add trusted users/keys. Do not use this path for untrusted build sources.
- The runner requires a session advisory lock and exact applied-history hash/order
  matching. It refuses untracked existing `app` schemas and older/divergent releases.
  `--check` creates no schema or journal. Drizzle applies pending SQL and journal
  rows transactionally; its journal schema/table setup precedes that transaction.
  Review every migration and verify a recoverable backup before `--apply`.
  This command does not grant runtime permissions, provision secrets, import old
  data, or remove `public`. Never rewrite applied migrations or auto-baseline drift.
- During local prototyping use explicit `db:push`. The initial application migration
  is committed under `packages/database/migrations`; test it on a fresh database,
  not a database already initialized by push. Never rewrite applied history.
  New migration history uses `app_migrations`, separate from the old application.
- `checks.database` type-checks the package, applies committed migrations in a
  disposable PostgreSQL instance, repeats migrate/push, checks schema drift, and
  checks that a sentinel `public`
  table survives. API unit and in-memory HttpApi tests (`packages/api/test`)
  and Dotdev's component stories (`apps/dotdev/test`), all `@effect/vitest`, run as
  `checks.unit-tests`. Use the shared fixed-output npm cache offline; no
  live database or email service in builds. It never touches developer data.
- The same disposable database exercises the production migration core: check-only,
  owner-scoped execution, concurrent-run rejection, repeat application, history
  tampering rejection and failed-migration rollback. `checks.database-production-command`
  checks CLI/host guards without connecting to Knox. Neither check deploys anything.

## Container standards

- Build images with Nix `dockerTools.buildLayeredImage`; no Dockerfile or base
  image pull. The image uses the same tested app package and pinned runtime.
- Ship runtime files and the slim Node runtime, not npm or the development shell.
  Include CA certificates. Start Node directly as PID 1 and run as UID/GID 10001.
- Listen on `0.0.0.0:3000` in production. Keep the image compatible with read-only
  execution and dropped Linux capabilities. Inject secrets only at runtime.
- Use deterministic layer timestamps and content-derived tags, not `latest`.
  A Nix output tag is not the OCI registry digest.
- Linux images require a matching native or remote Linux builder. macOS output
  cannot run in a Linux container. Supported Linux targets are x86_64 and aarch64.
- Images publish to `ghcr.io/0xdsqr/{dotdev-web,dotdev-labs,dotdev-studio}`.
  Deploy by digest (`image@sha256:...`), never by tag; `sha-<commit>` and
  `master` tags exist only for humans.

## CI standards

- `.github/workflows/ci.yml` runs on pushes to `master`, pull requests, and
  manual dispatch: `nix flake check` (including the `workflows` lint check), then
  each image on native x86_64 and aarch64 runners: build, Trivy scan (fails on
  fixable HIGH/CRITICAL), and a CycloneDX SBOM. CodeQL scans TypeScript and the
  workflows. The `Required checks` job gates on all of them and is the status
  check the `master` ruleset requires; keep its name stable. Pull requests stop
  there.
- On `master`, each architecture image is pushed (OCI) with an SBOM attestation,
  combined into one multi-architecture index tagged `sha-<commit>` and `master`,
  and given a build provenance attestation. The `image-digests` artifact
  (`images.json`, 90 days) and the run summary record every immutable digest;
  verify with `gh attestation verify oci://<image>@<digest> --owner 0xdsqr`.
- CI publishes with the job's `GITHUB_TOKEN` only (`packages: write`). It holds no
  cluster credentials and never deploys; clusters pull digests themselves. A separate
  trigger-only GitHub App may dispatch the private promotion receiver after the complete
  CI workflow succeeds. That App cannot read or write deployment state, and the receiver
  re-verifies the run, source, image and provenance before opening a pull request.
- Workflows start from `permissions: {}` and grant per job. Pin every action to a
  full commit SHA with the version in a trailing tag comment; bump pins
  deliberately (no Dependabot for now). Check out with
  `persist-credentials: false`. Set `timeout-minutes` on every job.
- The `workflows` check runs actionlint and zizmor (medium and above) over
  `.github`, so CI lints itself. Run it locally before pushing workflow changes.
- Nix runs through `.github/actions/setup-nix` (Determinate Nix and FlakeHub
  Cache via OIDC, so jobs that use it need `id-token: write`).

## Helm standards

`helm/dsqr-app` is the shared application chart. Select `values-dotdev.yaml`,
`values-labs.yaml`, or `values-studio.yaml`, then apply infrastructure-owned values.

- Deploy immutable registry digests; require an explicit repository and digest.
- Use non-root execution, read-only root filesystems, dropped capabilities,
  `allowPrivilegeEscalation: false`, and `RuntimeDefault` seccomp.
- Disable automatic service-account tokens unless the application needs the API.
- Provide startup/readiness/liveness probes and explicit resource requests/limits.
- Keep secrets outside charts/images. Choose ingress, TLS, and network policy for
  the actual cluster. Validate rendering/security through `checks.helm`.
- Chart version follows SemVer independently of application images. Bump it for
  chart changes; application promotion changes the image digest in infrastructure.
  Argo CD can render this Git-hosted chart; chart registry publishing is not needed.
- Labs/Studio default to three replicas on `applications` workers (04–06), with
  hostname topology spread and a one-pod disruption budget. Three VMs on one
  physical host do not provide physical-host fault tolerance. Capacity and live
  scheduling still need validation when deploying.
- Every app rolls out with RollingUpdate (`maxSurge: 1`, `maxUnavailable: 0`).
  All probes use `/api/livez`: readiness must not depend on the database, or a
  database blip takes the whole site offline when only signup needs it.
  `/api/healthz` reports dependency health for monitoring and alerts.
- Dotdev is schema-guarded at one replica while rate limits remain process-local;
  a rollout's brief two-pod overlap only doubles per-process limits for seconds. Before allowing multiple replicas, implement shared atomic
  rate limits with expiry and explicit backend-failure behavior, validate the
  trusted proxy/client-IP chain, and test concurrent requests across replicas.
  Then update the chart guard, rollout strategy, profile and checks together.
- `trustProxy` defaults false. Enabling it requires `trustedProxyHops` (1–16),
  exposed as `TRUSTED_PROXY_HOPS`; missing/invalid counts fail configuration.
  Count X-Forwarded-For entries from the right: 1 selects the rightmost entry,
  2 the second-rightmost. Ignore untrusted prefixes, validate the trusted suffix,
  and canonicalize IPv6/mapped IPv4 before using the address as a limiter key.
  Missing/malformed chains share an `unresolved` limiter bucket, never skip it.
  Do not enable trust until the actual Cloudflare/Envoy path, header sanitization,
  and every allowed ingress path are tested. Network policy must prevent clients
  bypassing the trusted proxies. With trust off, only per-client limits are
  skipped; per-address and global still apply. Application builds run
  `nix/checks/proxy-policy.mjs` against the shared policy without external services.
- Dotdev sets `trustedOrigins` to `https://dsqr.dev`: Envoy terminates TLS, so
  without a trusted proxy the app sees `http://` and would otherwise rely solely
  on `Sec-Fetch-Site` for same-origin writes.
- Dotdev deployment inputs are `database.existingSecret` (key `DATABASE_URL`),
  `database.caConfigMap` (key `ca.crt`), and the actual database IPv4 `address`
  and `port`. No database, credentials, migrations or migration hooks are bundled.
  Schema readiness, migrations and database availability are separate rollout gates.
- Ingress is only from shared Envoy pods; egress is only CoreDNS and, for Dotdev,
  the configured database /32 and port. Policies are additive: infrastructure
  must ensure no other namespace policy widens these permissions. Add future
  service dependencies explicitly, never a blanket internet allowance.
- Infrastructure owns namespaces (Restricted PSA and the
  `platform.dsqr.dev/gateway-access: shared` label), ESO resources, CA trust,
  gateway-side egress permission, Argo applications, tunnel routes and DNS.
  `route.enabled` only creates an HTTPRoute attached to `gateway-system/shared`
  listener `https`; it does not make the application publicly reachable alone.
- `checks.helm` runs strict Helm lint, deterministic rendering for all profiles,
  offline pinned Kubernetes 1.36/Gateway API 1.5 schema validation, security and
  scheduling contracts, and negative-value cases. It has no cluster credentials;
  it does not replace server-side admission/CEL or live rollout checks.

## UI standards

- Every app is Effect UI (`@effect/ui`): components are Schemas plus pure `init`,
  `update` and `view`; side effects are Commands, Subscriptions and mounts that the
  runtime runs. Read `node_modules/@effect/ui/AGENTS.md` completely before writing
  UI code, and follow its naming (messages are past-tense facts such as
  `SubmittedPrompt`; Commands are imperative such as `SubscribeEmail`).
- Effect UI is pre-release and installs from a pkg.pr.new snapshot pinned to one
  commit (`https://pkg.pr.new/Effect-TS/ui/@effect/ui@<sha>` in every manifest that
  uses it, with its integrity in `package-lock.json`). Bump the SHA deliberately in all
  manifests at once, then `nix run .#update-npm-hash`.
- Each app is `index.html` (static shell and `<!--app-html-->`), `src/App.ts` (root:
  the route, site head, page choice), `src/routes.ts` (`Route.union`), its views,
  `src/entry.client.ts` (hydrates with `HtmlHydrate` and `BrowserRouter`) and
  `src/entry.server.ts`. The server entry merges the app's API Layer with
  `layerHttp(App)`: one Effect `HttpRouter` serves pages and `/api/*` alike, in dev
  (through `@effect/ui/html/HtmlServerVite`) and in production.
- Production is `vite build`: `dist/client` (assets) and `dist/server/index.js` (a web
  handler bundling every server dependency). `packages/ui/src/server/serve.ts` runs it
  with Node built-ins only: it serves indexed static files (immutable caching for
  `assets/`), passes everything else to the handler, adds the security headers, and
  stamps every `<script>` in a page with a fresh CSP nonce. Nothing is prerendered, so
  every page carries its request's nonce. Node 26 runs the runner directly by stripping
  types; keep it free of non-erasable syntax and dependencies. Never add
  `'unsafe-inline'` to `script-src`. Development skips the CSP.
- The root returns `siteHead()` (lang, title, description, Open Graph, icons) and each
  route's `pageHead()` (from `@dsqr-dotdev/ui/head`). The catch-all `/*` route is
  answered with 404: Labs and Studio render the shared `NotFoundPage`, Dotdev says so
  in its terminal.
- `packages/ui` holds the shared view functions (`Page`, `Footer`, `Heading`, `Text`,
  `Prose`, `Mark`, `TextLink`, `Stack`, `Separator`, `Button`, `IconControl`, `Input`,
  `FieldGroup`, `Icon`), the `ThemeToggle` and `NotFoundPage` components, and the
  stylesheet. View functions return builders so callers chain children; optional
  children generics default to `[]` (an unpinned generic leaks an `any` requirement).
- Styling is plain modern CSS: tokens as custom properties in
  `packages/ui/src/styles/tokens.css`, cascade layers declared once in `index.css`
  (`reset, tokens, base, components, app`), nesting, and component CSS beside its view
  function. Apps import `@dsqr-dotdev/ui/styles.css` once and add their own CSS in
  `@layer app`. The shared Vite plugin (`@dsqr-dotdev/ui/vite`) sets the build targets
  to the root `browserslist`, so `light-dark()` ships as written; keep them in step.
- The color palette is the owner's palette from master and is fixed: near-white
  and black in light, cool grey-black in dark, purple primary as the one accent.
  Map it into tokens exactly; never substitute or "improve" it without asking.
  Exception (approved November 2026): the light-mode teal, orange and emerald highlight
  hues are one step darker than master's so they meet AA; dark mode is unchanged.
  Keep Geist typography.
- Light/dark: every color token is `light-dark(light, dark)`, resolved by
  `color-scheme` on `<html>`. The shared Vite plugin inlines the theme script
  (`packages/ui/src/theme-script.ts`), which sets `data-theme` before paint from the
  stored choice or the system and follows system changes; `ThemeToggle` stores an
  override and clears it when it matches the system. Style themes with
  `[data-theme='dark']` selectors, never `prefers-color-scheme` media.
- Dotdev is one server room (`apps/dotdev/src/serverroom`) on every route: a cel-shaded
  three.js aisle of racks (toon bands, inked back-face outlines, fog, bloom, GPU-blinking
  LEDs, cables, dust, ceiling tubes that strike on in turn) with one machine, the core,
  in the middle. Its monitor runs a shell (`src/terminal/Terminal.ts`, commands in
  `src/domain/shell.ts`, which is pure). The site's pages are folders: `cd blog`, a
  click on `blog/` or a bare `blog` pushes `/blog`, and every route renders the same
  `ServerRoom`, so the room and the transcript live on across navigation. The shell
  never leaves `~`: a folder opens as a page (`src/pages/Page.ts`) in front of it, and
  closing the page returns to the line that opened it. The terminal hears route changes
  through `Router.subscription` and echoes a `cd` for links, Back and Forward. Every URL
  server-renders what it shows (a page's URL renders the page), so it reads without
  JavaScript.
- The terminal is plain HTML projected onto the monitor's glass, never drawn into the
  3D scene: real links for folders, buttons for files and commands, a `role="log"`
  transcript, and a labelled `<input>`. The Terminal fills whatever box holds it and
  knows nothing about 3D, so it is reusable; the room owns that box (`.room-screen`).
  The box's CSS layout is where it sits at the screen; every frame `room.ts` projects the
  glass's corners and lays the box onto them with a `matrix3d` (`projection.ts`), so it
  sways and walks with the room. At the
  screen (`consolePose` frames the glass to the box) the projection is the identity and
  the transform is dropped, so text is crisp. Measure the box with `offset*`, never
  `getBoundingClientRect`, which includes the transform.
- Three shots, one axis, and Escape always steps one back out: the aisle (`room`, the
  home page's default after the first-load pull-back), the screen (`console`, where a
  wrong path opens), and through the glass (`page`, where a folder's URL opens). Opening
  a folder pushes the camera into the glass (`pagePose`, `PUSH_SECONDS`) until it fills
  the window; the terminal's words fade but its glass background stays, so the window
  fills with the same `--room-glass` the page is drawn on, and the page rises out of it
  on a CSS delay timed to the push. Closing runs it backwards to the screen, never all
  the way to the aisle. The page layer is always mounted so the first open has a closed
  state to transition from; the side not in view is `inert`. Focus moves to the page's
  heading on open and back to the prompt on close. Behind an open page the room stops
  drawing. A click anywhere in the aisle,
  focusing anything in the terminal, or typing walks up to the screen and focuses the
  prompt (not on touch, where it would raise the keyboard). The title bar's `esc · back
  to the room` button, Escape on an empty prompt, or a mouse click beside the screen
  walks back; on touch only the button does. A page's bar has the same `esc` button back
  to the terminal, so a reader who only clicks is never stuck, and older output leaves
  the tab order.
  In the aisle the terminal ignores pointer events so clicks reach the machine. Tab
  completes, and on an empty prompt moves focus on, so the keyboard is never trapped;
  Up and Down walk history; typing presses keys on the core's 3D keyboard. `subscribe`
  prints an inline form in the transcript and sends with `SubscribeEmail`; only the
  newest form is live, and each one is replaced in the transcript by how it ended
  (subscribed, cancelled, closed), so the record outlives the form. Keystrokes press and
  light keys on the core's keyboard.
- Keep the room calm, with one joke: rack c-07 down the right-hand row smokes gently
  (`smoke.ts`, with amber status lights; `status` in the shell owns up to it).
- Keep the room calm: purple-weighted LEDs, a few cables in the room's own hues, gentle
  bloom, no decorative light cones or patch-cable clutter. The terminal's small text
  meets AA on the glass (placeholders use `--term-dim`), focus is a 2px ring or the
  prompt's lavender bar, and the page's theme color is fixed to the night
  (`shell({ themeColor })`).
- The room must degrade, never strand: it is a `Mount` (`RunServerRoom`) that lazy-loads
  three.js after the terminal is usable; without WebGL, or when the context is lost, the
  terminal stands alone with a drawn bezel. Reduced motion holds the camera, dust, LEDs
  and tubes still. Room DOM colors are `--room-*` in `server-room.css`; 3D colors live in
  `serverroom/palette.ts` and reuse the intro's highlight hues. The room has no footer:
  the social links are `links`, and the newsletter is `subscribe`.
- Page voice for Labs and Studio: `Stack`, `Prose` (the Geist Mono
  paragraph), `Mark` (dotted underline phrase; hue tones, `emphasis`, `quiet`), and
  `TextLink`. Compose these rather than restyling text per app.
- Labs is the DSQR Labs LLC page: the "square, squared" mark (`LabsMark`) as the h1
  with the name visually hidden, one `Prose` paragraph with `emphasis` marks, and the
  email as a `TextLink`. The same mark is every app's favicon (`mark.svg`).
- Dotdev's intro is master's, ported as-is: a small centered portrait over one Geist
  Mono paragraph whose interests carry master's highlight hues.
- The portrait is a transparent cutout exported as AVIF/WebP with alpha: no frame,
  border, or shadow. Replace it the same way.
- Import images from `src/assets` (with `?url&no-inline` where a URL must stay a
  file) so Vite fingerprints them; `public/` is only for fixed URLs (`robots.txt`,
  `sitemap.xml`, `manifest.webmanifest` and its icon).
- Screen-reader-only text uses the shared `.visually-hidden` class. Separate items
  in a row with the shared `Separator`, not glyphs.
- No Tailwind, React or other UI stack without an explicit decision. Add only
  consumed components. Every workspace sets `strict` and `exactOptionalPropertyTypes`
  (Effect UI needs both) and type-checks its whole source.

## Design principles

Direction: calm, minimal, comforting interfaces (September 2026). The structure is
minimal, but the feel is warm, not cold. Record new design decisions here as they
are made; tokens in `packages/ui/src/styles/tokens.css` are the source of truth.

- Design is hierarchy: decide what is foreground, background, and hidden on each
  view, and let that shift with context. One job and one primary action per view.
  A spreadsheet-like dump of everything is a failure to choose, not a design.
- Group with space and alignment, not boxes. Use few borders and few cards, and
  never nest cards. Chrome (nav, footer, meta) recedes; content is the loudest thing.
- Spend boldness once per page: one memorable element, everything else quiet.
- Color: a small set of named OKLCH tokens (ground, surface, ink, muted, line,
  accent) holding master's palette in light and dark. The purple accent marks
  actionable things only. Meet WCAG AA text contrast; never put grey text on a
  colored ground.
- Type: Geist Variable (upright and italic) with weight and size doing the
  hierarchy work. Body 17px at 1.6, a 1.2 scale (`Heading` levels 1–3), and the
  38rem content column as the ~70ch measure. Dark mode body weight drops slightly
  (380) because light text blooms. `font-synthesis: none`: only real weights and
  italics render. `text-wrap: balance` on headings, `pretty` on paragraphs.
  `Text` is ink by default; `tone="muted"` is for supporting copy only.
  Spacing between elements belongs to the parent layout, never to primitives.
- Space follows a 4px-based scale with clamp()-driven section rhythm. Radius follows
  hierarchy (small for controls, larger for surfaces), never one value everywhere.
  Depth is flat or a single tinted, diffuse shadow.
- Motion answers the user (open, expand, confirm, navigate): 150–250ms ease-out,
  animate only `transform`/`opacity`, never `transition: all`, interruptible, no
  bounce. Allow at most one orchestrated load moment. Always honor
  `prefers-reduced-motion`. Prefer the View Transitions API for page continuity.
- Accessibility is infrastructure: keyboard-operable flows, visible soft
  `:focus-visible` rings, 24px minimum hit targets (44px touch), text labels with
  icons, and designed empty, loading, and error states.
- Fast is calm: few font files (subset, `font-display: swap`), no layout shift,
  sized images in modern formats.
- Copy is plain and kind: say what things do. Buttons name the action ("Save
  changes"), results reuse the verb ("Saved"), and errors say how to fix the
  problem. Empty states invite action.
- Avoid generated-looking tells: cream background + serif + terracotta; identical
  rounded card grids with gradient washes; all-caps tracked eyebrow labels;
  `A · B · C` meta strings; `→` on every link; mono for small labels; decorative
  blobs/grain; fade-slide-up on every section; hover lift on every card.
- Form controls: `Input` (`outlined`, or `bare` inside a `FieldGroup`, which
  draws one hairline border that turns the accent on focus-within) and `Button`
  (`solid` for a page's one primary action; `quiet` is text toned like the icon
  controls, muted then accent). Footer controls stay quiet: no filled buttons.
- The footer (Labs and Studio) is one centered axis, like the pages: social links ·
  theme toggle, then an optional `action`, then the copyright as a small line in the intro's Geist Mono,
  all on one even row gap. Same arrangement at every width. The page grid column
  is `minmax(0, 1fr)` so no control's intrinsic width can widen the page.
- Icons: inline SVG through the shared `Icon` component, no icon library. They
  use `currentColor`; brand marks are filled, interface glyphs are Lucide v0.552
  (main's set, 2px round strokes), and viewBoxes are tuned so they match optically. Icons are decorative;
  the control carries the name (visually hidden text, no `title` tooltips).
- Interactive controls: `controls` constants set glyph sizes and targets (32px,
  44px on any coarse pointer). Rest muted; hover (only under `hover: hover`) and
  focus turn the accent; focus adds a 2px accent ring; press scales to 0.92.
  Transition only `color`/`transform` on the `motion.fast` token.
- CSS: tokens are custom properties in `@layer tokens`; components consume them and
  never hard-code colors (the always-night room's `--room-*` values are the one
  documented exception). Motion uses keyframes and the View Transitions API.
- Before shipping UI, check mobile and desktop in light and dark, then remove one
  more accessory. Project-scoped design skills (`impeccable`, `animate`,
  `review-animations`, `apple-design`, `mobile-native`, `web-design-guidelines`)
  live untracked in `.claude/skills/` when installed locally.

## Effect standards

Effect (v4 stable, pinned exactly to `4.1.7`) is the primary way this project
models logic, errors, dependencies, validation, and HTTP. References: OpenCode, Effect
UI, and above all the guide shipped with the installed version.

Before writing any Effect code, first read `node_modules/effect/AGENTS.md`
**completely**, and follow the links in the file when required. If you need to learn
more about particular Effect APIs and concepts that the guide doesn't cover, search
through the source code in `node_modules/effect/src`. The official agent skill is
installed locally with `npx skills add Effect-TS/skills`.

- Stable module paths: `effect/http`, `effect/http-api`, `effect/reactivity/*`,
  `effect/testing`. Config constructors are PascalCase (`Config.String`,
  `Config.Boolean`, `Config.Literals`, `Config.Redacted`, `Config.Array`).

- Write Effect code with `Effect.gen` and `Effect.fn("Service.method")`; always name
  `Effect.fn`. Attach behaviour with combinators. Never build functions that return
  `Effect.gen`. CLIs run through `NodeRuntime.runMain` so signals release scopes.
- Test with `@effect/vitest` (`it.effect`, `TestClock`, `HttpApiTest` with in-memory
  service layers); tests never need a database or network.
- Model every dependency as a service: `class X extends Context.Service<X, Shape>()("@dsqr-dotdev/<package>/X")`
  with `static readonly layer`. Compose with `Layer.provide`/`provideMerge`;
  resources use `Effect.acquireRelease` inside the layer so they close with it.
- Errors are `Schema.TaggedError` classes (with `httpApiStatus` when they cross
  HTTP). Handle them with `Effect.catchTag`; turn unexpected failures into
  defects with `Effect.orDie` at the handler boundary (clients get a bare 500).
- All validation and domain modeling uses Effect `Schema`: no predicates, manual
  parsing, or other schema libraries. Forms decode with the same schema the API
  uses (`Schema.decodeUnknownResult`), so messages match and invalid input never
  hits the network.
- Configuration comes from `Config`, read when a layer is built, never per
  request. Use the typed readers (`Config.boolean`, `Config.literals`,
  `Config.redacted` for secrets) instead of string comparisons; parse anything
  that can throw (URLs, files) with `Effect.try` into a tagged error.
- Values with a sensible default are a `Context.Reference` (for example
  `HealthCheck`, which defaults to `Effect.void` and is overridden per app).
- Layers passed together to `Layer.provide([...])` are siblings and cannot see
  each other; wrap cross-cutting layers (the `LoggerLive` logger) around the
  whole app with `Layer.provideMerge` so every layer and request uses them.
- Non-Effect callbacks (driver events, timers) run Effects through
  `Effect.runForkWith(yield* Effect.context())`, never bare `Effect.runFork`, so
  they keep the app's logger and services.
- Log through Effect (`Effect.logInfo`/`logWarning`/`logError`), never
  `console`. `LoggerLive` writes JSON lines in production and the pretty logger
  in development. Never log secrets or subscriber emails. `HttpPolicy` holds request policy
  (TRUST_PROXY, TRUSTED_ORIGINS).
- Upgrade Effect deliberately: bump every `effect`/`@effect/*` package to the
  same exact version, update the lockfile and Nix hash, and re-run all apps and tests.

## API standards

- `packages/api/src` follows Effect's HttpApi layout. Browser-safe: `domain/`
  (schemas, tagged errors), `api/` (`HttpApiGroup`s and the per-app `HttpApi`s:
  `AppApi` for Labs/Studio, `DotdevApi`), `index.ts`, and `client.ts`
  (typed `HttpApiClient` services `AppClient` and `DotdevClient`, browser-side). Server-only
  (`*.server.ts`): `server/` services
  (`Subscriptions`, `RateLimiter`, `HttpPolicy`, `HealthCheck`), `server/http/`
  handler layers (`HttpApiBuilder.group`), `probes.server.ts`,
  `origin.server.ts`, `limits.server.ts`, `logging.server.ts`, and
  `app.server.ts`, which composes each app's `HttpRouter` Layer (`DotdevApp`,
  `AppApp`); each app's server entry merges it with its pages.
- API contracts never import server code. New features add a domain schema, an
  endpoint in a group, a service with a layer, and a handler layer; mount a group
  only in the apps that need it.
- The API owns every path under `/api`, including the probes, on the same router as
  the pages. `BodyLimit` sets `MaxBodySize` to 4 KB for every request, so bodies are
  refused with 413 while streaming, before they are buffered; the global origin
  guard rejects cross-origin writes before routing, comparing the full origin
  (scheme from X-Forwarded-Proto only when TRUST_PROXY=1).
- UI calls the API through Effect UI: writes are a `Command.Service` (Dotdev's
  `SubscribeEmail`) and reads a `Query.Service` (Studio's `GetHealth`), each built on
  the typed client. The client loads lazily on first use, and a query that needs the
  browser's origin is provided with `{ server: false }`, so the server renders its
  fallback and the browser fetches.
- `packages/database` exposes the `Database` service: Drizzle over a `pg` pool
  acquired in the layer's scope (closed when the runtime disposes). It reads
  config with `Config`; if that fails, the layer still builds as an unavailable
  service so `/api/livez` stays up and `/api/healthz` reports 503. Config
  errors (including an unreadable CA file or malformed URL) fail into this path.
- Subscriptions (Dotdev only): `POST /api/subscriptions` decodes the payload with
  `SubscribeRequest`, applies the global (500/10 min), per-client (20/10 min,
  only when TRUST_PROXY=1 selects the explicitly configured trusted X-Forwarded-For hop), then
  per-address (3/hour) limits via `RateLimiter` (bounded to 10,000 windows,
  oldest evicted first), and stores the row with `onConflictDoNothing`. Every accepted request answers
  `{ status: "accepted" }` whatever the row's state, so responses never reveal
  whether an address is on the list. `RateLimited` returns 429.
  Confirmation, unsubscribe, and delivery arrive later with Resend.
- Development uses the local socket database until `DSQR_DATABASE=remote`;
  production requires DATABASE_URL and PGSSLROOTCERT. With a CA, the driver gets
  only the URL's connection fields plus an explicit `ssl`. Rate limits live in
  process memory: move them to a shared store before running several instances.
- Probes on every app's API: `/api/livez` (process up, no dependencies) and
  `/api/healthz`
  (dependencies; Dotdev pings the database with a 2 s timeout). Plain
  `ok`/`unavailable`, `Cache-Control: no-store`, no details.
- Add authentication with the first protected feature as `HttpApiMiddleware`
  plus role/ownership checks per operation; UI checks never authorize. Add
  bounded schemas, explicit response fields, and pagination as endpoints grow.

## Working commands

```sh
nix run .#dev                            # Dotdev: http://127.0.0.1:3030 (installs deps)
nix run .#dev-labs                       # Labs: http://127.0.0.1:3031
nix run .#dev-studio                     # Studio: http://127.0.0.1:3032
nix build .#dotdev .#labs .#studio        # Production apps
nix run .                               # Production server, port 3000
nix build .#dotdev-image .#labs-image .#studio-image # Linux builder
nix build .#checks.aarch64-darwin.workflows  # lint workflows (actionlint + zizmor)
nix build .#checks.aarch64-darwin.helm       # offline Helm/schema/security checks
nix run .#db-migrate-production -- --check # inspect Knox migration history; no DDL
nix run .#db-migrate-production -- --apply # explicit confirmation; applies on Knox
nix run .#ci-image-scan -- result image.cdx.json # scan an image archive
nix run .#ci-deps-scan                   # scan package-lock.json, dev deps included
nix run .#update-npm-hash                # after any package-lock.json change
nix fmt                                  # treefmt: nixfmt, deadnix, statix, oxfmt
nix build .#checks.aarch64-darwin.lint .#checks.aarch64-darwin.unit-tests
nix flake check --no-update-lock-file --option sandbox true --option sandbox-fallback false
nix flake check --all-systems --no-build --no-update-lock-file
# After building/priming inputs, force an offline repeat and compare:
nix build .#dotdev .#labs .#studio --rebuild --offline --option substitute false --option sandbox true --option sandbox-fallback false --no-link --no-update-lock-file
```

Stage new files explicitly before Git-backed flake commands; avoid `git add .`.
The `smoke` check verifies toolchain execution. Each app check builds/type-checks
that app and both shared packages, then checks HTML, the public API, origin guard,
assets, shared styles/fonts, unknown routes/procedures (and the designed 404 page),
the nonce CSP on every script, hydration state, security headers, landmark order,
fixed-URL files, Dotdev's 413 body limit, and a clean SIGTERM shutdown. Each app build includes
only its own source plus shared source and all workspace manifests. Root
`npm run build` builds all apps; `npm run typecheck` checks every workspace.

## Research references

Reviewed in September 2026; use primary documentation and the pinned Nixpkgs
implementation when making changes, not popularity alone.

- [Nixpkgs dockerTools](https://nixos.org/manual/nixpkgs/stable/#sec-pkgs-dockerTools)
- [OpenCode dependency isolation](https://github.com/anomalyco/opencode/blob/dev/nix/node_modules.nix)
- [Zed flake-parts setup](https://github.com/zed-industries/zed/blob/main/flake.nix)
- [Kubernetes Restricted policy](https://kubernetes.io/docs/concepts/security/pod-security-standards/)
- [Cachix signed caches](https://docs.cachix.org/getting-started)
- [Effect](https://github.com/Effect-TS/effect) (v4; `node_modules/effect/AGENTS.md`)
- [Effect UI](https://github.com/Effect-TS/ui) (pre-release; `node_modules/@effect/ui/AGENTS.md`)
- [OpenCode Effect usage](https://github.com/anomalyco/opencode)
