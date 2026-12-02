import type { Lesson } from './types'
import { sanitizeLesson } from './lessons'
import { isRecord } from './sanitize'

/** Lesson codes look like "KQ1.<base64url of deflated JSON>". */
export const CODE_PREFIX = 'KQ1.'
const PACK_KIND = 'kid-quest-lesson'
const MAX_CODE_LENGTH = 40_000

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(text: string): Uint8Array {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4))
  return Uint8Array.from(binary, (c) => c.charCodeAt(0))
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes]).stream().pipeThrough(stream)
  return new Uint8Array(await new Response(out).arrayBuffer())
}

export async function encodeLesson(lesson: Lesson): Promise<string> {
  const { title, teacher, text, questions } = lesson
  const json = JSON.stringify({ kind: PACK_KIND, v: 1, lesson: { title, teacher, text, questions } })
  const packed = await pipe(new TextEncoder().encode(json), new CompressionStream('deflate-raw'))
  return CODE_PREFIX + toBase64Url(packed)
}

/** Pull a lesson code out of whatever was pasted: a full link, "#lesson=…", or the code itself. */
export function extractCode(input: string): string | null {
  const text = input.trim()
  const match = text.match(/KQ1\.[A-Za-z0-9_-]+/)
  return match ? match[0] : null
}

/** Decode and validate an untrusted lesson code. Throws a friendly Error on any problem. */
export async function decodeLesson(code: string, id: string): Promise<Lesson> {
  if (!code.startsWith(CODE_PREFIX) || code.length > MAX_CODE_LENGTH) throw new Error('That isn’t a Kid Quest lesson code.')
  let parsed: unknown
  try {
    const bytes = await pipe(fromBase64Url(code.slice(CODE_PREFIX.length)), new DecompressionStream('deflate-raw'))
    parsed = JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    throw new Error('That lesson code is damaged or incomplete. Ask for the link again.')
  }
  if (!isRecord(parsed) || parsed.kind !== PACK_KIND) throw new Error('That isn’t a Kid Quest lesson code.')
  const lesson = sanitizeLesson(parsed.lesson, id)
  if (!lesson) throw new Error('That lesson has no usable questions.')
  return { ...lesson, id }
}

export function lessonLink(baseUrl: string, code: string): string {
  return `${baseUrl.split('#')[0]}#lesson=${code}`
}
