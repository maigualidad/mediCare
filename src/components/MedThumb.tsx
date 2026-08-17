/**
 * Espacio de la foto del medicamento (RF-2.2).
 *
 * Mientras el cuidador no suba la foto real se muestra el rayado del diseño.
 * Las personas mayores identifican su medicación por el color, la forma y el
 * envase — no por el nombre comercial — así que este hueco es funcional, no
 * decorativo, y por eso nunca se colapsa.
 */

type Variant = "default" | "large" | "indigo" | "indigo-large" | "on-indigo";

const VARIANT_CLASS: Record<Variant, string> = {
  default: "ph-stripe",
  large: "ph-stripe-lg",
  indigo: "ph-stripe-indigo",
  "indigo-large": "ph-stripe-indigo-lg",
  "on-indigo": "ph-stripe-on-indigo",
};

export function MedThumb({
  size,
  height,
  radius,
  variant = "default",
  label,
  labelClassName = "text-ink-5",
  alt,
}: {
  size: number;
  height?: number;
  radius: number;
  variant?: Variant;
  label?: string;
  labelClassName?: string;
  alt: string;
}) {
  return (
    <div
      role="img"
      aria-label={alt}
      className={`flex flex-none items-center justify-center ${VARIANT_CLASS[variant]}`}
      style={{
        width: size,
        height: height ?? size,
        borderRadius: radius,
      }}
    >
      {label ? (
        <span
          className={`text-center font-mono leading-[1.5] ${labelClassName}`}
          style={{ fontSize: size >= 140 ? 12 : 10 }}
        >
          {label}
        </span>
      ) : null}
    </div>
  );
}
