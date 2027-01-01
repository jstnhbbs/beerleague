// The record book and annual awards. Pure functions over data the pages have already loaded.
import { buildBracket, buildLuck, buildTrades, gradeDraft, groupBy, mean, median, PLAYOFF, REGULAR, scorePicks, sum,
    winnerOf, type Game, type MoveRow, type Pick } from './analysis'
import type { LineupData } from './analysis-queries'
import type { Honor } from './history'
import type { getHistory } from './queries'
import { formatRecord, winPct } from './utils'

type Entry = Awaited<ReturnType<typeof getHistory>>[number]
type Player = { player: string; position: string }
export interface RecordRow { managerId: number; value: string; detail?: string; href?: string }
/** `rows` runs best first. `leaders` counts how many share first place. */
export interface LeagueRecord { title: string; note?: string; rows: RecordRow[]; leaders: number }
export interface RecordSection { key: string; name: string; note: string; records: LeagueRecord[] }

const SHOWN = 5
const pts = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const signed = (n: number, digits = 1) => (n > 0 ? '+' : '') + n.toFixed(digits)
const plural = (n: number, word: string) => `${n} ${n === 1 ? word : word + 's'}`
const playerName = (p: Player) => p.player.endsWith(p.position) ? p.player : `${p.player} ${p.position}`
const season = (year: number) => `/seasons/${year}`

function record<T>(title: string, items: T[], score: (item: T) => number, row: (item: T) => RecordRow,
    options: { low?: boolean; note?: string } = {}): LeagueRecord[] {
    const sign = options.low ? 1 : -1
    // Rounding keeps floating-point noise from splitting a genuine tie.
    const scored = items.map(item => ({ item, score: Math.round(score(item) * 1000) / 1000 }))
        .sort((a, b) => sign * (a.score - b.score))
    if (!scored.length) return []
    const leaders = scored.filter(s => s.score === scored[0].score).length
    return [{ title, note: options.note, leaders, rows: scored.slice(0, Math.max(SHOWN, leaders)).map(s => row(s.item)) }]
}
/** Counting records skip anyone on zero. */
const tally = <T>(title: string, items: T[], score: (item: T) => number, row: (item: T) => RecordRow, note?: string) =>
    record(title, items.filter(i => score(i) > 0), score, row, { note })

/* ── Games ── */
const counts = (g: Game) => g.result !== 'UNDECIDED' && (g.tier === REGULAR || g.tier === PLAYOFF)
const byDate = <T extends { year: number; week: number }>(a: T, b: T) => a.year - b.year || a.week - b.week
/** One line per team per decided game, oldest first. Consolation games are left out. */
export function teamGames(games: Game[]) {
    return games.filter(counts).sort(byDate).flatMap(g => [true, false].map(home => {
        const points = (home ? g.homePoints : g.awayPoints) ?? 0
        const against = (home ? g.awayPoints : g.homePoints) ?? 0
        return { year: g.year, week: g.week, playoff: g.tier === PLAYOFF, managerId: home ? g.homeId : g.awayId,
            opponentId: home ? g.awayId : g.homeId, points, against, margin: points - against,
            won: g.result === (home ? 'HOME' : 'AWAY'), lost: g.result === (home ? 'AWAY' : 'HOME') }
    }))
}
type TeamGame = ReturnType<typeof teamGames>[number]

/** Every run of consecutive items that pass the test. */
function runs<T>(items: T[], test: (item: T) => boolean) {
    const found: T[][] = []
    let run: T[] = []
    for (const item of items) {
        if (test(item)) run.push(item)
        else if (run.length) { found.push(run); run = [] }
    }
    if (run.length) found.push(run)
    return found
}

export interface RecordData {
    history: Entry[]; games: Game[]; picks: Pick[]; moves: MoveRow[]; lineups: LineupData
    names: Map<number, string>
}

function setup({ history, names }: Only<RecordData, 'history' | 'names'>) {
    const completedYears = new Set(history.filter(e => e.championshipWon).map(e => e.year))
    return { completedYears, done: history.filter(e => completedYears.has(e.year)), name: (id: number) => names.get(id) ?? 'Unknown' }
}
type Only<T, K extends keyof T> = { [P in K]: T[P] }
type Basics = Only<RecordData, 'history' | 'games' | 'names'>

