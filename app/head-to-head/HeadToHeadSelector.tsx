'use client'

import { useMemo, useState } from 'react'
import {
    formatHeadToHeadRecord,
    getManagerHeadToHeadRows,
    getManagerHeadToHeadSummary,
    MIN_MATCHUP_GAMES,
    type HeadToHeadMatrixRow,
} from '@/lib/head-to-head'

interface HeadToHeadSelectorProps {
    managers: readonly string[]
    matrix: HeadToHeadMatrixRow[]
}

export default function HeadToHeadSelector({
    managers,
    matrix,
}: HeadToHeadSelectorProps) {
    const [selectedManager, setSelectedManager] = useState('')
    const [matchupFilter, setMatchupFilter] = useState('all')

    const matchupRows = useMemo(
        () => getManagerHeadToHeadRows(selectedManager, matrix),
        [matrix, selectedManager],
    )
    const summary = useMemo(
        () => getManagerHeadToHeadSummary(selectedManager, matchupRows),
        [matchupRows, selectedManager],
    )

    const filteredMatchupRows = matchupRows.filter((matchup) => {
        if (matchupFilter === 'winning') return matchup.wins > matchup.losses
        if (matchupFilter === 'losing') return matchup.losses > matchup.wins
        if (matchupFilter === 'even') {
            return matchup.games > 0 && matchup.wins === matchup.losses
        }
        if (matchupFilter === 'played') return matchup.games > 0
        return true
    })

    return (
        <section className="h2h-manager-card" aria-label="Manager head to head">
            <div className="h2h-manager-controls">
                <label htmlFor="h2h-manager-select">
                    Manager Head-to-Head
                </label>
                <select
                    id="h2h-manager-select"
                    className="admin-select h2h-manager-select"
                    value={selectedManager}
                    onChange={(event) => setSelectedManager(event.target.value)}
                >
                    <option value="">Select a manager</option>
                    {managers.map((manager) => (
                        <option key={manager} value={manager}>
                            {manager}
                        </option>
                    ))}
                </select>
            </div>

            {summary ? (
                <>
                    <div className="h2h-summary-grid">
                        <div className="h2h-summary-card">
                            <span>Overall</span>
                            <strong>{formatHeadToHeadRecord(summary)}</strong>
                        </div>
                        <div className="h2h-summary-card">
                            <span>Win %</span>
                            <strong>
                                {summary.winPct.toFixed(3).replace(/^0/, '')}
                            </strong>
                        </div>
                        <div className="h2h-summary-card">
                            <span>Best Matchup</span>
                            <strong>
                                {summary.bestMatchup
                                    ? `${summary.bestMatchup.opponent} (${summary.bestMatchup.record})`
                                    : '—'}
                            </strong>
                        </div>
                        <div className="h2h-summary-card">
                            <span>Toughest Matchup</span>
                            <strong>
                                {summary.toughestMatchup
                                    ? `${summary.toughestMatchup.opponent} (${summary.toughestMatchup.record})`
                                    : '—'}
                            </strong>
                        </div>
                    </div>
                    <p>
                        Best and toughest matchups need at least{' '}
                        {MIN_MATCHUP_GAMES} games.
                    </p>

                    <div className="h2h-filter-row" aria-label="Matchup filters">
                        {[
                            ['all', 'All'],
                            ['played', 'Played'],
                            ['winning', 'Winning'],
                            ['losing', 'Losing'],
                            ['even', 'Even'],
                        ].map(([value, label]) => (
                            <button
                                key={value}
                                type="button"
                                className="h2h-filter-button"
                                aria-pressed={matchupFilter === value}
                                onClick={() => setMatchupFilter(value)}
                            >
                                {label}
                            </button>
                        ))}
                    </div>

                    <div className="almanac-table-wrap h2h-manager-table-wrap">
                        <table className="almanac-table h2h-manager-table">
                            <thead>
                                <tr>
                                    <th>Opponent</th>
                                    <th>Record</th>
                                    <th>Games</th>
                                    <th>Win %</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredMatchupRows.map((matchup) => (
                                    <tr key={matchup.opponent}>
                                        <td
                                            className="almanac-row-title"
                                            data-label="Opponent"
                                        >
                                            {matchup.opponent}
                                        </td>
                                        <td className="num" data-label="Record">
                                            {matchup.record}
                                        </td>
                                        <td className="num" data-label="Games">
                                            {matchup.games}
                                        </td>
                                        <td className="num" data-label="Win %">
                                            {matchup.games > 0
                                                ? matchup.winPct
                                                      .toFixed(3)
                                                      .replace(/^0/, '')
                                                : '—'}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </>
            ) : null}
        </section>
    )
}
