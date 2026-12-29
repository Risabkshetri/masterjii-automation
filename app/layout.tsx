import type { Metadata } from "next";
import { Fraunces, Outfit } from "next/font/google";
import "./globals.css";

const outfit = Outfit({ subsets: ["latin"], variable: "--font-outfit" });
const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", style: ["normal", "italic"], axes: ["opsz"] });

export const metadata: Metadata = {
  title: "Joota Masterji · AI creator for Frido",
  description: "An AI cobbler who turns foot-pain comments into the right Frido insole, in Hinglish, over Instagram DM.",
  icons: { icon: "/masterji-avatar.jpg" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${outfit.variable} ${fraunces.variable}`}>
      <body>{children}</body>
    </html>
  );
}
