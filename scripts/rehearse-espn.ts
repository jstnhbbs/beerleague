import './load-env'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createClient } from '@libsql/client'
import { drizzle } from 'drizzle-orm/libsql'
import * as schema from '../lib/db/schema'
import { getHistory } from '../lib/queries'
import { fetchLeague } from '../lib/espn'
import { previewSeason, importSeasons } from '../lib/espn-sync'

async function rehearse() {
    const rows = await getHistory()
    const source = createClient({ url: process.env.TURSO_DATABASE_URL ?? 'file:local.db',
        authToken: process.env.TURSO_AUTH_TOKEN })
    const folder = mkdtempSync(join(tmpdir(), 'beerleague-'))
    process.on('exit', () => rmSync(folder, { recursive: true, force: true }))
    const client = createClient({ url: 'file:' + join(folder, 'preview.db') })
    const copy = drizzle(client, { schema })
    const definitions = await source.execute(
        "SELECT sql FROM sqlite_master WHERE type='table' AND name IN ('managers','seasons','season_entries')"
    )
    source.close()
    assert.equal(definitions.rows.length, 3)
    for (const def of definitions.rows) await client.execute(String(def.sql))
    for (const { year, managerName, managerSlug, ...entry } of rows) {
        await copy.insert(schema.seasons).values({ id: entry.seasonId, year }).onConflictDoNothing()
        await copy.insert(schema.managers).values({ id: entry.managerId, name: managerName,
            slug: managerSlug, createdAt: '' }).onConflictDoNothing()
        await copy.insert(schema.seasonEntries).values(entry)
    }
    for (const year of [...new Set(rows.map(r => r.year))].sort()) {
        const league = await fetchLeague(year)
        const plan = await previewSeason(copy, year, league, rows)
        console.log(year, plan.games.length, 'games;', plan.teams.filter(t => t.changes.length).length, 'standings changes')
        await importSeasons(copy, [plan])
        const entries = await copy.select().from(schema.seasonEntries)
        const refreshed = rows.map(r => {
            const entry = entries.find(e => e.id === r.id)
            assert.ok(entry)
            assert.equal(entry.powerRating, r.powerRating)
            assert.equal(entry.managerId, r.managerId)
            assert.equal(entry.teamName, r.teamName)
            return { ...r, ...entry }
        })
        const next = await previewSeason(copy, year, league, refreshed)
        assert.equal(next.changes.length, 0)
        assert.ok(next.teams.every(t => !t.changes.length))
    }
    assert.equal((await client.execute('PRAGMA foreign_key_check')).rows.length, 0)
    console.log('Isolated rehearsal passed.')
    client.close()
}

rehearse().catch(error => {
    console.error('Rehearsal failed:', error.name, error.code ?? '', error.code === 'SQLITE_ERROR' ? error.message : error.stack?.split('\n')[1])
    process.exitCode = 1
})
