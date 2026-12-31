import Link from 'next/link'
import {
    KEEPER_RULES,
    KEEPER_HISTORY_YEARS,
    displayKeeperValue,
    keeperSeasonLabel,
} from '@/lib/keepers'
import { getKeepersTracker } from '@/lib/queries'
import '../almanac.css'
import './keepers.css'

export { dynamic } from '@/lib/db/route-config'

export default async function KeepersPage() {
    const tracker = await getKeepersTracker()
    const declaredCount = tracker.rows.filter((row) => row.playerKept).length

    return (
        <div className="container">
            <header className="almanac-hero">
                <p className="almanac-eyebrow">League Business</p>
                <h1 className="almanac-title">Keepers {keeperSeasonLabel()}</h1>
                <p className="almanac-subtitle">
                    {tracker.rows.length > 0
                        ? `${declaredCount} of ${tracker.rows.length} active managers have declared a keeper for the ${tracker.keeperDraftYear} draft.`
                        : 'No active season is available yet.'}
                </p>
            </header>

            <div className="almanac-table-wrap">
                <table className="almanac-table keepers-table">
                    <thead>
                        <tr>
                            <th rowSpan={2}>Manager</th>
                            {KEEPER_HISTORY_YEARS.map((year) => (
                                <th
                                    key={year}
                                    colSpan={2}
                                    className="keepers-year-heading"
                                >
                                    {year}
                                </th>
                            ))}
                        </tr>
                        <tr>
                            {KEEPER_HISTORY_YEARS.flatMap((year) => [
                                <th key={`${year}-player`}>Player</th>,
                                <th key={`${year}-round`}>Round</th>,
                            ])}
                        </tr>
                    </thead>
                    <tbody>
                        {tracker.rows.map((row) => (
                            <tr key={row.managerId}>
                                <td
                                    className="almanac-row-title"
                                    data-label="Manager"
                                >
                                    <Link href={`/managers/${row.managerSlug}`}>
                                        {row.managerName}
                                    </Link>
                                </td>
                                {KEEPER_HISTORY_YEARS.flatMap((year) => {
                                    const keeper = row.history[year]
                                    return [
                                        <td
                                            key={`${year}-player`}
                                            data-label={`${year} Player`}
                                        >
                                            {displayKeeperValue(
                                                keeper.playerKept
                                            )}
                                        </td>,
                                        <td
                                            key={`${year}-round`}
                                            data-label={`${year} Round`}
                                        >
                                            {displayKeeperValue(
                                                keeper.roundKept
                                            )}
                                        </td>,
                                    ]
                                })}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <p><Link href="/drafts?view=keepers" className="text-link">See how each keeper paid off</Link></p>

            <section className="keepers-rules">
                <div className="keepers-rules-heading">
                    <h2 className="keepers-rules-title">Keeper Rules</h2>
                    <Link href="/rules#keeper-rules" className="text-link">
                        View in League Rules
                    </Link>
                </div>
                <ul className="keepers-rules-list">
                    {KEEPER_RULES.map((rule) => (
                        <li key={rule}>{rule}</li>
                    ))}
                </ul>
            </section>
        </div>
    )
}
