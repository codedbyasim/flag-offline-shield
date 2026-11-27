import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
});

export const metadata: Metadata = {
  title: "Flag Offline Shield — Flagsmith Resilience Control Room",
  description:
    "End-to-end Flagsmith Agent Skill & Control Room for offline fallback auditing, drift detection, human-approved snapshot syncing, and low-token CLI execution.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable} dark`}>
      <body className="min-h-screen bg-[#0B0F19] font-sans text-slate-100 antialiased selection:bg-[#6366F1]/30 selection:text-white">
        {children}
      </body>
    </html>
  );
}