function titleGames(games: Game[], years: Set<number>) {
    return [...years].flatMap(year => {
        const final = buildBracket(games.filter(g => g.year === year))?.rounds.at(-1)?.slots
        const slot = final?.length === 1 ? final[0] : null
        return slot && 'game' in slot && winnerOf(slot.game) ? [slot.game] : []
    })
}

export function careerRecords(data: Basics): RecordSection {
    const { completedYears, done } = setup(data)
    const played = teamGames(data.games).filter(g => completedYears.has(g.year))
    const weekly = [...groupBy(played.filter(g => !g.playoff), g => g.year + ':' + g.week).values()]
    const extreme = (pick: (...n: number[]) => number) => weekly.flatMap(week => {
        const target = pick(...week.map(g => g.points))
        return week.filter(g => g.points === target).map(g => g.managerId)
    })
    const highs = extreme(Math.max), lows = extreme(Math.min)
    const careers = [...groupBy(done, e => e.managerId)].map(([managerId, own]) => {
        const total = (key: 'regularSeasonWins' | 'regularSeasonLosses' | 'regularSeasonTies' | 'playoffWins' | 'playoffLosses' | 'pointsFor') =>
            sum(own.map(e => e[key]))
        const years = own.map(e => e.year).sort((a, b) => a - b)
        const titles = own.filter(e => e.championshipWon).map(e => e.year).sort((a, b) => a - b)
        const games = played.filter(g => g.managerId === managerId && !g.playoff)
        return { managerId, seasons: years.length, titles,
            // Years of the longest run of titles.
            inRow: titles.reduce<number[][]>((found, year) => {
                const run = found.at(-1)
                if (run?.at(-1) === year - 1) run.push(year)
                else found.push([year])
                return found
            }, []).reduce<number[]>((best, run) => run.length > best.length ? run : best, []),
            record: formatRecord(total('regularSeasonWins'), total('regularSeasonLosses'), total('regularSeasonTies')),
            wins: total('regularSeasonWins'), losses: total('regularSeasonLosses'),
            pct: winPct(total('regularSeasonWins'), total('regularSeasonLosses'), total('regularSeasonTies')),
            playoffs: own.filter(e => e.playoffAppearance).length, playoffWins: total('playoffWins'), playoffLosses: total('playoffLosses'),
            finals: own.filter(e => e.finish <= 2).length, seconds: own.filter(e => e.finish === 2).length,
            lasts: own.filter(e => e.finish === done.filter(o => o.year === e.year).length).length,
            points: total('pointsFor'), average: mean(games.map(g => g.points)), finish: mean(own.map(e => e.finish)),
            highs: highs.filter(id => id === managerId).length, lows: lows.filter(id => id === managerId).length }
    })
    type Career = typeof careers[number]
    const regulars = careers.filter(c => c.seasons >= 3)
    const over = (c: Career) => `over ${plural(c.seasons, 'season')}`
    const row = (value: (c: Career) => string, detail: (c: Career) => string = over) => (c: Career): RecordRow =>
        ({ managerId: c.managerId, value: value(c), detail: detail(c) })
    const min = 'Minimum 3 seasons'
    return { key: 'careers', name: 'Careers', note: 'Finished seasons only, so the current season is not counted yet.', records: [
        tally('Championships', careers, c => c.titles.length, row(c => String(c.titles.length), c => c.titles.join(', '))),
        tally('Consecutive titles', careers.filter(c => c.inRow.length > 1), c => c.inRow.length, row(c => String(c.inRow.length), c => c.inRow.join(', '))),
        tally('Title game appearances', careers, c => c.finals, row(c => String(c.finals), c => `won ${c.titles.length}`)),
        tally('Runner-up finishes', careers, c => c.seconds, row(c => String(c.seconds))),
        tally('Regular-season wins', careers, c => c.wins, row(c => String(c.wins), c => c.record)),
        record('Regular-season win rate', regulars, c => c.pct, row(c => (c.pct * 100).toFixed(1) + '%', c => c.record), { note: min }),
        record('Average finish', regulars, c => c.finish, row(c => c.finish.toFixed(1)), { low: true, note: min }),
        tally('Playoff appearances', careers, c => c.playoffs, row(c => String(c.playoffs), c => `in ${plural(c.seasons, 'season')}`)),
        tally('Playoff wins', careers, c => c.playoffWins, row(c => String(c.playoffWins), c => formatRecord(c.playoffWins, c.playoffLosses))),
        record('Points scored', careers, c => c.points, row(c => pts(c.points))),
        record('Points per game', regulars.filter(c => c.average), c => c.average, row(c => c.average.toFixed(1)), { note: min + ', regular season' }),
        tally('Weekly high scores', careers, c => c.highs, row(c => String(c.highs)), 'Top score in the league that week, regular season'),
        tally('Weekly low scores', careers, c => c.lows, row(c => String(c.lows)), 'Bottom score in the league that week, regular season'),
        tally('Regular-season losses', careers, c => c.losses, row(c => String(c.losses), c => c.record)),
        tally('Last-place finishes', careers, c => c.lasts, row(c => String(c.lasts))),
    ].flat() }
}

