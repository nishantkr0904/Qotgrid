import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Qotgrid — Vendor RFQ & Bid Comparison Portal",
  description: "Create RFQs, collect structured vendor bids, and compare quotes side by side.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900">
        {children}
      </body>
    </html>
  );
}
