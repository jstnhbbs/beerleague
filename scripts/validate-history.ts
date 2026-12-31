import assert from 'node:assert/strict'
import { managerFor, planSeason } from '@/lib/espn'
import { buildHistory } from '@/lib/history'
import {
    calculateSacrificeRound,
    DEFAULT_WAIVER_ROUND,
    MAX_SEASONS_ON_ROSTER,
    normalizeSeasonsOnRoster,
    resolveRoundKept,
} from '@/lib/keepers'
import {
    buildMatrix,
    getHeadToHeadRecord,
    getManagerHeadToHeadSummary,
    parseHeadToHeadRecord,
    validateHeadToHeadData,
} from '@/lib/head-to-head'
import { computeManagerCareerStats, sortByRecord, type ManagerSeasonView } from '@/lib/stats'

function validateKeepers() {
    assert.equal(
        calculateSacrificeRound({
            playerKept: 'Player A',
            roundKept: 9,
            seasonsOnRoster: 1,
            firstRoundPick: null,
        }),
        '9'
    )
    assert.equal(
        calculateSacrificeRound({
            playerKept: 'Player A',
            roundKept: 9,
            seasonsOnRoster: 2,
            firstRoundPick: null,
        }),
        '8'
    )
    assert.equal(
        calculateSacrificeRound({
            playerKept: 'Player A',
            roundKept: 1,
            seasonsOnRoster: 1,
            firstRoundPick: null,
        }),
        'Not Eligible'
    )
    assert.equal(
        calculateSacrificeRound({
            playerKept: 'Player A',
            roundKept: 9,
            seasonsOnRoster: MAX_SEASONS_ON_ROSTER,
            firstRoundPick: null,
        }),
        'Not Eligible'
    )
    assert.equal(
        calculateSacrificeRound({
            playerKept: 'Player A',
            roundKept: 9,
            seasonsOnRoster: 1,
            firstRoundPick: 'player a',
        }),
        'Not Eligible'
    )
    assert.equal(
        resolveRoundKept('Waiver Player', null, null),
        DEFAULT_WAIVER_ROUND
    )
    assert.equal(normalizeSeasonsOnRoster(MAX_SEASONS_ON_ROSTER + 1), null)
}

function validateHeadToHead() {
    const live = buildMatrix(['A', 'B'], ['HOME', 'TIE', 'UNDECIDED'].map(result =>
        ({ homeId: 2, awayId: 1, result })), new Map([[1, 'A'], [2, 'B']]))
    assert.deepEqual(live.map(r => r.records), [['-', '0-1-1'], ['1-0-1', '-']])

    // Regression checks for the original 2015-25 screenshot archive.
    const errors = validateHeadToHeadData()
    assert.deepEqual(errors, [])

    assert.equal(getHeadToHeadRecord('Justin Hobbs', 'Dillon Reed'), '0-1')
    assert.deepEqual(parseHeadToHeadRecord('10-7-1'), {
        wins: 10,
        losses: 7,
        ties: 1,
        games: 18,
        winPct: 0.5833333333333334,
    })

    const justinSummary = getManagerHeadToHeadSummary('Justin Hobbs')
    assert.ok(justinSummary)
    assert.equal(justinSummary.wins, 90)
    assert.equal(justinSummary.losses, 80)
    assert.equal(justinSummary.ties, 1)
    assert.equal(justinSummary.games, 171)
}