export function seasonRecords(data: Basics): RecordSection {
    const { completedYears, done } = setup(data)
    const played = (e: Entry) => e.regularSeasonWins + e.regularSeasonLosses + e.regularSeasonTies
    const reg = (e: Entry) => formatRecord(e.regularSeasonWins, e.regularSeasonLosses, e.regularSeasonTies)
    const row = (value: (e: Entry) => string, extra: (e: Entry) => string = reg) => (e: Entry): RecordRow =>
        ({ managerId: e.managerId, value: value(e), detail: `${e.year} ${e.teamName}, ${extra(e)}`, href: season(e.year) })
    const luck = buildLuck(data.games.filter(g => completedYears.has(g.year)))
    type Luck = typeof luck[number]
    const lucky = (value: (r: Luck) => string, extra: (r: Luck) => string) => (r: Luck): RecordRow =>
        ({ managerId: r.managerId, value: value(r), detail: `${r.year}, ${extra(r)}`, href: '/luck?year=' + r.year })
    const expected = (r: Luck) => `${formatRecord(r.wins, r.losses, r.ties)} with ${r.expected.toFixed(1)} expected wins`
    const champions = done.filter(e => e.championshipWon)
    const moved = done.filter(e => e.moves)
    return { key: 'seasons', name: 'Seasons', note: 'Finished seasons only. The regular season grew from 12 games to 14, so per-game records are the fairest comparison.', records: [
        record('Most points', done, e => e.pointsFor, row(e => pts(e.pointsFor))),
        record('Most points per game', done, e => e.pointsFor / played(e), row(e => (e.pointsFor / played(e)).toFixed(1))),
        record('Fewest points per game', done, e => e.pointsFor / played(e), row(e => (e.pointsFor / played(e)).toFixed(1)), { low: true }),
        record('Most wins', done, e => e.regularSeasonWins, row(e => String(e.regularSeasonWins))),
        record('Most losses', done, e => e.regularSeasonLosses, row(e => String(e.regularSeasonLosses))),
        record('Best point differential', done, e => e.pointsFor - e.pointsAgainst, row(e => signed(e.pointsFor - e.pointsAgainst))),
        record('Worst point differential', done, e => e.pointsFor - e.pointsAgainst, row(e => signed(e.pointsFor - e.pointsAgainst)), { low: true }),
        record('Worst record by a champion', champions, e => winPct(e.regularSeasonWins, e.regularSeasonLosses, e.regularSeasonTies), row(reg, e => 'won the title'), { low: true }),
        record('Best all-play record', luck, r => winPct(r.allWins, r.allLosses, r.allTies), lucky(r => formatRecord(r.allWins, r.allLosses, r.allTies), r => `actually ${formatRecord(r.wins, r.losses, r.ties)}`), { note: 'If you had played every team, every week' }),
        record('Luckiest season', luck, r => r.luck, lucky(r => signed(r.luck) + ' wins', expected)),
        record('Unluckiest season', luck, r => r.luck, lucky(r => signed(r.luck) + ' wins', expected), { low: true }),
        record('Toughest schedule', luck, r => r.schedule, lucky(r => signed(r.schedule), () => 'opponent points per game vs. average')),
        record('Most moves', moved, e => e.moves!, row(e => String(e.moves))),
    ].flat() }
}

