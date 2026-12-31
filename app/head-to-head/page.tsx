import { getMatchupHistory } from '@/lib/queries'
import HeadToHeadSelector from './HeadToHeadSelector'
import Link from 'next/link'
import '../almanac.css'

export { dynamic } from '@/lib/db/route-config'

export default async function HeadToHeadPage() {
    const { sortedManagers, sortedMatrix, count, years } = await getMatchupHistory()

    return (
        <div className="container">
            <header className="almanac-hero">
                <p className="almanac-eyebrow">Manager Matchups</p>
                <h1 className="almanac-title">Head-to-Head Records</h1>
                <p className="almanac-subtitle">
                    Completed regular-season, playoff and consolation games.
                </p>
                <Link className="text-link" href="/compare">Compare two managers</Link>
            </header>

            <div className="almanac-stat-strip">
                <div className="almanac-stat">
                    <div className="almanac-stat-value">
                        {sortedManagers.length}
                    </div>
                    <div className="almanac-stat-label">Managers</div>
                </div>
                <div className="almanac-stat">
                    <div className="almanac-stat-value">
                        {count}
                    </div>
                    <div className="almanac-stat-label">Games Logged</div>
                </div>
                <div className="almanac-stat">
                    <div className="almanac-stat-value">
                        {years[0]}-{years.at(-1)}
                    </div>
                    <div className="almanac-stat-label">Seasons</div>
                </div>
            </div>

            <div className="h2h-layout">
                <section>
                    <HeadToHeadSelector
                        managers={sortedManagers}
                        matrix={sortedMatrix}
                    />

                    <h2 className="almanac-section-title">
                        Manager Matrix
                    </h2>
                    <div className="almanac-table-wrap h2h-table-wrap">
                        <table className="almanac-table h2h-table">
                            <thead>
                                <tr>
                                    <th className="h2h-sticky h2h-corner">
                                        Manager
                                    </th>
                                    {sortedManagers.map((manager) => (
                                        <th key={manager}>{manager}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {sortedMatrix.map((row) => (
                                    <tr key={row.manager}>
                                        <th
                                            className="h2h-sticky"
                                            scope="row"
                                        >
                                            {row.manager}
                                        </th>
                                        {row.records.map((record, index) => {
                                            const isSelf = record === '-'
                                            return (
                                                <td
                                                    key={`${row.manager}-${sortedManagers[index]}`}
                                                    className={
                                                        isSelf
                                                            ? 'num h2h-self'
                                                            : 'num'
                                                    }
                                                    data-label={
                                                        sortedManagers[index]
                                                    }
                                                >
                                                    {record}
                                                </td>
                                            )
                                        })}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>
        </div>
    )
}
