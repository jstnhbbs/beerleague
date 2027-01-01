import { and, desc, eq, sql } from 'drizzle-orm'
import { db } from './db'
import { draftPicks, lineupSpots, lineupWeeks, managers, matchups, milestones, moves, players, seasons } from './db/schema'

export const POSITIONS = ['QB', 'RB', 'WR', 'TE', 'K', 'D/ST']

export async function getGames(year?: number) {
    return db.select({
        year: seasons.year, week: matchups.week, tier: matchups.tier, result: matchups.result,
        homeId: matchups.homeId, awayId: matchups.awayId,
        homePoints: matchups.homePoints, awayPoints: matchups.awayPoints,
    }).from(matchups).innerJoin(seasons, eq(matchups.seasonId, seasons.id))
        .where(year ? eq(seasons.year, year) : undefined)
}

export async function getDraftPicks() {
    return db.select({
        year: seasons.year, overall: draftPicks.overall, round: draftPicks.round,
        managerId: draftPicks.managerId, managerName: managers.name, managerSlug: managers.slug,
        playerId: draftPicks.playerId, player: players.name, position: players.position,
        keeper: draftPicks.keeper, points: draftPicks.points,
    }).from(draftPicks)
        .innerJoin(seasons, eq(draftPicks.seasonId, seasons.id))
        .innerJoin(managers, eq(draftPicks.managerId, managers.id))
        .innerJoin(players, eq(draftPicks.playerId, players.id))
        .orderBy(desc(seasons.year), draftPicks.overall)
}

export async function getMoves() {
    return db.select({
        year: seasons.year, week: moves.week, type: moves.type,
        managerId: moves.managerId, managerName: managers.name, managerSlug: managers.slug,
        fromManagerId: moves.fromManagerId,
        playerId: moves.playerId, player: players.name, position: players.position,
        weeks: moves.weeks, starts: moves.starts, points: moves.points, startedPoints: moves.startedPoints,
    }).from(moves)
        .innerJoin(seasons, eq(moves.seasonId, seasons.id))
        .innerJoin(managers, eq(moves.managerId, managers.id))
        .innerJoin(players, eq(moves.playerId, players.id))
        .orderBy(desc(seasons.year), moves.week)
}

const started = eq(lineupSpots.started, true)
const spotFields = {
    year: seasons.year, week: lineupSpots.week, managerId: lineupSpots.managerId,
    playerId: lineupSpots.playerId, player: players.name, position: players.position, points: lineupSpots.points,
}

/** Everything the record book needs from weekly lineups. The heavy lifting stays in the database. */
export async function getLineupData(year?: number) {
    const inYear = year ? eq(seasons.year, year) : undefined
    const spots = () => db.select(spotFields).from(lineupSpots)
        .innerJoin(seasons, eq(lineupSpots.seasonId, seasons.id))
        .innerJoin(players, eq(lineupSpots.playerId, players.id)).$dynamic()
    const total = sql<number>`sum(${lineupSpots.points})`
    const totals = { ...spotFields, points: total, starts: sql<number>`count(*)` }
    const [weeks, bench, seasonTotals, careerTotals, lineups] = await Promise.all([
        Promise.all(POSITIONS.map(position => spots().where(and(inYear, started, eq(players.position, position)))
            .orderBy(desc(lineupSpots.points)).limit(5))),
        spots().where(and(inYear, eq(lineupSpots.started, false))).orderBy(desc(lineupSpots.points)).limit(5),
        db.select(totals).from(lineupSpots)
            .innerJoin(seasons, eq(lineupSpots.seasonId, seasons.id))
            .innerJoin(players, eq(lineupSpots.playerId, players.id)).where(and(inYear, started))
            .groupBy(lineupSpots.seasonId, lineupSpots.managerId, lineupSpots.playerId).orderBy(desc(total)).limit(5),
        year ? [] : db.select(totals).from(lineupSpots)
            .innerJoin(seasons, eq(lineupSpots.seasonId, seasons.id))
            .innerJoin(players, eq(lineupSpots.playerId, players.id)).where(started)
            .groupBy(lineupSpots.managerId, lineupSpots.playerId).orderBy(desc(total)).limit(5),
        db.select({ year: seasons.year, week: lineupWeeks.week, managerId: lineupWeeks.managerId,
            points: lineupWeeks.points, optimal: lineupWeeks.optimal })
            .from(lineupWeeks).innerJoin(seasons, eq(lineupWeeks.seasonId, seasons.id)).where(inYear),
    ])
    return { weeks: weeks.flat(), bench, seasonTotals, careerTotals, lineups }
}
export type LineupData = Awaited<ReturnType<typeof getLineupData>>

/** The best player seasons by started points, one per season. */
export async function getSeasonStars() {
    const total = sql<number>`sum(${lineupSpots.points})`
    const rows = await db.select({ ...spotFields, points: total }).from(lineupSpots)
        .innerJoin(seasons, eq(lineupSpots.seasonId, seasons.id))
        .innerJoin(players, eq(lineupSpots.playerId, players.id)).where(started)
        .groupBy(lineupSpots.seasonId, lineupSpots.managerId, lineupSpots.playerId).orderBy(desc(total))
    return [...new Map(rows.reverse().map(r => [r.year, r])).values()]
}

/** A manager's most productive players across every season they started them. */
export async function getFranchisePlayers(managerId: number) {
    const total = sql<number>`sum(${lineupSpots.points})`
    return db.select({ playerId: players.id, player: players.name, position: players.position, points: total,
        starts: sql<number>`count(*)`, best: sql<number>`max(${lineupSpots.points})`,
        seasons: sql<number>`count(distinct ${lineupSpots.seasonId})` })
        .from(lineupSpots).innerJoin(players, eq(lineupSpots.playerId, players.id))
        .where(and(started, eq(lineupSpots.managerId, managerId)))
        .groupBy(lineupSpots.playerId).orderBy(desc(total)).limit(5)
}

export async function getMilestones() {
    return db.select().from(milestones).orderBy(desc(milestones.year), milestones.id)
}
