// Pasang hook pre-commit (lefthook + gitleaks) hanya bila ini clone git (bukan build Docker/tarball).
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";

if (!existsSync(".git")) {
  console.log("prepare: bukan repo git, lewati pemasangan hook");
  process.exit(0);
}
execFileSync("lefthook", ["install"], { stdio: "inherit", shell: process.platform === "win32" });
