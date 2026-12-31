import Link from 'next/link'
import { buildBracket, winnerOf, type BracketSlot, type Game } from '@/lib/analysis'
import '../../analysis.css'

type Names = Map<number, { name: string; slug: string }>

function Slot({ slot, names }: { slot: BracketSlot; names: Names }) {
    const team = (id: number, points: number | null, won: boolean, note = 'TBD') => {
        const manager = names.get(id)
        return <div key={id} className={'bracket-team' + (won ? ' won' : '')}>
            {manager && <Link href={'/managers/' + manager.slug}>{manager.name}</Link>}
            <span className="num">{points?.toFixed(2) ?? note}</span>
        </div>
    }
    if ('bye' in slot) return <div className="bracket-game">{team(slot.bye, null, false, 'Bye')}</div>
    const { game } = slot
    const winner = winnerOf(game)
    return <div className="bracket-game">
        {team(game.homeId, game.homePoints, winner === game.homeId)}
        {team(game.awayId, game.awayPoints, winner === game.awayId)}
    </div>
}

export default function Bracket({ games, names }: { games: Game[]; names: Names }) {
    const bracket = buildBracket(games)
    if (!bracket) return null
    return <section aria-label="Playoff bracket">
        <h2 className="almanac-section-title">Playoff Bracket</h2>
        <div className="bracket" tabIndex={0} role="group" aria-label="Playoff rounds">
            {bracket.rounds.map(round => <div key={round.week} className="bracket-round">
                <h3>{round.name} · Week {round.week}</h3>
                <div className="bracket-games">{round.slots.map((slot, i) => <Slot key={i} slot={slot} names={names} />)}</div>
            </div>)}
        </div>
        {bracket.third && <div className="bracket-third">
            <h3>Third place · Week {bracket.third.week}</h3>
            <Slot slot={{ game: bracket.third }} names={names} />
        </div>}
    </section>
}
