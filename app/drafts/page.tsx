import Link from 'next/link'
import PlayerName from '@/components/PlayerName'
import Tabs from '@/components/Tabs'
import { gradeDraft, groupBy, scorePicks, type ScoredPick } from '@/lib/analysis'
import { getDraftPicks } from '@/lib/analysis-queries'
import { getCompletedSeasonYears } from '@/lib/queries'
import '../almanac.css'
import '../analysis.css'

export const dynamic = 'force-dynamic'

const signed = (n: number) => (n > 0 ? '+' : '') + n.toFixed(0)
const tone = (n: number) => n >= 0.5 ? 'num up' : n <= -0.5 ? 'num down' : 'num'

function Picks({ picks, showYear = false, kept = false }: { picks: ScoredPick[]; showYear?: boolean; kept?: boolean }) {
    return <div className="almanac-table-wrap"><table className="almanac-table">
        <thead><tr><th>Player</th><th>Manager</th>{showYear && <th>Year</th>}<th>{kept ? 'Round cost' : 'Pick'}</th>
            <th>Points</th>{kept && <th>Round average</th>}<th>Value</th></tr></thead>
        <tbody>{picks.map(p => <tr key={p.year + '-' + p.overall}>
            <td className="almanac-row-title"><PlayerName name={p.player} position={p.position} />
                {p.keeper && !kept && <span className="champion-badge">Keeper</span>}</td>
            <td data-label="Manager"><Link href={'/managers/' + p.managerSlug}>{p.managerName}</Link></td>
            {showYear && <td className="num" data-label="Year"><Link href={'/drafts?year=' + p.year}>{p.year}</Link></td>}
            <td className="num" data-label={kept ? 'Round cost' : 'Pick'}>{kept ? p.round : `Rd ${p.round} · #${p.overall}`}</td>
            <td className="num" data-label="Points">{p.points?.toFixed(1) ?? '—'}</td>
            {kept && <td className="num" data-label="Round average">{p.roundPoints.toFixed(1)}</td>}
            <td className={tone(p.value)} data-label="Value">{signed(p.value)}</td>
        </tr>)}</tbody>
    </table></div>
}

