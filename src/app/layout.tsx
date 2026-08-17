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
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
  appleWebApp: { capable: true, title: "MediControl", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // RNF-1.1: la escala tiene que poder llegar a 200% sin romper el layout.
  // Nunca bloquear el zoom del sistema: es la ayuda de accesibilidad que la
  // paciente ya sabe usar.
  maximumScale: 5,
  userScalable: true,
  themeColor: "#4C46E8",
  // El fondo lavanda llega hasta el borde en pantallas con notch.
  viewportFit: "cover",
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
