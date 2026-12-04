import type { Metadata } from "next";
import { Suspense } from "react";
import { Inter, JetBrains_Mono } from "next/font/google";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";
import { LiveProvider } from "@/lib/live";
import Shell from "@/components/Shell";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const mono = JetBrains_Mono({ variable: "--font-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Cygnex · Transport, in sync",
  description: "Intelligent Transport Management System: live fleet, dispatch, ticketing, video safety AI, depot and commuter operations.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${mono.variable} antialiased`}>
      <body>
        <LiveProvider>
          <Shell>
            <Suspense fallback={<div className="p-6 text-[13px] text-mute">Loading…</div>}>{children}</Suspense>
          </Shell>
        </LiveProvider>
      </body>
    </html>
  );
}
