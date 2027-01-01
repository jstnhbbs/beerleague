// Loads drafts, player points and transactions. Dry run by default; --apply saves.
// Loads weekly lineups too. These tables only hold ESPN data, so each season is replaced in full on every run.
import './load-env'
import assert from 'node:assert/strict'
import { eq, sql } from 'drizzle-orm'
import { db } from '../lib/db'
import { draftPicks, lineupSpots, lineupWeeks, matchups, moves, players, seasons } from '../lib/db/schema'
import { FIRST_MOVES_YEAR, fetchDraft, fetchMoves, type Player } from '../lib/espn-details'
import { getAllManagers } from '../lib/queries'

const DDL = [
    `CREATE TABLE IF NOT EXISTS players (id integer PRIMARY KEY NOT NULL, name text NOT NULL, position text NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS draft_picks (
        season_id integer NOT NULL REFERENCES seasons(id), overall integer NOT NULL, round integer NOT NULL,
        manager_id integer NOT NULL REFERENCES managers(id), player_id integer NOT NULL REFERENCES players(id),
        keeper integer NOT NULL, points real)`,
    `CREATE UNIQUE INDEX IF NOT EXISTS draft_picks_season_id_overall_unique ON draft_picks (season_id, overall)`,
    `CREATE TABLE IF NOT EXISTS moves (
        season_id integer NOT NULL REFERENCES seasons(id), week integer NOT NULL, type text NOT NULL,
        manager_id integer NOT NULL REFERENCES managers(id), from_manager_id integer REFERENCES managers(id),
        player_id integer NOT NULL REFERENCES players(id), weeks integer NOT NULL, starts integer NOT NULL,
        points real NOT NULL, started_points real NOT NULL)`,
    `CREATE UNIQUE INDEX IF NOT EXISTS moves_season_id_week_manager_id_player_id_unique
        ON moves (season_id, week, manager_id, player_id)`,
    `CREATE TABLE IF NOT EXISTS lineup_spots (
        season_id integer NOT NULL REFERENCES seasons(id), week integer NOT NULL,
        manager_id integer NOT NULL REFERENCES managers(id), player_id integer NOT NULL REFERENCES players(id),
        points real NOT NULL, started integer NOT NULL)`,
    `CREATE UNIQUE INDEX IF NOT EXISTS lineup_spots_season_id_week_player_id_unique
        ON lineup_spots (season_id, week, player_id)`,
    `CREATE TABLE IF NOT EXISTS lineup_weeks (
        season_id integer NOT NULL REFERENCES seasons(id), week integer NOT NULL,
        manager_id integer NOT NULL REFERENCES managers(id), points real NOT NULL, optimal real NOT NULL)`,
    `CREATE UNIQUE INDEX IF NOT EXISTS lineup_weeks_season_id_week_manager_id_unique
        ON lineup_weeks (season_id, week, manager_id)`,
]

