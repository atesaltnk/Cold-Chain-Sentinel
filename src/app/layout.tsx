import "./globals.css";
import type { Metadata } from "next";
import { Nav } from "@/components/Nav";

export const metadata: Metadata = {
  title: "Cold-Chain Sentinel",
  description:
    "Sensor-to-cloud cold-chain monitoring with real-time anomaly detection."
};

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="grid-bg min-h-screen">
        <Nav />
        <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">{children}</main>
        <footer className="max-w-7xl mx-auto px-4 sm:px-6 py-10 text-xs text-slate-400/80">
          Cold-Chain Sentinel · sensor-to-cloud monitoring · built as a weekly
          engineering portfolio project
        </footer>
      </body>
    </html>
  );
}
