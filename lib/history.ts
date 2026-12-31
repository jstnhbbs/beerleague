import type { getHistory } from './queries'
import { winPct } from './utils'

type Entry = Awaited<ReturnType<typeof getHistory>>[number]
type Holder = Pick<Entry, 'managerId' | 'managerName' | 'managerSlug'> & {
    year?: number
    teamName?: string
}
export type Honor = { title: string; value: string; holders: Holder[] }

function leader<T extends Holder>(title: string, rows: T[], score: (row: T) => number, unit = ''): Honor {
    const best = Math.max(...rows.map(score))
    return {
        title,
        value: best.toLocaleString('en-US', { maximumFractionDigits: 2 }) + unit,
        holders: rows.filter(row => score(row) === best),
    }
}

const points = (row: Entry) => Math.round(row.pointsFor * 100) / 100
const margin = (row: Entry) => Math.round((row.pointsFor - row.pointsAgainst) * 100) / 100

function seasonLeaders(rows: Entry[]) {
    const awards = [
        leader('Most points', rows, points, ' pts'),
        leader('Best point differential', rows, margin, ' pts'),
        leader('Most regular-season wins', rows, row => row.regularSeasonWins),
    ]
    const moves = rows.filter(row => row.moves !== null)
    if (moves.some(row => row.moves)) awards.push(leader('Most moves', moves, row => row.moves!))
    return awards
}

function awardsFor(rows: Entry[]): Honor[] {
    const champion = rows.filter(row => row.championshipWon)
    if (champion.length !== 1) return []
    return [
        { title: 'Champion', value: '1st', holders: champion },
        ...seasonLeaders(rows),
        { title: 'Last place', value: '#' + rows.length, holders: rows.filter(row => row.finish === rows.length) },
    ].filter(award => award.holders.length)
}

export function buildHistory(entries: Entry[]) {
    const years = [...new Set(entries.map(row => row.year))].sort((a, b) => a - b)
    const seen = new Set<number>()
    let previous: Entry[] = []
    const seasons = years.map(year => {
        const rows = entries.filter(row => row.year === year)
            .sort((a, b) => a.managerName.localeCompare(b.managerName))
        const newcomers = rows.filter(row => !seen.has(row.managerId))
        const returning = rows.filter(row => seen.has(row.managerId) &&
            !previous.some(old => old.managerId === row.managerId))
        const absent = previous.filter(old => !rows.some(row => row.managerId === old.managerId))
        const changes = rows.flatMap(row => {
            const old = previous.find(other => other.managerId === row.managerId)
            return old && old.teamName !== row.teamName ? [{ row, from: old.teamName }] : []
        })
        const delta = previous.length ? rows.length - previous.length : 0
        rows.forEach(row => seen.add(row.managerId))
        previous = rows
        return { year, rows, newcomers, returning, absent, changes, delta, awards: awardsFor(rows) }
    }).reverse()

    const completed = seasons.filter(s => s.awards.length)
    const rows = completed.flatMap(s => s.rows)
    const careers = [...new Set(rows.map(row => row.managerId))].map(managerId => {
        const career = rows.filter(row => row.managerId === managerId)
        const { managerName, managerSlug } = career[0]
        const wins = career.reduce((sum, row) => sum + row.regularSeasonWins, 0)
        const losses = career.reduce((sum, row) => sum + row.regularSeasonLosses, 0)
        const ties = career.reduce((sum, row) => sum + row.regularSeasonTies, 0)
        let streak = 0, longest = 0
        career.forEach((row, i) => {
            if (career[i - 1]?.year !== row.year + 1) streak = 0
            streak = row.championshipWon ? streak + 1 : 0
            longest = Math.max(longest, streak)
        })
        return {
            managerId, managerName, managerSlug, wins, longest,
            pct: winPct(wins, losses, ties) * 100,
            titles: career.filter(row => row.championshipWon).length,
            playoffs: career.filter(row => row.playoffAppearance).length,
            points: career.reduce((sum, row) => sum + row.pointsFor, 0),
        }
    })
    const records = careers.length ? [
        leader('Championships', careers, c => c.titles),
        leader('Consecutive titles', careers, c => c.longest),
        leader('Regular-season wins', careers, c => c.wins),
        leader('Regular-season win rate', careers, c => c.pct, '%'),
        leader('Points scored', careers, c => c.points, ' pts'),
        leader('Playoff appearances', careers, c => c.playoffs),
    ] : []
    return { seasons, completed, records, single: rows.length ? seasonLeaders(rows) : [] }
}
