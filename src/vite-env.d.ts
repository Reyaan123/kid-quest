/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Web Push application server key (public, base64url). Optional: server_features() also returns it. */
  readonly VITE_VAPID_PUBLIC_KEY?: string
}
