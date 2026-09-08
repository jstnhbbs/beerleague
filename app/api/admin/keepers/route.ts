import { sql } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { parseJsonBody } from '@/lib/api'
import { requireAdmin } from '@/lib/auth'
import { db } from '@/lib/db'
import { keepers } from '@/lib/db/schema'
import {
    KEEPER_HISTORY_YEARS,
    normalizePlayerName,
    normalizeRoundKept,
} from '@/lib/keepers'
import { getKeepersTracker } from '@/lib/queries'

interface KeeperHistoryUpdate {
    managerId?: unknown
    keeperDraftYear?: unknown
    playerKept?: unknown
    roundKept?: unknown
}

interface KeeperUpdateRequest {
    history?: KeeperHistoryUpdate[]
}

interface ValidatedKeeperUpdate {
    keeperDraftYear: number
    managerId: number
    playerKept: string | null
    roundKept: number | null
    updatedAt: string
}

export async function PUT(request: Request) {
    if (!(await requireAdmin())) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const parsed = await parseJsonBody<KeeperUpdateRequest>(request)
    if ('error' in parsed) return parsed.error

    if (!Array.isArray(parsed.data.history)) {
        return NextResponse.json(
            { error: 'Keeper history updates are required' },
            { status: 400 }
        )
    }

    const tracker = await getKeepersTracker()
    const activeManagerIds = new Set(
        tracker.rows.map((row) => row.managerId)
    )
    const updates: ValidatedKeeperUpdate[] = []
    const updatedAt = new Date().toISOString()

    for (const row of parsed.data.history) {
        const managerId = Number(row.managerId)
        const keeperDraftYear = Number(row.keeperDraftYear)
        const validYear = KEEPER_HISTORY_YEARS.includes(
            keeperDraftYear as (typeof KEEPER_HISTORY_YEARS)[number]
        )

        if (!Number.isInteger(managerId) || !activeManagerIds.has(managerId)) {
            return NextResponse.json(
                { error: 'Invalid active manager' },
                { status: 400 }
            )
        }

        if (!validYear) {
            return NextResponse.json(
                { error: 'Invalid keeper history year' },
                { status: 400 }
            )
        }

        const playerKept = normalizePlayerName(row.playerKept) || null
        const roundKept = normalizeRoundKept(row.roundKept)

        if (playerKept && roundKept === null) {
            return NextResponse.json(
                { error: 'Round is required when a player is entered' },
                { status: 400 }
            )
        }

        updates.push({
            keeperDraftYear,
            managerId,
            playerKept,
            roundKept: playerKept ? roundKept : null,
            updatedAt,
        })
    }

    if (updates.length === 0) {
        return NextResponse.json({ ok: true })
    }

    try {
        await db
            .insert(keepers)
            .values(
                updates.map((update) => ({
                    ...update,
                    seasonDrafted: null,
                    seasonsOnRoster: null,
                    firstRoundPick: null,
                }))
            )
            .onConflictDoUpdate({
                target: [keepers.keeperDraftYear, keepers.managerId],
                set: {
                    playerKept: sql`excluded.player_kept`,
                    roundKept: sql`excluded.round_kept`,
                    updatedAt: sql`excluded.updated_at`,
                },
            })
    } catch (error) {
        const message =
            error instanceof Error ? error.message : 'Failed to update keepers'
        return NextResponse.json({ error: message }, { status: 400 })
    }

    return NextResponse.json({ ok: true })
}
