import Link from 'next/link'
import { notFound } from 'next/navigation'
import {
    getManagerHeadToHeadRows,
    getManagerHeadToHeadSummary,
    MIN_MATCHUP_GAMES,
} from '@/lib/head-to-head'
import { buildTrades, scorePicks } from '@/lib/analysis'
import { getDraftPicks, getFranchisePlayers, getGames, getMoves, getSeasonStars } from '@/lib/analysis-queries'
import { buildAwards, coreRecords } from '@/lib/records'
import PlayerName from '@/components/PlayerName'
import FinishChart from './FinishChart'
import { getHistory, getManagerProfile, getMatchupHistory } from '@/lib/queries'
import { buildHistory } from '@/lib/history'
import { formatCareerRecord, formatCareerWinPct } from '@/lib/stats'
import { formatRecord } from '@/lib/utils'
import '../../almanac.css'
import '../../analysis.css'

export { dynamic } from '@/lib/db/route-config'

interface ManagerPageProps {
    params: {
        slug: string
    }
}

export default async function ManagerPage({ params }: ManagerPageProps) {
    const [profile, history] = await Promise.all([getManagerProfile(params.slug), getHistory()])
    if (!profile) notFound()

    const { manager, entries, completedYears, stats } = profile
    const [games, allPicks, allMoves, stars, franchise] = await Promise.all([
        getGames(), getDraftPicks(), getMoves(), getSeasonStars(), getFranchisePlayers(manager.id)])
    const { completed } = buildHistory(history)
    const names = new Map(history.map(row => [row.managerId, row.managerName]))
    const held = coreRecords({ history, games, names }).flatMap(section => section.records.flatMap(record =>
        record.rows.slice(0, record.leaders).filter(row => row.managerId === manager.id)
            .map(row => ({ section: section.key, text: [record.title, row.value, row.detail].filter(Boolean).join(' · ') }))))
    const drafted = scorePicks(allPicks).filter(p => p.managerId === manager.id && !p.keeper && completedYears.includes(p.year))
        .sort((a, b) => b.value - a.value)
    const moves = allMoves.filter(m => m.managerId === manager.id && m.type !== 'TRADE')
        .sort((a, b) => b.startedPoints - a.startedPoints)
    const trades = buildTrades(allMoves).filter(t => t.sides.some(s => s.managerId === manager.id))
    const tradeWins = trades.filter(t => t.gap >= 0.1 && t.sides[0].managerId === manager.id)
    const bestTrade = [...tradeWins].sort((a, b) => b.gap - a.gap)[0]
    const seasons = completed.filter(s => s.rows.some(r => r.managerId === manager.id))
    const bestSeason = entries
        .filter((entry) => completedYears.includes(entry.year))
        .sort((a, b) => a.finish - b.finish)[0]
    const topScoringSeason = [...entries].sort(
        (a, b) => b.pointsFor - a.pointsFor
    )[0]
    const toughestScheduleSeason = [...entries].sort(
        (a, b) => b.pointsAgainst - a.pointsAgainst
    )[0]
    const { sortedMatrix } = await getMatchupHistory()
    const opponents = getManagerHeadToHeadRows(manager.name, sortedMatrix)
    const h2hSummary = getManagerHeadToHeadSummary(manager.name, opponents)
    const rivalryRows = opponents
        .filter((matchup) => matchup.games > 0)
        .sort((a, b) => b.games - a.games || b.wins - a.wins)
        .slice(0, 6)

    return (
        <div className="container">
            <header className="manager-header">
                <div>
                    <p className="almanac-eyebrow">Manager Profile</p>
                    <h1>{manager.name}</h1>
                    <p className="manager-meta">
                        {stats.currentTeamName
                            ? `Latest team: ${stats.currentTeamName}`
                            : 'League manager'}
                    </p>
                </div>
                <div className="manager-highlights">
                    <span className="highlight-pill">
                        <strong>{stats.championships}</strong> {stats.championships === 1 ? 'title' : 'titles'}
                    </span>
                    <span className="highlight-pill">
                        <strong>{formatCareerRecord(stats)}</strong> career
                    </span>
                    <span className="highlight-pill">
                        <strong>{formatCareerWinPct(stats)}</strong> win %
                    </span>
                    <span className="highlight-pill">
                        <strong>{stats.avgFinish?.toFixed(1) ?? '—'}</strong> avg
                        finish
                    </span>
                </div>
            </header>

            <div className="almanac-stat-strip">
                <div className="almanac-stat">
                    <div className="almanac-stat-value">{stats.seasons}</div>
                    <div className="almanac-stat-label">Seasons</div>
                </div>
                <div className="almanac-stat">
                    <div className="almanac-stat-value">
                        {stats.playoffAppearances}
                    </div>
                    <div className="almanac-stat-label">Playoff Apps</div>
                </div>
                <div className="almanac-stat">
                    <div className="almanac-stat-value">
                        {stats.avgPointsFor.toFixed(0)}
                    </div>
                    <div className="almanac-stat-label">Avg Pts For</div>
                </div>
                <div className="almanac-stat">
                    <div className="almanac-stat-value">
                        {stats.bestFinish ?? '—'}
                    </div>
                    <div className="almanac-stat-label">Best Finish</div>
                </div>
                <div className="almanac-stat">
                    <div className="almanac-stat-value">
                        {formatRecord(stats.playoffWins, stats.playoffLosses)}
                    </div>
                    <div className="almanac-stat-label">Playoff Record</div>
                </div>
            </div>

            <section className="manager-insight-grid" aria-label="Manager insights">
                <div className="manager-insight-card">
                    <span>Best Season</span>
                    <strong>
                        {bestSeason
                            ? `${bestSeason.year} · ${bestSeason.teamName}`
                            : '—'}
                    </strong>
                    <p>
                        {bestSeason
                            ? `Finished ${bestSeason.finish} with a ${formatRecord(
                                  bestSeason.regularSeasonWins,
                                  bestSeason.regularSeasonLosses,
                                  bestSeason.regularSeasonTies
                              )} regular-season record.`
                            : 'No completed seasons logged.'}
                    </p>
                </div>
                <div className="manager-insight-card">
                    <span>Top Scoring Season</span>
                    <strong>
                        {topScoringSeason
                            ? `${topScoringSeason.pointsFor.toFixed(0)} pts`
                            : '—'}
                    </strong>
                    <p>
                        {topScoringSeason
                            ? `${topScoringSeason.year} ${topScoringSeason.teamName}`
                            : 'No scoring data logged.'}
                    </p>
                </div>
                <div className="manager-insight-card">
                    <span>Toughest Schedule</span>
                    <strong>
                        {toughestScheduleSeason
                            ? `${toughestScheduleSeason.pointsAgainst.toFixed(0)} PA`
                            : '—'}
                    </strong>
                    <p>
                        {toughestScheduleSeason
                            ? `${toughestScheduleSeason.year} ${toughestScheduleSeason.teamName}`
                            : 'No schedule strength data logged.'}
                    </p>
                </div>
                <div className="manager-insight-card">
                    <span>Head-to-Head</span>
                    <strong>
                        {h2hSummary
                            ? formatRecord(
                                  h2hSummary.wins,
                                  h2hSummary.losses,
                                  h2hSummary.ties
                              )
                            : '—'}
                    </strong>
                    <p>
                        {h2hSummary?.bestMatchup || h2hSummary?.toughestMatchup
                            ? `Best vs ${h2hSummary.bestMatchup?.opponent ?? '—'}; toughest vs ${h2hSummary.toughestMatchup?.opponent ?? '—'} (min. ${MIN_MATCHUP_GAMES} games).`
                            : `No opponent faced ${MIN_MATCHUP_GAMES}+ times.`}
                    </p>
                </div>
            </section>

            {!!seasons.length && <section className="franchise">
                <h2 className="almanac-section-title">Trophy Cabinet</h2>
                {held.length > 0 && <details open>
                    <summary>League records held ({held.length})</summary>
                    {held.map(h => <p key={h.text}><Link className="text-link" href={'/history?section=' + h.section}>{h.text}</Link></p>)}
                </details>}
                <h3>Final finishes and awards</h3>
                <FinishChart seasons={seasons.map(s => {
                    const row = s.rows.find(r => r.managerId === manager.id)!
                    return { year: s.year, finish: row.finish, teams: s.rows.length, champion: row.championshipWon }
                })} />
                {seasons.map(s => {
                    const row = s.rows.find(r => r.managerId === manager.id)!
                    const awards = [...s.awards, ...buildAwards(s.year, { history, games, picks: allPicks, moves: allMoves, stars })]
                        .filter(a => !a.shame && a.holders.some(h => h.managerId === manager.id))
                    return <Link key={s.year} className="finish-line" href={'/history?view=awards&year=' + s.year}>
                        <strong>{s.year}</strong>
                        <span>#{row.finish} of {s.rows.length}</span>
                        <span>{awards.map(a => a.title).join(' · ')}</span>
                    </Link>
                })}
            </section>}

            {drafted.length > 0 && <>
                <h2 className="almanac-section-title">Front Office</h2>
                <section className="manager-insight-grid" aria-label="Drafts, pickups and trades">
                    <div className="manager-insight-card"><span>Best pick</span>
                        <strong>{drafted[0].player}</strong>
                        <p>{drafted[0].year} round {drafted[0].round}, {(drafted[0].points ?? 0).toFixed(0)} points</p></div>
                    <div className="manager-insight-card"><span>Worst pick</span>
                        <strong>{drafted.at(-1)!.player}</strong>
                        <p>{drafted.at(-1)!.year} round {drafted.at(-1)!.round}, {(drafted.at(-1)!.points ?? 0).toFixed(0)} points</p></div>
                    <div className="manager-insight-card"><span>Best pickup</span>
                        <strong>{moves[0]?.player ?? '—'}</strong>
                        <p>{moves[0] ? `Added ${moves[0].year} week ${moves[0].week}, ${moves[0].startedPoints.toFixed(0)} points started` : 'No pickups since 2018'}</p></div>
                    <div className="manager-insight-card"><span>Trades won</span>
                        <strong>{trades.length ? `${tradeWins.length} of ${trades.length}` : '—'}</strong>
                        <p>{bestTrade ? `Best: +${bestTrade.gap.toFixed(0)} points over ${names.get(bestTrade.sides[1].managerId)}, ${bestTrade.year}`
                            : trades.length ? 'Still looking for a clear win' : 'No trades since 2018'}</p></div>
                </section>
            </>}

            {franchise.length > 0 && <>
                <h2 className="almanac-section-title">Franchise Players</h2>
                <div className="almanac-table-wrap"><table className="almanac-table">
                    <thead><tr><th>Player</th><th>Points</th><th>Starts</th><th>Seasons</th><th>Best week</th></tr></thead>
                    <tbody>{franchise.map(p => <tr key={p.playerId}>
                        <td className="almanac-row-title"><PlayerName name={p.player} position={p.position} /></td>
                        <td className="num" data-label="Points">{p.points.toFixed(1)}</td>
                        <td className="num" data-label="Starts">{p.starts}</td>
                        <td className="num" data-label="Seasons">{p.seasons}</td>
                        <td className="num" data-label="Best week">{p.best.toFixed(1)}</td>
                    </tr>)}</tbody>
                </table></div>
                <p className="manager-meta">Points scored in {manager.name}’s starting lineup since 2018.</p>
            </>}

            {rivalryRows.length > 0 && (
                <>
                    <h2 className="almanac-section-title">Rivalry Snapshot</h2>
                    <div className="almanac-table-wrap manager-rivalry-table-wrap">
                        <table className="almanac-table">
                            <thead>
                                <tr>
                                    <th>Opponent</th>
                                    <th>Record</th>
                                    <th>Games</th>
                                    <th>Win %</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rivalryRows.map((matchup) => (
                                    <tr key={matchup.opponent}>
                                        <td
                                            className="almanac-row-title"
                                            data-label="Opponent"
                                        >
                                            <Link
                                                href={`/compare?a=${manager.slug}&b=${history.find((row) => row.managerName === matchup.opponent)?.managerSlug}`}
                                            >
                                                {matchup.opponent}
                                            </Link>
                                        </td>
                                        <td className="num" data-label="Record">
                                            {matchup.record}
                                        </td>
                                        <td className="num" data-label="Games">
                                            {matchup.games}
                                        </td>
                                        <td className="num" data-label="Win %">
                                            {matchup.winPct
                                                .toFixed(3)
                                                .replace(/^0/, '')}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </>
            )}

            <h2 className="almanac-section-title">Season History</h2>
            <div className="almanac-table-wrap">
                <table className="almanac-table">
                    <thead>
                        <tr>
                            <th>Year</th>
                            <th>Team</th>
                            <th>Finish</th>
                            <th>Record</th>
                            <th>Pts For</th>
                            <th>Pts Against</th>
                            <th>Margin</th>
                            <th>Playoffs</th>
                        </tr>
                    </thead>
                    <tbody>
                        {entries.map((entry) => (
                            <tr
                                key={entry.id}
                                className={
                                    entry.championshipWon ? 'champion-row' : ''
                                }
                            >
                                <td
                                    className="almanac-row-title"
                                    data-label="Year"
                                >
                                    <Link href={`/seasons/${entry.year}`}>
                                        {entry.year}
                                    </Link>
                                </td>
                                <td data-label="Team">
                                    {entry.teamName}
                                    {entry.championshipWon && (
                                        <span className="champion-badge">
                                            Champ
                                        </span>
                                    )}
                                </td>
                                <td className="num" data-label="Finish">
                                    {completedYears.includes(entry.year)
                                        ? entry.finish
                                        : '—'}
                                </td>
                                <td className="num" data-label="Record">
                                    {formatRecord(
                                        entry.regularSeasonWins,
                                        entry.regularSeasonLosses,
                                        entry.regularSeasonTies
                                    )}
                                </td>
                                <td className="num" data-label="Pts For">
                                    {entry.pointsFor.toFixed(0)}
                                </td>
                                <td className="num" data-label="Pts Against">
                                    {entry.pointsAgainst.toFixed(0)}
                                </td>
                                <td className="num" data-label="Margin">
                                    {(
                                        entry.pointsFor - entry.pointsAgainst
                                    ).toFixed(0)}
                                </td>
                                <td className="num" data-label="Playoffs">
                                    {entry.playoffAppearance
                                        ? formatRecord(
                                              entry.playoffWins,
                                              entry.playoffLosses
                                          )
                                        : '—'}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    )
}
