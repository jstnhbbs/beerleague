import Link from 'next/link'
import Tabs from '@/components/Tabs'
import { buildLuck, careerLuck, type LuckRow } from '@/lib/analysis'
import { getGames } from '@/lib/analysis-queries'
import { getAllManagers } from '@/lib/queries'
import { formatRecord, formatWinPct } from '@/lib/utils'
import '../almanac.css'
import '../analysis.css'

export const dynamic = 'force-dynamic'

const signed = (n: number) => (n > 0 ? '+' : '') + n.toFixed(1)
const tone = (n: number) => n >= 0.05 ? 'num up' : n <= -0.05 ? 'num down' : 'num'

export default async function Luck({ searchParams }: { searchParams: { year?: string } }) {
    const [games, managers] = await Promise.all([getGames(), getAllManagers()])
    const all = buildLuck(games)
    const years = [...new Set(all.map(r => r.year))].sort((a, b) => b - a)
    const career = searchParams.year === 'all'
    const year = years.find(y => y === Number(searchParams.year)) ?? years[0]
    const rows = (career ? careerLuck(all) : all.filter(r => r.year === year)).sort((a, b) => b.luck - a.luck)
    const manager = (id: number) => managers.find(m => m.id === id)!
    const ranked = [...all].sort((a, b) => b.luck - a.luck)
    const hardest = [...all].sort((a, b) => b.schedule - a.schedule)[0]
    const card = (label: string, row: LuckRow | undefined, text: (r: LuckRow) => string) => row &&
        <div className="manager-insight-card"><span>{label}</span>
            <strong>{manager(row.managerId).name} · {row.year}</strong><p>{text(row)}</p></div>
    const wins = (r: LuckRow) => `${formatRecord(r.wins, r.losses, r.ties)}, but expected ${r.expected.toFixed(1)} wins`

    return <div className="container analysis">
        <header className="almanac-hero">
            <p className="almanac-eyebrow">Regular season</p>
            <h1 className="almanac-title">Luck & Schedule</h1>
            <p className="almanac-subtitle">Who earned their record, and who had the schedule to thank.</p>
            <Tabs label="Season" items={[{ href: '/luck?year=all', name: 'All-time', active: career },
                ...years.map(y => ({ href: '/luck?year=' + y, name: y, active: !career && y === year }))]} />
        </header>
        {!rows.length ? <p>No games yet.</p> : <>
            {career && <section className="manager-insight-grid" aria-label="Records">
                {card('Luckiest season', ranked[0], wins)}
                {card('Unluckiest season', ranked.at(-1), wins)}
                {card('Toughest schedule', hardest, r => `Opponents scored ${r.schedule.toFixed(1)} above average per game`)}
            </section>}
            <h2 className="almanac-section-title">{career ? 'All-time' : year}</h2>
            <div className="almanac-table-wrap"><table className="almanac-table">
                <thead><tr><th>Manager</th><th>Record</th><th>All-play record</th><th>All-play %</th>
                    <th>Expected wins</th><th>Luck</th><th>Schedule</th></tr></thead>
                <tbody>{rows.map(r => <tr key={r.managerId}>
                    <td className="almanac-row-title"><Link href={'/managers/' + manager(r.managerId).slug}>{manager(r.managerId).name}</Link></td>
                    <td className="num" data-label="Record">{formatRecord(r.wins, r.losses, r.ties)}</td>
                    <td className="num" data-label="All-play record">{formatRecord(r.allWins, r.allLosses, r.allTies)}</td>
                    <td className="num" data-label="All-play %">{formatWinPct(r.allWins, r.allLosses, r.allTies)}</td>
                    <td className="num" data-label="Expected wins">{r.expected.toFixed(1)}</td>
                    <td className={tone(r.luck)} data-label="Luck">{signed(r.luck)}</td>
                    <td className="num" data-label="Schedule">{signed(r.schedule)}</td>
                </tr>)}</tbody>
            </table></div>
            <div className="archive-note">
                <p><strong>All-play record</strong> is your record if you had played every team, every week.</p>
                <p><strong>Luck</strong> is real wins minus the wins that all-play record would usually earn.</p>
                <p><strong>Schedule</strong> is how many points per game your opponents scored above (+) or below (−) that week’s average. Higher is tougher.</p>
            </div>
        </>}
    </div>
}
