# Kebijakan Keamanan

VibeGuard adalah alat keamanan, jadi celah di VibeGuard sendiri kami tanggapi serius.

## Melaporkan celah
**Jangan buka issue publik untuk celah keamanan.** Laporkan secara privat lewat
[GitHub private vulnerability reporting](https://github.com/sakeeo/vibeguard/security/advisories/new)
(tab **Security → Report a vulnerability**).

Sertakan:
- versi/commit VibeGuard dan cara menjalankannya (dashboard, CLI, MCP);
- langkah reproduksi minimal dan dampaknya;
- apakah celah sudah diketahui pihak lain.

Kami berusaha mengonfirmasi laporan dalam 7 hari dan memberi kabar perkembangan perbaikan. Ini proyek sukarela/portofolio, sehingga tidak ada SLA atau bug bounty. Kami akan mencantumkan nama pelapor di catatan rilis bila diizinkan.

## Cakupan
Termasuk:
- dashboard lokal (`apps/web`): bypass proteksi Host/token/Origin, XSS dari konten target;
- worker & pengumpul halaman: SSRF (akses jaringan internal/metadata cloud), request selain GET/HEAD ke target;
- penyimpanan kredensial Supabase dan kebocoran secret/isi data target ke database, log, ekspor, atau LLM;
- MCP server: prompt injection yang lolos penyaringan, tool yang bisa mengubah sesuatu;
- rantai pasok rilis npm.

Di luar cakupan: temuan pada aplikasi pihak ketiga yang Anda pindai dengan VibeGuard (laporkan ke pemiliknya), serangan yang butuh akses penuh ke mesin pengguna, dan peringatan palsu aturan (buka issue biasa dengan template "Peringatan palsu").

## Versi yang didukung
Hanya rilis terbaru di cabang `main`.

## Pemakaian yang bertanggung jawab
Pindai hanya aplikasi milik Anda atau yang Anda punya izin tertulis untuk memindainya. Lihat bagian *Etika pemakaian* di README.
