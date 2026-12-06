import type { Metadata, Viewport } from "next";
import { APP_TITLE } from "@/lib/app-info";
import "./globals.css";

export const metadata: Metadata = {
  title: APP_TITLE,
  description:
    "Restore, upscale and re-detail images to 4K with faithful and creative engines, batch queues and 300 DPI print export.",
};

export const viewport: Viewport = {
  themeColor: "#07070a",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="h-full overflow-hidden bg-ink-950 font-sans text-zinc-100 antialiased">
        {children}
      </body>
    </html>
  );
}
