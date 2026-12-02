import { esc, find, toast } from '../shared/dom'
import { monogram } from './visuals'
import { saveDisplayName } from './api'
import { LOCK_GUIDE } from './lockGuide'
import { failed, field, onAction, onSubmit, pageHeader, str, type Mount } from './ui'

export const mountAccount: Mount = (host, ctx) => {
  host.innerHTML = `${pageHeader('Account')}
    <div class="cols">
      <div class="stack">
        <form class="card stack" id="profile-form">
          <div class="row">${monogram(ctx.profile.displayName || ctx.email, 'blue', 'lg')}<div><h2>Your profile</h2><p class="muted small">${esc(ctx.email)}</p></div></div>
          ${field('Display name', `<input name="name" type="text" maxlength="40" value="${esc(ctx.profile.displayName)}" placeholder="How should we greet you?">`, 'Shown to teachers and in the Student app as the lesson author.')}
          <div class="row"><button class="btn btn--green" type="submit">Save name</button>
          <button class="btn btn--soft" type="button" data-action="out">Sign out</button></div>
        </form>
        <div class="card card--sage">
          <h3>AI lesson writing</h3>
          <p class="muted small" style="margin-top:6px">AI writing is off unless the owner of this server turns it on. When it is off, the free question maker builds fill-in-the-blank questions from your text. Either way, every question is a draft that you review before a student sees it.</p>
        </div>
      </div>
      <div class="card" id="guide">${LOCK_GUIDE}</div>
    </div>`
  onSubmit(find<HTMLFormElement>(host, '#profile-form'), async (data) => {
    const name = str(data, 'name').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 40)
    const r = await saveDisplayName(ctx.userId, name)
    if (failed(r)) return
    ctx.profile.displayName = name
    toast('Saved.', 'good')
  })
  onAction(host, { out: () => ctx.signOut() })
}
