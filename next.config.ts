import type { NextConfig } from "next";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

/** Version shown in the header: package version + git branch/commit of the running checkout (read once at startup). */
function git(args: string): string {
  try {
    return execSync(`git ${args}`, { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return "";
  }
}

const pkg = JSON.parse(readFileSync("package.json", "utf8")) as { version?: string };

const nextConfig: NextConfig = {
  env: {
    APP_VERSION: pkg.version ?? "0.0.0",
    APP_GIT_BRANCH: git("rev-parse --abbrev-ref HEAD"),
    APP_GIT_COMMIT: git("rev-parse --short HEAD"),
    APP_GIT_TAG: git("describe --tags --exact-match HEAD"),
    APP_GIT_DIRTY: git("status --porcelain --untracked-files=no -- src package.json next.config.ts") ? "1" : "",
    APP_STARTED_AT: new Date().toISOString(),
  },
};

export default nextConfig;
