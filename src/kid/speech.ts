/** "Read to me" (K3.4): speechSynthesis at rate 0.85. Silent where the browser has no voices. */
import { spokenMath } from '../logic/bank/speech'

const RATE = 0.85

export function canSpeak(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'
}

export function speak(text: string): void {
  if (!canSpeak() || !text) return
  try {
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(spokenMath(text))
    u.rate = RATE
    u.lang = 'en-US'
    window.speechSynthesis.speak(u)
  } catch {
    /* no voice available: the text is on screen */
  }
}

export function stopSpeaking(): void {
  if (!canSpeak()) return
  try {
    window.speechSynthesis.cancel()
  } catch {
    /* nothing playing */
  }
}
