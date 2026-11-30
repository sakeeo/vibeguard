# ADR-0004: Isolasi worker dan anti-SSRF
- **Status:** Usulan

## Konteks
Pengguna bebas memasukkan URL apa saja. Akibatnya, worker bisa disalahgunakan untuk:
- mengakses jaringan internal atau metadata cloud (`169.254.169.254`), yaitu serangan SSRF;
- menyerang pihak ketiga.

Selain itu, halaman yang dipindai bisa berisi kode berbahaya untuk Playwright.

## Keputusan
**Validasi URL**
- Hanya `http` dan `https`, port 80/443.
- DNS di-resolve sekali, lalu sistem menolak alamat privat, loopback, link-local, dan metadata cloud, baik IPv4 maupun IPv6.
- IP hasil resolve tadi yang dipakai untuk koneksi (*pin IP*), sehingga mencegah DNS rebinding.
- Setiap redirect divalidasi ulang dengan aturan yang sama.

**Egress**
- Semua lalu lintas keluar dari worker lewat egress proxy yang menerapkan aturan di atas.

**Container**
- Berjalan sebagai non-root dengan filesystem read-only.
- Tanpa kredensial cloud.
- Ada batas CPU, memori, dan waktu.
- Workspace sementara dihapus setelah job selesai.

**Playwright**
- Unduhan dinonaktifkan.
- Request non-GET diblokir.
- Ada batas ukuran respons.

**Batas laju**
- Maksimal 1 request per detik per domain (NFR-04).
- Ada kuota per akun dan per IP.

## Konsekuensi
Aplikasi target yang berjalan di localhost atau jaringan privat tidak bisa dipindai dari web. Untuk kasus itu, pengguna memakai CLI.
