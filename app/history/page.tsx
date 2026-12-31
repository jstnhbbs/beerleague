import Link from 'next/link'
import { buildHistory, type Honor } from '@/lib/history'
import { getHistory } from '@/lib/queries'
import '../almanac.css'
import './history.css'

export const dynamic = 'force-dynamic'

function Winners({ award }: { award: Honor }) {
    return <div className="honor">
        <strong>{award.title}</strong>
        <b className="num">{award.value}</b>
        <div>{award.holders.map(h =>
            <div key={h.managerId + '-' + h.year}>
                <Link className="text-link" href={'/managers/' + h.managerSlug}>{h.managerName}</Link>
                {h.year && <> · <Link href={'/seasons/' + h.year}>{h.year} {h.teamName}</Link></>}
            </div>
        )}</div>
    </div>
}

const views = { records: 'Record Book', timeline: 'League Timeline', awards: 'Annual Awards' }

export default async function History({ searchParams }: { searchParams: { view?: string; year?: string } }) {
    const { seasons, completed, records, single } = buildHistory(await getHistory())
    const { view, year } = searchParams
    const tab = view === 'timeline' || view === 'awards' ? view : 'records'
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
            <p>Through {selected.year} · {completed.length} completed seasons</p>
            <h2>Career</h2>
            {records.map(a => <Winners award={a} key={a.title} />)}
            <h2>Single season</h2>
            {single.map(a => <Winners award={a} key={a.title} />)}
        </>}
        {tab === 'awards' && selected && <>
            <nav aria-label="Award year">{completed.map(s =>
                <Link key={s.year} href={'/history?view=awards&year=' + s.year}
                    aria-current={s === selected ? 'page' : undefined}>{s.year}</Link>
            )}</nav>
            <h2>{selected.year} awards</h2>
            {selected.awards.map(a => <Winners award={a} key={a.title} />)}
            <Link className="text-link" href={'/seasons/' + selected.year}>Full standings</Link>
        </>}
        {tab === 'timeline' && seasons.map(s =>
            <section className="milestone" key={s.year}>
                <h2><Link href={'/seasons/' + s.year}>{s.year}</Link> · {s.rows.length} teams {s.delta !== 0 && '(' + (s.delta > 0 ? '+' : '') + s.delta + ')'}</h2>
                {s.awards.length > 0 ? <Link className="text-link" href={'/history?view=awards&year=' + s.year}>
                    Champion · {s.awards[0].holders[0].managerName} · {s.awards[0].holders[0].teamName}
                </Link> : <p>Champion pending</p>}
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
