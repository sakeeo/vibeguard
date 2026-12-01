# vibeguard

Scanner keamanan **lokal** untuk aplikasi buatan AI (Lovable, Bolt, Cursor, v0, …). Kode Anda tidak diunggah ke mana pun.

```bash
npx @muhammadlim/vibeguard scan .                                  # pindai folder proyek
npx @muhammadlim/vibeguard scan . --format sarif --output hasil    # SARIF untuk GitHub Code Scanning
npx @muhammadlim/vibeguard scan-url https://app-anda.vercel.app --i-own-this
```

**Yang diperiksa di repo:** secret di kode (Stripe, Midtrans, Xendit, AWS, OpenAI, …), kunci `service_role` Supabase di file klien, webhook Midtrans/Xendit/DOKU tanpa validasi tanda tangan, status lunas yang diambil dari parameter URL, endpoint AI tanpa login/rate limit, dan dependensi bercelah lewat [OSV](https://osv.dev). Yang dikirim ke OSV hanya nama dan versi paket.

**Yang diperiksa di URL (mode pasif, GET/HEAD, 1 req/detik, alamat internal diblokir):** tabel Supabase/Firebase yang terbaca tanpa login, secret di bundle JavaScript, header keamanan, CORS, source map, cookie sesi, library JS bercelah, dan stack trace. Saat pertama dipakai, `scan-url` butuh Chromium headless: `npx playwright-core install chromium-headless-shell`.

| Opsi | Arti |
| :--- | :--- |
| `--format pretty\|json\|sarif` | Bisa diulang; beberapa format butuh `--output` |
| `--fail-on critical\|high\|medium\|low\|none` | Ambang kode keluar (default `high`) |
| `--offline` | Lewati cek dependensi (tanpa jaringan) |

Kode keluar: `0` aman · `1` ada temuan ≥ ambang · `2` parsial · `3` salah pemakaian · `4` galat internal. Temuan yang bukan masalah: tambahkan fingerprint-nya ke `.vibeguardignore`.

## MCP (Cursor, Claude Desktop, …)
```json
{ "mcpServers": { "vibeguard": { "command": "npx", "args": ["-y", "@muhammadlim/vibeguard", "mcp"] } } }
```
Tool (semua hanya baca): `scan_path`, `scan_url` (wajib `i_own_this: true`), `list_rules`. Output dibungkus sebagai data tidak tepercaya.

## Etika
Pindai hanya aplikasi milik Anda atau yang Anda punya izin tertulis untuk memindainya.

Dashboard lokal, integrasi Supabase, dan dokumentasi lengkap ada di [github.com/sakeeo/vibeguard](https://github.com/sakeeo/vibeguard). Lisensi Apache-2.0.
