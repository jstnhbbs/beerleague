import Link from 'next/link'
import type { Honor } from '@/lib/history'
import type { LeagueRecord, RecordRow } from '@/lib/records'

export type People = Map<number, { name: string; slug: string }>

function Line({ row, people }: { row: RecordRow; people: People }) {
    const manager = people.get(row.managerId)
    return <>
        {manager && <Link className="text-link" href={'/managers/' + manager.slug}>{manager.name}</Link>}
        {row.detail && <span className="muted"> {row.href ? <Link href={row.href}>{row.detail}</Link> : row.detail}</span>}
    </>
}

export function RecordCard({ record, people }: { record: LeagueRecord; people: People }) {
    const leaders = record.rows.slice(0, record.leaders), rest = record.rows.slice(record.leaders)
    return <article className="record-card">
        <h3>{record.title}</h3>
        {record.note && <p className="muted">{record.note}</p>}
        <b className="num">{leaders[0].value}</b>
        {leaders.map((row, i) => <div key={i}>
            {i > 0 && row.value !== leaders[0].value && <b className="num">{row.value}</b>}
            <Line row={row} people={people} />
        </div>)}
        {rest.length > 0 && <details>
            <summary>Next {rest.length}</summary>
            <ol start={leaders.length + 1}>{rest.map((row, i) =>
                <li key={i}><strong className="num">{row.value}</strong> <Line row={row} people={people} /></li>)}</ol>
        </details>}
    </article>
}

export function AwardLine({ award }: { award: Honor }) {
    return <div className="honor">
        <strong>{award.title}</strong>
        <b className="num">{award.value}</b>
        <div>{award.holders.map(h =>
            <div key={h.managerId + '-' + h.year}>
                <Link className="text-link" href={'/managers/' + h.managerSlug}>{h.managerName}</Link>
                {award.note ? <span className="muted"> {award.note}</span>
                    : h.year && <> · <Link href={'/seasons/' + h.year}>{h.year} {h.teamName}</Link></>}
            </div>
        )}</div>
    </div>
}
