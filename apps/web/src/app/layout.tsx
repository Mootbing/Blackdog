import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Providers } from "@/components/providers";
import { Navbar } from "@/components/Navbar";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "BlackDog — Design Your Space in 3D",
  description:
    "Upload a floorplan, place real furniture from Amazon, preview in AR, and buy everything in one click. Design your perfect space with BlackDog.",
  openGraph: {
    title: "BlackDog — Design Your Space in 3D",
    description:
      "Upload a floorplan, place real furniture from Amazon, preview in AR, and buy everything in one click.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-screen bg-white font-sans text-gray-900 dark:bg-gray-950 dark:text-gray-100">
        <Providers>
          <Navbar />
          <main>{children}</main>
        </Providers>
      </body>
    </html>
  );
}
