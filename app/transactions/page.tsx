import Link from 'next/link'
import PlayerName from '@/components/PlayerName'
import Tabs from '@/components/Tabs'
import { buildActivity, buildTrades } from '@/lib/analysis'
import { getMoves } from '@/lib/analysis-queries'
import { getAllManagers } from '@/lib/queries'
import '../almanac.css'
import '../analysis.css'

export const dynamic = 'force-dynamic'

export default async function Transactions({ searchParams }: { searchParams: { year?: string } }) {
    const [moves, managers] = await Promise.all([getMoves(), getAllManagers()])
    const years = [...new Set(moves.map(m => m.year))].sort((a, b) => b - a)
    const all = searchParams.year === 'all'
    const year = years.find(y => y === Number(searchParams.year)) ?? years[0]
    const rows = all ? moves : moves.filter(m => m.year === year)
    const activity = buildActivity(rows)
    const trades = buildTrades(rows).sort((a, b) => b.year - a.year || b.week - a.week)
    const pickups = rows.filter(m => m.type !== 'TRADE').sort((a, b) => b.startedPoints - a.startedPoints).slice(0, all ? 20 : 10)
    const manager = (id: number) => managers.find(m => m.id === id)!

    return <div className="container analysis">
        <header className="almanac-hero">
            <p className="almanac-eyebrow">Waivers, free agents and trades</p>
            <h1 className="almanac-title">Transactions</h1>
            <Tabs label="Season" items={[{ href: '/transactions?year=all', name: 'All-time', active: all },
                ...years.map(y => ({ href: '/transactions?year=' + y, name: y, active: !all && y === year }))]} />
        </header>
        {!moves.length ? <p>No transactions synced yet.</p> : <>
            <h2 className="almanac-section-title">Best pickups</h2>
            <div className="almanac-table-wrap"><table className="almanac-table">
                <thead><tr><th>Player</th><th>Manager</th><th>Added</th><th>How</th><th>Starts</th><th>Points started</th></tr></thead>
                <tbody>{pickups.map(m => <tr key={[m.year, m.week, m.managerId, m.playerId].join('-')}>
                    <td className="almanac-row-title"><PlayerName name={m.player} position={m.position} /></td>
                    <td data-label="Manager"><Link href={'/managers/' + m.managerSlug}>{m.managerName}</Link></td>
                    <td className="num" data-label="Added">{all && m.year + ', '}Week {m.week}</td>
                    <td data-label="How">{m.type === 'WAIVER' ? 'Waivers' : 'Free agent'}</td>
                    <td className="num" data-label="Starts">{m.starts}</td>
                    <td className="num" data-label="Points started">{m.startedPoints.toFixed(1)}</td>
                </tr>)}</tbody>
            </table></div>
            <h2 className="almanac-section-title">Trades ({trades.length})</h2>
            <div className="trade-list">{trades.map(t =>
                <article className="trade" key={[t.year, t.week, ...t.sides.map(s => s.managerId)].join('-')}>
                    <h3>{t.year} · Week {t.week}{t.gap >= 0.1 && ` · ${manager(t.sides[0].managerId).name} came out ${t.gap.toFixed(1)} points ahead`}</h3>
                    <div className="trade-sides">{t.sides.map(s => <div key={s.managerId}>
                        <Link className="text-link" href={'/managers/' + manager(s.managerId).slug}>{manager(s.managerId).name}</Link> got
                        {s.got.map(m => <div key={m.playerId}><PlayerName name={m.player} position={m.position} /> <span className="muted num">· {m.startedPoints.toFixed(1)} pts in {m.starts} {m.starts === 1 ? 'start' : 'starts'}</span></div>)}
                        {!s.got.length && <div className="muted">Player no longer on the roster by week’s end</div>}
                    </div>)}</div>
                </article>)}
                {!trades.length && <p>No trades this season.</p>}
            </div>
            <h2 className="almanac-section-title">Manager activity</h2>
            <div className="almanac-table-wrap"><table className="almanac-table">
                <thead><tr><th>Manager</th>{all && <th>Seasons</th>}<th>Pickups</th><th>Waivers</th><th>Free agents</th><th>Trades</th><th>Points started</th><th>Best pickup</th></tr></thead>
                <tbody>{activity.map(a => <tr key={a.managerId}>
                    <td className="almanac-row-title"><Link href={'/managers/' + a.managerSlug}>{a.managerName}</Link></td>
                    {all && <td className="num" data-label="Seasons">{a.seasons}</td>}
                    <td className="num" data-label="Pickups">{a.adds}</td>
                    <td className="num" data-label="Waivers">{a.waivers}</td>
                    <td className="num" data-label="Free agents">{a.freeAgents}</td>
                    <td className="num" data-label="Trades">{a.trades}</td>
                    <td className="num" data-label="Points started">{a.points.toFixed(0)}</td>
                    <td data-label="Best pickup">{a.best ? `${a.best.player} (${a.best.startedPoints.toFixed(0)})` : '—'}</td>
                </tr>)}</tbody>
            </table></div>
            <p className="archive-note"><strong>Points started</strong> counts only what a player scored in that manager’s starting
                lineup after joining, until dropped or traded. ESPN’s detailed records begin in 2018.</p>
        </>}
    </div>
}
