import Link from 'next/link'
import { getAllSeasonYears, getCompletedSeasonYears } from '@/lib/queries'
import '../almanac.css'

export { dynamic } from '@/lib/db/route-config'

export default async function SeasonsPage() {
    const [years, completedYears] = await Promise.all([
        getAllSeasonYears(),
        getCompletedSeasonYears(),
    ])

    return (
        <div className="container">
            <header className="almanac-hero">
                <p className="almanac-eyebrow">Year by Year</p>
                <h1 className="almanac-title">Season Standings</h1>
                <p className="almanac-subtitle">
                    Browse standings for every season in league history.
                </p>
            </header>

            <div className="almanac-grid">
                {years.map((year) => (
                    <Link
                        key={year}
                        href={`/seasons/${year}`}
                        className="almanac-card"
                    >
                        <h2>{year} Season</h2>
                        <p>
                            {completedYears.includes(year)
                                ? 'View final standings, records, and point totals.'
                                : 'In progress. View current records and point totals.'}
                        </p>
                    </Link>
                ))}
            </div>
        </div>
    )
}
