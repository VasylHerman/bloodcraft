// Getting the game onto the home screen. See docs/spec/install.md.
const $ = (id) => document.getElementById(id), ua = navigator.userAgent
const apple = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
export const installed = navigator.standalone === true || matchMedia('(display-mode: standalone),(display-mode: fullscreen)').matches

if (!apple) {
  // iPhone icons would lose the shared link
  const l = document.createElement('link'); l.rel = 'manifest'; l.href = 'manifest.json'; document.head.append(l)
}
const button = $('install')
if (apple && !installed && !document.fullscreenEnabled) {
  const safari = !/CriOS|FxiOS|EdgiOS|OPT\//.test(ua), dots = safari && Number(/Version\/(\d+)/.exec(ua)?.[1]) >= 26
  $('g-dots').hidden = !dots
  $('guide').dataset.at = !safari ? 'top' : dots ? 'right' : 'middle'
  button.textContent = 'Get full screen'; button.hidden = false
  button.onclick = () => { $('guide').hidden = false }
  $('g-close').onclick = () => { $('guide').hidden = true }
}
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  if (installed) return
  button.textContent = 'Install the game'; button.hidden = false
  // the browser allows one question per offer
  button.onclick = () => { button.hidden = true; e.prompt() }
})
addEventListener('appinstalled', () => { button.hidden = true })
