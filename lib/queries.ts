import { asc, desc, eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { CURRENT_DUES_YEAR } from '@/lib/dues'
import {
    CURRENT_KEEPER_DRAFT_YEAR,
    KEEPER_HISTORY_YEARS,
    calculateSacrificeRound,
} from '@/lib/keepers'
import { dues, keepers, managers, seasonEntries, seasons } from '@/lib/db/schema'
import {
    buildChampionshipViews,
    computeManagerCareerStats,
    rankManagers,
    type ManagerCareerStats,
    type ManagerSeasonView,
} from '@/lib/stats'

import { buildMatrix } from './head-to-head'
import { matchups } from './db/schema'

export async function getMatchupHistory() {
    const [owners, games] = await Promise.all([
        getAllManagers(),
        db.select({
            homeId: matchups.homeId, awayId: matchups.awayId,
            result: matchups.result, year: seasons.year,
        }).from(matchups).innerJoin(seasons, eq(matchups.seasonId, seasons.id)),
    ])
    const ids = new Set(games.flatMap(g => [g.homeId, g.awayId]))
    const names = new Map(owners.filter(o => ids.has(o.id)).map(o => [o.id, o.name]))
    const sortedManagers = [...names.values()].sort((a, b) => a.localeCompare(b))
    return {
        sortedManagers,
        sortedMatrix: buildMatrix(sortedManagers, games, names),
        count: games.filter(g => g.result !== 'UNDECIDED').length,
        years: [...new Set(games.map(g => g.year))].sort(),
    }
}

export async function getAllManagers() {
    return db.select().from(managers).orderBy(asc(managers.name))
}

export async function getManagerBySlug(slug: string) {
    const rows = await db
        .select()
        .from(managers)
        .where(eq(managers.slug, slug))
        .limit(1)
    return rows[0] ?? null
}

async function getSeasonEntriesWithYear() {
    return db
        .select({
            entry: seasonEntries,
            year: seasons.year,
            managerName: managers.name,
            managerSlug: managers.slug,
            managerCurrentTeamName: managers.currentTeamName,
        })
        .from(seasonEntries)
        .innerJoin(seasons, eq(seasonEntries.seasonId, seasons.id))
        .innerJoin(managers, eq(seasonEntries.managerId, managers.id))
        .orderBy(desc(seasons.year))
}

export async function getManagerRankings() {
    const [rows, completedYears] = await Promise.all([
        getSeasonEntriesWithYear(),
        getCompletedSeasonYears(),
    ])
    const byManager = new Map<
        number,
        {
            name: string
            slug: string
            currentTeamName: string | null
            entries: ManagerSeasonView[]
        }
    >()

    for (const row of rows) {
        const existing = byManager.get(row.entry.managerId) ?? {
            name: row.managerName,
            slug: row.managerSlug,
            currentTeamName: row.managerCurrentTeamName,
            entries: [],
        }
        existing.entries.push({ ...row.entry, year: row.year })
        byManager.set(row.entry.managerId, existing)
    }

    const ranked = rankManagers(
        Array.from(byManager.entries()).map(([managerId, value]) => ({
            managerId,
            name: value.name,
            stats: computeManagerCareerStats(
                managerId,
                value.entries,
                value.currentTeamName,
                completedYears
            ),
        }))
    )

    return ranked.map((row, index) => ({
        rank: index + 1,
        managerId: row.managerId,
        name: row.name,
        slug: byManager.get(row.managerId)!.slug,
        stats: row.stats,
    }))
}

export async function getManagerProfile(slug: string) {
    const manager = await getManagerBySlug(slug)
    if (!manager) return null

    const rows = await db
        .select({
            entry: seasonEntries,
            year: seasons.year,
        })
        .from(seasonEntries)
        .innerJoin(seasons, eq(seasonEntries.seasonId, seasons.id))
        .where(eq(seasonEntries.managerId, manager.id))
        .orderBy(desc(seasons.year))

    const entries: ManagerSeasonView[] = rows.map((row) => ({
        ...row.entry,
        year: row.year,
    }))
    const completedYears = await getCompletedSeasonYears()

    return {
        manager,
        entries,
        completedYears,
        stats: computeManagerCareerStats(
            manager.id,
            entries,
            manager.currentTeamName,
            completedYears
        ),
    }
}

export async function getCompletedSeasonYears() {
    const rows = await db
        .selectDistinct({ year: seasons.year })
        .from(seasonEntries)
        .innerJoin(seasons, eq(seasonEntries.seasonId, seasons.id))
        .where(eq(seasonEntries.championshipWon, true))
    return rows.map((row) => row.year)
}

export async function getAllSeasonYears() {
    const rows = await db
        .select({ year: seasons.year })
        .from(seasons)
        .orderBy(desc(seasons.year))
    return rows.map((row) => row.year)
}

export async function getDuesTracker() {
    const duesSeason = await db
        .select({ id: seasons.id, year: seasons.year })
        .from(seasons)
        .where(eq(seasons.year, CURRENT_DUES_YEAR))
        .limit(1)

    if (!duesSeason[0]) {
        return {
            seasonId: null,
            seasonYear: null,
            rows: [],
        }
    }

    const priorSeason = await db
        .select({ id: seasons.id })
        .from(seasons)
        .where(sql`${seasons.year} < ${CURRENT_DUES_YEAR}`)
        .orderBy(desc(seasons.year))
        .limit(1)

    const activeRows = await db
        .select({
            managerId: managers.id,
            managerName: managers.name,
            managerSlug: managers.slug,
            currentTeamName: managers.currentTeamName,
            teamName: seasonEntries.teamName,
            finish: seasonEntries.finish,
            paid: dues.paid,
            paymentMethod: dues.paymentMethod,
            updatedAt: dues.updatedAt,
        })
        .from(seasonEntries)
        .innerJoin(managers, eq(seasonEntries.managerId, managers.id))
        .leftJoin(
            dues,
            sql`${dues.managerId} = ${managers.id} AND ${dues.seasonId} = ${duesSeason[0].id}`
        )
        .where(eq(seasonEntries.seasonId, duesSeason[0].id))
        .orderBy(asc(managers.name))

    const rows = activeRows.length
        ? activeRows
        : priorSeason[0]
          ? await db
                .select({
                    managerId: managers.id,
                    managerName: managers.name,
                    managerSlug: managers.slug,
                    currentTeamName: managers.currentTeamName,
                    teamName: seasonEntries.teamName,
                    finish: seasonEntries.finish,
                    paid: dues.paid,
                    paymentMethod: dues.paymentMethod,
                    updatedAt: dues.updatedAt,
                })
                .from(seasonEntries)
                .innerJoin(managers, eq(seasonEntries.managerId, managers.id))
                .leftJoin(
                    dues,
                    sql`${dues.managerId} = ${managers.id} AND ${dues.seasonId} = ${duesSeason[0].id}`
                )
                .where(eq(seasonEntries.seasonId, priorSeason[0].id))
                .orderBy(asc(managers.name))
          : []

    return {
        seasonId: duesSeason[0].id,
        seasonYear: duesSeason[0].year,
        rows: rows.map((row) => ({
            ...row,
            paid: row.paid ?? false,
            paymentMethod: row.paymentMethod ?? null,
            updatedAt: row.updatedAt ?? null,
        })),
    }
}

export async function getSeasonStandings(year: number) {
    const rows = await db
        .select({
            entry: seasonEntries,
            managerName: managers.name,
            managerSlug: managers.slug,
        })
        .from(seasonEntries)
        .innerJoin(seasons, eq(seasonEntries.seasonId, seasons.id))
        .innerJoin(managers, eq(seasonEntries.managerId, managers.id))
        .where(eq(seasons.year, year))
        .orderBy(asc(seasonEntries.finish))

    return rows.map((row) => ({
        ...row.entry,
        managerName: row.managerName,
        managerSlug: row.managerSlug,
        year,
    }))
}

export async function getHistory() {
    const rows = await getSeasonEntriesWithYear()
    return rows.map((row) => ({
        ...row.entry,
        year: row.year,
        managerName: row.managerName,
        managerSlug: row.managerSlug,
    }))
}

export async function getChampionships() {
    return buildChampionshipViews(await getHistory())
}

export async function getKeepersTracker() {
    const latestSeason = await db
        .select({ id: seasons.id, year: seasons.year })
        .from(seasons)
        .orderBy(desc(seasons.year))
        .limit(1)

    if (!latestSeason[0]) {
        return {
            keeperDraftYear: CURRENT_KEEPER_DRAFT_YEAR,
            rows: [],
        }
    }

    const rows = await db
        .select({
            managerId: managers.id,
            managerName: managers.name,
            managerSlug: managers.slug,
            teamName: seasonEntries.teamName,
        })
        .from(seasonEntries)
        .innerJoin(managers, eq(seasonEntries.managerId, managers.id))
        .where(eq(seasonEntries.seasonId, latestSeason[0].id))
        .orderBy(asc(managers.name))

    const historyRows = await db
        .select({
            managerId: keepers.managerId,
            keeperDraftYear: keepers.keeperDraftYear,
            playerKept: keepers.playerKept,
            seasonDrafted: keepers.seasonDrafted,
            roundKept: keepers.roundKept,
            seasonsOnRoster: keepers.seasonsOnRoster,
            firstRoundPick: keepers.firstRoundPick,
            updatedAt: keepers.updatedAt,
        })
        .from(keepers)
        .where(
            sql`${keepers.keeperDraftYear} IN (${sql.join(
                KEEPER_HISTORY_YEARS.map((year) => sql`${year}`),
                sql`, `
            )})`
        )

    const historyByManager = new Map<
        number,
        Map<number, (typeof historyRows)[number]>
    >()

    for (const row of historyRows) {
        const managerHistory =
            historyByManager.get(row.managerId) ?? new Map()
        managerHistory.set(row.keeperDraftYear, row)
        historyByManager.set(row.managerId, managerHistory)
    }

    return {
        keeperDraftYear: CURRENT_KEEPER_DRAFT_YEAR,
        historyYears: KEEPER_HISTORY_YEARS,
        rows: rows.map((row) => {
            const managerHistory = historyByManager.get(row.managerId)
            const current = managerHistory?.get(CURRENT_KEEPER_DRAFT_YEAR)
            const sacrificeRound = calculateSacrificeRound({
                playerKept: current?.playerKept ?? null,
                roundKept: current?.roundKept ?? null,
                seasonsOnRoster: current?.seasonsOnRoster ?? null,
                firstRoundPick: current?.firstRoundPick ?? null,
            })

            return {
                ...row,
                history: Object.fromEntries(
                    KEEPER_HISTORY_YEARS.map((year) => {
                        const keeper = managerHistory?.get(year)
                        return [
                            year,
                            {
                                playerKept: keeper?.playerKept ?? null,
                                roundKept: keeper?.roundKept ?? null,
                            },
                        ]
                    })
                ) as Record<
                    number,
                    { playerKept: string | null; roundKept: number | null }
                >,
                playerKept: current?.playerKept ?? null,
                seasonDrafted: current?.seasonDrafted ?? null,
                roundKept: current?.roundKept ?? null,
                seasonsOnRoster: current?.seasonsOnRoster ?? null,
                firstRoundPick: current?.firstRoundPick ?? null,
                sacrificeRound,
                updatedAt: current?.updatedAt ?? null,
            }
        }),
    }
}

export async function getLeagueSummary() {
    const [managerCount, seasonYears, history] = await Promise.all([
        db.select().from(managers),
        getAllSeasonYears(),
        getHistory(),
    ])

    const championships = buildChampionshipViews(history)
    const latestChampion = championships[0]

    return {
        history,
        managerCount: managerCount.length,
        firstSeason: seasonYears.at(-1) ?? null,
        latestSeason: seasonYears[0] ?? null,
        championshipCount: championships.length,
        latestChampion: latestChampion
            ? {
                  managerName: latestChampion.managerName,
                  teamName: latestChampion.teamName,
                  year: latestChampion.year,
              }
            : null,
    }
}

export type ManagerRankingRow = Awaited<
    ReturnType<typeof getManagerRankings>
>[number]

export type ManagerProfile = NonNullable<
    Awaited<ReturnType<typeof getManagerProfile>>
>

export type SeasonStandingRow = Awaited<
    ReturnType<typeof getSeasonStandings>
>[number]

export type DuesTracker = Awaited<ReturnType<typeof getDuesTracker>>
export type DuesTrackerRow = DuesTracker['rows'][number]

export type KeepersTracker = Awaited<ReturnType<typeof getKeepersTracker>>
export type KeepersTrackerRow = KeepersTracker['rows'][number]

export type { ManagerCareerStats, ManagerSeasonView }
