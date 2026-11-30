// Generate tipe TypeScript dari JSON Schema (sumber kebenaran). Jalankan: pnpm gen:types
import { readFile, writeFile } from "node:fs/promises";
import { compile } from "json-schema-to-typescript";

const root = new URL("../", import.meta.url);
const finding = JSON.parse(await readFile(new URL("schema/finding.schema.json", root), "utf8"));
const scan = JSON.parse(await readFile(new URL("schema/scan-result.schema.json", root), "utf8"));

const opts = { bannerComment: "", additionalProperties: false, format: true, declareExternallyReferenced: false };
const findingTs = await compile(finding, "Finding", opts);
// ScanResult merujuk Finding lewat $id; ganti dengan tipe Finding yang sudah ada.
const scanForTs = structuredClone(scan);
scanForTs.properties.findings = { type: "array", items: { tsType: "Finding" } };
const scanTs = await compile(scanForTs, "ScanResult", opts);

const banner = "/* eslint-disable */\n// FILE HASIL GENERATE — jangan diubah manual. Sumber: packages/core/schema/*.schema.json\n\n";
await writeFile(new URL("src/schema/types.gen.ts", root), banner + findingTs + "\n" + scanTs);
console.log("✔ src/schema/types.gen.ts diperbarui");
