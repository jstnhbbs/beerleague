import { espnGet, managerFor } from './espn'

// Drafts go back to 2015. ESPN only kept weekly rosters and transactions from 2018.
export const FIRST_MOVES_YEAR = 2018
const POSITIONS: Record<number, string> = { 1: 'QB', 2: 'RB', 3: 'WR', 4: 'TE', 5: 'K', 16: 'D/ST' }
const INJURED = 21
const BENCH = [20, INJURED]

export type MoveType = 'WAIVER' | 'FREE_AGENT' | 'TRADE'
export interface RosterSpot { team: number; points: number; started: boolean }
export type Rosters = Map<number, Map<number, RosterSpot>>
export interface Add { week: number; team: number; playerId: number; type: MoveType }
export interface Move extends Add { from: number | null; weeks: number; starts: number; points: number; startedPoints: number }
export interface Player { id: number; name: string; position: string }

const round2 = (n: number) => Math.round(n * 100) / 100

/**
 * ESPN's accepted trades rarely list the players involved, so trades are read from the rosters:
 * a player who changes teams between weeks without a waiver or free-agent add was traded.
 */
export function planMoves(rosters: Rosters, adds: Add[], completedWeeks: number): Move[] {
    const last = Math.max(...rosters.keys())
    const added = (week: number, playerId: number, team?: number) => adds.find(a =>
        a.week === week && a.playerId === playerId && (team === undefined || a.team === team))
    const trades: (Add & { from: number })[] = []
    for (let week = 2; week <= last; week++) {
        for (const [playerId, { team }] of rosters.get(week)!) {
            const before = rosters.get(week - 1)!.get(playerId)?.team
            if (before === team || added(week, playerId, team)) continue
            // Picked up by one team and traded to another inside the same week.
            const from = added(week, playerId)?.team ?? before
            if (from === undefined) throw new Error('Unexplained roster change in week ' + week + ' for player ' + playerId)
            trades.push({ week, team, playerId, type: 'TRADE', from })
        }
    }
    const unique = new Map<string, Add & { from?: number }>()
    for (const move of [...adds, ...trades]) unique.set([move.week, move.team, move.playerId].join(':'), move)
    const moves = [...unique.values()]
    return moves.map(move => {
        const next = Math.min(...moves.filter(m => m.playerId === move.playerId && m.team === move.team &&
            m.week > move.week).map(m => m.week))
        const total = { weeks: 0, starts: 0, points: 0, startedPoints: 0 }
        for (let week = move.week; week <= completedWeeks && week < next; week++) {
            const spot = rosters.get(week)?.get(move.playerId)
            if (spot?.team !== move.team) {
                if (week === move.week) continue
                break
            }
            total.weeks++
            total.points += spot.points
            if (spot.started) {
                total.starts++
                total.startedPoints += spot.points
            }
        }
        return { ...move, from: move.from ?? null, ...total,
            points: round2(total.points), startedPoints: round2(total.startedPoints) }
    }).sort((a, b) => a.week - b.week)
}

/** Highest score a roster could have produced. Each player fills at most one slot he is eligible for. */
export function bestLineup(slots: number[], roster: { points: number; eligible: number[] }[]) {
    // best[mask] = top score using exactly the slots in the mask.
    let best = new Map([[0, 0]])
    for (const player of roster) {
        const next = new Map(best)
        for (const [mask, points] of best) slots.forEach((slot, i) => {
            const filled = mask | (1 << i)
            if (filled === mask || !player.eligible.includes(slot)) return
            if (points + player.points > (next.get(filled) ?? -Infinity)) next.set(filled, points + player.points)
        })
        best = next
    }
    return round2(Math.max(...best.values()))
}

const describe = (player: any): Player => ({
    id: player.id, name: player.fullName, position: POSITIONS[player.defaultPositionId] ?? 'Other',
})

