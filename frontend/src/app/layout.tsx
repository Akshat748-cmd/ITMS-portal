import type { Metadata } from "next";
import Script from "next/script";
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
    // Extensions and the saved-theme initializer can alter root attributes before hydration.
    <html lang="en" className={`${inter.variable} ${mono.variable} antialiased`} suppressHydrationWarning>
      <head>
        <Script strategy="beforeInteractive" id="theme-init" dangerouslySetInnerHTML={{ __html: 'try{document.documentElement.classList.toggle("dark",localStorage.getItem("itms-theme")==="dark")}catch{}' }} />
      </head>
      <body>
        <Suspense fallback={<div className="p-6 text-[13px] text-mute">Loading…</div>}>
          <LiveProvider>
            <Shell>{children}</Shell>
          </LiveProvider>
        </Suspense>
      </body>
    </html>
  );
}
