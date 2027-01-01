import type { Metadata } from 'next'
import Link from 'next/link'
import ShareImage from '@/components/ShareImage'
import { compareManagers } from '@/lib/analysis'
import { getGames } from '@/lib/analysis-queries'
import { getAllManagers, getManagerRankings } from '@/lib/queries'
import { formatCareerRecord, formatCareerWinPct } from '@/lib/stats'
import { formatRecord } from '@/lib/utils'
import '../almanac.css'
import '../analysis.css'

export const dynamic = 'force-dynamic'

const stage = (tier: string) => tier === 'NONE' ? 'Regular season' : tier === 'WINNERS_BRACKET' ? 'Playoffs' : 'Consolation'

type Props = { searchParams: { a?: string; b?: string } }

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
    const managers = searchParams.a && searchParams.b ? await getAllManagers() : []
    const [a, b] = [searchParams.a, searchParams.b].map(slug => managers.find(m => m.slug === slug))
    if (!a || !b || a === b) return { title: 'Compare Managers | Beer League Almanac' }
    const title = `${a.name} vs. ${b.name} | Beer League Almanac`
    return { title, openGraph: { title, images: [{ url: `/share/rivalry/?a=${a.slug}&b=${b.slug}`, width: 1200, height: 630 }] },
        twitter: { card: 'summary_large_image' } }
}

