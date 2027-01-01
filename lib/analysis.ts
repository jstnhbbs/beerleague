// Pure calculations behind the comparison, bracket, luck, draft and transaction pages.
export interface Game {
    year: number; week: number; tier: string; result: string
    homeId: number; awayId: number; homePoints: number | null; awayPoints: number | null
}
export const REGULAR = 'NONE'
export const PLAYOFF = 'WINNERS_BRACKET'
export const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)
export const mean = (values: number[]) => values.length ? sum(values) / values.length : 0
export function median(values: number[]) {
    const sorted = [...values].sort((a, b) => a - b)
    const mid = Math.floor(sorted.length / 2)
    return !sorted.length ? 0 : sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}
export function groupBy<T, K>(rows: T[], key: (row: T) => K) {
    const groups = new Map<K, T[]>()
    for (const row of rows) groups.set(key(row), [...(groups.get(key(row)) ?? []), row])
    return groups
}

/* ── Manager comparison ── */
export function compareManagers(games: Game[], a: number, b: number) {
    const meetings = games
        .filter(g => g.result !== 'UNDECIDED' && [g.homeId, g.awayId].includes(a) && [g.homeId, g.awayId].includes(b))
        .sort((x, y) => x.year - y.year || x.week - y.week)
        .map(g => {
            const home = g.homeId === a
            const pointsA = (home ? g.homePoints : g.awayPoints) ?? 0
            const pointsB = (home ? g.awayPoints : g.homePoints) ?? 0
            const winner = g.result === 'TIE' ? null : (g.result === 'HOME') === home ? a : b
            return { year: g.year, week: g.week, tier: g.tier, pointsA, pointsB, winner,
                margin: Math.abs(pointsA - pointsB) }
        })
    const longest = { [a]: 0, [b]: 0 }
    let streak = { manager: null as number | null, length: 0 }
    for (const { winner } of meetings) {
        streak = winner !== null && winner === streak.manager
            ? { manager: winner, length: streak.length + 1 } : { manager: winner, length: winner === null ? 0 : 1 }
        if (winner !== null) longest[winner] = Math.max(longest[winner], streak.length)
    }
    const won = (id: number, rows = meetings) => rows.filter(m => m.winner === id)
    const biggest = (id: number) => won(id).reduce<typeof meetings[number] | null>(
        (best, m) => !best || m.margin > best.margin ? m : best, null)
    const playoffs = meetings.filter(m => m.tier === PLAYOFF)
    return {
        meetings, streak, longest,
        wins: { [a]: won(a).length, [b]: won(b).length },
        ties: meetings.filter(m => m.winner === null).length,
        average: { [a]: mean(meetings.map(m => m.pointsA)), [b]: mean(meetings.map(m => m.pointsB)) },
        biggest: { [a]: biggest(a), [b]: biggest(b) },
        closest: meetings.filter(m => m.winner !== null).reduce<typeof meetings[number] | null>(
            (best, m) => !best || m.margin < best.margin ? m : best, null),
        playoffs: { games: playoffs.length, [a]: won(a, playoffs).length, [b]: won(b, playoffs).length },
    }
}

