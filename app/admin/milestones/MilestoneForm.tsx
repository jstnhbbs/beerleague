'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import type { milestones as table } from '@/lib/db/schema'

type Milestone = typeof table.$inferSelect

export default function MilestoneForm({ milestones, years }: { milestones: Milestone[]; years: number[] }) {
    const router = useRouter()
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(false)

    async function send(method: 'POST' | 'DELETE', body: object) {
        setLoading(true)
        setError('')
        try {
            const response = await fetch('/api/admin/milestones/', { method,
                headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
            if (!response.ok) {
                const data = await response.json().catch(() => ({}))
                setError((data as { error?: string }).error ?? 'That didn’t save. Try again.')
                return false
            }
            router.refresh()
            return true
        } catch {
            setError('Network error. Check your connection and try again.')
            return false
        } finally {
            setLoading(false)
        }
    }

    async function add(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault()
        const form = event.currentTarget
        const values = Object.fromEntries(new FormData(form))
        if (await send('POST', { ...values, year: Number(values.year) })) form.reset()
    }

    return <>
        <form onSubmit={add} className="admin-form">
            <div className="admin-form-grid">
                <label className="admin-field">Season
                    <select name="year" className="admin-select" required>{years.map(y => <option key={y}>{y}</option>)}</select>
                </label>
                <label className="admin-field">Milestone
                    <input name="title" className="admin-input" required maxLength={120} />
                </label>
            </div>
            <label className="admin-field" style={{ marginTop: '1rem' }}>Details (optional)
                <textarea name="detail" className="admin-input" rows={3} maxLength={1000} />
            </label>
            {error && <p className="admin-error" role="alert">{error}</p>}
            <button className="admin-button" disabled={loading}>{loading ? 'Saving…' : 'Add milestone'}</button>
        </form>
        <h2 className="almanac-section-title">Added milestones</h2>
        {!milestones.length && <p>None yet.</p>}
        {milestones.map(m => <div key={m.id} className="milestone-row">
            <div><strong>{m.year} · {m.title}</strong>{m.detail && <p>{m.detail}</p>}</div>
            <button type="button" className="admin-link-button" disabled={loading} aria-label={`Delete ${m.title}`}
                onClick={() => window.confirm(`Delete “${m.title}”?`) && send('DELETE', { id: m.id })}>Delete</button>
        </div>)}
    </>
}
