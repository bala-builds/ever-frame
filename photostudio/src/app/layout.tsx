import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Everframe Studio — Event Photography Delivery",
  description: "Upload once, share an event QR code, and deliver fast mobile-first photo galleries.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
