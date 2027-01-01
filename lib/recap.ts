// A short season write-up assembled from real results, so new seasons get one automatically.
import { buildBracket, buildLuck, winnerOf, type Game } from './analysis'
import type { Honor } from './history'
import type { getHistory } from './queries'
import { teamGames } from './records'
import { sortByRecord } from './stats'
import { formatRecord } from './utils'

type Entry = Awaited<ReturnType<typeof getHistory>>[number]
const pts = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const ordinal = (n: number) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')
const list = (items: string[]) => items.length < 2 ? items.join('') :
    items.slice(0, -1).join(', ') + (items.length > 2 ? ',' : '') + ' and ' + items.at(-1)

export function buildRecap(year: number, history: Entry[], games: Game[], awards: Honor[]): string[] {
    const rows = history.filter(e => e.year === year)
    const own = games.filter(g => g.year === year)
    if (!rows.length || !own.some(g => g.result !== 'UNDECIDED')) return []
    const standings = sortByRecord(rows)
    const name = (id: number) => rows.find(e => e.managerId === id)?.managerName ?? 'Unknown'
    const reg = (e: Entry) => formatRecord(e.regularSeasonWins, e.regularSeasonLosses, e.regularSeasonTies)
    const champion = rows.find(e => e.championshipWon)
    const award = (title: string) => awards.find(a => a.title === title)
    const holder = (a: Honor) => a.holders[0].managerName
    const story: string[] = []

    // Regular season
    const [first, second] = standings
    const level = reg(first) === reg(second)
    const scorer = [...rows].sort((a, b) => b.pointsFor - a.pointsFor)[0]
    const opening = level
        ? `${first.managerName} and ${second.managerName} shared the best regular-season record at ${reg(first)}, with ${first.managerName} ahead on points.`
        : `${first.managerName} had the best regular season at ${reg(first)}, ahead of ${second.managerName} at ${reg(second)}.`
    const scoring = scorer === first ? `${first.managerName} also led the league in scoring with ${pts(scorer.pointsFor)} points.`
        : `${scorer.managerName} led the league in scoring with ${pts(scorer.pointsFor)} points on the way to ${reg(scorer)}.`
    story.push(opening + ' ' + scoring)

    // Title run
    const final = buildBracket(own)?.rounds.at(-1)?.slots
    const last = final?.length === 1 && 'game' in final[0] ? final[0].game : null
    if (champion) {
        const run = teamGames(own).filter(g => g.playoff && g.managerId === champion.managerId && g.won)
        const earlier = history.filter(e => e.managerId === champion.managerId && e.championshipWon && e.year < year)
        const count = earlier.length + 1
        let inRow = 1
        while (earlier.some(e => e.year === year - inRow)) inRow++
        const place = (n: number) => ['', 'first', 'second', 'third', 'fourth', 'fifth'][n] ?? ordinal(n)
        const title = `a ${place(count)} title${inRow > 1 ? ` and ${place(inRow)} in a row` : ''}`
        const rank = standings.indexOf(champion) + 1
        const seed = rank === 1 ? `${champion.managerName} turned the best record into a championship.`
            : rank <= 3 ? `${champion.managerName} won it all after finishing ${ordinal(rank)} in the regular season at ${reg(champion)}.`
            : `${champion.managerName} had just the ${ordinal(rank)}-best record at ${reg(champion)}, and won it all anyway.`
        const before = run.slice(0, -1)
        const decider = run.at(-1)
        const path = before.length ? `The run went through ${list(before.map(g => `${name(g.opponentId)} (${pts(g.points)}–${pts(g.against)})`))}. ` : ''
        const how = !decider ? '' : decider.margin < 10 ? 'edged' : decider.margin >= 35 ? 'routed' : 'beat'
        story.push(`${seed} ${path}` + (decider ? `In the final, ${champion.teamName} ${how} ${name(decider.opponentId)} ${pts(decider.points)}–${pts(decider.against)} for ${title}.` : ''))
    } else if (last) {
        story.push(winnerOf(last) === null
            ? `The title comes down to ${name(last.homeId)} against ${name(last.awayId)} in week ${last.week}.`
            : `${name(winnerOf(last)!)} won the title game. Final finishes are still being recorded.`)
    }

    // Moments
    const high = award('Highest score'), beat = award('Worst beat'), pickup = award('Best pickup'), steal = award('Steal of the draft')
    const moments = [
        high && `The biggest score was ${holder(high)}’s ${high.value.replace(' pts', '')} (${high.note!.replace('Week', 'week')}).`,
        beat && `The worst beat belonged to ${holder(beat)}, who put up ${beat.value.replace(' pts', '')} and still lost.`,
    ]
    const office = [
        steal && `${holder(steal)} found the steal of the draft in ${steal.note} (round ${steal.value.replace('Round ', '')}).`,
        pickup && `The best pickup was ${holder(pickup)}’s ${pickup.note!.split(', added')[0]}, good for ${pickup.value.replace(' pts', '')} points as a starter.`,
    ]
    const luck = buildLuck(own)
    const lucky = [...luck].sort((a, b) => b.luck - a.luck)
    const fortune = lucky.length > 1 && `The schedule was kindest to ${name(lucky[0].managerId)}, with ${lucky[0].luck.toFixed(1)} more wins than the scoring deserved, and cruelest to ${name(lucky.at(-1)!.managerId)}, who came up ${Math.abs(lucky.at(-1)!.luck).toFixed(1)} short.`
    for (const part of [[...moments, fortune], office]) {
        const text = part.filter(Boolean).join(' ')
        if (text) story.push(text)
    }
    const bottom = champion && rows.find(e => e.finish === rows.length)
    if (bottom) story.push(`${bottom.managerName} finished last at ${reg(bottom)}.`)
    return story
}
