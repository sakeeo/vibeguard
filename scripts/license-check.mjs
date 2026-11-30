// Memeriksa lisensi dependensi (PRD §8, ADR-0003): AGPL, ELv2 (dan SSPL) dilarang;
// lisensi yang tidak jelas juga membuat build gagal sampai ditinjau.
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

/** @typedef {"allowed" | "forbidden" | "unknown"} Verdict */

const FORBIDDEN = [/^AGPL-/, /^ELASTIC-2\.0$/, /^ELV2$/, /^SSPL-/];
const UNKNOWN_IDS = new Set(["UNKNOWN", "UNLICENSED", "NONE", "NOASSERTION", "SEE LICENSE IN"]);
const ID_PATTERN = /^[A-Za-z0-9.+-]+$/;
const RANK = { forbidden: 0, unknown: 1, allowed: 2 };

/**
 * Teks lisensi non-SPDX yang sudah ditinjau manual → ID SPDX. Tambah hanya setelah membaca file LICENSE paketnya.
 * - "SIL OPEN FONT LICENSE": paket `geist` (font), LICENSE.txt = SIL Open Font License 1.1.
 */
const REVIEWED_ALIASES = new Map([["SIL OPEN FONT LICENSE", "OFL-1.1"]]);

/** @param {string} id @returns {Verdict} */
function evaluateId(id) {
  const upper = id.toUpperCase();
  if (UNKNOWN_IDS.has(upper) || !ID_PATTERN.test(id)) return "unknown";
  return FORBIDDEN.some((re) => re.test(upper)) ? "forbidden" : "allowed";
}

/** @param {string} spdx @returns {string[]} */
function tokenize(spdx) {
  return spdx.replace(/\(/g, " ( ").replace(/\)/g, " ) ").trim().split(/\s+/).filter(Boolean);
}

/**
 * Evaluasi ekspresi SPDX secara case-insensitive. OR = pilih cabang terbaik, AND = cabang terburuk.
 * @param {string} spdx
 * @returns {Verdict}
 */
export function evaluateLicense(spdx) {
  const alias = REVIEWED_ALIASES.get((spdx ?? "").trim().toUpperCase());
  const tokens = tokenize(alias ?? spdx ?? "");
  if (tokens.length === 0) return "unknown";
  let i = 0;
  const peek = () => tokens[i]?.toUpperCase();

  /** @returns {Verdict} */
  const factor = () => {
    const tok = tokens[i++];
    if (tok === undefined) throw new Error("ekspresi terpotong");
    if (tok === "(") {
      const v = expr();
      if (tokens[i++] !== ")") throw new Error("kurung tidak seimbang");
      return v;
    }
    if (["AND", "OR", "WITH", ")"].includes(tok.toUpperCase())) throw new Error("operator tak terduga");
    if (peek() === "WITH") i += 2; // pengecualian (mis. Classpath-exception) tidak mengubah keputusan
    return evaluateId(tok);
  };
  /** @returns {Verdict} */
  const term = () => {
    let v = factor();
    while (peek() === "AND") {
      i++;
      const r = factor();
      if (RANK[r] < RANK[v]) v = r;
    }
    return v;
  };
  /** @returns {Verdict} */
  const expr = () => {
    let v = term();
    while (peek() === "OR") {
      i++;
      const r = term();
      if (RANK[r] > RANK[v]) v = r;
    }
    return v;
  };

  try {
    const v = expr();
    return i === tokens.length ? v : "unknown";
  } catch {
    return "unknown";
  }
}

/**
 * @param {Record<string, Array<{ name: string, versions: string[] }>>} report output `pnpm licenses list --json`
 */
export function findViolations(report) {
  const out = [];
  for (const [license, pkgs] of Object.entries(report)) {
    const verdict = evaluateLicense(license);
    if (verdict === "allowed") continue;
    for (const pkg of pkgs) {
      if (pkg.name.startsWith("@vibeguard/")) continue;
      for (const version of pkg.versions ?? [null]) out.push({ name: pkg.name, version, license, verdict });
    }
  }
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const raw = execFileSync("pnpm", ["licenses", "list", "--json"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  const report = raw.trim().startsWith("{") ? JSON.parse(raw) : {};
  const violations = findViolations(report);
  if (violations.length > 0) {
    console.error("✖ Lisensi terlarang/tidak jelas (PRD §8):");
    for (const v of violations) console.error(`  - ${v.name}@${v.version ?? "lokal"}: ${v.license} (${v.verdict})`);
    process.exit(1);
  }
  const count = Object.values(report).reduce((n, pkgs) => n + pkgs.length, 0);
  console.log(`✔ Lisensi aman untuk ${count} paket.`);
}
