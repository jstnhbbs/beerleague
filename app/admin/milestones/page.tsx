import { redirect } from 'next/navigation'
import { getMilestones } from '@/lib/analysis-queries'
import { isAdmin } from '@/lib/auth'
import { getAllSeasonYears } from '@/lib/queries'
import MilestoneForm from './MilestoneForm'
import '../../almanac.css'

export const dynamic = 'force-dynamic'

export default async function MilestonesPage() {
    if (!(await isAdmin())) redirect('/admin')
    const [milestones, years] = await Promise.all([getMilestones(), getAllSeasonYears()])
    return <div className="container">
        <header className="almanac-hero">
            <p className="almanac-eyebrow">Admin</p>
            <h1 className="almanac-title">Timeline Milestones</h1>
            <p className="almanac-subtitle">Add league moments the stats can’t capture. They appear on the League Timeline.</p>
        </header>
        <MilestoneForm milestones={milestones} years={years} />
    </div>
}
