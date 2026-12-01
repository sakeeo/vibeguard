import { maskSecret } from "@vibeguard/core";
import { llmConfigFromEnv } from "@vibeguard/worker";
import { listIntegrations } from "@vibeguard/supabase";
import { DeleteAll } from "../../components/DeleteAll";
import { SupabaseIntegrations } from "../../components/SupabaseIntegrations";
import { getContext } from "../../lib/context";

export const dynamic = "force-dynamic";

export default function Settings() {
  const ctx = getContext();
  const llm = llmConfigFromEnv();
  const count = (ctx.db.prepare("select count(*) n from scans").get() as { n: number }).n;
  return (
    <div className="narrow">
      <h1>Pengaturan</h1>

      <h2>Penjelasan AI (opsional)</h2>
      <div className="card">
        {llm ? (
          <p>Aktif · <span className="mono">{new URL(llm.baseUrl).host}</span> · model <span className="mono">{llm.model}</span> · kunci <span className="mono">{maskSecret(llm.apiKey)}</span></p>
        ) : (
          <p>Tidak aktif — penjelasan memakai template bawaan. Semua fitur tetap jalan.</p>
        )}
        <p className="muted">Isi <code>LLM_BASE_URL</code>, <code>LLM_API_KEY</code>, dan <code>LLM_MODEL</code> di file <code>.env</code> (endpoint kompatibel OpenAI: DeepSeek, OpenAI, atau Ollama lokal), lalu jalankan ulang. Yang dikirim hanya data aturan generik — tanpa URL, bukti, atau secret.</p>
      </div>

      <h2>Supabase (opsional)</h2>
      <div className="card">
        <SupabaseIntegrations items={listIntegrations(ctx.db).map((i) => ({ id: i.id, ref: i.external_ref, createdAt: i.created_at, revoked: i.revoked_at !== null }))} />
      </div>

      <h2>Browser pemindai</h2>
      <div className="card">
        {ctx.browser?.missing ? (
          <p className="warn">
            Chromium belum terpasang, jadi scan URL belum bisa dijalankan. Jalankan sekali di terminal: <code>npx @muhammadlim/vibeguard install-browser</code> (di Linux tambahkan <code>--with-deps</code> bila pustaka sistem belum ada). Tidak perlu restart.
          </p>
        ) : (
          <p>
            Sandbox Chromium:{" "}
            {ctx.browser === undefined ? "belum dijalankan" : ctx.browser.sandboxed ? "aktif" : "tidak tersedia di sistem ini"}
          </p>
        )}
        <p className="muted">Sandbox adalah lapisan tambahan bila halaman target memuat exploit browser. Semua request browser tetap lewat filter anti-SSRF. Paksa dengan <code>VIBEGUARD_CHROMIUM_SANDBOX=1</code> (gagal bila tidak didukung).</p>
      </div>

      <h2>Kunci enkripsi</h2>
      <div className="card">
        <p>
          Sumber kunci:{" "}
          <span className="mono">
            {ctx.secretKey.id === "keychain"
              ? "keychain OS"
              : ctx.secretKey.id === "env"
                ? "variabel lingkungan VIBEGUARD_SECRET_KEY"
                : "file secret.key"}
          </span>
        </p>
        {ctx.secretKey.warning ? (
          <p className="warn">{ctx.secretKey.warning}</p>
        ) : (
          <p className="muted">Kunci terpisah dari data, jadi menyalin folder data tidak membawa kuncinya. Kredensial Supabase tetap terenkripsi AES-256-GCM.</p>
        )}
        {ctx.secretKey.id !== "keychain" && ctx.secretKey.id !== "env" ? (
          <p className="muted">Di Linux, pasang GNOME Keyring atau KWallet agar kunci otomatis dipindah ke Secret Service saat dashboard dinyalakan berikutnya.</p>
        ) : null}
      </div>

      <h2>Data</h2>
      <div className="card">
        <p>{count} scan tersimpan di <span className="mono path">{ctx.dbFile}</span>. Masa simpan 90 hari, dihapus otomatis.</p>
        <DeleteAll />
        <p className="muted">Log audit tidak ikut dihapus (catatan aksi, tanpa isi data target).</p>
      </div>
    </div>
  );
}