async function main() {
    const only = Number(process.argv.find(a => /^\d{4}$/.test(a)))
    const ids = new Map((await getAllManagers()).map(m => [m.name, m.id]))
    const id = (name: string) => {
        const found = ids.get(name)
        assert.ok(found, 'Missing manager ' + name)
        return found
    }
    const allPlayers = new Map<number, Player>()
    const plans: { seasonId: number; picks: (typeof draftPicks.$inferInsert)[]; moves: (typeof moves.$inferInsert)[]
        spots: (typeof lineupSpots.$inferInsert)[]; weeks: (typeof lineupWeeks.$inferInsert)[] }[] = []
    const years = (await db.select().from(seasons)).filter(s => !only || s.year === only).sort((a, b) => a.year - b.year)
    for (const { id: seasonId, year } of years) {
        const games = await db.select().from(matchups).where(eq(matchups.seasonId, seasonId))
        assert.ok(games.length, 'Sync matchups for ' + year + ' first')
        const weeks = Math.max(...games.map(g => g.week))
        const pending = games.filter(g => g.result === 'UNDECIDED').map(g => g.week)
        const completed = pending.length ? Math.min(...pending) - 1 : weeks
        const draft = await fetchDraft(year)
        const found = year >= FIRST_MOVES_YEAR ? await fetchMoves(year, weeks, completed) : null
        for (const p of [...(found?.players ?? []), ...draft.players]) allPlayers.set(p.id, p)
        const deals = new Set((found?.moves ?? []).filter(m => m.type === 'TRADE')
            .map(m => m.week + [m.manager, m.fromManager].sort().join()))
        assert.equal(deals.size, found?.accepted ?? 0, 'Trade count differs from ESPN in ' + year)
        let checked = 0
        const off: string[] = []
        for (const { week, manager, points } of found?.lineups ?? []) {
            const game = games.find(g => g.week === week && [g.homeId, g.awayId].includes(id(manager)))
            if (!game || week > completed) continue
            const score = (game.homeId === id(manager) ? game.homePoints : game.awayPoints)!
            checked++
            if (Math.abs(score - points) > 0.05) off.push(`wk${week} ${manager} lineup ${points} score ${score}`)
        }
        console.log(year, draft.picks.length, 'picks,', draft.picks.filter(p => p.keeper).length, 'keepers,',
            draft.picks.filter(p => p.points === null).length, 'without points |', found?.moves.length ?? 0, 'moves,',
            deals.size, 'trades | lineups', checked - off.length + '/' + checked, 'match scores')
        if (off.length) console.log('  ', off.slice(0, 5).join('; '))
        // Byes and consolation games don't count toward player records.
        const counts = new Set(games.filter(g => g.week <= completed && ['NONE', 'WINNERS_BRACKET'].includes(g.tier))
            .flatMap(g => [g.homeId, g.awayId].map(team => g.week + ':' + team)))
        const spots = (found?.spots ?? []).map(({ manager, ...s }) => ({ ...s, seasonId, managerId: id(manager) }))
            .filter(s => counts.has(s.week + ':' + s.managerId))
        const lineupRows = (found?.optimal ?? []).map(({ manager, ...o }) => ({ ...o, seasonId, managerId: id(manager),
            points: found!.lineups.find(l => l.week === o.week && l.manager === manager)?.points ?? 0 }))
            .filter(o => counts.has(o.week + ':' + o.managerId))
        for (const o of lineupRows) assert.ok(o.optimal >= o.points - 0.05,
            `Best lineup below actual in ${year} week ${o.week} for manager ${o.managerId}`)
        console.log('   ', spots.length, 'player weeks,', lineupRows.length, 'lineups')
        plans.push({ seasonId, spots, weeks: lineupRows,
            picks: draft.picks.map(({ manager, ...p }) => ({ ...p, seasonId, managerId: id(manager) })),
            moves: (found?.moves ?? []).map(m => ({ seasonId, week: m.week, type: m.type, managerId: id(m.manager),
                fromManagerId: m.fromManager ? id(m.fromManager) : null, playerId: m.playerId, weeks: m.weeks,
                starts: m.starts, points: m.points, startedPoints: m.startedPoints })) })
    }
    if (!process.argv.includes('--apply')) return console.log('Dry run. Nothing saved.')
    await db.transaction(async tx => {
        for (const statement of DDL) await tx.run(sql.raw(statement))
        const list = [...allPlayers.values()]
        for (let i = 0; i < list.length; i += 200) await tx.insert(players).values(list.slice(i, i + 200))
            .onConflictDoUpdate({ target: players.id, set: { name: sql`excluded.name`, position: sql`excluded.position` } })
        for (const plan of plans) {
            await tx.delete(draftPicks).where(eq(draftPicks.seasonId, plan.seasonId))
            await tx.delete(moves).where(eq(moves.seasonId, plan.seasonId))
            await tx.delete(lineupSpots).where(eq(lineupSpots.seasonId, plan.seasonId))
            await tx.delete(lineupWeeks).where(eq(lineupWeeks.seasonId, plan.seasonId))
            await tx.insert(draftPicks).values(plan.picks)
            for (let i = 0; i < plan.spots.length; i += 500) await tx.insert(lineupSpots).values(plan.spots.slice(i, i + 500))
            if (plan.weeks.length) await tx.insert(lineupWeeks).values(plan.weeks)
            for (let i = 0; i < plan.moves.length; i += 200) await tx.insert(moves).values(plan.moves.slice(i, i + 200))
        }
    })
    const [{ n: picks }] = await db.select({ n: sql<number>`count(*)` }).from(draftPicks)
    const [{ n: saved }] = await db.select({ n: sql<number>`count(*)` }).from(moves)
    console.log('Saved.', picks, 'draft picks and', saved, 'moves in the database.')
}

main().catch(error => {
    console.error(error.message?.slice(0, 300))
    process.exitCode = 1
})
