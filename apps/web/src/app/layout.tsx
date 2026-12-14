import type { Metadata } from "next";
import { AppProvider } from "@/components/AppContext";
import "./globals.css";

export const metadata: Metadata = {
  title: "Signalboard · Customer feedback SaaS (EN · PT · ES)",
  description:
    "Multi-tenant customer feedback SaaS: boards, votes, comments, public roadmap, roles and plans. Next.js, TypeScript, Fastify and PostgreSQL with row-level security.",
};

// Applies the saved theme before the first paint, and hides the page for a moment
// when the saved or browser language is not English, so the text doesn't flash.
const bootScript = `(function(){var h=document.documentElement;try{var t=localStorage.getItem("theme");var d=t?t==="dark":window.matchMedia("(prefers-color-scheme: dark)").matches;h.classList.toggle("dark",d);var l=localStorage.getItem("signalboard.lang")||(navigator.language||"en").slice(0,2).toLowerCase();if(l==="pt"||l==="es"){h.setAttribute("data-pending","");setTimeout(function(){h.removeAttribute("data-pending")},1500)}}catch(e){}})()`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body>
        <AppProvider>{children}</AppProvider>
      </body>
    </html>
  );
}
