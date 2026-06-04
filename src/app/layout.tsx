import type { Metadata } from "next";
import { Geist_Mono, Press_Start_2P } from "next/font/google";
import "./globals.css";

const geistMono = Geist_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  display: "swap",
  preload: true,
});

const pressStart = Press_Start_2P({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-pixel",
  display: "swap",
  preload: true,
});

export const metadata: Metadata = {
  title: "DEVIL DEALER BANK",
  description: "Devil Dealer Bank — hesap stok yönetim paneli",
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#0B0E17",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="tr"
      className={`${geistMono.variable} ${pressStart.variable} antialiased`}
      style={{ width: '100%' }}
    >
      <body style={{ overflowX: 'hidden', minHeight: '100vh', width: '100%', margin: 0, padding: 0 }}>{children}</body>
    </html>
  );
}
