import type { getHistory } from './queries'
import type { matchups } from './db/schema'

type Entry = Awaited<ReturnType<typeof getHistory>>[number]
type Game = typeof matchups.$inferInsert
type Side = { teamId: number; totalPoints?: number }
export interface League {
    id: number
    seasonId: number
    teams: {
        id: number
        name?: string
        location?: string
        nickname?: string
        record: { overall: { wins: number; losses: number; ties: number; pointsFor: number; pointsAgainst: number } }
    }[]
    schedule: {
        id: number
        matchupPeriodId: number
        playoffTierType: string
        winner: string
        home?: Side
        away?: Side
    }[]
}

// ESPN slots are reassigned. Only accept reviewed seasons and existing managers.
export function managerFor(year: number, id: number) {
    if (year < 2015 || year > 2026) return
    const slots: Record<number, string> = {
        1: 'Garrett Burkett', 3: year < 2024 ? 'Gregory Davis' : 'Price Bahcall',
        4: 'Paul Bullington', 5: 'Justin Hobbs', 7: 'Blade Healey',
    }
    if (year <= 2016) {
        slots[6] = 'Brandon Church'
        slots[8] = year === 2015 ? 'John Barker' : 'Logan Sartain'
    }
    if (year <= 2024) slots[2] = year < 2020 ? 'Tony Wilson' : 'Jackson Heard'
    if (year <= 2020) slots[9] = year === 2020 ? 'Matt Hamilton' : 'Matt Organ'
    if (year <= 2022) slots[10] = year < 2020 ? 'Matt Hamilton' : 'Matt Organ'
    if (year >= 2020 && year <= 2022) slots[11] = 'Ethan Whiddon'
    if (year >= 2020) slots[12] = 'Justin Dougher'
    if (year >= 2021) slots[13] = 'Andrew Womble'
    if (year >= 2023) {
        slots[14] = 'Michael Morales'
        slots[15] = year === 2023 ? 'Tony Wilson' : 'Matt Organ'
    }
    if (year >= 2025) slots[16] = 'Dillon Reed'
    return slots[id]
}

export async function espnGet(year: number, views: string[],
    params: Record<string, string> = {}, filter?: object): Promise<any> {
    const { ESPN_SWID, ESPN_S2, ESPN_LEAGUE_ID = '991537' } = process.env
    if (!ESPN_SWID || !ESPN_S2) throw new Error('ESPN credentials are missing on the server.')
    if (ESPN_LEAGUE_ID !== '991537') throw new Error('Manager mapping only covers Beer League.')
    const path = year < 2018 ? 'leagueHistory/991537?seasonId=' + year :
        'seasons/' + year + '/segments/0/leagues/991537'
    const url = new URL('https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/' + path)
    for (const view of views) url.searchParams.append('view', view)
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value)
    const response = await fetch(url, {
        headers: { Cookie: 'espn_s2=' + ESPN_S2 + '; SWID=' + ESPN_SWID,
            ...(filter && { 'X-Fantasy-Filter': JSON.stringify(filter) }) },
        redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15000),
    })
    if (!response.ok) throw new Error('ESPN request failed (' + response.status + '). Check the session.')
    const data = await response.json()
    return Array.isArray(data) ? data[0] : data
}

export async function fetchLeague(year: number): Promise<League> {
    return espnGet(year, ['mTeam', 'mMatchupScore'])
}

function ensure(ok: unknown, message: string): asserts ok {
    if (!ok) throw new Error(message)
}

