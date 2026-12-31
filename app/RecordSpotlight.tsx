'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'

export default function RecordSpotlight({ items }: { items: string[] }) {
    const [index, setIndex] = useState(0)
    const [playing, setPlaying] = useState(false)
    useEffect(() => {
        setPlaying(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    }, [])
    useEffect(() => {
        if (!playing || items.length < 2) return
        const timer = window.setInterval(() => setIndex(i => (i + 1) % items.length), 9000)
        return () => window.clearInterval(timer)
    }, [playing, items.length])
    if (!items.length) return null
    return <section className="spotlight" aria-label="League records">
        <Link className="text-link" href="/history">Record Book</Link>
        <strong aria-live={playing ? 'off' : 'polite'}>{items[index % items.length]}</strong>
        <div>
            <button aria-label="Previous record" onClick={() => {
                setPlaying(false)
                setIndex((index + items.length - 1) % items.length)
            }}>←</button>
            <button aria-label={playing ? 'Pause records' : 'Play records'} onClick={() => setPlaying(!playing)}>
                {playing ? 'Ⅱ' : '▶'}
            </button>
            <button aria-label="Next record" onClick={() => {
                setPlaying(false)
                setIndex((index + 1) % items.length)
            }}>→</button>
        </div>
    </section>
}
