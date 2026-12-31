import { desc, eq } from 'drizzle-orm'
import { db } from './db'
import { draftPicks, managers, matchups, moves, players, seasons } from './db/schema'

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
