import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = { title: "VibeGuard (lokal)", description: "Scanner keamanan lokal untuk aplikasi buatan AI", robots: { index: false } };

export default function RootLayout({ children }: { children: ReactNode }) {
  const port = process.env["VIBEGUARD_PORT"] ?? "4317";
  return (
    <html lang="id" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>
        <a className="skip" href="#konten">Lompat ke konten</a>
        <header className="nav">
          <Link href="/" className="logo">◆ VibeGuard</Link>
          <span className="local mono">lokal · 127.0.0.1:{port}</span>
          <Link href="/demo" className="navlink">Contoh laporan</Link>
          <Link href="/settings" className="navlink">Pengaturan</Link>
        </header>
        <main id="konten" className="wrap">{children}</main>
      </body>
    </html>
  );
}
