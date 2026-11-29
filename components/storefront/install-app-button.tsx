'use client'

import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

export default function InstallAppButton() {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null)
  const [message, setMessage] = useState('')

  useEffect(() => {
    function handleInstallPrompt(event: Event) {
      event.preventDefault()
      setInstallPrompt(event as InstallPromptEvent)
    }

    window.addEventListener('beforeinstallprompt', handleInstallPrompt)
    return () => window.removeEventListener('beforeinstallprompt', handleInstallPrompt)
  }, [])

  async function installApp() {
    if (!installPrompt) {
      const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent)
      setMessage(isIOS
        ? 'In Safari, tap Share, then Add to Home Screen.'
        : 'Open your browser menu and choose Install app or Add to Home screen.')
      return
    }

    await installPrompt.prompt()
    const { outcome } = await installPrompt.userChoice
    setMessage(outcome === 'accepted' ? 'ORO is ready on your home screen.' : 'You can install ORO any time from your browser menu.')
    setInstallPrompt(null)
  }

  return (
    <div className="pwa-install-wrap">
      <button className="pwa-install" type="button" onClick={installApp}>
        <Download size={13} aria-hidden="true" />
        Install ORO app
      </button>
      {message && <p className="pwa-install-message" role="status">{message}</p>}
    </div>
  )
}