/* ── Playoff bracket ── */
export type BracketSlot = { game: Game } | { bye: number }
export function winnerOf(game: Game) {
    return game.result === 'HOME' ? game.homeId : game.result === 'AWAY' ? game.awayId : null
}
export function buildBracket(games: Game[]) {
    const playoff = games.filter(g => g.tier === PLAYOFF)
    if (!playoff.length) return null
    const weeks = [...new Set(playoff.map(g => g.week))].sort((a, b) => a - b)
    const inWeek = (week: number) => playoff.filter(g => g.week === week)
    // Work back from the final so each matchup sits beside the games that fed it.
    let slots: BracketSlot[] = inWeek(weeks.at(-1)!).map(game => ({ game }))
    const rounds = [{ week: weeks.at(-1)!, slots }]
    for (const week of weeks.slice(0, -1).reverse()) {
        slots = slots.flatMap(slot => 'bye' in slot ? [] : [slot.game.homeId, slot.game.awayId].map((id): BracketSlot => {
            const game = inWeek(week).find(g => g.homeId === id || g.awayId === id)
            return game ? { game } : { bye: id }
        }))
        rounds.unshift({ week, slots })
    }
    const names = ['Championship', 'Semifinals', 'Quarterfinals']
    const single = rounds.at(-1)!.slots.length === 1
    const final = single ? inWeek(weeks.at(-1)!)[0] : null
    const semis = weeks.length > 1 ? inWeek(weeks.at(-2)!) : []
    const losers = semis.map(g => winnerOf(g) === g.homeId ? g.awayId : g.homeId)
    const third = final && losers.length === 2 ? games.find(g => g.week === final.week && g.tier !== PLAYOFF &&
        losers.includes(g.homeId) && losers.includes(g.awayId)) ?? null : null
    return {
        rounds: rounds.map((round, i) => ({ ...round,
            name: single ? names[rounds.length - 1 - i] ?? 'Round ' + (i + 1) : 'Round ' + (i + 1) })),
        champion: final ? winnerOf(final) : null, third,
    }
}

/* ── Luck and schedule strength (regular season only) ── */
export function buildLuck(games: Game[]) {
    const played = games.filter(g => g.tier === REGULAR && g.result !== 'UNDECIDED')
    const rows = new Map<string, { year: number; managerId: number; wins: number; losses: number; ties: number
        allWins: number; allLosses: number; allTies: number; expected: number; faced: number[]; baseline: number[] }>()
    for (const week of groupBy(played, g => g.year + ':' + g.week).values()) {
        const scores = week.flatMap(g => [
            { id: g.homeId, points: g.homePoints ?? 0, against: g.awayPoints ?? 0, side: 'HOME', result: g.result },
            { id: g.awayId, points: g.awayPoints ?? 0, against: g.homePoints ?? 0, side: 'AWAY', result: g.result },
        ])
        for (const s of scores) {
            const key = week[0].year + ':' + s.id
            const row = rows.get(key) ?? { year: week[0].year, managerId: s.id, wins: 0, losses: 0, ties: 0,
                allWins: 0, allLosses: 0, allTies: 0, expected: 0, faced: [], baseline: [] }
            const others = scores.filter(o => o.id !== s.id)
            const beat = others.filter(o => s.points > o.points).length
            const tied = others.filter(o => s.points === o.points).length
            row.allWins += beat
            row.allTies += tied
            row.allLosses += others.length - beat - tied
            row.expected += (beat + tied / 2) / others.length
            if (s.result === 'TIE') row.ties++
            else if (s.result === s.side) row.wins++
            else row.losses++
            row.faced.push(s.against)
            // What an average opponent scored that week, leaving this manager out.
            row.baseline.push(mean(others.map(o => o.points)))
            rows.set(key, row)
        }
    }
    return [...rows.values()].map(({ faced, baseline, ...row }) => ({ ...row, games: faced.length,
        luck: row.wins + row.ties / 2 - row.expected, schedule: mean(faced) - mean(baseline) }))
}
export type LuckRow = ReturnType<typeof buildLuck>[number]
export function careerLuck(rows: LuckRow[]) {
    return [...groupBy(rows, r => r.managerId)].map(([managerId, seasons]) => {
        const total = (key: 'wins' | 'losses' | 'ties' | 'allWins' | 'allLosses' | 'allTies' | 'expected' | 'games' | 'luck') =>
            sum(seasons.map(s => s[key]))
        return { managerId, year: 0, wins: total('wins'), losses: total('losses'), ties: total('ties'),
            allWins: total('allWins'), allLosses: total('allLosses'), allTies: total('allTies'),
            expected: total('expected'), games: total('games'), luck: total('luck'),
            schedule: sum(seasons.map(s => s.schedule * s.games)) / total('games') }
    })
}

/* ── Drafts and keepers ── */
export interface Pick {
    year: number; overall: number; round: number; managerId: number; managerName: string; managerSlug: string
    playerId: number; player: string; position: string; keeper: boolean; points: number | null
}
/**
 * Value = points above the median drafted player at the same position that season,
 * minus the average of that figure for everyone drafted (not kept) in the same round.
 * The position step stops quarterbacks from always looking like steals.
 */