export function gameRecords(data: Basics): RecordSection {
    const { completedYears, name } = setup(data)
    const all = teamGames(data.games)
    const wins = all.filter(g => g.won), losses = all.filter(g => g.lost)
    const finals = new Set(titleGames(data.games, completedYears).map(g => g.year + ':' + g.week + ':' + winnerOf(g)))
    const final = wins.filter(g => finals.has(g.year + ':' + g.week + ':' + g.managerId))
    const when = (g: TeamGame) => `${g.year} week ${g.week}${g.playoff ? ' playoffs' : ''}`
    const score = (g: TeamGame) => `${pts(Math.max(g.points, g.against))}–${pts(Math.min(g.points, g.against))}`
    const row = (value: (g: TeamGame) => string, detail: (g: TeamGame) => string) => (g: TeamGame): RecordRow =>
        ({ managerId: g.managerId, value: value(g), detail: detail(g), href: season(g.year) })
    const own = (g: TeamGame) => `${g.won ? 'beat' : g.lost ? 'lost to' : 'tied'} ${name(g.opponentId)}, ${when(g)}`
    const over = (g: TeamGame) => `over ${name(g.opponentId)}, ${score(g)}, ${when(g)}`
    const points = row(g => pts(g.points), own)
    const gap = row(g => pts(g.margin), over)
    return { key: 'games', name: 'Games', note: 'Regular season and championship bracket, including the season in progress. Consolation games don’t count.', records: [
        record('Highest score', all, g => g.points, points),
        record('Lowest score', all, g => g.points, points, { low: true }),
        record('Biggest blowout', wins, g => g.margin, gap),
        record('Closest win', wins, g => g.margin, gap, { low: true }),
        record('Most points in a loss', losses, g => g.points, points),
        record('Fewest points in a win', wins, g => g.points, points, { low: true }),
        record('Highest-scoring game', wins, g => g.points + g.against, row(g => pts(g.points + g.against), over), { note: 'Both teams combined' }),
        record('Lowest-scoring game', wins, g => g.points + g.against, row(g => pts(g.points + g.against), over), { low: true, note: 'Both teams combined' }),
        record('Highest playoff score', all.filter(g => g.playoff), g => g.points, points),
        record('Highest title game score', final, g => g.points, points, { note: 'By the champion' }),
        record('Most lopsided title game', final, g => g.margin, gap),
        record('Closest title game', final, g => g.margin, gap, { low: true }),
    ].flat() }
}

export function streakRecords(data: Basics): RecordSection {
    const { done } = setup(data)
    const all = teamGames(data.games)
    const medians = new Map([...groupBy(all.filter(g => !g.playoff), g => g.year + ':' + g.week)]
        .map(([week, rows]) => [week, median(rows.map(g => g.points))]))
    const latest = Math.max(...data.history.map(e => e.year))
    const active = new Set(data.history.filter(e => e.year === latest).map(e => e.managerId))
    const managers = [...groupBy(all, g => g.managerId)]
    const gameRuns = (test: (g: TeamGame) => boolean, filter: (g: TeamGame) => boolean = () => true) =>
        managers.flatMap(([managerId, own]) => {
            const games = own.filter(filter)
            return runs(games, test).map(run => ({ managerId, run, open: active.has(managerId) && run.at(-1) === games.at(-1) }))
        })
    type Run = ReturnType<typeof gameRuns>[number]
    const span = ({ run, open }: Run) => {
        const at = (g: TeamGame) => `${g.year} week ${g.week}`
        return `${at(run[0])} to ${at(run.at(-1)!)}${open ? ', still going' : ''}`
    }
    const streak = (title: string, list: Run[], note?: string) =>
        record(title, list, r => r.run.length, r => ({ managerId: r.managerId, value: plural(r.run.length, 'game'), detail: span(r) }), { note })
    const starts = (key: 'won' | 'lost') => [...groupBy(all.filter(g => !g.playoff), g => g.year + ':' + g.managerId).values()].map(own => {
        const stop = own.findIndex(g => !g[key])
        return { managerId: own[0].managerId, year: own[0].year, length: stop < 0 ? own.length : stop }
    })
    const start = (title: string, key: 'won' | 'lost') => tally(title, starts(key), s => s.length, s =>
        ({ managerId: s.managerId, value: key === 'won' ? s.length + '–0' : '0–' + s.length, detail: String(s.year), href: season(s.year) }))
    const lastDone = Math.max(...done.map(e => e.year))
    const seasonRuns = (test: (e: Entry) => boolean) => [...groupBy([...done].sort((a, b) => a.year - b.year), e => e.managerId)]
        .flatMap(([managerId, own]) => runs(own, test).map(run => ({ managerId, run,
            open: active.has(managerId) && run.at(-1)!.year === lastDone })))
    const seasons = (title: string, test: (e: Entry) => boolean, note?: string) => record(title, seasonRuns(test), r => r.run.length,
        r => ({ managerId: r.managerId, value: plural(r.run.length, 'season'), detail: `${r.run.length > 1 ? r.run[0].year + ' to ' : ''}${r.run.at(-1)!.year}${r.open ? ', still going' : ''}` }), { note })
    return { key: 'streaks', name: 'Streaks', note: 'Streaks carry over from one season to the next. Consolation games don’t count.', records: [
        streak('Longest winning streak', gameRuns(g => g.won)),
        streak('Longest losing streak', gameRuns(g => g.lost)),
        streak('Longest top-half streak', gameRuns(g => g.points > medians.get(g.year + ':' + g.week)!, g => !g.playoff), 'Scoring above the league’s middle score, regular season'),
        streak('Most playoff wins in a row', gameRuns(g => g.won, g => g.playoff)),
        start('Best start to a season', 'won'),
        start('Worst start to a season', 'lost'),
        ...(done.length ? [
            seasons('Longest title drought', e => !e.championshipWon, 'Finished seasons played without winning it all'),
            seasons('Most playoff trips in a row', e => e.playoffAppearance),
            seasons('Longest playoff drought', e => !e.playoffAppearance),
        ] : []),
    ].flat() }
}

