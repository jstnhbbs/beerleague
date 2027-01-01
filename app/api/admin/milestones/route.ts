import { eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { parseJsonBody } from '@/lib/api'
import { requireAdmin } from '@/lib/auth'
import { db } from '@/lib/db'
import { milestones, seasons } from '@/lib/db/schema'

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

export async function POST(request: Request) {
    if (!(await requireAdmin())) return fail('Unauthorized', 401)
    const parsed = await parseJsonBody<{ year?: number; title?: string; detail?: string }>(request)
    if ('error' in parsed) return parsed.error
    const year = Number(parsed.data.year)
    const title = String(parsed.data.title ?? '').trim()
    const detail = String(parsed.data.detail ?? '').trim()
    if (!title) return fail('Milestone is required', 400)
    if (title.length > 120 || detail.length > 1000) return fail('That text is too long', 400)
    const [season] = await db.select().from(seasons).where(eq(seasons.year, year)).limit(1)
    if (!season) return fail('Choose a league season', 400)
    const [saved] = await db.insert(milestones)
        .values({ year, title, detail: detail || null, createdAt: new Date().toISOString() }).returning()
    return NextResponse.json(saved)
}

export async function DELETE(request: Request) {
    if (!(await requireAdmin())) return fail('Unauthorized', 401)
    const parsed = await parseJsonBody<{ id?: number }>(request)
    if ('error' in parsed) return parsed.error
    const id = Number(parsed.data.id)
    if (!Number.isInteger(id)) return fail('Milestone not found', 404)
    const removed = await db.delete(milestones).where(eq(milestones.id, id)).returning()
    return removed.length ? NextResponse.json({ ok: true }) : fail('Milestone not found', 404)
}