function validateStats() {
    const entries: ManagerSeasonView[] = [
        {
            id: 1,
            seasonId: 1,
            managerId: 1,
            teamName: 'Test Team',
            finish: 1,
            powerRating: 120,
            gamesPlayed: 14,
            wins: 10,
            losses: 4,
            ties: 0,
            moves: 12,
            pointsFor: 1400,
            pointsAgainst: 1200,
            pointsForGameHigh: null,
            pointsForGameLow: null,
            regularSeasonWins: 8,
            regularSeasonLosses: 4,
            regularSeasonTies: 0,
            playoffAppearance: true,
            playoffBye: false,
            playoffWins: 2,
            playoffLosses: 0,
            championshipWon: true,
            year: 2025,
        },
        {
            id: 2,
            seasonId: 2,
            managerId: 1,
            teamName: 'Other Team',
            finish: 5,
            powerRating: 90,
            gamesPlayed: 13,
            wins: 6,
            losses: 7,
            ties: 0,
            moves: 8,
            pointsFor: 1300,
            pointsAgainst: 1350,
            pointsForGameHigh: null,
            pointsForGameLow: null,
            regularSeasonWins: 6,
            regularSeasonLosses: 7,
            regularSeasonTies: 0,
            playoffAppearance: false,
            playoffBye: false,
            playoffWins: 0,
            playoffLosses: 0,
            championshipWon: false,
            year: 2024,
        },
    ]
    const stats = computeManagerCareerStats(1, entries)
    const unfinished = computeManagerCareerStats(1, entries, null, [2024])
    assert.equal(unfinished.bestFinish, 5)
    assert.equal(unfinished.avgFinish, 5)
    assert.equal(unfinished.seasons, 2)

    const row = (id: number, wins: number, pointsFor: number) => ({
        ...entries[1], id, pointsFor,
        regularSeasonWins: wins, regularSeasonLosses: 14 - wins,
    })
    assert.deepEqual(
        sortByRecord([row(1, 5, 1655), row(2, 9, 1668), row(3, 9, 1862)])
            .map((entry) => entry.id),
        [3, 2, 1]
    )

    assert.equal(stats.championships, 1)
    assert.equal(stats.playoffWins, 2)
    assert.equal(stats.avgPowerRating, 105)
    assert.equal(stats.bestFinish, 1)
    assert.equal(stats.currentTeamName, 'Test Team')
}

function validateSeasonHistory() {
    function entry(year: number, managerId: number, finish: number) {
        return {
            year, managerId, finish, id: year * 10 + managerId, seasonId: year - 2000,
            managerName: 'Manager ' + managerId, managerSlug: 'manager-' + managerId,
            teamName: 'Team ' + year, championshipWon: finish === 1 && year < 2026,
            pointsFor: year, pointsAgainst: year, moves: null, powerRating: null,
            pointsForGameHigh: null, pointsForGameLow: null, gamesPlayed: 2,
            wins: 1, losses: 1, ties: 0, regularSeasonWins: 1,
            regularSeasonLosses: 1, regularSeasonTies: 0, playoffAppearance: true,
            playoffBye: false, playoffWins: 0, playoffLosses: 0,
        }
    }
    const history = buildHistory([
        entry(2025, 1, 1), entry(2025, 2, 2), entry(2026, 1, 1),
        entry(2023, 2, 1), entry(2024, 1, 1),
    ])
    assert.equal(history.completed.length, 3)
    assert.equal(history.seasons[0].awards.length, 0)
    const latest = history.completed[0]
    assert.deepEqual(latest.returning.map(r => r.managerId), [2])
    assert.equal(latest.newcomers.length, 0)
    assert.equal(latest.changes[0].from, 'Team 2024')
    assert.equal(history.single.find(a => a.title === 'Most points')?.holders.length, 2)
    assert.equal(history.records.find(a => a.title === 'Consecutive titles')?.value, '2')
}

validateSeasonHistory()
assert.equal(managerFor(2023, 3), 'Gregory Davis')
assert.equal(managerFor(2024, 3), 'Price Bahcall')
assert.equal(managerFor(2022, 5), 'Justin Hobbs')
assert.equal(managerFor(2016, 8), 'Logan Sartain')
assert.equal(managerFor(2026, 7), 'Blade Healey')
assert.equal(managerFor(2027, 7), undefined)
assert.throws(() => planSeason(2026, {
    id: 991537, seasonId: 2025, teams: [], schedule: [],
}, []), /Unexpected league or year/)
validateKeepers()
validateHeadToHead()
validateStats()

console.log('History validation passed.')
