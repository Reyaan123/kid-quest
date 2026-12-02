const ID_PATTERN = /^[A-Za-z0-9_-]{11}$/
const HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com'])

export function isVideoId(value: string): boolean {
  return ID_PATTERN.test(value)
}

/** Accepts a bare 11-char id or any common YouTube URL; returns the id or null. */
export function parseVideoId(input: string): string | null {
  const text = input.trim()
  if (isVideoId(text)) return text
  let url: URL
  try {
    url = new URL(text.includes('://') ? text : `https://${text}`)
  } catch {
    return null
  }
  const host = url.hostname.toLowerCase()
  let candidate: string | null = null
  if (host === 'youtu.be') {
    candidate = url.pathname.split('/')[1] ?? null
  } else if (HOSTS.has(host)) {
    const parts = url.pathname.split('/').filter(Boolean)
    if (parts[0] === 'watch') candidate = url.searchParams.get('v')
    else if (['embed', 'shorts', 'live', 'v'].includes(parts[0] ?? '')) candidate = parts[1] ?? null
  }
  return candidate && isVideoId(candidate) ? candidate : null
}

export function thumbnailUrl(id: string): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`
}

export function watchUrl(id: string): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`
}

/** Error codes YouTube's player reports when the owner blocks embedding. */
export function isEmbedBlockedError(code: number): boolean {
  return code === 101 || code === 150 || code === 100
}
