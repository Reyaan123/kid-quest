/** Detects a student's device session sitting in the same browser, so a grown-up doesn't leave their account open on it. */
import type { StorageLike } from '../logic/store'

/** Keys the Student app writes (device pairing and its anonymous login). */
export const KID_DEVICE_KEY = 'kidquest.kid.device.v1'
export const KID_AUTH_KEY = 'kidquest.auth.kid'

export const KID_DEVICE_WARNING = 'This looks like a student’s device. Sign out when you’re done.'

export function looksLikeKidDevice(storage: StorageLike): boolean {
  try {
    return storage.getItem(KID_AUTH_KEY) !== null || storage.getItem(KID_DEVICE_KEY) !== null
  } catch {
    return false
  }
}
