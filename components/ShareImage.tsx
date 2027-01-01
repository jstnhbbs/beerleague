'use client'

import { useState } from 'react'

/** Opens the phone's share sheet when it accepts images. Everywhere else it downloads the picture. */
export default function ShareImage({ src, filename, label }: { src: string; filename: string; label: string }) {
    const [busy, setBusy] = useState(false)
    async function share(event: React.MouseEvent<HTMLAnchorElement>) {
        if (!navigator.canShare) return
        const link = event.currentTarget.href
        const probe = new File([], filename, { type: 'image/png' })
        if (!navigator.canShare({ files: [probe] }) || !window.matchMedia('(pointer: coarse)').matches) return
        event.preventDefault()
        setBusy(true)
        try {
            const response = await fetch(link)
            if (!response.ok) throw new Error('Image unavailable')
            await navigator.share({ files: [new File([await response.blob()], filename, { type: 'image/png' })] })
        } catch (error) {
            // Closing the share sheet is not a failure.
            if ((error as Error).name !== 'AbortError') window.location.href = link
        } finally {
            setBusy(false)
        }
    }
    return <a className="share-button" href={src} download={filename} onClick={share} aria-busy={busy}>
        {busy ? 'Preparing image…' : label}
    </a>
}
