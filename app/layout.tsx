import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Exhume",
  description: "Bring dead patents back to life",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