export async function fetchDraft(year: number) {
    const league = await espnGet(year, ['mDraftDetail'])
    const raw: any[] = league.draftDetail?.picks ?? []
    const info = await espnGet(year, ['kona_player_info'], {}, { players: { filterIds: { value: raw.map(p => p.playerId) } } })
    const byId = new Map<number, any>(info.players.map((p: any) => [p.id, p.player]))
    const picks = raw.map(pick => {
        const manager = managerFor(year, pick.teamId)
        const player = byId.get(pick.playerId)
        if (!manager || !player) throw new Error('Unmapped draft pick ' + year + ' #' + pick.overallPickNumber)
        const season = (player.stats ?? []).find((s: any) =>
            s.seasonId === year && s.statSourceId === 0 && s.statSplitTypeId === 0)
        return { overall: pick.overallPickNumber as number, round: pick.roundId as number, manager,
            playerId: pick.playerId as number, keeper: Boolean(pick.keeper),
            points: season?.appliedTotal === undefined ? null : round2(season.appliedTotal) }
    })
    if (!picks.length || new Set(picks.map(p => p.overall)).size !== picks.length) throw new Error('Incomplete draft for ' + year)
    return { picks, players: [...byId.values()].map(describe) }
}

export async function fetchMoves(year: number, weeks: number, completedWeeks: number) {
    const rosters: Rosters = new Map()
    const players = new Map<number, Player>()
    const adds: Add[] = []
    const seen = new Set<string>()
    let accepted = 0
    const { settings } = await espnGet(year, ['mSettings'])
    const slots = Object.entries(settings.rosterSettings.lineupSlotCounts as Record<string, number>)
        .flatMap(([slot, count]) => BENCH.includes(Number(slot)) ? [] : Array<number>(count).fill(Number(slot)))
    const best: { week: number; team: number; optimal: number }[] = []
    for (let week = 1; week <= weeks; week++) {
        const period = { scoringPeriodId: String(week) }
        const { transactions = [] } = await espnGet(year, ['mTransactions2'], period)
        for (const tx of transactions) {
            if (seen.has(tx.id)) continue
            seen.add(tx.id)
            if (tx.type === 'TRADE_ACCEPT') accepted++
            if (tx.status !== 'EXECUTED' || tx.type === 'DRAFT') continue
            for (const item of tx.items ?? []) {
                if (item.type === 'ADD') adds.push({ week, team: item.toTeamId,
                    playerId: item.playerId, type: tx.type === 'WAIVER' ? 'WAIVER' : 'FREE_AGENT' })
            }
        }
        const spots = new Map<number, RosterSpot>()
        const { teams } = await espnGet(year, ['mRoster'], period)
        for (const team of teams) {
            const roster: { points: number; eligible: number[] }[] = []
            for (const entry of team.roster?.entries ?? []) {
                const player = entry.playerPoolEntry.player
                players.set(player.id, describe(player))
                // appliedStatTotal also includes the previous week, so read this week's own line.
                const stat = (player.stats ?? []).find((s: any) => s.seasonId === year &&
                    s.scoringPeriodId === week && s.statSourceId === 0 && s.statSplitTypeId === 1)
                spots.set(player.id, { team: team.id, points: stat?.appliedTotal ?? 0,
                    started: !BENCH.includes(entry.lineupSlotId) })
                if (entry.lineupSlotId !== INJURED) roster.push({ points: stat?.appliedTotal ?? 0, eligible: player.eligibleSlots })
            }
            best.push({ week, team: team.id, optimal: bestLineup(slots, roster) })
        }
        rosters.set(week, spots)
    }
    const planned = planMoves(rosters, adds, completedWeeks)
    const missing = [...new Set(planned.map(m => m.playerId))].filter(id => !players.has(id))
    if (missing.length) {
        const info = await espnGet(year, ['kona_player_info'], {}, { players: { filterIds: { value: missing } } })
        for (const p of info.players) players.set(p.id, describe(p.player))
    }
    const name = (team: number) => {
        const manager = managerFor(year, team)
        if (!manager) throw new Error('Unmapped team ' + team + ' in ' + year)
        return manager
    }
    const moves = planned.map(({ team, from, ...move }) =>
        ({ ...move, manager: name(team), fromManager: from === null ? null : name(from) }))
    // Started points per team and week, used to check the rosters against real matchup scores.
    const lineups = [...rosters].flatMap(([week, spots]) => {
        const totals = new Map<string, number>()
        for (const spot of spots.values()) if (spot.started)
            totals.set(name(spot.team), (totals.get(name(spot.team)) ?? 0) + spot.points)
        return [...totals].map(([manager, points]) => ({ week, manager, points: round2(points) }))
    })
    const spots = [...rosters].flatMap(([week, roster]) => [...roster].map(([playerId, { team, points, started }]) =>
        ({ week, manager: name(team), playerId, points: round2(points), started })))
    const optimal = best.map(({ team, ...row }) => ({ ...row, manager: name(team) }))
    return { moves, players: [...players.values()], accepted, lineups, spots, optimal }
}
