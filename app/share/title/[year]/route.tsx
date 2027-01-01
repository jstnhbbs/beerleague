import { buildBracket, winnerOf } from '@/lib/analysis'
import { getGames } from '@/lib/analysis-queries'
import { getSeasonStandings } from '@/lib/queries'
import { shareCard } from '@/lib/share'
import { formatRecord } from '@/lib/utils'

export const dynamic = 'force-dynamic'

export async function GET(_: Request, { params }: { params: { year: string } }) {
    const year = Number(params.year)
    if (!Number.isInteger(year)) return new Response('Not found', { status: 404 })
    const [entries, games] = await Promise.all([getSeasonStandings(year), getGames(year)])
    const champion = entries.find(e => e.championshipWon)
    if (!champion) return new Response('No champion yet', { status: 404 })
    const slot = buildBracket(games)?.rounds.at(-1)?.slots[0]
    const final = slot && 'game' in slot && winnerOf(slot.game) === champion.managerId ? slot.game : null
    const home = final?.homeId === champion.managerId
    const loser = entries.find(e => e.managerId === (home ? final?.awayId : final?.homeId))
    const score = final && [final.homePoints, final.awayPoints].map(n => n!.toFixed(2))
    return shareCard(
        <div style={{ display: 'flex', alignItems: 'center' }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 270, height: 400, paddingTop: 50,
                marginRight: 60, color: '#17231c', backgroundColor: '#e3a32e', clipPath: 'polygon(0px 0px, 270px 0px, 270px 330px, 135px 400px, 0px 330px)' }}>
                <div style={{ display: 'flex', fontSize: 30 }}>Champion</div>
                <div style={{ display: 'flex', fontFamily: 'Display', fontSize: 92, marginTop: 20 }}>{String(year)}</div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
                <div style={{ display: 'flex', fontFamily: 'Display', fontSize: 76, lineHeight: 1.1 }}>{champion.managerName}</div>
                <div style={{ display: 'flex', fontSize: 40, color: '#f0b94a', marginTop: 14 }}>{champion.teamName}</div>
                <div style={{ display: 'flex', fontSize: 30, color: '#b9cabf', marginTop: 34, lineHeight: 1.4 }}>
                    {`${formatRecord(champion.regularSeasonWins, champion.regularSeasonLosses, champion.regularSeasonTies)} in the regular season`}
                </div>
                {score && loser && <div style={{ display: 'flex', fontSize: 30, color: '#b9cabf', lineHeight: 1.4 }}>
                    {`Beat ${loser.managerName} ${home ? score.join('–') : score.reverse().join('–')} in the final`}
                </div>}
            </div>
        </div>
    )
}