/** A first-rounder who scores a lot isn't a steal, and a 10th-rounder who doesn't isn't a bust. */
const isLate = (p: { round: number }) => p.round >= 4
const pickRow = (p: ReturnType<typeof scorePicks<Pick>>[number]): RecordRow => ({ managerId: p.managerId, value: playerName(p),
    detail: `${p.year} round ${p.round}, ${signed(p.value, 0)} value`, href: '/drafts?year=' + p.year })

export function officeRecords({ history, picks, moves, names }: Only<RecordData, 'history' | 'picks' | 'moves' | 'names'>): RecordSection {
    const { completedYears, name } = setup({ history, names })
    const scored = scorePicks(picks.filter(p => completedYears.has(p.year)))
    const drafted = scored.filter(p => !p.keeper), kept = scored.filter(p => p.keeper)
    const classes = [...groupBy(drafted, p => p.year).values()].flatMap(gradeDraft)
    const classRow = (g: typeof classes[number]): RecordRow => ({ managerId: g.managerId, value: signed(g.value) + ' per pick',
        detail: `${g.year}, led by ${g.best.player}`, href: '/drafts?year=' + g.year })
    const past = moves.filter(m => completedYears.has(m.year))
    const adds = past.filter(m => m.type !== 'TRADE')
    const trades = buildTrades(past)
    const deals = [...groupBy(trades.flatMap(t => t.sides.map(s => s.managerId)), id => id)]
    const addsBySeason = [...groupBy(adds, m => m.year + ':' + m.managerId).values()]
    return { key: 'office', name: 'Front Office', note: 'Finished seasons only. Drafts go back to 2015, pickups and trades to 2018, and marked keepers to 2024. Value compares a pick with others at the same position and round.', records: [
        record('Biggest draft steal', drafted.filter(isLate), p => p.value, pickRow, { note: 'Round 4 or later' }),
        record('Biggest draft bust', drafted.filter(p => !isLate(p)), p => p.value, pickRow, { low: true, note: 'Rounds 1 to 3' }),
        record('Best draft class', classes, g => g.value, classRow),
        record('Worst draft class', classes, g => g.value, g => ({ ...classRow(g), detail: `${g.year}, sunk by ${g.worst.player}` }), { low: true }),
        record('Best keeper', kept, p => p.value, pickRow),
        record('Best pickup', adds, m => m.startedPoints, m => ({ managerId: m.managerId, value: playerName(m),
            detail: `${m.startedPoints.toFixed(1)} points in ${plural(m.starts, 'start')}, added ${m.year} week ${m.week}`, href: '/transactions?year=' + m.year })),
        tally('Most pickups in a season', addsBySeason, own => own.length, own => ({ managerId: own[0].managerId, value: String(own.length),
            detail: String(own[0].year), href: '/transactions?year=' + own[0].year })),
        record('Most lopsided trade', trades, t => t.gap, t => ({ managerId: t.sides[0].managerId, value: t.gap.toFixed(1) + ' points',
            detail: `over ${name(t.sides[1].managerId)}, ${t.year} week ${t.week}${t.sides[0].got.length ? ', for ' + t.sides[0].got.map(m => m.player).join(', ') : ''}`,
            href: '/transactions?year=' + t.year })),
        tally('Most trades made', deals, ([, list]) => list.length, ([managerId, list]) => ({ managerId, value: String(list.length) })),
    ].flat() }
}

