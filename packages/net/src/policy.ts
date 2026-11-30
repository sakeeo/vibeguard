import { BlockList, isIP } from "node:net";

/**
 * Kebijakan anti-SSRF (ADR-0004): alamat yang tidak boleh dihubungi worker.
 * Gagal tertutup: input yang tidak bisa dipahami dianggap terblokir.
 */
const blocked = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8], // "this network"
  ["10.0.0.0", 8],
  ["100.64.0.0", 10], // CGNAT
  ["127.0.0.0", 8],
  ["169.254.0.0", 16], // link-local + metadata cloud
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved + broadcast
] as const) {
  blocked.addSubnet(net, prefix, "ipv4");
}
for (const [net, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["::", 96], // IPv4-compatible (usang)
  ["100::", 64], // discard
  ["2001::", 32], // Teredo
  ["2001:db8::", 32], // dokumentasi
  ["2002::", 16], // 6to4 (bisa membungkus IPv4 privat)
  ["fc00::", 7], // unique local (termasuk fd00:ec2::254 metadata AWS)
  ["fe80::", 10], // link-local
  ["ff00::", 8], // multicast
] as const) {
  blocked.addSubnet(net, prefix, "ipv6");
}

/** Perluas IPv6 menjadi 8 hextet angka. */
function expandV6(ip: string): number[] | undefined {
  let addr = ip.toLowerCase().split("%")[0] ?? "";
  // ekor IPv4 bertitik (mis. ::ffff:1.2.3.4) → dua hextet
  const v4Tail = /(\d+\.\d+\.\d+\.\d+)$/.exec(addr);
  if (v4Tail?.[1]) {
    const o = v4Tail[1].split(".").map(Number);
    addr = addr.replace(v4Tail[1], `${(((o[0] ?? 0) << 8) | (o[1] ?? 0)).toString(16)}:${(((o[2] ?? 0) << 8) | (o[3] ?? 0)).toString(16)}`);
  }
  const [head = "", tail] = addr.split("::");
  const h = head ? head.split(":") : [];
  const t = tail !== undefined && tail !== "" ? tail.split(":") : [];
  const fill = tail === undefined ? 0 : 8 - h.length - t.length;
  const parts = [...h, ...Array<string>(fill).fill("0"), ...t].map((x) => parseInt(x, 16));
  return parts.length === 8 && parts.every((n) => Number.isInteger(n) && n >= 0 && n <= 0xffff) ? parts : undefined;
}

function embeddedV4(parts: number[]): string {
  const [a = 0, b = 0] = parts.slice(6);
  return `${a >> 8}.${a & 0xff}.${b >> 8}.${b & 0xff}`;
}

export function isBlockedAddress(ip: string): boolean {
  const family = isIP(ip);
  if (family === 4) return blocked.check(ip, "ipv4");
  if (family !== 6) return true;
  const parts = expandV6(ip);
  if (!parts) return true;
  const isMapped = parts.slice(0, 5).every((x) => x === 0) && parts[5] === 0xffff; // ::ffff:a.b.c.d
  const isNat64 = parts[0] === 0x64 && parts[1] === 0xff9b && parts.slice(2, 6).every((x) => x === 0); // 64:ff9b::/96
  if (isMapped || isNat64) return blocked.check(embeddedV4(parts), "ipv4");
  return blocked.check(parts.map((x) => x.toString(16)).join(":"), "ipv6");
}

const BLOCKED_SUFFIXES = [".localhost", ".local", ".internal", ".home.arpa", ".lan"];

export class TargetRejectedError extends Error {
  constructor(reason: string) {
    super(`URL target ditolak: ${reason}`);
    this.name = "TargetRejectedError";
  }
}

/**
 * Cek galat penolakan target tanpa `instanceof`: saat kode di-bundle (mis. Next.js) kelas yang sama
 * bisa termuat dua kali sehingga `instanceof` gagal.
 */
export function isTargetRejected(err: unknown): err is TargetRejectedError {
  return err instanceof Error && err.name === "TargetRejectedError";
}

/** Validasi URL target scan pasif: http/https, port 80/443, tanpa kredensial, bukan host/IP internal. */
export function validateTargetUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new TargetRejectedError("bukan URL yang valid");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new TargetRejectedError("hanya http/https");
  if (url.port !== "" && url.port !== "80" && url.port !== "443") throw new TargetRejectedError("hanya port 80/443");
  if (url.username || url.password) throw new TargetRejectedError("URL tidak boleh berisi kredensial");
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!host) throw new TargetRejectedError("host kosong");
  if (host === "localhost" || BLOCKED_SUFFIXES.some((s) => host.endsWith(s))) {
    throw new TargetRejectedError("host internal");
  }
  const literal = host.startsWith("[") ? host.slice(1, -1) : host;
  if (isIP(literal) && isBlockedAddress(literal)) throw new TargetRejectedError("alamat IP internal/terlarang");
  url.hash = "";
  return url;
}
