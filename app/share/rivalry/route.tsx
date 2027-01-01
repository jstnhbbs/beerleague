import { compareManagers } from '@/lib/analysis'
import { getGames } from '@/lib/analysis-queries'
import { getAllManagers } from '@/lib/queries'
import { shareCard } from '@/lib/share'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
    const query = new URL(request.url).searchParams
    const [managers, games] = await Promise.all([getAllManagers(), getGames()])
    const a = managers.find(m => m.slug === query.get('a')), b = managers.find(m => m.slug === query.get('b'))
    if (!a || !b || a === b) return new Response('Pick two managers', { status: 404 })
    const series = compareManagers(games, a.id, b.id)
    const last = series.meetings.at(-1)
    const nameOf = (id: number | null) => id === a.id ? a.name : b.name
    const facts = [
        series.streak.length > 1 && `${nameOf(series.streak.manager)} has won ${series.streak.length} straight`,
        series.playoffs.games > 0 && `Playoffs: ${series.playoffs[a.id]}–${series.playoffs[b.id]}`,
        last && `Last meeting: ${last.pointsA.toFixed(2)}–${last.pointsB.toFixed(2)}, ${last.year} week ${last.week}`,
    ].filter(Boolean)
    const side = (name: string) => <div style={{ display: 'flex', flex: 1, justifyContent: 'center', textAlign: 'center',
        fontFamily: 'Display', fontSize: 58, lineHeight: 1.1 }}>{name}</div>
    return shareCard(
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div style={{ display: 'flex', fontSize: 30, color: '#b9cabf' }}>All-time series</div>
            <div style={{ display: 'flex', alignItems: 'center', width: '100%', marginTop: 20 }}>
                {side(a.name)}
                <div style={{ display: 'flex', fontSize: 130, color: '#f0b94a', padding: '0 30px' }}>
                    {`${series.wins[a.id]}–${series.wins[b.id]}${series.ties ? '–' + series.ties : ''}`}
                </div>
                {side(b.name)}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: 34, fontSize: 32, lineHeight: 1.5 }}>
                {facts.map((fact, i) => <div key={i} style={{ display: 'flex' }}>{fact}</div>)}
                {!series.meetings.length && <div style={{ display: 'flex' }}>They have never played each other</div>}
            </div>
        </div>
    )
}
