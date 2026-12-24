import type { Metadata } from "next";
import { Geist_Mono, Press_Start_2P } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";
import "./workspace.css";
import "./content.css";
import "./mail.css";
import "./sales-agent.css";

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
      {/* clip: hidden, yapışkan üst çubuğu bozan ayrı bir kaydırma alanı açar */}
      <body style={{ overflowX: 'clip', minHeight: '100dvh', width: '100%', margin: 0, padding: 0 }}>
        {children}
        <Toaster
          theme="dark"
          position="bottom-left"
          toastOptions={{
            style: { background: '#1A1E2D', border: '1px solid var(--dim-fg)', color: 'var(--text)', borderRadius: 6 },
            actionButtonStyle: { background: 'var(--purple-dim)', color: 'var(--purple-text)', fontWeight: 600 },
          }}
        />
      </body>
    </html>
  );
}
