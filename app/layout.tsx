import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import "./globals.css";

export const metadata: Metadata = {
  title: "Book Cricket — Flip a page. Make some runs.",
  description:
    "The classroom classic, rebuilt for fast one-handed play. Pick a book and start flipping.",
  icons: { icon: "/favicon.svg", shortcut: "/favicon.svg" },
};

export const viewport: Viewport = {
  themeColor: "#744326",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const requestHeaders = await headers();
  const rawHost = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost";
  const host = /^[a-z0-9.-]+(?::\d+)?$/i.test(rawHost) ? rawHost : "localhost";
  const forwardedProto = requestHeaders.get("x-forwarded-proto");
  const protocol = forwardedProto === "http" || forwardedProto === "https" ? forwardedProto : host.startsWith("localhost") ? "http" : "https";
  const imageUrl = `${protocol}://${host}/og.png`;
  return (
    <html lang="en">
      <head>
        {/* Both are on screen before anything else is: the masthead and the
            name label on every book. The Devanagari face is not preloaded —
            only the Hindi textbook ever asks for it. */}
        <link rel="preload" href="/fonts/anton.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/patrick-hand.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <meta property="og:title" content="Book Cricket — Flip a page. Make some runs." />
        <meta property="og:description" content="The classroom classic, rebuilt for fast one-handed play." />
        <meta property="og:type" content="website" />
        <meta property="og:image" content={imageUrl} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:image" content={imageUrl} />
      </head>
      <body>{children}</body>
    </html>
  );
}
