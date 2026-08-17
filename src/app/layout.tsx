import type { Metadata, Viewport } from "next";
import { Poppins } from "next/font/google";
import "./globals.css";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-poppins",
  display: "swap",
});

export const metadata: Metadata = {
  title: "MediControl",
  description:
    "Control de toma de medicamentos para adultos mayores. Demo navegable.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // RNF-1.1: la escala tiene que poder llegar a 200% sin romper el layout.
  maximumScale: 5,
  userScalable: true,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es-AR" className={poppins.variable}>
      <body>{children}</body>
    </html>
  );
}
