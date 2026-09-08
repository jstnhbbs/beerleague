'use client'

import {
    KEEPER_HISTORY_YEARS,
    normalizePlayerName,
    normalizeRoundKept,
} from '@/lib/keepers'
import type { KeepersTrackerRow } from '@/lib/queries'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

interface EditableKeeperRow extends KeepersTrackerRow {}

interface KeepersFormProps {
    rows: KeepersTrackerRow[]
}

function toInputValue(value: string | number | null): string {
    if (value === null) return ''
    return String(value)
}

export default function KeepersForm({ rows }: KeepersFormProps) {
    const router = useRouter()
    const [keeperRows, setKeeperRows] = useState<EditableKeeperRow[]>(rows)
    const [error, setError] = useState('')
    const [message, setMessage] = useState('')
    const [loading, setLoading] = useState(false)

    function updateHistory(
        managerId: number,
        year: number,
        field: 'playerKept' | 'roundKept',
        value: string | number | null
    ) {
        setKeeperRows((current) =>
            current.map((row) => {
                if (row.managerId !== managerId) return row

                return {
                    ...row,
                    history: {
                        ...row.history,
                        [year]: {
                            ...row.history[year],
                            [field]: value,
                        },
                    },
                }
            })
        )
    }

    async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setLoading(true)
        setError('')
        setMessage('')

        try {
            const response = await fetch('/api/admin/keepers', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    history: keeperRows.flatMap((row) =>
                        KEEPER_HISTORY_YEARS.map((year) => ({
                            managerId: row.managerId,
                            keeperDraftYear: year,
                            playerKept: row.history[year].playerKept,
                            roundKept: row.history[year].roundKept,
                        }))
                    ),
                }),
            })

            if (!response.ok) {
                const data = await response.json().catch(() => ({}))
                setError(
                    (data as { error?: string }).error ??
                        'Failed to update keepers'
                )
                return
            }

            setMessage('Keepers updated.')
            router.refresh()
        } catch {
            setError('Network error. Check your connection and try again.')
        } finally {
            setLoading(false)
        }
    }

    return (
        <form onSubmit={handleSubmit} className="admin-form keepers-form">
            <div className="almanac-table-wrap">
                <table className="almanac-table keepers-table">
                    <thead>
                        <tr>
                            <th rowSpan={2}>Manager</th>
                            {KEEPER_HISTORY_YEARS.map((year) => (
                                <th
                                    key={year}
                                    colSpan={2}
                                    className="keepers-year-heading"
                                >
                                    {year}
                                </th>
                            ))}
                        </tr>
                        <tr>
                            {KEEPER_HISTORY_YEARS.flatMap((year) => [
                                <th key={`${year}-player`}>Player</th>,
                                <th key={`${year}-round`}>Round</th>,
                            ])}
                        </tr>
                    </thead>
                    <tbody>
                        {keeperRows.map((row) => (
                            <tr key={row.managerId}>
                                <td
                                    className="almanac-row-title"
                                    data-label="Manager"
                                >
                                    {row.managerName}
                                </td>
                                {KEEPER_HISTORY_YEARS.flatMap((year) => {
                                    const keeper = row.history[year]
                                    return [
                                        <td
                                            key={`${year}-player`}
                                            data-label={`${year} Player`}
                                        >
                                            <input
                                                type="text"
                                                className="admin-input keepers-player-input"
                                                value={toInputValue(
                                                    keeper.playerKept
                                                )}
                                                onChange={(event) =>
                                                    updateHistory(
                                                        row.managerId,
                                                        year,
                                                        'playerKept',
                                                        normalizePlayerName(
                                                            event.target.value
                                                        ) || null
                                                    )
                                                }
                                                placeholder="No keeper"
                                            />
                                        </td>,
                                        <td
                                            key={`${year}-round`}
                                            data-label={`${year} Round`}
                                        >
                                            <input
                                                type="number"
                                                className="admin-input keepers-round-input"
                                                value={toInputValue(
                                                    keeper.roundKept
                                                )}
                                                min={1}
                                                max={20}
                                                onChange={(event) =>
                                                    updateHistory(
                                                        row.managerId,
                                                        year,
                                                        'roundKept',
                                                        normalizeRoundKept(
                                                            event.target.value
                                                        )
                                                    )
                                                }
                                            />
                                        </td>,
                                    ]
                                })}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {error && <p className="admin-error">{error}</p>}
            {message && <p className="admin-success">{message}</p>}

            <button type="submit" disabled={loading} className="admin-button">
                {loading ? 'Saving...' : 'Save Keepers'}
            </button>
        </form>
    )
}
