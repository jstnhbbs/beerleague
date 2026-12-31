import './load-env'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { db } from '../lib/db'
import { matchups } from '../lib/db/schema'
import { getHistory, getMatchupHistory } from '../lib/queries'
import { fetchLeague } from '../lib/espn'
import { previewSeason, importSeasons } from '../lib/espn-sync'
import { buildMatrix, getSortedHeadToHeadManagers, getSortedHeadToHeadMatrix } from '../lib/head-to-head'

async function main() {
    const rows = await getHistory()
    const years = Array.from({length: 12}, (_, i) => i + 2015)
    const snapshots = []
    for (const year of years) {
        const league = await fetchLeague(year)
        snapshots.push({ league, plan: await previewSeason(db, year, league, rows) })
    }
    const plans = snapshots.map(s => s.plan)
    const names = new Map(rows.map(r => [r.managerId, r.managerName]))
    const managers = getSortedHeadToHeadManagers()
    const previous = getSortedHeadToHeadMatrix()
    const historical = plans.filter(p => p.year < 2026).flatMap(p => p.games)
    assert.equal(historical.length, 809)
    const matrix = buildMatrix(managers, historical, names)
    matrix.forEach((row, i) => row.records.forEach((record, j) => {
        if (i < j && record !== previous[i].records[j])
            console.log(row.manager, managers[j], previous[i].records[j], '=>', record)
    }))
    const games = plans.flatMap(p => p.games)
    const changed = plans.flatMap(p => p.teams.filter(t => t.changes.length))
    const edits = plans.flatMap(p => p.changes)
    console.log(games.length, 'games;', edits.length, 'matchup changes;', changed.length, 'standings changes')
    if (!process.argv.includes('--apply') || !(changed.length || edits.length)) return
    const existing = plans[0].needsSchema ? [] : await db.select().from(matchups)
    mkdirSync('.espn-backups', { recursive: true, mode: 0o700 })
    const path = '.espn-backups/' + Date.now() + '.json'
    writeFileSync(path, JSON.stringify({ rows, existing }), { flag: 'wx', mode: 0o600 })
    console.log('Backup:', path)
    await importSeasons(db, plans)
    const after = await getHistory()
    assert.equal(after.length, rows.length)
    for (const row of rows) {
        const team = changed.find(t => t.entryId === row.id)
        assert.deepEqual(after.find(r => r.id === row.id), { ...row, ...team?.values })
    }
    for (const { league, plan } of snapshots) {
        const check = await previewSeason(db, plan.year, league, after)
        assert.equal(check.changes.length, 0)
        assert.ok(check.teams.every(t => !t.changes.length))
    }
    const live = await getMatchupHistory()
    assert.deepEqual(live.sortedMatrix, buildMatrix(managers, games, names))
    console.log('Verified', live.count, 'completed games across', live.years.length, 'seasons')
}

main().catch(error => {
    console.error(error.name, error.code, error.message?.slice(0, 150))
    process.exitCode = 1
})
