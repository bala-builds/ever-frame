import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Everframe Admin — Operations Console",
  description: "Global platform management, moderation, operations, and audited controls.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
