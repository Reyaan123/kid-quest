import { describe, expect, test } from 'vitest'
import { MAX_PIN_ATTEMPTS, NO_LOCK, PIN_LOCK_MS, hashPin, isLocked, isValidPin, nextPinLock, verifyPin } from './pin'
import { isEmbedBlockedError, parseVideoId, thumbnailUrl, watchUrl } from './youtube'

describe('pin', () => {
  test('only 4-digit PINs are valid', () => {
    expect(isValidPin('1234')).toBe(true)
    expect(isValidPin('123')).toBe(false)
    expect(isValidPin('12a4')).toBe(false)
  })

  test('hash is stable, hex, and verifies only the right PIN', async () => {
    const hash = await hashPin('2580')
    expect(hash).toMatch(/^[0-9a-f]{64}$/)
    expect(await hashPin('2580')).toBe(hash)
    expect(await verifyPin('2580', hash)).toBe(true)
    expect(await verifyPin('0000', hash)).toBe(false)
    expect(await verifyPin('2580', null)).toBe(false)
    expect(await verifyPin('25', hash)).toBe(false)
  })

  test('hashPin rejects invalid input', async () => {
    await expect(hashPin('abcd')).rejects.toThrow('4 digits')
  })

  test('locks after too many wrong attempts, then success clears it', () => {
    let lock = NO_LOCK
    for (let i = 0; i < MAX_PIN_ATTEMPTS - 1; i++) lock = nextPinLock(lock, false, 1000)
    expect(isLocked(lock, 1000)).toBe(false)
    lock = nextPinLock(lock, false, 1000)
    expect(isLocked(lock, 1000)).toBe(true)
    expect(isLocked(lock, 1000 + PIN_LOCK_MS)).toBe(false)
    expect(nextPinLock(lock, true, 2000)).toEqual(NO_LOCK)
  })
})

describe('youtube', () => {
  test.each([
    ['XqZsoesa55w', 'XqZsoesa55w'],
    ['https://www.youtube.com/watch?v=XqZsoesa55w&t=10', 'XqZsoesa55w'],
    ['youtube.com/watch?v=XqZsoesa55w', 'XqZsoesa55w'],
    ['https://youtu.be/XqZsoesa55w?si=abc', 'XqZsoesa55w'],
    ['https://m.youtube.com/shorts/XqZsoesa55w', 'XqZsoesa55w'],
    ['https://www.youtube-nocookie.com/embed/XqZsoesa55w', 'XqZsoesa55w'],
    ['https://evil.example/watch?v=XqZsoesa55w', null],
    ['https://www.youtube.com/watch?v=short', null],
    ['https://www.youtube.com/channel/abc', null],
    ['not a url at all', null],
    ['http://[bad', null],
  ])('parseVideoId(%s) -> %s', (input, expected) => {
    expect(parseVideoId(input)).toBe(expected)
  })

  test('urls and error codes', () => {
    expect(thumbnailUrl('XqZsoesa55w')).toBe('https://i.ytimg.com/vi/XqZsoesa55w/hqdefault.jpg')
    expect(watchUrl('XqZsoesa55w')).toContain('v=XqZsoesa55w')
    expect(isEmbedBlockedError(150)).toBe(true)
    expect(isEmbedBlockedError(5)).toBe(false)
  })
})
