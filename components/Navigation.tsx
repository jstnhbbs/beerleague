'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import type { AdminSession } from '@/lib/auth'
import './Navigation.css'
import ThemeToggle from './ThemeToggle'

const navGroups = [
    { label: 'The Hall', items: [
        { href: '/championships', label: 'Championships' },
        { href: '/history', label: 'League History' },
        { href: '/seasons', label: 'Seasons' },
        { href: '/managers', label: 'Managers' },
    ] },
    { label: 'Rivalries', items: [
        { href: '/head-to-head', label: 'Head-to-Head' },
        { href: '/compare', label: 'Compare' },
        { href: '/luck', label: 'Luck & Schedule' },
    ] },
    { label: 'Front Office', items: [
        { href: '/drafts', label: 'Drafts' },
        { href: '/transactions', label: 'Transactions' },
        { href: '/keepers', label: 'Keepers' },
    ] },
    { label: 'League', items: [
        { href: '/dues', label: 'Dues' },
        { href: '/rules', label: 'Rules' },
        { href: '/admin', label: 'Admin' },
    ] },
]

function isActive(pathname: string, href: string): boolean {
    if (href === '/') return pathname === '/'
    return pathname === href || pathname.startsWith(`${href}/`)
}

interface NavigationProps {
    adminSession: AdminSession | null
}

export default function Navigation({ adminSession }: NavigationProps) {
    const pathname = usePathname()
    const [menuOpen, setMenuOpen] = useState(false)

    useEffect(() => {
        setMenuOpen(false)
    }, [pathname])

    return (
        <header className="site-header">
            <nav className="navbar">
                <div className="nav-container">
                    <Link
                        href="/"
                        className="nav-logo"
                    >
                        Beer League <span>Almanac</span>
                    </Link>

                    <div className="nav-actions">
                        {adminSession && (
                            <span className="nav-admin-badge nav-admin-badge-desktop">
                                {adminSession.displayName}
                            </span>
                        )}
                        <ThemeToggle />
                        <button
                            type="button"
                            className="nav-menu-toggle"
                            aria-expanded={menuOpen}
                            aria-controls="primary-navigation"
                            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
                            onClick={() => setMenuOpen((open) => !open)}
                        >
                            <span className="nav-menu-bar" />
                            <span className="nav-menu-bar" />
                            <span className="nav-menu-bar" />
                        </button>
                    </div>

                    <div
                        id="primary-navigation"
                        className={`nav-links ${menuOpen ? 'open' : ''}`}
                    >
                        {navGroups.map((group) => (
                            <div key={group.label} className="nav-group">
                                <p>{group.label}</p>
                                {group.items.map((item) => {
                                    const active = isActive(pathname, item.href)
                                    return (
                                        <Link
                                            key={item.href}
                                            href={item.href}
                                            className={`nav-link ${active ? 'active' : ''}`}
                                            aria-current={active ? 'page' : undefined}
                                            onClick={() => setMenuOpen(false)}
                                        >
                                            {item.label}
                                        </Link>
                                    )
                                })}
                            </div>
                        ))}
                        {adminSession && (
                            <span className="nav-admin-badge nav-admin-badge-mobile">
                                {adminSession.displayName}
                            </span>
                        )}
                    </div>
                </div>
            </nav>
        </header>
    )
}
