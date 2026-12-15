import type { Metadata, Viewport } from "next";
import { Geist, Outfit } from "next/font/google";
import "./globals.css";

// Geist for the admin UI, Outfit for the big draw screen.
const geist = Geist({ variable: "--font-sans", subsets: ["latin"] });
const outfit = Outfit({ variable: "--font-outfit", subsets: ["latin"], weight: ["500", "600", "700", "800", "900"] });

export const metadata: Metadata = {
  title: { default: "CFC Raffle Draw", template: "%s · CFC Raffle Draw" },
  description: "The CFC raffle draw.",
};

export const viewport: Viewport = { themeColor: "#1d4ed8" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geist.variable} ${outfit.variable}`}>
      <body className="antialiased">{children}</body>
    </html>
  );
}