export default async function Compare({ searchParams }: Props) {
    const [rankings, games] = await Promise.all([getManagerRankings(), getGames()])
    const options = [...rankings].sort((x, y) => x.name.localeCompare(y.name))
    const a = rankings.find(m => m.slug === searchParams.a)
    const b = rankings.find(m => m.slug === searchParams.b)
    const ready = a && b && a !== b
    const result = ready ? compareManagers(games, a.managerId, b.managerId) : null
    const pair = ready ? [a, b] : []
    const nameOf = (id: number | null) => pair.find(m => m.managerId === id)?.name ?? 'Tie'
    const when = (m: { year: number; week: number }) => `${m.year}, week ${m.week}`
    const score = (m: { pointsA: number; pointsB: number }) =>
        [m.pointsA, m.pointsB].sort((x, y) => y - x).map(n => n.toFixed(2)).join('–')
    const rows = ready ? [
        ['Seasons', ...pair.map(m => m.stats.seasons)],
        ['Championships', ...pair.map(m => m.stats.championships)],
        ['Career record', ...pair.map(m => formatCareerRecord(m.stats))],
        ['Career win %', ...pair.map(m => formatCareerWinPct(m.stats))],
        ['Playoff appearances', ...pair.map(m => m.stats.playoffAppearances)],
        ['Playoff record', ...pair.map(m => formatRecord(m.stats.playoffWins, m.stats.playoffLosses))],
        ['Average finish', ...pair.map(m => m.stats.avgFinish?.toFixed(1) ?? '—')],
        ['Average power rating', ...pair.map(m => m.stats.avgPowerRating?.toFixed(1) ?? '—')],
        ['Points per season', ...pair.map(m => m.stats.avgPointsFor.toFixed(0))],
        ['Points per meeting', ...pair.map(m => result!.meetings.length ? result!.average[m.managerId].toFixed(1) : '—')],
        ['Longest win streak in series', ...pair.map(m => result!.longest[m.managerId])],
    ] : []

    return <div className="container analysis">
        <header className="almanac-hero">
            <p className="almanac-eyebrow">Rivalries</p>
            <h1 className="almanac-title">Compare Managers</h1>
            <p className="almanac-subtitle">Every meeting between any two managers since 2015.</p>
        </header>
        <form className="compare-form" action="/compare/" method="get">
            {(['a', 'b'] as const).map((key, i) => [
                i === 1 && <span key="versus" className="versus">vs</span>,
                <label key={key} className="admin-field">{i ? 'Second manager' : 'First manager'}
                    <select key={searchParams[key]} className="admin-select" name={key} required defaultValue={(i ? b : a)?.slug ?? ''}>
                        <option value="" disabled>Select a manager</option>
                        {options.map(m => <option key={m.slug} value={m.slug}>{m.name}</option>)}
                    </select>
                </label>,
            ])}
            <button className="admin-button">Compare</button>
        </form>
        {a && a === b && <p role="alert" className="archive-note">Pick two different managers.</p>}
        {ready && result && <>
            <section className="compare-score" aria-label="Series record">
                <Link href={'/managers/' + a.slug}>{a.name}</Link>
                <strong className="num">{result.wins[a.managerId]}–{result.wins[b.managerId]}{result.ties > 0 && '–' + result.ties}</strong>
                <Link href={'/managers/' + b.slug}>{b.name}</Link>
            </section>
            {result.meetings.length > 0 && <p className="compare-share"><ShareImage src={`/share/rivalry/?a=${a.slug}&b=${b.slug}`}
                filename={`${a.slug}-vs-${b.slug}.png`} label="Share this rivalry" /></p>}
            {result.meetings.length > 0 ? <section className="manager-insight-grid" aria-label="Series highlights">
                <div className="manager-insight-card"><span>Current streak</span>
                    <strong>{result.streak.length ? `${nameOf(result.streak.manager)}, ${result.streak.length} straight` : 'Last game tied'}</strong>
                </div>
                <div className="manager-insight-card"><span>Playoff meetings</span>
                    <strong>{result.playoffs.games
                        ? `${result.playoffs[a.managerId]}–${result.playoffs[b.managerId]}` : 'None yet'}</strong>
                    {result.playoffs.games > 0 && <p>{a.name}’s record against {b.name}</p>}
                </div>
                {result.closest && <div className="manager-insight-card"><span>Closest game</span>
                    <strong>{nameOf(result.closest.winner)} by {result.closest.margin.toFixed(2)}</strong>
                    <p>{score(result.closest)} · {when(result.closest)}</p>
                </div>}
                {pair.map(m => {
                    const win = result.biggest[m.managerId]
                    return win && <div key={m.slug} className="manager-insight-card"><span>{m.name}’s biggest win</span>
                        <strong>By {win.margin.toFixed(2)}</strong>
                        <p>{score(win)} · {when(win)}</p>
                    </div>
                })}
            </section> : <p className="archive-note">These two have never played each other.</p>}
            <h2 className="almanac-section-title">Side by side</h2>
            <div className="almanac-table-wrap"><table className="almanac-table">
                <thead><tr><th>Career</th><th>{a.name}</th><th>{b.name}</th></tr></thead>
                <tbody>{rows.map(([label, x, y]) => <tr key={label}>
                    <td className="almanac-row-title">{label}</td>
                    <td className="num" data-label={a.name}>{x}</td>
                    <td className="num" data-label={b.name}>{y}</td>
                </tr>)}</tbody>
            </table></div>
            {result.meetings.length > 0 && <>
                <h2 className="almanac-section-title">Every meeting ({result.meetings.length})</h2>
                <div className="almanac-table-wrap"><table className="almanac-table">
                    <thead><tr><th>Game</th><th>Stage</th><th>{a.name}</th><th>{b.name}</th><th>Winner</th><th>Margin</th></tr></thead>
                    <tbody>{[...result.meetings].reverse().map(m => <tr key={m.year + '-' + m.week}>
                        <td className="almanac-row-title"><Link href={'/seasons/' + m.year}>{m.year}</Link>&nbsp;· Week {m.week}</td>
                        <td data-label="Stage">{stage(m.tier)}</td>
                        <td className="num" data-label={a.name}>{m.pointsA.toFixed(2)}</td>
                        <td className="num" data-label={b.name}>{m.pointsB.toFixed(2)}</td>
                        <td data-label="Winner">{nameOf(m.winner)}</td>
                        <td className="num" data-label="Margin">{m.margin.toFixed(2)}</td>
                    </tr>)}</tbody>
                </table></div>
            </>}
        </>}
    </div>
}
