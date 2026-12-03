/**
 * Read-aloud (K3.4, round-1 child critique 3): speechSynthesis with one calm voice at a slow rate.
 * Prompts, every answer choice, feedback, results and Home status lines can be spoken, so a K–1
 * child who can't read yet never has to guess. Silent where the browser has no voices: the text
 * stays on screen.
 */
import { spokenMath } from '../logic/bank/speech'

const RATE = 0.9
const PITCH = 1
/** Short gap between parts ("fish … cup, fox, fin, dish"). */
const PART_GAP = ', '

/** Calm, clear voices first (iOS, macOS, Chrome, Edge, Android names), then any US English voice. */
const PREFERRED = [/Samantha/i, /Ava/i, /Allison/i, /Susan/i, /Karen/i, /Google US English/i, /Microsoft (Aria|Jenny|Ana).*Natural/i, /Microsoft (Aria|Jenny|Zira)/i]

let chosen: SpeechSynthesisVoice | null = null
let looked = false

export function canSpeak(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'
}

/** Pick the voice once the browser has listed them (Chrome lists them late). */
export function pickVoice(voices: readonly SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const english = voices.filter((v) => /^en[-_]US/i.test(v.lang))
  const pool = english.length ? english : voices.filter((v) => /^en/i.test(v.lang))
  for (const re of PREFERRED) {
    const hit = pool.find((v) => re.test(v.name) && !/compact|eloquence|bad news|bells|bubbles|whisper|zarvox|cellos|organ/i.test(v.name))
    if (hit) return hit
  }
  return pool.find((v) => v.localService) ?? pool[0] ?? null
}

function voice(): SpeechSynthesisVoice | null {
  if (chosen || !canSpeak()) return chosen
  try {
    chosen = pickVoice(window.speechSynthesis.getVoices())
    if (!chosen && !looked) {
      looked = true
      window.speechSynthesis.addEventListener?.('voiceschanged', () => {
        chosen = pickVoice(window.speechSynthesis.getVoices())
      })
    }
  } catch {
    chosen = null
  }
  return chosen
}

/** Join prompt and choices into one calm sentence: "Which word rhymes with fish? cup, fox, fin, or dish." */
export function withChoices(prompt: string, choices: readonly string[]): string {
  if (choices.length === 0) return prompt
  const list = choices.length === 1 ? choices[0] : `${choices.slice(0, -1).join(PART_GAP)}, or ${choices[choices.length - 1]}`
  return `${prompt.trim()} ${list}.`
}

/** Speak `text` (math symbols read as words). Cancels anything already speaking. */
export function speak(text: string, onEnd?: () => void): void {
  if (!canSpeak() || !text) return
  try {
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(spokenMath(text))
    u.rate = RATE
    u.pitch = PITCH
    u.lang = 'en-US'
    const v = voice()
    if (v) u.voice = v
    if (onEnd) u.onend = () => onEnd()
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

/** Warm the voice list early (Chrome fills it asynchronously). */
export function primeSpeech(): void {
  voice()
}
