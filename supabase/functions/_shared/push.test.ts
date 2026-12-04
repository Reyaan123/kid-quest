import { describe, expect, it } from 'vitest'
import { bytesEqual, isAllowedPushEndpoint, isGoneStatus, notificationPayload, parseClaim, secretMatches } from './push.ts'

const P256DH = 'B'.repeat(87)
const AUTH = 'abcdefghijklmnopqrstuv'
const REQ = '11111111-2222-4333-8444-555555555555'

const claim = (subs: unknown[]) => ({
  title: 'Minute Jar',
  body: 'Maya asks for 10 more minutes',
  url: '/kid-quest/parent/#today',
  tag: `mj-request-${REQ}`,
  request_id: REQ,
  subscriptions: subs,
})

describe('isAllowedPushEndpoint', () => {
  it.each([
    'https://fcm.googleapis.com/fcm/send/abc:def',
    'https://updates.push.services.mozilla.com/wpush/v2/x',
    'https://web.push.apple.com/QGx',
    'https://wns2-par02p.notify.windows.com/w/?token=x',
  ])('accepts %s', (url) => {
    expect(isAllowedPushEndpoint(url)).toBe(true)
  })

  it.each([
    'http://fcm.googleapis.com/x',
    'https://evil.example.com/x',
    'https://fcm.googleapis.com.evil.com/x',
    'https://me@fcm.googleapis.com/x',
    'https://me:pw@fcm.googleapis.com/x',
    'https://fcm.googleapis.com:8443/x',
    'https://127.0.0.1/x',
    'https://localhost/x',
    'https://googleapis.com/x',
    'https://jmt17.googleapis.com/x',
    'https://my-bucket.storage.googleapis.com/x',
    'not a url',
    `https://fcm.googleapis.com/${'a'.repeat(1000)}`,
  ])('refuses %s', (url) => {
    expect(isAllowedPushEndpoint(url)).toBe(false)
  })

  it('refuses non-strings', () => {
    expect(isAllowedPushEndpoint(null)).toBe(false)
    expect(isAllowedPushEndpoint(42)).toBe(false)
  })
})

describe('parseClaim', () => {
  it('returns null when the request was not claimed', () => {
    expect(parseClaim(null)).toBeNull()
    expect(parseClaim([])).toBeNull()
    expect(parseClaim({ title: 'x' })).toBeNull()
  })

  it('keeps valid subscriptions and skips bad ones', () => {
    const parsed = parseClaim(
      claim([
        { endpoint: 'https://fcm.googleapis.com/fcm/send/a', p256dh: P256DH, auth: AUTH },
        { endpoint: 'https://evil.example.com/a', p256dh: P256DH, auth: AUTH },
        { endpoint: 'https://web.push.apple.com/b', p256dh: 'bad key!', auth: AUTH },
        { endpoint: 'https://web.push.apple.com/c', p256dh: P256DH },
        null,
      ]),
    )
    expect(parsed?.targets).toEqual([{ endpoint: 'https://fcm.googleapis.com/fcm/send/a', keys: { p256dh: P256DH, auth: AUTH } }])
    expect(parsed?.requestId).toBe(REQ)
  })

  it('treats a missing subscription list as empty', () => {
    const { subscriptions: _drop, ...rest } = claim([])
    expect(parseClaim(rest)?.targets).toEqual([])
  })
})

describe('notificationPayload', () => {
  it('sends the keys the service worker reads', () => {
    const parsed = parseClaim(claim([]))
    expect(parsed).not.toBeNull()
    expect(JSON.parse(notificationPayload(parsed!))).toEqual({
      title: 'Minute Jar',
      body: 'Maya asks for 10 more minutes',
      url: '/kid-quest/parent/#today',
      tag: `mj-request-${REQ}`,
      request_id: REQ,
    })
  })
})

describe('secretMatches, bytesEqual and isGoneStatus', () => {
  it('compares secrets exactly', async () => {
    expect(await secretMatches('s3cret', 's3cret')).toBe(true)
    expect(await secretMatches('s3cret', 's3creT')).toBe(false)
    expect(await secretMatches('s3cret', 's3cret!')).toBe(false)
    expect(await secretMatches('', '')).toBe(false)
  })

  it('compares bytes', () => {
    expect(bytesEqual(new Uint8Array([1, 2]), new Uint8Array([1, 2]))).toBe(true)
    expect(bytesEqual(new Uint8Array([1, 2]), new Uint8Array([1, 3]))).toBe(false)
    expect(bytesEqual(new Uint8Array([1]), new Uint8Array([1, 0]))).toBe(false)
  })

  it('drops only gone subscriptions', () => {
    expect(isGoneStatus(404)).toBe(true)
    expect(isGoneStatus(410)).toBe(true)
    expect(isGoneStatus(429)).toBe(false)
    expect(isGoneStatus(500)).toBe(false)
  })
})