export function playerRecords({ lineups, games, names }: Only<RecordData, 'lineups' | 'games' | 'names'>): RecordSection {
    const name = (id: number) => names.get(id) ?? 'Unknown'
    const week = (p: LineupData['weeks'][number]): RecordRow => ({ managerId: p.managerId, value: pts(p.points),
        detail: `${playerName(p)}, ${p.year} week ${p.week}`, href: season(p.year) })
    const played = new Map(teamGames(games).map(g => [[g.year, g.week, g.managerId].join(), g]))
    const weeks = lineups.lineups.flatMap(l => {
        const game = played.get([l.year, l.week, l.managerId].join())
        return game ? [{ ...l, left: l.optimal - l.points, game, blown: game.lost && l.optimal > game.against }] : []
    })
    type Week = typeof weeks[number]
    const benchRow = (w: Week): RecordRow => ({ managerId: w.managerId, value: pts(w.left),
        detail: `scored ${pts(w.points)}, could have had ${pts(w.optimal)}, ${w.year} week ${w.week}`, href: season(w.year) })
    const careers = [...groupBy(weeks, w => w.managerId)].map(([managerId, own]) => ({ managerId, games: own.length,
        rate: sum(own.map(w => w.points)) / sum(own.map(w => w.optimal)), blown: own.filter(w => w.blown).length,
        perfect: own.filter(w => w.left < 0.01).length }))
    const full = careers.filter(c => c.games >= 28)
    const names6: Record<string, string> = { QB: 'quarterback', RB: 'running back', WR: 'receiver', TE: 'tight end', K: 'kicker', 'D/ST': 'defense' }
    const totals = (p: LineupData['careerTotals'][number], when: string): RecordRow => ({ managerId: p.managerId, value: pts(p.points),
        detail: `${playerName(p)}, ${plural(p.starts, 'start')}${when}` })
    return { key: 'players', name: 'Players & Lineups', note: 'From 2018, when ESPN’s weekly lineups begin, and including the season in progress. Consolation games don’t count.', records: [
        record('Biggest week by a starter', lineups.weeks, p => p.points, week),
        ...Object.entries(names6).map(([position, label]) =>
            record(`Biggest week by a ${label}`, lineups.weeks.filter(p => p.position === position), p => p.points, week)),
        record('Biggest week on the bench', lineups.bench, p => p.points, week),
        record('Best season for one manager', lineups.seasonTotals, p => p.points, p => totals(p, `, ${p.year}`), { note: 'Points scored while starting' }),
        record('Most career points for one manager', lineups.careerTotals, p => p.points, p => totals(p, ''), { note: 'Points scored while starting' }),
        record('Best possible lineup', weeks, w => w.optimal, w => ({ managerId: w.managerId, value: pts(w.optimal),
            detail: `actually scored ${pts(w.points)}, ${w.year} week ${w.week}`, href: season(w.year) })),
        record('Most points left on the bench', weeks, w => w.left, benchRow, { note: 'Best possible lineup minus the one that started' }),
        tally('Perfect lineups', careers, c => c.perfect, c => ({ managerId: c.managerId, value: String(c.perfect), detail: `in ${plural(c.games, 'game')}` }), 'Every start was the right one'),
        record('Best lineup setter', full, c => c.rate, c => ({ managerId: c.managerId, value: (c.rate * 100).toFixed(1) + '%', detail: `of possible points, ${plural(c.games, 'game')}` }), { note: 'Minimum 28 games' }),
        tally('Losses a better lineup would have won', careers, c => c.blown, c => ({ managerId: c.managerId, value: String(c.blown), detail: `in ${plural(c.games, 'game')}` })),
    ].flat() }
}

