import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireAdmin } from '@/lib/auth'
import { db } from '@/lib/db'
import { getHistory } from '@/lib/queries'
import { fetchLeague } from '@/lib/espn'
import { previewSeason } from '@/lib/espn-sync'
import '../../almanac.css'

export const dynamic = 'force-dynamic'

async function preview(year: number) {
    try {
        const [league, rows] = await Promise.all([fetchLeague(year), getHistory()])
        return await previewSeason(db, year, league, rows)
    } catch (error) {
        if (!process.env.ESPN_SWID || !process.env.ESPN_S2) return 'ESPN credentials are missing on the server.'
        if (error instanceof Error && /^(ESPN request failed|Unmapped or duplicate|Conflicting matchup|Incomplete schedule)/.test(error.message)) {
            return error.message
        }
        return 'Preview unavailable. Check the ESPN session, season roster and schedule.'
    }
}

export default async function EspnPage({ searchParams }: { searchParams: { year?: string } }) {
    if (!await requireAdmin()) redirect('/admin')
    const years = Array.from({ length: 12 }, (_, i) => 2026 - i)
    const year = Number(searchParams.year)
    const result = years.includes(year) ? await preview(year) : null
    const plan = typeof result === 'string' ? null : result
    const names = new Map(plan?.teams.map(t => [t.managerId, t.manager]))
    const changed = plan?.teams.filter(t => t.changes.length).length
    return <div className="container">
        <Link className="text-link" href="/admin">League Admin</Link>
        <header className="almanac-hero">
            <p className="almanac-eyebrow">Beer League · 991537</p>
            <h1 className="almanac-title">ESPN Sync</h1>
            <p>Read-only preview · No changes will be saved.</p>
        </header>
        <form action="/admin/espn" method="get">
            <label className="admin-field">Season
                <select className="admin-select" name="year" defaultValue={year || 2026}>
                    {years.map(y => <option key={y}>{y}</option>)}
                </select>
            </label>
            <button className="admin-button">Preview changes</button>
        </form>
        {typeof result === 'string' && <p role="alert" className="admin-error">{result}</p>}
        {plan && <>
            <div className="almanac-stat-strip">
                {Object.entries({
                    'Standings to update': changed,
                    'New games': plan.changes.filter(c => !c.old).length,
                    'Revised games': plan.changes.filter(c => c.old).length,
                    'Awaiting scores': plan.games.filter(g => g.result === 'UNDECIDED').length,
                }).map(([label, value]) => <div key={label} className="almanac-stat">
                    <div className="almanac-stat-value">{value}</div>
                    <div className="almanac-stat-label">{label}</div>
                </div>)}
            </div>
            <h2 className="almanac-section-title">{year} standings</h2>
            <p className="archive-note">Team names, manager assignments, power ratings, playoff records and final finishes stay unchanged. Name differences are shown for review.</p>
            <div className="almanac-table-wrap">
                <table className="almanac-table">
                    <thead><tr><th>Manager</th><th>Beer League</th><th>ESPN team</th><th>Current → Proposed</th></tr></thead>
                    <tbody>{plan.teams.map(t => <tr key={t.teamId}>
                        <td className="almanac-row-title" data-label="Manager">{t.manager}</td>
                        <td data-label="Beer League">{t.localName}</td>
                        <td data-label="ESPN team">{t.espnName} (#{t.teamId})</td>
                        <td data-label="Changes"><div>{t.changes.length ? t.changes.map(c =>
                            <div key={c.field}>{c.field.replace(/([A-Z])/g, ' $1').toLowerCase()} · {c.before} → {c.after}</div>
                        ) : 'Unchanged'}</div></td>
                    </tr>)}</tbody>
                </table>
            </div>
            <details className="archive-note">
                <summary>Matchup changes ({plan.changes.length})</summary>
                {plan.needsSchema && <p>The matchup table has not been created yet.</p>}
                {plan.changes.map(({game, old}) =>
                    <p key={game.espnId}>Week {game.week} · {names.get(game.awayId)} at {names.get(game.homeId)} ·
                        {old && <> {old.awayPoints ?? 'Pending'} / {old.homePoints ?? 'Pending'} ({old.result}) → </>}
                        {game.result === 'UNDECIDED' ? ' Pending' : ' ' + game.awayPoints + ' / ' + game.homePoints + ' (' + game.result + ')'}
                    </p>)}
            </details>
        </>}
    </div>
}
