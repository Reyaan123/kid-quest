/**
 * Static, trusted markup: how a grown-up keeps the child inside Minute Jar (DESIGN 14.10, parent
 * critique B4). Minute Jar can only control itself, so the device's own controls do the rest.
 */
export const LOCKDOWN_GUIDE = `
  <p class="kid-guide__lead">Minute Jar controls only itself. These settings keep other apps and websites closed.</p>
  <h3 class="kid-guide__title">iPhone or iPad: Screen Time (stays on)</h3>
  <ol class="kid-guide__steps">
    <li>Open Settings, then Screen Time, and turn it on for your child. Set a Screen Time passcode.</li>
    <li>Tap Content &amp; Privacy Restrictions, then App Store, Media, Web &amp; Games, then Web Content, and choose Only Approved Websites.</li>
    <li>Add this app’s address, www.youtube-nocookie.com, www.youtube.com and i.ytimg.com. Videos need them.</li>
    <li>Use App Limits to block other apps, and Always Allowed to keep Minute Jar open.</li>
  </ol>
  <h3 class="kid-guide__title">iPhone or iPad: Guided Access (one session)</h3>
  <ol class="kid-guide__steps">
    <li>Open Settings, then Accessibility, then Guided Access, and turn it on. Set a passcode your child doesn’t know.</li>
    <li>Open Minute Jar, triple-click the side (or top) button, and tap Start.</li>
    <li>To end it, triple-click again and enter the passcode.</li>
  </ol>
  <h3 class="kid-guide__title">Android: App pinning</h3>
  <ol class="kid-guide__steps">
    <li>Open Settings, then Security, then App pinning, and turn it on.</li>
    <li>Open Minute Jar, open Recent apps, tap the app icon, then tap Pin.</li>
  </ol>`
