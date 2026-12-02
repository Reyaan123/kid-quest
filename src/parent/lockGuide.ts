/** Static, trusted markup: how a grown-up turns the Student app into a real lock. No dynamic data. */
export const LOCK_GUIDE = `
  <h2>How to lock the kid's device</h2>
  <p class="muted" style="margin:6px 0 10px">A web page can't stop a student from leaving it. These built-in phone features keep the Student app on screen. They are free and take about a minute.</p>
  <div class="guide">
    <details open>
      <summary>iPhone and iPad: Guided Access</summary>
      <ol>
        <li>Open the Student app in Safari, tap Share, then Add to Home Screen.</li>
        <li>Go to Settings, Accessibility, Guided Access, and switch it on.</li>
        <li>Under Passcode Settings, choose a passcode your student does not know.</li>
        <li>Open the Student app from the Home Screen, triple-click the side button, and tap Start.</li>
        <li>To leave, triple-click again and enter your passcode.</li>
      </ol>
    </details>
    <details>
      <summary>Android: App pinning</summary>
      <ol>
        <li>Open the Student app in Chrome, then choose Install app or Add to Home screen.</li>
        <li>In Settings, Security (or Security and privacy), turn on App pinning and Ask for PIN before unpinning.</li>
        <li>Open the Student app, then open the Recent apps view.</li>
        <li>Tap the app icon at the top of its card and choose Pin.</li>
        <li>To unpin, hold Back and Overview together, then enter your PIN.</li>
      </ol>
    </details>
    <details>
      <summary>Computer or Chromebook</summary>
      <ol>
        <li>Install the Student app from the install icon in Chrome's address bar.</li>
        <li>Use the computer's kiosk or parental-controls mode, such as Windows Assigned Access or a supervised Chromebook profile.</li>
      </ol>
    </details>
  </div>
  <p class="small muted" style="margin-top:10px">Tip: also block the regular YouTube app on the device, so the Student app is the only way to watch.</p>`
