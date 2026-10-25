import type { Metadata, Viewport } from "next";

import { Providers } from "@/components/providers";
import { AppShell } from "@/components/app-shell";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "https://web-five-silk-59.vercel.app"),
  title: {
    default: "Metis — Architecture, considered.",
    template: "%s · Metis",
  },
  description:
    "Metis turns requirements into validated architecture — reviewed, traceable, and ready for the room where decisions get made.",
  applicationName: "Metis",
  openGraph: {
    type: "website",
    siteName: "Metis",
    title: "Metis — Architecture, considered.",
    description:
      "Turn requirements into reviewed architecture, with risks, costs, and delivery evidence attached to every decision.",
  },
  twitter: {
    card: "summary",
    title: "Metis — Architecture, considered.",
    description:
      "Turn requirements into reviewed architecture, with risks, costs, and delivery evidence attached to every decision.",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#faf8f3",
  colorScheme: "light dark",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="paradigm-synthesis" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <link
          rel="preload"
          href="/fonts/space-grotesk-latin.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/fraunces-latin-normal.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var t=localStorage.getItem('metis_theme')||'light';document.documentElement.classList.toggle('dark',t==='dark');document.documentElement.style.colorScheme=t;}catch(e){}})();",
          }}
        />
      </head>
      <body className="bg-background text-foreground antialiased selection:bg-primary selection:text-primary-foreground">
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
