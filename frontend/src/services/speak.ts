/**
 * Read-aloud.
 *
 * A worker who cannot read the sheet in their hand gets nothing from a
 * beautifully typeset page. The browser's own speech synthesis is used rather
 * than the AI service: it speaks the six languages with the device's installed
 * voices, needs no network and no audio round trip, and works in exactly the
 * place this matters — a labour office with no signal.
 *
 * `graceful` is the whole contract: unsupported devices return false and the
 * caller hides the button, rather than promising audio the phone cannot make.
 */
import { getLanguage } from "../i18n/languages";

export function speechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

/** Speak `text` in the selected app language. Returns false if it cannot. */
export function speak(text: string, languageCode: string): boolean {
  if (!speechSupported() || !text.trim()) return false;
  const synth = window.speechSynthesis;
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = getLanguage(languageCode).speechLocale;
  // Slightly slower than default: these are amounts and deadlines, not prose.
  utterance.rate = 0.92;
  synth.speak(utterance);
  return true;
}

export function stopSpeaking(): void {
  if (speechSupported()) window.speechSynthesis.cancel();
}
