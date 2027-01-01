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
import { buildBracket, buildLuck, careerLuck, compareManagers, gradeDraft, scorePicks, type Game } from '@/lib/analysis'
import { buildRecap } from '@/lib/recap'
import { buildAwards, coreRecords } from '@/lib/records'
import { bestLineup, planMoves } from '@/lib/espn-details'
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

    const row = (opponent: string, record: string) => ({ opponent, record, ...parseHeadToHeadRecord(record) })
    const sampled = getManagerHeadToHeadSummary('A', [row('B', '1-0'), row('C', '3-0'), row('D', '3-1'),
        row('E', '0-1'), row('F', '1-3'), row('G', '2-2')])
    assert.deepEqual([sampled?.bestMatchup?.opponent, sampled?.toughestMatchup?.opponent, sampled?.games], ['D', 'F', 17])
    const single = getManagerHeadToHeadSummary('A', [row('B', '1-0'), row('F', '1-3')])
    assert.deepEqual([single?.bestMatchup, single?.toughestMatchup?.opponent], [null, 'F'])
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
    const entries = [
        entry(2025, 1, 1), entry(2025, 2, 2), entry(2026, 1, 1),
        entry(2023, 2, 1), entry(2024, 1, 1),
    ]
    const history = buildHistory(entries)
    assert.equal(history.completed.length, 3)
    assert.equal(history.seasons[0].awards.length, 0)
    const latest = history.completed[0]
    assert.deepEqual(latest.returning.map(r => r.managerId), [2])
    assert.equal(latest.newcomers.length, 0)
    assert.equal(latest.changes[0].from, 'Team 2024')

    const game = (year: number, week: number, homeId: number, awayId: number, homePoints: number, awayPoints: number, tier = 'NONE'): Game =>
        ({ year, week, tier, homeId, awayId, homePoints, awayPoints, result: homePoints > awayPoints ? 'HOME' : 'AWAY' })
    const games = [game(2023, 1, 1, 2, 50, 90), game(2024, 1, 1, 2, 100, 90), game(2025, 1, 1, 2, 120, 60),
        game(2025, 2, 1, 2, 10, 300, 'LOSERS_CONSOLATION_LADDER'), game(2025, 3, 2, 1, 80, 85, 'WINNERS_BRACKET')]
    const data = { history: entries, games, names: new Map([[1, 'Manager 1'], [2, 'Manager 2']]) }
    const records = coreRecords(data).flatMap(s => s.records)
    const top = (title: string) => records.find(x => x.title === title)!
    assert.equal(top('Most points').leaders, 2)
    assert.equal(top('Consecutive titles').rows[0].value, '2')
    // Consolation games never count, and streaks run across seasons.
    assert.equal(top('Highest score').rows[0].value, '120.00')
    assert.deepEqual([top('Longest winning streak').rows[0].managerId, top('Longest winning streak').rows[0].value], [1, '3 games'])
    assert.equal(top('Lowest score').rows[0].value, '50.00')
    assert.equal(top('Biggest blowout').rows[0].value, '60.00')
    const awards = buildAwards(2025, { history: entries, games, picks: [], moves: [], stars: [] })
    assert.equal(awards.find(a => a.title === 'Highest score')?.holders[0].managerId, 1)
    const recap = buildRecap(2025, entries, games, awards).join(' ')
    assert.ok(recap.includes('In the final, Team 2025 edged Manager 2 85.00–80.00 for a second title and second in a row.'), recap)
    assert.deepEqual(buildRecap(2026, entries, games, []), [])

    // The flex spot should go to whoever leaves the best total, and nobody plays twice.
    const roster = [{ points: 20, eligible: [2, 23] }, { points: 15, eligible: [2, 23] }, { points: 12, eligible: [6, 23] },
        { points: 30, eligible: [0] }, { points: 25, eligible: [0] }]
    assert.equal(bestLineup([0, 2, 6, 23], roster), 77)
    assert.equal(bestLineup([0, 16], [{ points: 9, eligible: [0] }]), 9)
}

