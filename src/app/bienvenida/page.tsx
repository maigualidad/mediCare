import { Welcome } from "@/components/welcome/Welcome";

export const dynamic = "force-dynamic";

/**
 * Pantalla de arranque (RF-1.4).
 *
 * No lleva el shell de dos columnas ni navegación: todavía no se sabe quién
 * está del otro lado, y mostrarle la estructura del panel a la paciente
 * sería exactamente lo que el producto evita.
 */
export default function WelcomePage() {
  return (
    <div className="page-gradient min-h-screen md:px-[28px] md:pb-[48px] md:pt-[32px]">
      <Welcome />
    </div>
  );
}
