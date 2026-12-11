import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "./providers";
import { InstallSheet } from "./install-sheet";

export const metadata: Metadata = {
  title: "Lumio — آمادگی کانگورو",
  description: "برنامه آمادگی برای آزمون کانگورو — ویژه دانش‌آموزان ایرانی",
  manifest: "/manifest.webmanifest",
  icons: { apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "لومیو" },
};

export const viewport: Viewport = { themeColor: "#F59E0B" };

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fa" dir="rtl" className="h-full">
      <body className="min-h-full flex flex-col">
        {/* Never run over plain http: passwords would travel unencrypted. */}
        <script dangerouslySetInnerHTML={{ __html: "if(location.protocol==='http:'&&/(^|\\.)tichikids\\.ir$/.test(location.hostname))location.replace('https:'+location.href.slice(5))" }} />
        <Providers>{children}</Providers>
        <InstallSheet />
      </body>
    </html>
  );
}