/** Records built from standings and scores alone. Cheap enough for the home and manager pages. */
export const coreRecords = (data: Basics) =>
    [careerRecords(data), seasonRecords(data), gameRecords(data), streakRecords(data)]
export const buildRecordBook = (data: RecordData) => [careerRecords(data), seasonRecords(data), gameRecords(data),
    playerRecords(data), streakRecords(data), officeRecords(data)].filter(s => s.records.length)

/* ── Annual awards drawn from games, drafts and moves ── */
type Star = Player & { year: number; managerId: number; points: number }
export function buildAwards(year: number, data: Only<RecordData, 'history' | 'games' | 'picks' | 'moves'> & { stars: Star[] }): Honor[] {
    const entries = data.history.filter(e => e.year === year)
    const award = (title: string, value: string, managerId: number | undefined, note?: string, shame = false): Honor[] => {
        const holder = entries.find(e => e.managerId === managerId)
        return holder ? [{ title, value, note, shame, holders: [holder] }] : []
    }
    const top = <T>(rows: T[], score: (row: T) => number) => rows.reduce<T | undefined>((best, r) =>
        best === undefined || score(r) > score(best) ? r : best, undefined)
    const name = (id: number) => entries.find(e => e.managerId === id)?.managerName ?? 'Unknown'
    const games = teamGames(data.games.filter(g => g.year === year))
    const luck = buildLuck(data.games.filter(g => g.year === year))
    const scored = scorePicks(data.picks.filter(p => p.year === year))
    const grades = gradeDraft(scored)
    const moves = data.moves.filter(m => m.year === year)
    const star = data.stars.find(s => s.year === year)
    const high = top(games, g => g.points)
    const blowout = top(games.filter(g => g.won), g => g.margin)
    const steal = top(scored.filter(p => !p.keeper && isLate(p)), p => p.value)
    const pickup = top(moves.filter(m => m.type !== 'TRADE'), m => m.startedPoints)
    const trade = top(buildTrades(moves), t => t.gap)
    const lucky = top(luck, r => r.luck), cursed = top(luck, r => -r.luck)
    const beat = top(games.filter(g => g.lost), g => g.points)
    const worst = grades.at(-1)
    const record = (r: typeof luck[number]) => `${formatRecord(r.wins, r.losses, r.ties)} with ${r.expected.toFixed(1)} expected wins`
    return [
        star ? award('Player of the year', pts(star.points) + ' pts', star.managerId, playerName(star)) : [],
        high ? award('Highest score', pts(high.points) + ' pts', high.managerId, `Week ${high.week} vs. ${name(high.opponentId)}`) : [],
        blowout ? award('Biggest blowout', 'by ' + pts(blowout.margin), blowout.managerId, `Week ${blowout.week} over ${name(blowout.opponentId)}`) : [],
        grades[0] ? award('Best draft', signed(grades[0].value) + ' per pick', grades[0].managerId, `Led by ${grades[0].best.player}`) : [],
        steal ? award('Steal of the draft', 'Round ' + steal.round, steal.managerId, playerName(steal)) : [],
        pickup ? award('Best pickup', pickup.startedPoints.toFixed(1) + ' pts', pickup.managerId, `${playerName(pickup)}, added week ${pickup.week}`) : [],
        trade && trade.gap >= 0.1 ? award('Trade of the year', 'by ' + trade.gap.toFixed(1) + ' pts', trade.sides[0].managerId, `Over ${name(trade.sides[1].managerId)}, week ${trade.week}`) : [],
        lucky ? award('Luckiest manager', signed(lucky.luck) + ' wins', lucky.managerId, record(lucky)) : [],
        cursed ? award('Unluckiest manager', signed(cursed.luck) + ' wins', cursed.managerId, record(cursed), true) : [],
        beat ? award('Worst beat', pts(beat.points) + ' pts', beat.managerId, `Lost week ${beat.week} to ${name(beat.opponentId)}, who scored ${pts(beat.against)}`, true) : [],
        worst && grades.length > 1 ? award('Worst draft', signed(worst.value) + ' per pick', worst.managerId, `Sunk by ${worst.worst.player}`, true) : [],
    ].flat()
}
