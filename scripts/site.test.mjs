// Pemeriksaan teknis landing (konten & desain milik UI/UX Design).
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { fillRepoUrl } from "./build-site.mjs";

const SITE = fileURLToPath(new URL("../site/", import.meta.url));
const html = readFileSync(`${SITE}index.html`, "utf8");

describe("landing GitHub Pages (site/index.html)", () => {
  it("dasar dokumen: bahasa, judul, deskripsi, viewport", () => {
    expect(html).toMatch(/<html lang="id">/);
    expect(html).toMatch(/<title>[^<]*VibeGuard[^<]*<\/title>/);
    expect(html).toMatch(/<meta name="description" content="[^"]{50,}"/);
    expect(html).toMatch(/<meta name="viewport"/);
  });

  it("tepat satu <h1>; tautan lompat menunjuk ke elemen yang ada", () => {
    expect(html.match(/<h1[\s>]/g)?.length).toBe(1);
    const skip = /<a class="skip" href="#([^"]+)"/.exec(html);
    expect(skip).not.toBeNull();
    expect(html).toContain(`id="${skip?.[1]}"`);
  });

  it("tanpa skrip/aset pihak ketiga (privasi pengunjung, tanpa pelacak)", () => {
    expect(html).not.toMatch(/<script\b[^>]*\bsrc=["']?(https?:)?\/\//i);
    for (const m of html.matchAll(/<(link|img|source|iframe|video|audio)\b[^>]*\b(?:src|href)="([^"]+)"/gi)) {
      expect(m[2], `${m[1]} ${m[2]}`).not.toMatch(/^(https?:)?\/\//);
    }
    for (const m of html.matchAll(/url\(([^)]+)\)/g)) expect(m[1]).not.toMatch(/^['"]?(https?:)?\/\//);
  });

  it("aset lokal yang dirujuk ada di disk", () => {
    for (const m of html.matchAll(/(?:src|href)="((?!#|https?:|mailto:)[^"]+)"/g)) {
      expect(existsSync(`${SITE}${m[1]}`), m[1]).toBe(true);
    }
  });

  it("semua <img> punya alt; tautan eksternal tidak membuka tab tanpa noopener", () => {
    for (const m of html.matchAll(/<img\b[^>]*>/g)) expect(m[0]).toMatch(/\balt="/);
    for (const m of html.matchAll(/<a\b[^>]*target="_blank"[^>]*>/g)) expect(m[0]).toMatch(/rel="[^"]*noopener/);
  });

  it("memuat peringatan etika pemindaian", () => {
    expect(html).toMatch(/izin/);
    expect(html).toMatch(/pasif/);
  });
});

describe("fillRepoUrl", () => {
  it("mengisi placeholder dan tautan GitHub kosong", () => {
    const out = fillRepoUrl('<a href="https://github.com/">x</a> __REPO_URL__/blob/main/SECURITY.md', "https://github.com/a/vibeguard");
    expect(out).toBe('<a href="https://github.com/a/vibeguard">x</a> https://github.com/a/vibeguard/blob/main/SECURITY.md');
  });

  it("hasil build dari halaman nyata tidak menyisakan placeholder", () => {
    const out = fillRepoUrl(html, "https://github.com/a/vibeguard");
    expect(out).not.toContain("__REPO_URL__");
    expect(out).not.toContain('href="https://github.com/"');
  });

  it.each(["", "https://evil.example/a/b", "https://github.com/a", 'https://github.com/a/b"><script>'])(
    "menolak URL repo tidak valid: %s",
    (url) => {
      expect(() => fillRepoUrl(html, url)).toThrow(/REPO_URL tidak valid/);
    },
  );
});
