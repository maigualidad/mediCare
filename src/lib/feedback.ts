/**
 * Feedback multimodal de la confirmación (RNF-1.9): visual + sonoro + háptico.
 *
 * La confirmación redundante reduce la repetición de acciones por
 * incertidumbre — que es exactamente el problema que resuelve el producto:
 * "¿ya la tomé o no?".
 *
 * El sonido se sintetiza con Web Audio en lugar de cargar un archivo: son dos
 * notas y evita un request más en el camino crítico de los 200ms.
 */

export function playConfirmationChime(): void {
  if (typeof window === "undefined") return;

  try {
    const AudioCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtor) return;

    const context = new AudioCtor();
    // Dos notas ascendentes: se lee como "listo", no como alarma.
    const notes = [
      { frequency: 587.33, at: 0, duration: 0.16 }, // Re5
      { frequency: 880.0, at: 0.13, duration: 0.28 }, // La5
    ];

    for (const note of notes) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = note.frequency;

      const start = context.currentTime + note.at;
      const end = start + note.duration;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);

      oscillator.connect(gain).connect(context.destination);
      oscillator.start(start);
      oscillator.stop(end);
    }

    window.setTimeout(() => void context.close(), 900);
  } catch {
    // El sonido es refuerzo, no el canal principal. Si el navegador lo
    // bloquea, la confirmación visual y háptica siguen funcionando.
  }
}

export function vibrateConfirmation(): void {
  if (typeof navigator === "undefined") return;
  navigator.vibrate?.([40, 60, 120]);
}
