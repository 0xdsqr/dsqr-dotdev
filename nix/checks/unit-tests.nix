{
  lib,
  buildNpmPackage,
  nodejs_26,
  npmDeps,
}:
(buildNpmPackage.override { nodejs = nodejs_26; }) {
  pname = "unit-tests";
  version = "0.0.0";
  src = lib.fileset.toSource {
    root = ../..;
    fileset = lib.fileset.unions [
      ../../package.json
      ../../package-lock.json
      ../../apps/dotdev/package.json
      ../../apps/dotdev/tsconfig.json
      ../../apps/dotdev/vite.config.ts
      ../../apps/dotdev/src
      ../../apps/dotdev/test
      ../../apps/labs/package.json
      ../../apps/studio/package.json
      ../../packages/api/package.json
      ../../packages/api/tsconfig.json
      ../../packages/api/src
      ../../packages/api/test
      ../../packages/ui/package.json
      ../../packages/ui/src
      ../../packages/database/package.json
      ../../packages/database/src
    ];
  };
  inherit npmDeps;
  npmRebuildFlags = [ "--ignore-scripts" ];
  dontNpmBuild = true;
  # API unit and in-memory HttpApi tests, and the site's component stories:
  # no network, database, browser or secrets.
  doCheck = true;
  checkPhase = ''
    runHook preCheck
    npm test --workspace @dsqr-dotdev/api --workspace dotdev
    runHook postCheck
  '';
  installPhase = ''touch "$out"'';
}