export function scorePicks<T extends Pick>(picks: T[]) {
    return [...groupBy(picks, p => p.year).values()].flatMap(season => {
        const middle = new Map([...groupBy(season, p => p.position)]
            .map(([position, rows]) => [position, median(rows.map(p => p.points ?? 0))]))
        const above = (p: T) => (p.points ?? 0) - middle.get(p.position)!
        const rounds = new Map([...groupBy(season.filter(p => !p.keeper), p => p.round)]
            .map(([round, rows]) => [round, { value: mean(rows.map(above)), points: mean(rows.map(p => p.points ?? 0)) }]))
        return season.map(p => ({ ...p, roundPoints: rounds.get(p.round)?.points ?? 0,
            value: above(p) - (rounds.get(p.round)?.value ?? 0) }))
    })
}
export type ScoredPick = ReturnType<typeof scorePicks<Pick>>[number]
export function letterGrade(z: number) {
    return z >= 1.25 ? 'A+' : z >= 0.75 ? 'A' : z >= 0.25 ? 'B' : z >= -0.25 ? 'C' : z >= -1 ? 'D' : 'F'
}
/** Grades one season on a curve, using each manager's average pick value. Keepers are left out. */
export function gradeDraft(picks: ScoredPick[]) {
    const rows = [...groupBy(picks.filter(p => !p.keeper), p => p.managerId).values()].map(own => {
        const ranked = [...own].sort((a, b) => b.value - a.value)
        const { managerId, managerName, managerSlug, year } = own[0]
        return { managerId, managerName, managerSlug, year, picks: own.length,
            points: sum(own.map(p => p.points ?? 0)), value: mean(own.map(p => p.value)),
            best: ranked[0], worst: ranked.at(-1)! }
    })
    const average = mean(rows.map(r => r.value))
    const spread = Math.sqrt(mean(rows.map(r => (r.value - average) ** 2)))
    return rows.map(r => ({ ...r, grade: letterGrade(spread ? (r.value - average) / spread : 0) }))
        .sort((a, b) => b.value - a.value)
}

/* ── Transactions ── */
export interface MoveRow {
    year: number; week: number; type: string; managerId: number; managerName: string; managerSlug: string
    fromManagerId: number | null; playerId: number; player: string; position: string
    weeks: number; starts: number; points: number; startedPoints: number
}
export function buildTrades<T extends MoveRow>(moves: T[]) {
    const pair = (m: T) => [m.managerId, m.fromManagerId!].sort((a, b) => a - b).join('-')
    return [...groupBy(moves.filter(m => m.type === 'TRADE'), m => [m.year, m.week, pair(m)].join(':')).values()].map(rows => {
        const ids = [...new Set(rows.flatMap(m => [m.managerId, m.fromManagerId!]))]
        const sides = ids.map(managerId => {
            const got = rows.filter(m => m.managerId === managerId)
            return { managerId, got, points: sum(got.map(m => m.startedPoints)) }
        }).sort((a, b) => b.points - a.points)
        return { year: rows[0].year, week: rows[0].week, sides, gap: sides[0].points - sides[1].points }
    })
}
export function buildActivity(moves: MoveRow[]) {
    const trades = buildTrades(moves)
    return [...groupBy(moves, m => m.managerId).values()].map(own => {
        const adds = own.filter(m => m.type !== 'TRADE')
        const { managerId, managerName, managerSlug } = own[0]
        return { managerId, managerName, managerSlug, adds: adds.length,
            waivers: adds.filter(m => m.type === 'WAIVER').length,
            freeAgents: adds.filter(m => m.type === 'FREE_AGENT').length,
            trades: trades.filter(t => t.sides.some(s => s.managerId === managerId)).length,
            seasons: new Set(own.map(m => m.year)).size,
            points: sum(adds.map(m => m.startedPoints)),
            best: adds.reduce<MoveRow | null>((top, m) => !top || m.startedPoints > top.startedPoints ? m : top, null) }
    }).sort((a, b) => b.points - a.points)
}