export function planSeason(year: number, league: League, entries: Entry[]) {
    ensure(league?.id === 991537 && league.seasonId === year, 'Unexpected league or year')
    const rows = entries.filter(e => e.year === year)
    ensure(rows.length && league.teams.length === rows.length, 'Incomplete season roster')
    const ids = new Map<number, number>()
    const teams = league.teams.map(team => {
        const name = managerFor(year, team.id)
        const row = rows.find(r => r.managerName === name)
        ensure(row && !ids.has(team.id), 'Unmapped or duplicate ESPN team ' + team.id)
        ids.set(team.id, row.managerId)
        const { wins, losses, ties, pointsFor, pointsAgainst } = team.record.overall
        ensure([wins, losses, ties].every(n => Number.isInteger(n) && n >= 0) &&
            [pointsFor, pointsAgainst].every(Number.isFinite), 'Invalid standings for ' + name)
        // Preserve the league's historical postseason adjustments.
        const winDelta = wins - row.regularSeasonWins
        const lossDelta = losses - row.regularSeasonLosses
        const tieDelta = ties - row.regularSeasonTies
        const values = {
            regularSeasonWins: wins, regularSeasonLosses: losses, regularSeasonTies: ties,
            pointsFor: Number(pointsFor.toFixed(2)), pointsAgainst: Number(pointsAgainst.toFixed(2)),
            wins: row.wins + winDelta, losses: row.losses + lossDelta, ties: row.ties + tieDelta,
            gamesPlayed: row.gamesPlayed + winDelta + lossDelta + tieDelta,
        }
        const keys = Object.keys(values) as (keyof typeof values)[]
        const changes = keys.filter(k => values[k] !== row[k]).map(field => ({
            field, before: row[field], after: values[field],
        }))
        const espnName = (team.name ?? [team.location, team.nickname].join(' ')).trim().replace(/\s+/g, ' ')
        return { teamId: team.id, managerId: row.managerId, manager: row.managerName, localName: row.teamName, espnName,
            entryId: row.id, seasonId: row.seasonId, values, changes }
    })
    ensure(new Set(ids.values()).size === rows.length, 'Duplicate manager assignment')
    const games: Game[] = []
    const seen = new Set<number>()
    const played = new Set<string>()
    for (const g of league.schedule) {
        const { home, away, winner, matchupPeriodId: week } = g
        if (!home || !away) {
            ensure(year <= 2020 && week === 13 && ids.has((home ?? away)?.teamId ?? -1), 'Unexpected bye')
            continue
        }
        const homeId = ids.get(home.teamId)
        const awayId = ids.get(away.teamId)
        ensure(homeId && awayId && homeId !== awayId, 'Invalid opponents')
        ensure(Number.isInteger(g.id) && !seen.has(g.id) && Number.isInteger(week) && week > 0 &&
            !!g.playoffTierType, 'Invalid matchup')
        seen.add(g.id)
        for (const id of [homeId, awayId]) {
            const key = week + ':' + id
            ensure(!played.has(key), 'Duplicate team in week ' + week)
            played.add(key)
        }
        ensure(['HOME','AWAY','TIE','UNDECIDED'].includes(winner), 'Unknown game result')
        const pending = winner === 'UNDECIDED'
        ensure(pending || [home.totalPoints, away.totalPoints].every(Number.isFinite), 'Missing final scores')
        if (!pending && home.totalPoints !== away.totalPoints) {
            ensure(winner === (home.totalPoints! > away.totalPoints! ? 'HOME' : 'AWAY'),
                'Score mismatch in ' + year + ' week ' + week)
        }
        games.push({ seasonId: rows[0].seasonId, espnId: g.id, week, tier: g.playoffTierType,
            homeId, awayId, result: winner, homePoints: pending ? null : home.totalPoints,
            awayPoints: pending ? null : away.totalPoints })
    }
    const weeks = year <= 2020 ? 15 : year <= 2023 ? 16 : 17
    ensure(games.length === weeks * rows.length / 2 - Number(year <= 2020) &&
        games.every(g => g.week <= weeks && (year >= 2026 || g.result !== 'UNDECIDED')), 'Incomplete schedule')
    for (const team of teams) {
        const regular = games.filter(g => g.week <= weeks - 3 && g.result !== 'UNDECIDED' &&
            (g.homeId === team.managerId || g.awayId === team.managerId))
        const wins = regular.filter(g => g.result === (g.homeId === team.managerId ? 'HOME' : 'AWAY')).length
        const ties = regular.filter(g => g.result === 'TIE').length
        ensure(wins === team.values.regularSeasonWins && ties === team.values.regularSeasonTies &&
            regular.length - wins - ties === team.values.regularSeasonLosses,
            'Record mismatch in ' + year + ' for ' + team.manager)
    }
    return { year, teams, games }
}
