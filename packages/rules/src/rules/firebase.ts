import type { RawFinding } from "@vibeguard/scanner";
import { finding } from "../meta.js";
import type { WebRule } from "../types.js";
import { countJsonArray, PII_NAME, sources, unique } from "../util.js";

const MAX_COLLECTIONS = 15;

function grab(text: string, key: string): string[] {
  return unique([...text.matchAll(new RegExp(`${key}\\s*:\\s*["'\`]([^"'\`]+)["'\`]`, "g"))].map((m) => m[1] as string));
}

/** VG-FB-001 / VG-FB-002: Realtime DB, Firestore, Storage yang terbuka untuk anonim. Body dibuang setelah dihitung. */
export const firebaseRule: WebRule = {
  id: "VG-FB-001",
  async run({ page, fetch }) {
    const text = sources(page).map((s) => s.content).join("\n");
    const out: RawFinding[] = [];

    for (const db of grab(text, "databaseURL").filter((u) => /^https:\/\/[a-z0-9-]+\.(firebaseio\.com|[a-z0-9-]+\.firebasedatabase\.app)\/?$/.test(u))) {
      const url = `${db.replace(/\/$/, "")}/.json?shallow=true`;
      const res = await fetch(url).catch(() => undefined);
      const body = res?.body?.toString("utf8").trim();
      if (res?.status === 200 && body && body !== "null") {
        out.push(finding("VG-FB-001", { severity: "critical", location: { url: db }, evidence: "Realtime Database: GET .json tanpa login → 200 berisi data (isi tidak disimpan)" }));
      }
    }

    const projectIds = grab(text, "projectId").filter((p) => /^[a-z0-9-]{4,40}$/.test(p));
    const collections = unique([
      ...[...text.matchAll(/collection\(\s*[A-Za-z_$][\w$]*\s*,\s*["'`]([A-Za-z0-9_-]{1,100})["'`]/g)].map((m) => m[1] as string),
      ...[...text.matchAll(/\.collection\(\s*["'`]([A-Za-z0-9_-]{1,100})["'`]\s*\)/g)].map((m) => m[1] as string),
    ]).slice(0, MAX_COLLECTIONS);
    for (const pid of projectIds) {
      for (const col of collections) {
        const url = `https://firestore.googleapis.com/v1/projects/${pid}/databases/(default)/documents/${encodeURIComponent(col)}?pageSize=1&mask.fieldPaths=__name__`;
        const res = await fetch(url).catch(() => undefined);
        if (res?.status !== 200) continue;
        if (countJsonArray(res.body, "documents") > 0) {
          out.push(
            finding("VG-FB-001", {
              severity: PII_NAME.test(col) ? "critical" : "high",
              location: { url: `https://firestore.googleapis.com/v1/projects/${pid}/databases/(default)/documents/${col}`, dbObject: `firestore:${col}` },
              evidence: "Firestore: koleksi terbaca tanpa login (isi tidak disimpan)",
              title: `Siapa pun bisa membaca koleksi Firestore ${col}`,
            }),
          );
        }
      }
    }

    for (const bucket of grab(text, "storageBucket").filter((b) => /^[a-z0-9.-]+\.(appspot\.com|firebasestorage\.app)$/.test(b))) {
      const url = `https://firebasestorage.googleapis.com/v0/b/${bucket}/o?maxResults=1`;
      const res = await fetch(url).catch(() => undefined);
      if (res?.status !== 200) continue;
      if (countJsonArray(res.body, "items") > 0) {
        out.push(finding("VG-FB-002", { severity: "high", location: { url: `https://firebasestorage.googleapis.com/v0/b/${bucket}/o` }, evidence: "Storage: daftar objek terbuka tanpa login (nama objek tidak disimpan)" }));
      }
    }
    return out;
  },
};
