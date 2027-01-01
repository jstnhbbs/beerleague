import Link from 'next/link'
import RecordSpotlight from './RecordSpotlight'
import { getGames } from '@/lib/analysis-queries'
import { getAdminSession } from '@/lib/auth'
import { getLeagueSummary } from '@/lib/queries'
import { coreRecords } from '@/lib/records'
import './almanac.css'

export { dynamic } from '@/lib/db/route-config'

export default async function Home() {
    const [summary, games, adminSession] = await Promise.all([
        getLeagueSummary(),
        getGames(),
        getAdminSession(),
    ])

    const names = new Map(summary.history.map(row => [row.managerId, row.managerName]))
    const highlights = coreRecords({ history: summary.history, games, names }).flatMap(s => s.records).map(r => {
        const leaders = r.rows.slice(0, r.leaders)
        return `${r.title} · ${leaders[0].value} · ${leaders.length > 1
            ? [...new Set(leaders.map(l => names.get(l.managerId)))].join(', ')
            : `${names.get(leaders[0].managerId)}${leaders[0].detail ? ` (${leaders[0].detail})` : ''}`}`
    })
    const seasonCount = new Set(summary.history.map((row) => row.year)).size
    return (
        <div className="container">
            <header className="hall">
                <p className="almanac-eyebrow">Est. 2015</p>
                <h1>Beer League Almanac</h1>
                <p className="almanac-subtitle">
                    Every manager, season and championship, and the stories
                    behind every roster name.
                </p>
                <ul className="hall-facts">
                    <li><strong>{summary.managerCount}</strong> managers</li>
                    <li><strong>{seasonCount}</strong> seasons</li>
                    <li><strong>{summary.championships.length}</strong> championships</li>
                </ul>
                <ul className="banners" aria-label="Champions, newest first">
                    {summary.championships.map((c, i) => (
                        <li key={c.year}>
                            <Link
                                href={`/seasons/${c.year}`}
                                className={i === 0 ? 'banner reigning' : 'banner'}
                            >
                                <b>{c.year}</b>
                                <span>{c.managerName}</span>
                                <small>{c.teamName}</small>
                            </Link>
                        </li>
                    ))}
                </ul>
            </header>

            <RecordSpotlight items={highlights} />
            <div className="almanac-grid">
                <Link href="/history" className="almanac-card">
                    <h2>League History</h2>
                    <p>The full record book, annual awards and the league timeline.</p>
                </Link>
                <Link href="/managers" className="almanac-card">
                    <h2>Manager Rankings</h2>
                    <p>
                        Career power ratings, records, and playoff history for
                        every manager in league history.
                    </p>
                </Link>
                <Link href="/head-to-head" className="almanac-card">
                    <h2>Head-to-Head</h2>
                    <p>
                        Manager matchup records across the full schedule
                        history.
                    </p>
                </Link>
                <Link href="/compare" className="almanac-card">
                    <h2>Compare Managers</h2>
                    <p>Any two managers, every meeting, with scores, streaks and playoff history.</p>
                </Link>
                <Link href="/seasons" className="almanac-card">
                    <h2>Season Standings</h2>
                    <p>
                        Year-by-year final standings with records, points, and
                        playoff appearances.
                    </p>
                </Link>
                <Link href="/championships" className="almanac-card">
                    <h2>Championships</h2>
                    <p>
                        Every title run from 2015 to present — the champions,
                        teams, and season stats.
                    </p>
                </Link>
                <Link href="/luck" className="almanac-card">
                    <h2>Luck &amp; Schedule</h2>
                    <p>Who earned their record, and who had the schedule to thank.</p>
                </Link>
                <Link href="/drafts" className="almanac-card">
                    <h2>Drafts</h2>
                    <p>Every pick since 2015, with grades, steals, busts and keeper value.</p>
                </Link>
                <Link href="/transactions" className="almanac-card">
                    <h2>Transactions</h2>
                    <p>The best waiver pickups, every trade and who won it.</p>
                </Link>
                <Link href="/keepers" className="almanac-card">
                    <h2>Keepers</h2>
                    <p>
                        Current keeper declarations, draft pick costs, and
                        eligibility for the upcoming draft.
                    </p>
                </Link>
                <Link href="/rules" className="almanac-card">
                    <h2>Rules</h2>
                    <p>
                        League rules, keeper details, scoring settings, and
                        playoff structure.
                    </p>
                </Link>
                <Link href="/dues" className="almanac-card">
                    <h2>Dues</h2>
                    <p>
                        Current season payment status for active managers.
                    </p>
                </Link>
                {adminSession && (
                    <Link href="/admin" className="almanac-card">
                        <h2>Admin</h2>
                        <p>
                            Commissioner tools for dues, keepers, season
                            entries, and archive links.
                        </p>
                    </Link>
                )}
            </div>
        </div>
    )
}
