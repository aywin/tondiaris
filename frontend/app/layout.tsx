import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Lora } from "next/font/google";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

const lora = Lora({
  subsets: ["latin"],
  variable: "--font-lora",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Tondiaris — Rédaction académique IA",
  description:
    "Plateforme de rédaction de documents académiques et professionnels pour l'Afrique de l'Ouest — rapports, PFE, mémoires, soutenances.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${jakarta.variable} ${lora.variable}`}>
      <body className="h-screen overflow-hidden antialiased">
        {children}
      </body>
    </html>
  );
}
