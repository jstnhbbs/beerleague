import { and, eq, sql } from 'drizzle-orm'
import type { db } from './db'
import { matchups, seasonEntries } from './db/schema'
import { planSeason, type League } from './espn'
import type { getHistory } from './queries'

type Database = typeof db

export async function previewSeason(database: Database, year: number, league: League,
    rows: Awaited<ReturnType<typeof getHistory>>) {
    const plan = planSeason(year, league, rows)
    const [exists] = await database.all(sql`SELECT name FROM sqlite_master WHERE type='table' AND name='matchups'`)
    const existing = exists ? await database.select().from(matchups)
        .where(eq(matchups.seasonId, plan.games[0].seasonId)) : []
    const byId = new Map(existing.map(g => [g.espnId, g]))
    const changes = plan.games.flatMap(game => {
        const old = byId.get(game.espnId)
        byId.delete(game.espnId)
        if (old && (old.homeId !== game.homeId || old.awayId !== game.awayId ||
            old.week !== game.week || (old.result !== 'UNDECIDED' && game.result === 'UNDECIDED'))) {
            throw new Error('Conflicting matchup ' + game.espnId + '. Review the schedule.')
        }
        if (old && old.homePoints === game.homePoints && old.awayPoints === game.awayPoints &&
            old.result === game.result && old.tier === game.tier) return []
        return [{ game, old }]
    })
    if (byId.size) throw new Error('Previously imported games missing from ESPN.')
    return { ...plan, changes, needsSchema: !exists }
}

export const matchupDDL = `CREATE TABLE IF NOT EXISTS matchups (
    season_id INTEGER NOT NULL REFERENCES seasons(id), espn_id INTEGER NOT NULL,
    week INTEGER NOT NULL, tier TEXT NOT NULL,
    home_id INTEGER NOT NULL REFERENCES managers(id), away_id INTEGER NOT NULL REFERENCES managers(id),
    home_points REAL, away_points REAL, result TEXT NOT NULL)`

export async function importSeasons(database: Database, plans: Awaited<ReturnType<typeof previewSeason>>[]) {
    await database.transaction(async tx => {
        await tx.run(sql.raw(matchupDDL))
        await tx.run(sql`CREATE UNIQUE INDEX IF NOT EXISTS matchups_season_id_espn_id_unique ON matchups(season_id, espn_id)`)
        for (const team of plans.flatMap(p => p.teams)) {
            if (!team.changes.length) continue
            const patch = Object.fromEntries(team.changes.map(c => [c.field, c.after]))
            const updated = await tx.update(seasonEntries).set(patch).where(and(
                eq(seasonEntries.id, team.entryId),
                eq(seasonEntries.managerId, team.managerId),
                eq(seasonEntries.seasonId, team.seasonId),
                ...team.changes.map(c => eq(seasonEntries[c.field], c.before))
            )).returning({ id: seasonEntries.id })
            if (!updated.length) throw new Error('Stale standings for ' + team.manager)
        }
        const changes = plans.flatMap(p => p.changes)
        const inserts = changes.filter(c => !c.old).map(c => c.game)
        for (let i = 0; i < inserts.length; i += 100) {
            await tx.insert(matchups).values(inserts.slice(i, i + 100))
        }
        for (const {game, old} of changes) {
            if (!old) continue
            const updated = await tx.update(matchups).set(game).where(and(
                eq(matchups.seasonId, game.seasonId), eq(matchups.espnId, game.espnId),
                eq(matchups.result, old.result), eq(matchups.homeId, old.homeId),
                eq(matchups.awayId, old.awayId), eq(matchups.week, old.week),
                sql`home_points IS ${old.homePoints} AND away_points IS ${old.awayPoints}`
            )).returning({ id: matchups.espnId })
            if (!updated.length) throw new Error('Stale matchup')
        }
        if ((await tx.all(sql`PRAGMA foreign_key_check`)).length) throw new Error('Foreign key violation')
    })
}
