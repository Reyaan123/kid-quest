import { icon } from '../shared/art'

/** Shown when VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are missing. Static, trusted markup. */
export function renderSetup(root: HTMLElement): void {
  root.innerHTML = `
    <div class="auth-wrap"><div class="auth-card">
      <div class="hero">
        <span class="brand-mark brand-mark--lg">${icon('check', 28)}</span>
        <h1>Connect a server</h1>
        <p>The Grown-ups app needs a Supabase project to sign in and sync with the Student app.</p>
      </div>
      <div class="card stack">
        <h2>Set it up in three steps</h2>
        <ol class="setup-steps">
          <li>Create a free project at <b>supabase.com</b> (or run it locally with <code>npx supabase start</code>).</li>
          <li>Create a file named <b>.env.local</b> in the project folder with these two lines:</li>
        </ol>
        <pre class="code-block">VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key</pre>
        <ol class="setup-steps" start="3">
          <li>Restart the dev server (or rebuild), then reload this page.</li>
        </ol>
      </div>
      <div class="card card--sage">
        <h3>No server? The Student app still works.</h3>
        <p class="muted" style="margin-top:6px">The Student app also works on its own, with a local PIN and settings on the device. You only need this app to control a student's device remotely and to share lessons.</p>
        <div class="row" style="margin-top:14px"><a class="btn btn--green btn--sm" href="../kid/">Open the Student app</a></div>
      </div>
    </div></div>`
}
