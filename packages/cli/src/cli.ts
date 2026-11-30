import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { isTargetRejected } from "@vibeguard/net";
import { RULE_META } from "@vibeguard/rules";
import { formatPretty, toSarif, toScanResult, VERSION, type EngineSummary } from "./output.js";
import { scanRepo } from "./repo.js";

export interface Io {
  stdout(s: string): void;
  stderr(s: string): void;
  env: Record<string, string | undefined>;
}

const SEVERITIES = ["critical", "high", "medium", "low"] as const;
const FORMATS = new Set(["pretty", "json", "sarif"]);

const HELP = `vibeguard ${VERSION} — scanner keamanan lokal untuk aplikasi buatan AI

Pemakaian:
  vibeguard scan [folder]            Pindai folder proyek (default: .)
  vibeguard scan-url <url> --i-own-this   Pindai URL publik milik Anda (mode pasif)
  vibeguard ui                       Jalankan dashboard lokal (dari clone repo)
  vibeguard mcp                      Jalankan MCP server (stdio) untuk agen AI
  vibeguard rules list               Daftar aturan
  vibeguard version

Opsi scan:
  --format <pretty|json|sarif>       Bisa diulang (default: pretty)
  --output <file>                    Tulis ke file (beberapa format → akhiran .json/.sarif/.txt)
  --fail-on <critical|high|medium|low|none>   Ambang kode keluar (default: high)
  --offline                          Tanpa permintaan jaringan (lewati cek dependensi OSV)

Kode keluar: 0 aman · 1 ada temuan ≥ ambang · 2 parsial · 3 salah pemakaian · 4 galat internal
`;

class UsageError extends Error {}

function exitCode(s: EngineSummary, failOn: string): number {
  if (failOn !== "none") {
    const limit = SEVERITIES.indexOf(failOn as (typeof SEVERITIES)[number]);
    const hit = s.findings.some((f) => (f.status ?? "open") === "open" && SEVERITIES.indexOf(f.severity as (typeof SEVERITIES)[number]) !== -1 && SEVERITIES.indexOf(f.severity as (typeof SEVERITIES)[number]) <= limit);
    if (hit) return 1;
  }
  return s.partial ? 2 : 0;
}

async function runScan(kind: "repo" | "url", rest: string[], io: Io): Promise<number> {
  const { values, positionals } = parseArgs({
    args: rest,
    allowPositionals: true,
    options: {
      format: { type: "string", multiple: true },
      output: { type: "string" },
      "fail-on": { type: "string", default: "high" },
      offline: { type: "boolean", default: false },
      "i-own-this": { type: "boolean", default: false },
    },
  });
  const formats = values.format?.length ? values.format : ["pretty"];
  for (const f of formats) if (!FORMATS.has(f)) throw new UsageError(`Format tidak dikenal: ${f} (pakai pretty, json, atau sarif)`);
  const failOn = values["fail-on"] ?? "high";
  if (![...SEVERITIES, "none"].includes(failOn as never)) throw new UsageError(`--fail-on tidak dikenal: ${failOn}`);
  if (formats.length > 1 && !values.output) throw new UsageError("Beberapa --format butuh --output");

  const started = new Date();
  let summary: EngineSummary;
  if (kind === "repo") {
    const dir = resolve(positionals[0] ?? ".");
    try {
      summary = { targetType: "repo", ...(await scanRepo(dir, { offline: values.offline ?? false })) };
    } catch (err) {
      if (/Folder tidak ditemukan/.test((err as Error).message)) throw new UsageError((err as Error).message);
      throw err;
    }
  } else {
    if (!positionals[0]) throw new UsageError("URL wajib diisi: vibeguard scan-url <url> --i-own-this");
    if (!values["i-own-this"]) throw new UsageError("Scan URL butuh persetujuan: tambahkan --i-own-this bila Anda pemilik aplikasi atau punya izin.");
    try {
      const { scanUrlLocal } = await import("./url.js");
      summary = await scanUrlLocal(positionals[0], { consent: true, offline: values.offline ?? false });
    } catch (err) {
      if (isTargetRejected(err)) throw new UsageError((err as Error).message);
      throw err;
    }
  }

  const result = toScanResult(summary, started);
  const color = !io.env["NO_COLOR"] && io.env["FORCE_COLOR"] !== "0" && !values.output;
  const render = (f: string) => (f === "json" ? JSON.stringify(result, null, 2) : f === "sarif" ? JSON.stringify(toSarif(result), null, 2) : formatPretty(result, color));
  if (values.output) {
    for (const f of formats) {
      const file = formats.length === 1 ? values.output : `${values.output}.${f === "pretty" ? "txt" : f}`;
      writeFileSync(file, render(f) + "\n");
      io.stderr(`✔ ${f} → ${file}\n`);
    }
    if (!formats.includes("pretty")) io.stdout(`Nilai ${result.score?.grade} · Kritis ${result.counts.critical} · Tinggi ${result.counts.high} · Sedang ${result.counts.medium} · Rendah ${result.counts.low}\n`);
  } else {
    io.stdout(render(formats[0] as string) + "\n");
  }
  return exitCode(summary, failOn);
}

/** Titik masuk CLI. Mengembalikan kode keluar (tidak memanggil process.exit, supaya bisa diuji). */
export async function main(argv: string[], io: Io): Promise<number> {
  const [cmd, ...rest] = argv;
  try {
    switch (cmd) {
      case "scan":
        return await runScan("repo", rest, io);
      case "scan-url":
        return await runScan("url", rest, io);
      case "mcp": {
        const { runMcpStdio } = await import("./mcp.js");
        await runMcpStdio();
        return await new Promise<number>(() => {}); // berjalan sampai stdin ditutup
      }
      case "ui": {
        const { startUi } = await import("./ui.js");
        return await startUi(rest, io);
      }
      case "rules":
        if (rest[0] !== "list") throw new UsageError("Pakai: vibeguard rules list");
        for (const [id, m] of Object.entries(RULE_META)) io.stdout(`${id.padEnd(12)} ${m.owasp.join(",").padEnd(22)} ${m.title}\n`);
        return 0;
      case "version":
      case "--version":
      case "-v":
        io.stdout(`vibeguard ${VERSION} (aturan 1.0, skor 1.0)\n`);
        return 0;
      case undefined:
      case "help":
      case "--help":
      case "-h":
        io.stdout(HELP);
        return cmd === undefined ? 3 : 0;
      default:
        throw new UsageError(`Perintah tidak dikenal: ${cmd}\n\n${HELP}`);
    }
  } catch (err) {
    if (err instanceof UsageError || (err as { code?: string }).code?.startsWith("ERR_PARSE_ARGS")) {
      io.stderr(`✖ ${(err as Error).message}\n`);
      return 3;
    }
    io.stderr(`✖ Galat internal: ${(err as Error).message}\n`);
    return 4;
  }
}
