// Menyiapkan landing GitHub Pages: salin site/ ke dist-site/ dan isi URL repositori.
// URL tidak ditebak: diambil dari argumen/env (di CI: github.server_url/github.repository).
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

/**
 * Ganti placeholder URL repo. Placeholder yang didukung: `__REPO_URL__` dan tautan
 * bare `https://github.com/` (dipakai di draf desain sebelum repo publik ada).
 * @param {string} html
 * @param {string} repoUrl
 */
export function fillRepoUrl(html, repoUrl) {
  if (!/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repoUrl)) {
    throw new Error(`REPO_URL tidak valid: "${repoUrl}" (contoh: https://github.com/pemilik/vibeguard)`);
  }
  return html.replaceAll("__REPO_URL__", repoUrl).replaceAll('href="https://github.com/"', `href="${repoUrl}"`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const repoUrl = process.argv[2] ?? process.env.REPO_URL ?? "";
  const src = fileURLToPath(new URL("../site/", import.meta.url));
  const out = fileURLToPath(new URL("../dist-site/", import.meta.url));
  rmSync(out, { recursive: true, force: true });
  cpSync(src, out, { recursive: true });
  const file = `${out}index.html`;
  writeFileSync(file, fillRepoUrl(readFileSync(file, "utf8"), repoUrl));
  console.log(`✔ dist-site/ siap (repo: ${repoUrl})`);
}
