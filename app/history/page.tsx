import Link from 'next/link'
import { AwardLine, RecordCard } from '@/components/Records'
import { getDraftPicks, getGames, getLineupData, getMilestones, getMoves, getSeasonStars } from '@/lib/analysis-queries'
import { buildHistory } from '@/lib/history'
import { getAllManagers, getHistory } from '@/lib/queries'
import { buildAwards, buildRecordBook } from '@/lib/records'
import '../almanac.css'
import './history.css'

export const dynamic = 'force-dynamic'

const views = { records: 'Record Book', timeline: 'League Timeline', awards: 'Annual Awards' }

export default async function History({ searchParams }: { searchParams: { view?: string; year?: string; section?: string } }) {
    const { view, year } = searchParams
    const tab = view === 'timeline' || view === 'awards' ? view : 'records'
    const [history, managers, games, picks, moves, lineups, stars, milestones] = await Promise.all([
        getHistory(), getAllManagers(), tab === 'timeline' ? [] : getGames(), tab === 'timeline' ? [] : getDraftPicks(),
        tab === 'timeline' ? [] : getMoves(), tab === 'records' ? getLineupData() : null,
        tab === 'awards' ? getSeasonStars() : [], tab === 'timeline' ? getMilestones() : []])
    const { seasons, completed } = buildHistory(history)
    const people = new Map(managers.map(m => [m.id, { name: m.name, slug: m.slug }]))
    const names = new Map(managers.map(m => [m.id, m.name]))
    const book = lineups ? buildRecordBook({ history, games, picks, moves, lineups, names }) : []
    const section = book.find(s => s.key === searchParams.section) ?? book[0]
    const selected = completed.find(s => s.year === Number(year)) ?? completed[0]
    return <div className="container history">
        <header className="almanac-hero">
            <p className="almanac-eyebrow">League history</p>
            <h1 className="almanac-title">{views[tab]}</h1>
            <nav aria-label="League history">{Object.entries(views).map(([key, name]) =>
                <Link key={key} href={'/history?view=' + key} aria-current={key === tab ? 'page' : undefined}>{name}</Link>
            )}</nav>
        </header>
        {tab !== 'timeline' && !selected && <p>No completed seasons yet.</p>}
        {tab === 'records' && selected && <>
            <nav aria-label="Record book sections">{book.map(s =>
                <Link key={s.key} href={'/history?section=' + s.key} aria-current={s === section ? 'page' : undefined}>{s.name}</Link>
            )}</nav>
            <h2>{section.name}</h2>
            <p className="muted">{section.note}</p>
            <div className="record-grid">{section.records.map(r => <RecordCard key={r.title} record={r} people={people} />)}</div>
        </>}
        {tab === 'awards' && selected && <>
            <nav aria-label="Award year">{completed.map(s =>
                <Link key={s.year} href={'/history?view=awards&year=' + s.year}
                    aria-current={s === selected ? 'page' : undefined}>{s.year}</Link>
            )}</nav>
            <h2>{selected.year} awards</h2>
            {[...selected.awards, ...buildAwards(selected.year, { history, games, picks, moves, stars })]
                .sort((a, b) => Number(!!a.shame) - Number(!!b.shame)).map(a => <AwardLine award={a} key={a.title} />)}
            <Link className="text-link" href={'/seasons/' + selected.year}>Full standings</Link>
        </>}
        {tab === 'timeline' && seasons.map(s =>
            <section className="milestone" key={s.year}>
                <h2><Link href={'/seasons/' + s.year}>{s.year}</Link> · {s.rows.length} teams {s.delta !== 0 && '(' + (s.delta > 0 ? '+' : '') + s.delta + ')'}</h2>
                {s.awards.length > 0 ? <Link className="text-link" href={'/history?view=awards&year=' + s.year}>
                    Champion · {s.awards[0].holders[0].managerName} · {s.awards[0].holders[0].teamName}
                </Link> : <p>Champion pending</p>}
                {milestones.filter(m => m.year === s.year).map(m => <div className="moment" key={m.id}>
                    <strong>{m.title}</strong>{m.detail && <p>{m.detail}</p>}</div>)}
                {Object.entries({ Debuts: s.newcomers, Returned: s.returning, 'Did not return': s.absent }).map(([label, rows]) =>
                    rows.length > 0 && <p key={label}><strong>{label}</strong> · {rows.map(r => r.managerName).join(', ')}</p>
                )}
                {!!s.changes.length && <details>
                    <summary>{s.changes.length} team name {s.changes.length === 1 ? 'change' : 'changes'}</summary>
                    {s.changes.map(({row, from}) => <p key={row.managerId}>
                        <Link className="text-link" href={'/managers/' + row.managerSlug}>{row.managerName}</Link> · {from} → {row.teamName}
                    </p>)}
                </details>}
            </section>
        )}
    </div>
}
