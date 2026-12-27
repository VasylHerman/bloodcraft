// The chat lines and the box to type in.
import { complete, LONGEST } from './commands.js'
const SHOWN = 10000

export function createChat({ send, names, onClose }) {
  const box = document.getElementById('chat'), list = box.firstElementChild, form = box.lastElementChild, input = form.firstElementChild
  const sent = []; let at = 0, typing = false, choice = null
  input.maxLength = LONGEST
  const add = (text) => {
    for (const part of text.split('\n')) {
      const d = document.createElement('div'); d.textContent = part; list.append(d)
      setTimeout(() => d.classList.add('old'), SHOWN); if (list.childElementCount > 100) list.firstChild.remove()
    }
    list.scrollTop = list.scrollHeight
  }
  const open = (start = '') => { typing = true; box.classList.add('on'); form.hidden = false; input.value = start; at = sent.length; choice = null; input.focus(); list.scrollTop = list.scrollHeight }
  const close = () => { if (!typing) return; typing = false; box.classList.remove('on'); form.hidden = true; input.blur(); onClose() }
  form.onsubmit = (e) => {
    e.preventDefault(); const text = input.value.trim()
    close(); if (!text) return
    if (sent.at(-1) !== text) sent.push(text)
    send(text)
  }
  input.onblur = () => close()
  input.oninput = () => { choice = null }
  input.onkeydown = (e) => {
    if (e.key === 'Escape') close()
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { at = Math.max(0, Math.min(sent.length, at + (e.key === 'ArrowUp' ? -1 : 1))); input.value = sent[at] ?? '' }
    else if (e.key === 'Tab') {
      choice ??= { base: input.value.slice(0, input.value.lastIndexOf(' ') + 1) || '/', all: complete(input.value, names()), i: -1 }
      if (choice.all.length) { choice.i = (choice.i + (e.shiftKey ? choice.all.length - 1 : 1)) % choice.all.length; input.value = choice.base + choice.all[choice.i] }
    } else return
    e.preventDefault()
  }
  return { add, open, close, typing: () => typing }
}