export default async function Drafts({ searchParams }: { searchParams: { year?: string; view?: string } }) {
    const [raw, completed] = await Promise.all([getDraftPicks(), getCompletedSeasonYears()])
    const picks = scorePicks(raw)
    const years = [...new Set(picks.map(p => p.year))].sort((a, b) => b - a)
    const view = searchParams.view === 'all' || searchParams.view === 'keepers' ? searchParams.view : 'season'
    const year = years.find(y => y === Number(searchParams.year)) ?? years[0]
    const season = picks.filter(p => p.year === year)
    const finished = picks.filter(p => completed.includes(p.year))
    const byValue = (rows: ScoredPick[]) => [...rows].sort((a, b) => b.value - a.value)
    const drafted = byValue((view === 'all' ? finished : season).filter(p => !p.keeper))
    const keepers = byValue(picks.filter(p => p.keeper))
    const grades = gradeDraft(season)
    const history = [...groupBy(years.filter(y => completed.includes(y))
        .flatMap(y => gradeDraft(finished.filter(p => p.year === y)).map((g, i) => ({ ...g, rank: i + 1 }))),
        g => g.managerId).values()].map(own => ({ ...own[0], drafts: own.length,
            average: own.reduce((n, g) => n + g.value, 0) / own.length,
            firsts: own.filter(g => g.rank === 1).length,
            top: [...own].sort((a, b) => b.value - a.value)[0] }))
        .sort((a, b) => b.average - a.average)
    const label = (p: ScoredPick) => `${p.player} (Rd ${p.round})`

    return <div className="container analysis">
        <header className="almanac-hero">
            <p className="almanac-eyebrow">Draft history</p>
            <h1 className="almanac-title">{view === 'keepers' ? 'Keeper Value' : view === 'all' ? 'All-Time Drafts' : year + ' Draft'}</h1>
            <Tabs label="Draft views" items={[
                { href: '/drafts?year=' + year, name: 'By season', active: view === 'season' },
                { href: '/drafts?view=all', name: 'All-time', active: view === 'all' },
                { href: '/drafts?view=keepers', name: 'Keeper value', active: view === 'keepers' }]} />
            {view === 'season' && <Tabs label="Draft year" items={years.map(y =>
                ({ href: '/drafts?year=' + y, name: y, active: y === year }))} />}
        </header>
        {!picks.length ? <p>No drafts synced yet.</p> : <>
            {view === 'season' && <>
                {!completed.includes(year) && <p className="archive-note">The {year} season isn’t finished, so these grades are provisional.</p>}
                <h2 className="almanac-section-title">Draft grades</h2>
                <div className="almanac-table-wrap"><table className="almanac-table">
                    <thead><tr><th>Manager</th><th>Grade</th><th>Value per pick</th><th>Points drafted</th><th>Best pick</th><th>Worst pick</th></tr></thead>
                    <tbody>{grades.map(g => <tr key={g.managerId}>
                        <td className="almanac-row-title"><Link href={'/managers/' + g.managerSlug}>{g.managerName}</Link></td>
                        <td className="grade" data-label="Grade">{g.grade}</td>
                        <td className={tone(g.value)} data-label="Value per pick">{(g.value > 0 ? '+' : '') + g.value.toFixed(1)}</td>
                        <td className="num" data-label="Points drafted">{g.points.toFixed(0)}</td>
                        <td data-label="Best pick">{label(g.best)}</td>
                        <td data-label="Worst pick">{label(g.worst)}</td>
                    </tr>)}</tbody>
                </table></div>
            </>}
            {view === 'all' && <>
                <h2 className="almanac-section-title">Best drafters</h2>
                <div className="almanac-table-wrap"><table className="almanac-table">
                    <thead><tr><th>Manager</th><th>Drafts</th><th>Value per pick</th><th>Best draft of the year</th><th>Top draft</th></tr></thead>
                    <tbody>{history.map(h => <tr key={h.managerId}>
                        <td className="almanac-row-title"><Link href={'/managers/' + h.managerSlug}>{h.managerName}</Link></td>
                        <td className="num" data-label="Drafts">{h.drafts}</td>
                        <td className={tone(h.average)} data-label="Value per pick">{(h.average > 0 ? '+' : '') + h.average.toFixed(1)}</td>
                        <td className="num" data-label="Best draft of the year">{h.firsts}</td>
                        <td data-label="Top draft"><Link href={'/drafts?year=' + h.top.year}>{h.top.year} ({h.top.grade})</Link></td>
                    </tr>)}</tbody>
                </table></div>
            </>}
            {view === 'keepers' ? <>
                <p className="archive-note">ESPN has marked keepers since 2024. Value compares each keeper with the players drafted in the round it cost.
                    {' '}<Link className="text-link" href="/keepers">Current keepers and rules</Link></p>
                {years.map(y => {
                    const own = keepers.filter(p => p.year === y)
                    return own.length > 0 && <section key={y}>
                        <h2 className="almanac-section-title">{y} keepers{!completed.includes(y) && ' (season in progress)'}</h2>
                        <Picks picks={own} kept />
                    </section>
                })}
            </> : <>
                <h2 className="almanac-section-title">Biggest steals</h2>
                <Picks picks={drafted.slice(0, view === 'all' ? 10 : 5)} showYear={view === 'all'} />
                <h2 className="almanac-section-title">Biggest busts</h2>
                <Picks picks={drafted.slice(view === 'all' ? -10 : -5).reverse()} showYear={view === 'all'} />
            </>}
            {view === 'season' && <>
                <h2 className="almanac-section-title">Every pick</h2>
                {[...groupBy(season, p => p.round)].map(([round, rows]) =>
                    <details key={round} className="draft-round" open={round === 1}>
                        <summary>Round {round}</summary><Picks picks={rows} />
                    </details>)}
            </>}
            <p className="archive-note"><strong>Value</strong> starts with how far a player finished above or below the typical
                drafted player at the same position, then compares that with everyone else drafted in the same round.
                Points are full NFL season totals under that year’s scoring. Keepers don’t count toward draft grades.</p>
        </>}
    </div>
}
