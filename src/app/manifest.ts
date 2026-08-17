import type { MetadataRoute } from "next";

/**
 * Manifest para instalar en la pantalla de inicio.
 *
 * La PWA evita el proceso de app store, que es un punto de abandono real: un
 * adulto mayor rara vez completa la descarga solo. Se instala desde el link
 * que le manda el cuidador por WhatsApp (PRD §8.1).
 *
 * `start_url` apunta a la pantalla de la paciente y no al panel: quien instala
 * esto en su teléfono es ella, y tiene que abrir siempre en el mismo lugar
 * (RF-3.1).
 *
 * Ojo: esto la hace instalable, no offline. La confirmación sin conexión
 * (RF-3.9) necesita un service worker con cola de sincronización, que sigue
 * fuera del alcance de la demo.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MediControl",
    short_name: "MediControl",
    description:
      "Tu medicación del día, con una sola cosa para hacer: confirmar que la tomaste.",
    start_url: "/paciente",
    display: "standalone",
    orientation: "portrait",
    background_color: "#E9EAFF",
    theme_color: "#4C46E8",
    lang: "es-AR",
    dir: "ltr",
    categories: ["health", "medical", "lifestyle"],
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/icon-maskable.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
  };
}