function validateAnalysis() {
    const game = (week: number, homeId: number, awayId: number, homePoints: number | null, awayPoints: number | null,
        tier = 'NONE', year = 2025): Game => ({ year, week, tier, homeId, awayId, homePoints, awayPoints,
        result: homePoints === null || awayPoints === null ? 'UNDECIDED'
            : homePoints === awayPoints ? 'TIE' : homePoints > awayPoints ? 'HOME' : 'AWAY' })

    // Second-highest score of the week still loses: all-play 2-1, so 0.67 expected wins.
    const luck = buildLuck([game(1, 1, 2, 120, 110), game(1, 3, 4, 90, 80), game(2, 1, 2, null, null)])
    const unlucky = luck.find(r => r.managerId === 2)!
    assert.deepEqual([unlucky.wins, unlucky.losses, unlucky.allWins, unlucky.allLosses], [0, 1, 2, 1])
    assert.ok(Math.abs(unlucky.luck + 2 / 3) < 1e-9)
    assert.ok(Math.abs(unlucky.schedule - (120 - 290 / 3)) < 1e-9)
    assert.ok(Math.abs(luck.reduce((n, r) => n + r.luck, 0)) < 1e-9)
    assert.equal(careerLuck(luck).length, 4)

    const w = 'WINNERS_BRACKET', c = 'WINNERS_CONSOLATION_LADDER'
    const playoffs = [game(13, 3, 6, 100, 90, w), game(13, 4, 5, 80, 90, w),
        game(14, 1, 5, 100, 90, w), game(14, 2, 3, 80, 90, w), game(15, 5, 2, 70, 60, c), game(15, 3, 1, 101, 99, w)]
    const bracket = buildBracket(playoffs)!
    assert.deepEqual(bracket.rounds.map(r => [r.name, r.slots.length]), [['Quarterfinals', 4], ['Semifinals', 2], ['Championship', 1]])
    assert.deepEqual(bracket.rounds[0].slots.map(s => 'bye' in s ? s.bye : s.game.awayId), [2, 6, 1, 5])
    assert.equal(bracket.champion, 3)
    assert.equal(bracket.third?.homeId, 5)
    assert.equal(buildBracket([...playoffs.slice(0, -1), game(15, 3, 1, null, null, w)])!.champion, null)
    assert.equal(buildBracket([game(1, 1, 2, 3, 4)]), null)

    const series = compareManagers([game(3, 2, 1, 100, 90), game(1, 1, 2, 100, 50), game(2, 1, 2, 80, 79),
        game(9, 1, 3, 200, 1), game(16, 1, 2, 90, 95, w)], 1, 2)
    assert.deepEqual([series.wins[1], series.wins[2], series.meetings.length], [2, 2, 4])
    assert.deepEqual(series.streak, { manager: 2, length: 2 })
    assert.equal(series.biggest[1]?.margin, 50)
    assert.equal(series.closest?.margin, 1)
    assert.deepEqual([series.playoffs[1], series.playoffs[2]], [0, 1])

    const pick = (overall: number, round: number, position: string, points: number, keeper = false) => ({
        year: 2025, overall, round, managerId: overall % 2, managerName: '', managerSlug: '', playerId: overall,
        player: '', position, points, keeper })
    // Quarterbacks score more, so a typical one must not outrank a standout running back.
    const scored = scorePicks([pick(1, 1, 'QB', 300), pick(2, 1, 'RB', 200), pick(3, 2, 'QB', 300), pick(4, 2, 'RB', 100),
        pick(5, 2, 'RB', 90, true)])
    assert.ok(scored[1].value > scored[0].value)
    assert.equal(scored[0].value + scored[1].value, 0)
    assert.equal(scored[4].roundPoints, 200)
    assert.equal(gradeDraft(scored).reduce((n, g) => n + g.picks, 0), 4)

    const roster = (rows: [number, number, number, boolean?][]) => new Map(rows.map(([player, team, points, started = true]) =>
        [player, { team, points, started }]))
    // 10: added wk1 by team 1, traded to 2 in wk2. 20: traded back. 30: added by 1 and flipped to 2 the same week.
    const planned = planMoves(new Map([
        [1, roster([[10, 1, 5], [20, 2, 7]])],
        [2, roster([[10, 2, 9], [20, 1, 4, false], [30, 2, 3]])],
        [3, roster([[10, 2, 8], [30, 2, 50]])],
    ]), [{ week: 1, team: 1, playerId: 10, type: 'WAIVER' }, { week: 2, team: 1, playerId: 30, type: 'FREE_AGENT' }], 2)
    const moved = (player: number, team: number) => planned.find(m => m.playerId === player && m.team === team)!
    assert.equal(planned.length, 5)
    assert.deepEqual([moved(10, 1).points, moved(10, 2).points], [5, 9])
    assert.deepEqual([moved(20, 1).from, moved(20, 1).points, moved(20, 1).startedPoints], [2, 4, 0])
    assert.deepEqual([moved(30, 2).type, moved(30, 2).from, moved(30, 1).weeks], ['TRADE', 1, 0])
}

validateAnalysis()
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
