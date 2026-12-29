type Options = { title: string; text?: string; confirmLabel: string; cancelLabel?: string }

/** Asks "are you sure?" in the site's own style. Resolves false on Cancel, Escape or an outside click. */
export function confirmAction({ title, text, confirmLabel, cancelLabel = 'Cancel' }: Options) {
  return new Promise<boolean>((resolve) => {
    const dialog = document.createElement('dialog')
    dialog.className = 'confirm-dialog'
    const body = dialog.appendChild(document.createElement('div'))
    const add = <K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, content: string, className = '') => {
      const element = parent.appendChild(document.createElement(tag))
      element.textContent = content // never HTML: names come from the database
      element.className = className
      return element
    }
    add(body, 'h2', title)
    if (text) add(body, 'p', text)
    const actions = add(body, 'div', '', 'confirm-dialog-actions')
    const keep = add(actions, 'button', cancelLabel, 'confirm-dialog-keep')
    const confirm = add(actions, 'button', confirmLabel, 'confirm-dialog-yes')
    keep.type = confirm.type = 'button'
    keep.onclick = () => dialog.close()
    confirm.onclick = () => dialog.close('yes')
    dialog.onclick = (event) => { if (event.target === dialog) dialog.close() }
    // Keep Escape and Tab from reaching a drawer that is open underneath.
    dialog.onkeydown = (event) => event.stopPropagation()
    dialog.onmousedown = (event) => event.stopPropagation()
    dialog.onclose = () => { dialog.remove(); resolve(dialog.returnValue === 'yes') }
    document.body.appendChild(dialog)
    dialog.showModal()
    keep.focus()
  })
}

export function confirmRemoveFromBag(name: string) {
  return confirmAction({ title: 'Remove from bag?', text: name, confirmLabel: 'Remove', cancelLabel: 'Keep it' })
}
