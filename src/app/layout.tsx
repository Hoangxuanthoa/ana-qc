import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ANA QC — Artex Nam An",
  description: "App kiểm hàng QC — Artex Nam An",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "ANA QC", statusBarStyle: "black-translucent" },
  icons: { icon: "/icon-192.png", apple: "/icon-192.png" },
};

// Giống bản mẫu: khoá zoom để thao tác chụp ảnh không bị phóng to nhầm,
// và tràn màn hình trên iPhone (viewport-fit=cover).
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#1f2a24",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
