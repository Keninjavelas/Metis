import type { Metadata, Viewport } from "next";

import { Providers } from "@/components/providers";
import { AppShell } from "@/components/app-shell";
import "./globals.css";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";
const apiOrigin = (() => {
  try {
    return new URL(apiBaseUrl).origin;
  } catch {
    return apiBaseUrl;
  }
})();

// Start the workspace request while the route's JavaScript is still downloading.
// The consumed promise lives only in memory, and is ignored if the stored
// session changes before React mounts.
const bootPrefetchScript = `(function(){try{
var parts=location.pathname.split('/');
if(parts.length<3||parts[1]!=='projects'||!parts[2])return;
var saved=localStorage.getItem('metis_auth');if(!saved)return;
var token=null;try{token=JSON.parse(saved).access_token}catch(e){return}
if(!token)return;
var api=${JSON.stringify(apiBaseUrl)};
var headers={Authorization:'Bearer '+token};
var id=decodeURIComponent(parts[2]);
function load(path,slot){return fetch(api+path,{headers:headers,cache:'no-store'}).then(function(response){if(!response.ok)throw new Error('prefetch');return response.json()}).then(function(data){var b=window.__METIS_BOOT__;if(b)b[slot]=data;return data})}
var boot=window.__METIS_BOOT__={token:token,projectId:id,project:load('/projects/'+encodeURIComponent(id),'projectData')};
boot.project.catch(function(){});
function loadRun(runId){if(!runId)return;boot.runId=runId;boot.run=load('/workflow-runs/'+encodeURIComponent(runId),'runData');boot.run.catch(function(){})}
var runId=new URLSearchParams(location.search).get('run');
if(runId){loadRun(runId)}else{boot.project.then(function(project){var runs=project&&project.workflow_runs;if(runs&&runs.length)loadRun(runs[0].id)}).catch(function(){})}
}catch(e){}})();`;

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
        <link rel="preconnect" href={apiOrigin} crossOrigin="anonymous" />
        <link rel="dns-prefetch" href={apiOrigin} />
        <script dangerouslySetInnerHTML={{ __html: bootPrefetchScript }} />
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
