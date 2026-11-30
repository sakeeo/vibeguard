import { buildSarif } from "@vibeguard/core";
import { getScanResult } from "@vibeguard/worker";
import { problem } from "../../../../../lib/api";
import { getContext } from "../../../../../lib/context";
import { renderReportHtml } from "../../../../../lib/present";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string; format: string }> }) {
  const { id, format } = await params;
  const { db } = getContext();
  if (!db.prepare("select 1 from scans where id = ?").get(id)) return problem(404, "Scan tidak ditemukan");
  const result = getScanResult(db, id);
  const name = `vibeguard-${id}`;
  const download = (body: string, type: string, ext: string) =>
    new Response(body, { headers: { "content-type": type, "content-disposition": `attachment; filename="${name}.${ext}"`, "x-content-type-options": "nosniff" } });
  if (format === "json") return download(JSON.stringify(result, null, 2), "application/json", "json");
  if (format === "sarif") return download(JSON.stringify(buildSarif(result, { toolVersion: "0.1.0" }), null, 2), "application/sarif+json", "sarif");
  if (format === "html") return download(renderReportHtml(result), "text/html; charset=utf-8", "html");
  return problem(404, "Format tidak dikenal", "Gunakan html, json, atau sarif.");
}
