import Link from 'next/link'
import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import ShareImage from '@/components/ShareImage'
import { getHistory, getSeasonStandings } from '@/lib/queries'
import { getDraftPicks, getGames, getMoves, getSeasonStars } from '@/lib/analysis-queries'
import { buildRecap } from '@/lib/recap'
import { buildAwards } from '@/lib/records'
import { sortByRecord } from '@/lib/stats'
import { formatRecord } from '@/lib/utils'
import Bracket from './Bracket'
import '../../almanac.css'

export { dynamic } from '@/lib/db/route-config'

interface SeasonPageProps {
    params: {
        year: string
    }
}

export async function generateMetadata({ params }: SeasonPageProps): Promise<Metadata> {
    const year = Number(params.year)
    const champion = Number.isFinite(year) && (await getSeasonStandings(year)).find((row) => row.championshipWon)
    const title = `${params.year} Season | Beer League Almanac`
    return champion ? { title, description: `${champion.managerName} won the ${year} championship.`,
        openGraph: { title, images: [{ url: `/share/title/${year}/`, width: 1200, height: 630 }] },
        twitter: { card: 'summary_large_image' } } : { title }
}

export default async function SeasonPage({ params }: SeasonPageProps) {
    const year = Number(params.year)
    if (!Number.isFinite(year)) notFound()

    const [entries, games, history, picks, moves, stars] = await Promise.all([getSeasonStandings(year), getGames(year),
        getHistory(), getDraftPicks(), getMoves(), getSeasonStars()])
    if (entries.length === 0) notFound()

    const champion = entries.find((row) => row.championshipWon)
    // Finishes are placeholders until a champion is recorded.
    const standings = champion ? entries : sortByRecord(entries)
    const topScorer = [...standings].sort((a, b) => b.pointsFor - a.pointsFor)[0]
    const toughestSchedule = [...standings].sort(
        (a, b) => b.pointsAgainst - a.pointsAgainst
    )[0]
    const recap = buildRecap(year, history, games, buildAwards(year, { history, games, picks, moves, stars }))
    const playoffTeams = standings.filter((row) => row.playoffAppearance)
    const avgPointsFor =
        standings.reduce((sum, row) => sum + row.pointsFor, 0) / standings.length

    return (
        <div className="container">
            <header className="almanac-hero">
                <p className="almanac-eyebrow">
                    {champion ? 'Final Standings' : 'Season in Progress'}
                </p>
                <h1 className="almanac-title">{year} Season</h1>
                <p className="almanac-subtitle">
                    {champion
                        ? 'Champions highlighted in gold. Playoff teams marked with a star.'
                        : 'No champion yet. Sorted by regular-season record, then points for.'}
                </p>
            </header>

            <div className="almanac-stat-strip">
                <div className="almanac-stat">
                    <div className="almanac-stat-value">
                        {champion?.teamName ?? 'TBD'}
                    </div>
                    <div className="almanac-stat-label">
                        Champion{champion ? ` · ${champion.managerName}` : ''}
                    </div>
                </div>
                <div className="almanac-stat">
                    <div className="almanac-stat-value">
                        {topScorer?.pointsFor.toFixed(0) ?? '—'}
                    </div>
                    <div className="almanac-stat-label">
                        Top Points For{topScorer ? ` · ${topScorer.managerName}` : ''}
                    </div>
                </div>
                <div className="almanac-stat">
                    <div className="almanac-stat-value">
                        {avgPointsFor.toFixed(0)}
                    </div>
                    <div className="almanac-stat-label">Avg Points For</div>
                </div>
                <div className="almanac-stat">
                    <div className="almanac-stat-value">
                        {toughestSchedule?.pointsAgainst.toFixed(0) ?? '—'}
                    </div>
                    <div className="almanac-stat-label">
                        Toughest Schedule
                        {toughestSchedule ? ` · ${toughestSchedule.managerName}` : ''}
                    </div>
                </div>
            </div>

            {recap.length > 0 && <section className="recap">
                <h2 className="almanac-section-title">{champion ? 'Season Recap' : 'The Season So Far'}</h2>
                {recap.map((text) => <p key={text}>{text}</p>)}
                {champion && <ShareImage src={`/share/title/${year}/`} filename={`beer-league-${year}-champion.png`}
                    label="Share title banner" />}
            </section>}

            <Bracket
                games={games}
                names={new Map(entries.map((row) => [
                    row.managerId,
                    { name: row.managerName, slug: row.managerSlug },
                ]))}
            />

            {champion && playoffTeams.length > 0 && (
                <>
                    <h2 className="almanac-section-title">Playoff Snapshot</h2>
                    <div className="almanac-table-wrap season-playoff-table-wrap">
                        <table className="almanac-table">
                            <thead>
                                <tr>
                                    <th>Finish</th>
                                    <th>Team</th>
                                    <th>Manager</th>
                                    <th>Playoff Record</th>
                                    <th>Bye</th>
                                    <th>Result</th>
                                </tr>
                            </thead>
                            <tbody>
                                {playoffTeams.map((row) => (
                                    <tr
                                        key={row.id}
                                        className={
                                            row.championshipWon
                                                ? 'champion-row'
                                                : ''
                                        }
                                    >
                                        <td
                                            className="rank-cell num"
                                            data-label="Finish"
                                        >
                                            {row.finish}
                                        </td>
                                        <td
                                            className="almanac-row-title"
                                            data-label="Team"
                                        >
                                            {row.teamName}
                                            {row.championshipWon && (
                                                <span className="champion-badge">
                                                    Champ
                                                </span>
                                            )}
                                        </td>
                                        <td data-label="Manager">
                                            <Link
                                                href={`/managers/${row.managerSlug}`}
                                            >
                                                {row.managerName}
                                            </Link>
                                        </td>
                                        <td
                                            className="num"
                                            data-label="Playoff Record"
                                        >
                                            {formatRecord(
                                                row.playoffWins,
                                                row.playoffLosses
                                            )}
                                        </td>
                                        <td className="num" data-label="Bye">
                                            {row.playoffBye ? 'Yes' : 'No'}
                                        </td>
                                        <td data-label="Result">
                                            {row.championshipWon
                                                ? 'Champion'
                                                : row.finish === 2
                                                  ? 'Runner-up'
                                                  : 'Playoffs'}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </>
            )}

            <h2 className="almanac-section-title">
                {champion ? 'Final Standings' : 'Current Standings'}
            </h2>
            <div className="almanac-table-wrap">
                <table className="almanac-table">
                    <thead>
                        <tr>
                            <th>{champion ? 'Finish' : 'Rank'}</th>
                            <th>Team</th>
                            <th>Manager</th>
                            <th>Record</th>
                            <th>Pts For</th>
                            <th>Pts Against</th>
                            <th>Margin</th>
                            <th>PR</th>
                        </tr>
                    </thead>
                    <tbody>
                        {standings.map((row, index) => (
                            <tr
                                key={row.id}
                                className={
                                    row.championshipWon ? 'champion-row' : ''
                                }
                            >
                                <td className="rank-cell num" data-label={champion ? 'Finish' : 'Rank'}>
                                    {row.playoffAppearance ? '*' : ''}
                                    {champion ? row.finish : index + 1}
                                </td>
                                <td
                                    className="almanac-row-title"
                                    data-label="Team"
                                >
                                    {row.teamName}
                                    {row.championshipWon && (
                                        <span className="champion-badge">
                                            Champ
                                        </span>
                                    )}
                                </td>
                                <td data-label="Manager">
                                    <Link
                                        href={`/managers/${row.managerSlug}`}
                                    >
                                        {row.managerName}
                                    </Link>
                                </td>
                                <td className="num" data-label="Record">
                                    {formatRecord(
                                        row.regularSeasonWins,
                                        row.regularSeasonLosses,
                                        row.regularSeasonTies
                                    )}
                                </td>
                                <td className="num" data-label="Pts For">
                                    {row.pointsFor.toFixed(0)}
                                </td>
                                <td className="num" data-label="Pts Against">
                                    {row.pointsAgainst.toFixed(0)}
                                </td>
                                <td className="num" data-label="Margin">
                                    {(
                                        row.pointsFor - row.pointsAgainst
                                    ).toFixed(0)}
                                </td>
                                <td className="num" data-label="PR">
                                    {row.powerRating?.toFixed(1) ?? '—'}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    )
}
