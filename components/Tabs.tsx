import Link from 'next/link'

export default function Tabs({ label, items }: {
    label: string
    items: { href: string; name: string | number; active: boolean }[]
}) {
    return <nav className="tabs" aria-label={label}>{items.map(({ href, name, active }) =>
        <Link key={href} href={href} aria-current={active ? 'page' : undefined}>{name}</Link>
    )}</nav>
}
