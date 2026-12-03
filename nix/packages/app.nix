{
  lib,
  buildNpmPackage,
  nodejs_26,
  nodejs-slim_26,
  makeWrapper,
  fetchNpmDeps,
  appName,
}:
let
  root = ../..;
  manifests = lib.fileset.unions [
    ../../package.json
    ../../package-lock.json
    ../../apps/dotdev/package.json
    ../../apps/labs/package.json
    ../../apps/studio/package.json
    ../../packages/api/package.json
    ../../packages/ui/package.json
    ../../packages/database/package.json
  ];
  appRoot = root + "/apps/${appName}";
  sourceFiles =
    file:
    lib.any file.hasExt [
      "ts"
      "tsx"
      "css"
      "avif"
      "webp"
      "svg"
      "png"
      "html"
    ];
in
(buildNpmPackage.override { nodejs = nodejs_26; }) {
  pname = appName;
  npmBuildFlags = [ "--workspace=${appName}" ];
  version = "0.0.0";

  src = lib.fileset.toSource {
    inherit root;
    fileset = lib.fileset.unions [
      manifests
      (appRoot + "/tsconfig.json")
      (appRoot + "/vite.config.ts")
      (appRoot + "/index.html")
      ../../packages/api/tsconfig.json
      ../../packages/ui/tsconfig.json
      ../../packages/database/tsconfig.json
      ../../packages/database/drizzle.config.ts
      (lib.fileset.fileFilter sourceFiles (appRoot + "/src"))
      # Fixed-URL files (robots.txt, sitemap, manifest); optional per app.
      (lib.fileset.maybeMissing (appRoot + "/public"))
      (lib.fileset.fileFilter sourceFiles ../../packages/api/src)
      (lib.fileset.fileFilter sourceFiles ../../packages/ui/src)
      (lib.fileset.fileFilter sourceFiles ../../packages/database/src)
    ];
  };
  npmDeps = fetchNpmDeps {
    name = "workspace-npm-deps";
    src = lib.fileset.toSource {
      inherit root;
      fileset = manifests;
    };
    hash = "sha256-xb4vJMTwgLTv2Ljm2sgIFhdN6mNnBTgp5U/qI6EGqDc=";
  };
  npmRebuildFlags = [ "--ignore-scripts" ];
  env = {
    npm_config_audit = "false";
    npm_config_fund = "false";
  };
  nativeBuildInputs = [ makeWrapper ];

  postBuild = ''
    npm run typecheck --workspace ${appName} --workspace @dsqr-dotdev/api --workspace @dsqr-dotdev/ui
    node --input-type=module < ${../checks/proxy-policy.mjs}
  '';

  installPhase = ''
    runHook preInstall
    # The client assets, the bundled server (no node_modules needed), and the dependency-free
    # Node runner, which Node 26 runs directly by stripping its types.
    mkdir -p "$out/share/${appName}"
    cp -r apps/${appName}/dist/client apps/${appName}/dist/server "$out/share/${appName}/"
    cp packages/ui/src/server/serve.ts packages/ui/src/server/security.ts "$out/share/${appName}/"
    makeWrapper ${nodejs-slim_26}/bin/node "$out/bin/${appName}" \
      --add-flags "$out/share/${appName}/serve.ts $out/share/${appName}" \
      --set NODE_ENV production
    runHook postInstall
  '';

  meta.mainProgram = appName;
}
