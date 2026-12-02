/** Static, trusted markup: how a parent turns this app into a real lock. */
export const LOCKDOWN_GUIDE = `
  <h2>Make it a real lock 🔒</h2>
  <p class="muted">A web app can’t stop a child from pressing Home on its own. These built-in phone features keep them inside Kid Quest. They’re free and take about a minute to set up.</p>

  <details open>
    <summary>📱 iPhone / iPad: Guided Access</summary>
    <ol>
      <li>Open Kid Quest from the Home Screen. In Safari, tap <b>Share → Add to Home Screen</b> first.</li>
      <li>Go to <b>Settings → Accessibility → Guided Access</b> and turn it on.</li>
      <li>Tap <b>Passcode Settings</b> and set a passcode your child doesn’t know.</li>
      <li>Back in Kid Quest, <b>triple-click the side (or Home) button</b>, then tap <b>Start</b>.</li>
      <li>To leave, triple-click again and enter your passcode.</li>
    </ol>
    <p class="muted">Extra: in <b>Settings → Screen Time → App Limits</b>, block the real YouTube app and other apps so this is the only way to watch.</p>
  </details>

  <details>
    <summary>🤖 Android: App pinning</summary>
    <ol>
      <li>Open Kid Quest in Chrome, tap <b>⋮ → Add to Home screen / Install app</b>.</li>
      <li>Go to <b>Settings → Security (or Security & privacy) → More → App pinning</b> and turn it on, along with <b>Ask for PIN before unpinning</b>.</li>
      <li>Open Kid Quest, then open <b>Recent apps</b> (the square or swipe-up view).</li>
      <li>Tap the Kid Quest icon at the top of its card and choose <b>Pin</b>.</li>
      <li>To unpin, hold <b>Back + Overview</b> (or swipe up and hold), then enter your phone PIN.</li>
    </ol>
    <p class="muted">Extra: use <b>Google Family Link</b> to block the YouTube app and the Play Store on your child’s device.</p>
  </details>

  <details>
    <summary>💻 Computer / Chromebook</summary>
    <p>Install the app (the install icon in Chrome’s address bar). Then use your computer’s kiosk or parental-controls mode, such as Windows <b>Assigned access</b> or a supervised Chromebook profile.</p>
  </details>
`
