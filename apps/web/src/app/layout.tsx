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
  title: "BlackDog - Design Your Room in 3D",
  description:
    "Place real furniture in a 3D model of your room, preview in AR, and buy from retailers. Design your perfect space with BlackDog.",
  openGraph: {
    title: "BlackDog - Design Your Room in 3D",
    description:
      "Place real furniture in a 3D model of your room, preview in AR, and buy from retailers.",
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
      <body className="min-h-screen font-sans">
        <Providers>
          <Navbar />
          <main>{children}</main>
        </Providers>
      </body>
    </html>
  );
}
