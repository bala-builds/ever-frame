import type { Metadata, Viewport } from "next";
import { PwaRegister } from "@/components/PwaRegister";
import { PwaInstallBanner } from "@/components/PwaInstallBanner";
import "./globals.css";

export const metadata: Metadata = {
  title: "Everframe Studio — Event Photography Delivery",
  description: "Upload once, share an event QR code, and deliver fast mobile-first photo galleries.",
  applicationName: "Everframe",
  appleWebApp: {
    capable: true,
    title: "Everframe",
    statusBarStyle: "default",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0e4332",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <PwaRegister />
        {children}
        <PwaInstallBanner />
      </body>
    </html>
  );
}
