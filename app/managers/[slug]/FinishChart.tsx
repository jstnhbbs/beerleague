import Link from 'next/link'

interface Season { year: number; finish: number; teams: number; champion: boolean }
const WIDTH = 720, HEIGHT = 230, LEFT = 44, RIGHT = 24, TOP = 26, BOTTOM = 34

/** Final finish by season, first place at the top. Seasons away from the league break the line. */
export default function FinishChart({ seasons }: { seasons: Season[] }) {
    if (seasons.length < 2) return null
    const sorted = [...seasons].sort((a, b) => a.year - b.year)
    const from = sorted[0].year, to = sorted.at(-1)!.year
    const last = Math.max(...sorted.map(s => s.teams))
    const x = (year: number) => LEFT + 12 + (year - from) / (to - from) * (WIDTH - LEFT - RIGHT - 12)
    const y = (finish: number) => TOP + (finish - 1) / (last - 1) * (HEIGHT - TOP - BOTTOM)
    const line = sorted.map((s, i) =>
        (i && sorted[i - 1].year === s.year - 1 ? 'L' : 'M') + x(s.year).toFixed(1) + ' ' + y(s.finish).toFixed(1)).join(' ')
    return <div className="finish-chart" tabIndex={0} role="group" aria-label="Finish by season chart">
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img"
            aria-label={'Final finish by season: ' + sorted.map(s => `${s.year}, ${s.finish} of ${s.teams}`).join('; ')}>
            {[1, Math.round((1 + last) / 2), last].map(rank => <g key={rank}>
                <line className="grid" x1={LEFT} x2={WIDTH - RIGHT} y1={y(rank)} y2={y(rank)} />
                <text x={LEFT - 10} y={y(rank) + 4} textAnchor="end">#{rank}</text>
            </g>)}
            {Array.from({ length: to - from + 1 }, (_, i) => from + i).map(year =>
                <text key={year} x={x(year)} y={HEIGHT - 8} textAnchor="middle">{year}</text>)}
            <path d={line} />
            {sorted.map(s => <Link key={s.year} href={'/seasons/' + s.year} aria-label={`${s.year}: #${s.finish} of ${s.teams}`}>
                <title>{`${s.year}: #${s.finish} of ${s.teams}${s.champion ? ', champion' : ''}`}</title>
                <circle className="hit" cx={x(s.year)} cy={y(s.finish)} r={18} />
                <circle className={s.champion ? 'dot title' : 'dot'} cx={x(s.year)} cy={y(s.finish)} r={s.champion ? 8 : 5} />
                {s.champion && <text className="label" x={x(s.year)} y={y(s.finish) - 13} textAnchor="middle">Champion</text>}
            </Link>)}
        </svg>
    </div>
}
