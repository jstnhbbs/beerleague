import { sqliteTable, text, integer, real, unique } from 'drizzle-orm/sqlite-core'

export const managers = sqliteTable('managers', {
    id: integer('id').primaryKey({ autoIncrement: true }),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    currentTeamName: text('current_team_name'),
    createdAt: text('created_at').notNull(),
})

export const seasons = sqliteTable('seasons', {
    id: integer('id').primaryKey({ autoIncrement: true }),
    year: integer('year').notNull().unique(),
})

export const seasonEntries = sqliteTable(
    'season_entries',
    {
        id: integer('id').primaryKey({ autoIncrement: true }),
        seasonId: integer('season_id')
            .notNull()
            .references(() => seasons.id),
        managerId: integer('manager_id')
            .notNull()
            .references(() => managers.id),
        teamName: text('team_name').notNull(),
        finish: integer('finish').notNull(),
        powerRating: real('power_rating'),
        gamesPlayed: integer('games_played').notNull(),
        wins: integer('wins').notNull(),
        losses: integer('losses').notNull(),
        ties: integer('ties').notNull().default(0),
        moves: integer('moves').default(0),
        pointsFor: real('points_for').notNull(),
        pointsAgainst: real('points_against').notNull(),
        pointsForGameHigh: real('points_for_game_high'),
        pointsForGameLow: real('points_for_game_low'),
        regularSeasonWins: integer('regular_season_wins').notNull(),
        regularSeasonLosses: integer('regular_season_losses').notNull(),
        regularSeasonTies: integer('regular_season_ties').notNull().default(0),
        playoffAppearance: integer('playoff_appearance', { mode: 'boolean' })
            .notNull()
            .default(false),
        playoffBye: integer('playoff_bye', { mode: 'boolean' })
            .notNull()
            .default(false),
        playoffWins: integer('playoff_wins').notNull().default(0),
        playoffLosses: integer('playoff_losses').notNull().default(0),
        championshipWon: integer('championship_won', { mode: 'boolean' })
            .notNull()
            .default(false),
    },
    (table) => ({
        uniqueManagerSeason: unique().on(table.seasonId, table.managerId),
    })
)

export const matchups = sqliteTable('matchups', {
    seasonId: integer('season_id').notNull().references(() => seasons.id),
    espnId: integer('espn_id').notNull(),
    week: integer('week').notNull(),
    tier: text('tier').notNull(),
    homeId: integer('home_id').notNull().references(() => managers.id),
    awayId: integer('away_id').notNull().references(() => managers.id),
    homePoints: real('home_points'),
    awayPoints: real('away_points'),
    result: text('result').notNull(),
}, table => ({
    seasonGame: unique().on(table.seasonId, table.espnId),
}))

export const players = sqliteTable('players', {
    id: integer('id').primaryKey(),
    name: text('name').notNull(),
    position: text('position').notNull(),
})

export const draftPicks = sqliteTable('draft_picks', {
    seasonId: integer('season_id').notNull().references(() => seasons.id),
    overall: integer('overall').notNull(),
    round: integer('round').notNull(),
    managerId: integer('manager_id').notNull().references(() => managers.id),
    playerId: integer('player_id').notNull().references(() => players.id),
    keeper: integer('keeper', { mode: 'boolean' }).notNull(),
    points: real('points'),
}, table => ({
    seasonPick: unique().on(table.seasonId, table.overall),
}))

export const moves = sqliteTable('moves', {
    seasonId: integer('season_id').notNull().references(() => seasons.id),
    week: integer('week').notNull(),
    type: text('type').notNull(),
    managerId: integer('manager_id').notNull().references(() => managers.id),
    fromManagerId: integer('from_manager_id').references(() => managers.id),
    playerId: integer('player_id').notNull().references(() => players.id),
    weeks: integer('weeks').notNull(),
    starts: integer('starts').notNull(),
    points: real('points').notNull(),
    startedPoints: real('started_points').notNull(),
}, table => ({
    seasonMove: unique().on(table.seasonId, table.week, table.managerId, table.playerId),
}))

// Weekly lineups from ESPN (2018 on). Regular-season and championship-bracket games only.
export const lineupSpots = sqliteTable('lineup_spots', {
    seasonId: integer('season_id').notNull().references(() => seasons.id),
    week: integer('week').notNull(),
    managerId: integer('manager_id').notNull().references(() => managers.id),
    playerId: integer('player_id').notNull().references(() => players.id),
    points: real('points').notNull(),
    started: integer('started', { mode: 'boolean' }).notNull(),
}, table => ({
    seasonSpot: unique().on(table.seasonId, table.week, table.playerId),
}))

export const lineupWeeks = sqliteTable('lineup_weeks', {
    seasonId: integer('season_id').notNull().references(() => seasons.id),
    week: integer('week').notNull(),
    managerId: integer('manager_id').notNull().references(() => managers.id),
    points: real('points').notNull(),
    optimal: real('optimal').notNull(),
}, table => ({
    seasonLineup: unique().on(table.seasonId, table.week, table.managerId),
}))

// Moments the league adds to the timeline by hand.
export const milestones = sqliteTable('milestones', {
    id: integer('id').primaryKey({ autoIncrement: true }),
    year: integer('year').notNull(),
    title: text('title').notNull(),
    detail: text('detail'),
    createdAt: text('created_at').notNull(),
})

export const dues = sqliteTable(
    'dues',
    {
        id: integer('id').primaryKey({ autoIncrement: true }),
        seasonId: integer('season_id')
            .notNull()
            .references(() => seasons.id),
        managerId: integer('manager_id')
            .notNull()
            .references(() => managers.id),
        paid: integer('paid', { mode: 'boolean' }).notNull().default(false),
        paymentMethod: text('payment_method'),
        updatedAt: text('updated_at').notNull(),
    },
    (table) => ({
        uniqueSeasonManager: unique().on(table.seasonId, table.managerId),
    })
)

export const keepers = sqliteTable(
    'keepers',
    {
        id: integer('id').primaryKey({ autoIncrement: true }),
        keeperDraftYear: integer('keeper_draft_year').notNull(),
        managerId: integer('manager_id')
            .notNull()
            .references(() => managers.id),
        playerKept: text('player_kept'),
        seasonDrafted: integer('season_drafted'),
        roundKept: integer('round_kept'),
        seasonsOnRoster: integer('seasons_on_roster'),
        firstRoundPick: text('first_round_pick'),
        updatedAt: text('updated_at').notNull(),
    },
    (table) => ({
        uniqueManagerKeeperYear: unique().on(
            table.keeperDraftYear,
            table.managerId
        ),
    })
)

export const adminUsers = sqliteTable('admin_users', {
    id: integer('id').primaryKey({ autoIncrement: true }),
    username: text('username').notNull().unique(),
    displayName: text('display_name').notNull(),
    passwordHash: text('password_hash').notNull(),
    sessionVersion: integer('session_version').notNull().default(0),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
})

export type Manager = typeof managers.$inferSelect
export type Season = typeof seasons.$inferSelect
export type SeasonEntry = typeof seasonEntries.$inferSelect
export type Due = typeof dues.$inferSelect
export type Keeper = typeof keepers.$inferSelect
export type AdminUser = typeof adminUsers.$inferSelect
