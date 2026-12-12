import {
  APPEARANCE_MODES,
  AUTH_DETECTION_SEVERITIES,
  AUTH_EVENT_KINDS,
  AUTHENTICITY_VALUES,
  CALENDAR_KINDS,
  CATALOG_ENTITY_TYPES,
  CATALOG_MARK_ENTITY_TYPES,
  CLUB_KINDS,
  CONSENT_CHANNELS,
  CONSENT_EVENTS,
  CONSENT_PURPOSES,
  CONSENT_SURFACES,
  CONSENT_TEXT_VERSION_IDS,
  ENTITLEMENT_SOURCES,
  EXTERNAL_ID_ENTITY_TYPES,
  HONOUR_SUBJECT_TYPES,
  INGEST_ISSUE_STAGES,
  INGEST_ITEM_STATUSES,
  INGEST_JOB_MODES,
  INGEST_JOB_SCOPES,
  INGEST_JOB_STATUSES,
  JERSEY_CONDITION_MAX,
  JERSEY_CONDITION_MIN,
  JERSEY_SIZES,
  type JerseyCondition,
  KIT_PHOTO_RIGHTS,
  KIT_PHOTO_VISIBILITY,
  KIT_TYPES,
  LABEL_KINDS,
  LABEL_LOCALES,
  LABEL_SOURCES,
  NATIONAL_TEAM_GENDERS,
  OCR_STATUSES,
  PHOTO_SOURCES,
  PREFERRED_FOOT,
  REPORT_STATUSES,
  STAFF_AUDIT_ACTIONS,
  STAFF_AUDIT_TARGET_TYPES,
  type StaffAuditFields,
  USER_JERSEY_PHOTO_ROLES,
  USER_LOCALES,
  USER_ROLES,
  VISION_EVAL_CLASSES,
  VISION_IMPROVE_ENTITY_TYPES,
  VISION_IMPROVE_FIELDS,
  VISION_IMPROVE_KINDS,
  VISION_IMPROVE_STATUSES,
} from "@kit/domain";
import { relations, sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  vector,
} from "drizzle-orm/pg-core";

const VISION_JOB_STATUSES = ["pending", "ready", "failed", "noop"] as const;
const VISION_USER_ACTIONS = ["accepted", "edited", "ignored"] as const;
const MESSAGE_KINDS = ["text", "image", "bid", "system"] as const;
const BID_STATUSES = ["pending", "accepted", "declined"] as const;
/** Why a `system` message was written; see the collection detail contract. */
const SYSTEM_REASONS = ["bid_accepted", "jersey_gone"] as const;
const IDENTITY_LINKED_PROVIDERS = ["google", "facebook"] as const;

export const entitlementSourceEnum = pgEnum("entitlement_source", ENTITLEMENT_SOURCES);

export const catalogEntityTypeEnum = pgEnum("catalog_entity_type", CATALOG_ENTITY_TYPES);
export const externalIdEntityTypeEnum = pgEnum("external_id_entity_type", EXTERNAL_ID_ENTITY_TYPES);
export const labelLocaleEnum = pgEnum("label_locale", LABEL_LOCALES);
export const labelKindEnum = pgEnum("label_kind", LABEL_KINDS);
export const labelSourceEnum = pgEnum("label_source", LABEL_SOURCES);
export const kitTypeEnum = pgEnum("kit_type", KIT_TYPES);
export const clubKindEnum = pgEnum("club_kind", CLUB_KINDS);
export const calendarKindEnum = pgEnum("calendar_kind", CALENDAR_KINDS);
export const nationalTeamGenderEnum = pgEnum("national_team_gender", NATIONAL_TEAM_GENDERS);
export const kitPhotoRightsEnum = pgEnum("kit_photo_rights", KIT_PHOTO_RIGHTS);
export const kitPhotoVisibilityEnum = pgEnum("kit_photo_visibility", KIT_PHOTO_VISIBILITY);
export const preferredFootEnum = pgEnum("preferred_foot", PREFERRED_FOOT);
export const honourSubjectTypeEnum = pgEnum("honour_subject_type", HONOUR_SUBJECT_TYPES);
export const catalogMarkEntityTypeEnum = pgEnum(
  "catalog_mark_entity_type",
  CATALOG_MARK_ENTITY_TYPES,
);
export const userRoleEnum = pgEnum("user_role", USER_ROLES);
export const authEventKindEnum = pgEnum("auth_event_kind", AUTH_EVENT_KINDS);
export const identityLinkedProviderEnum = pgEnum(
  "identity_linked_provider",
  IDENTITY_LINKED_PROVIDERS,
);
export const userLocaleEnum = pgEnum("user_locale", USER_LOCALES);
export const appearanceModeEnum = pgEnum("appearance_mode", APPEARANCE_MODES);
export const jerseySizeEnum = pgEnum("jersey_size", JERSEY_SIZES);
export const photoRoleEnum = pgEnum("photo_role", USER_JERSEY_PHOTO_ROLES);
export const photoSourceEnum = pgEnum("photo_source", PHOTO_SOURCES);
export const ocrStatusEnum = pgEnum("ocr_status", OCR_STATUSES);
export const authenticityEnum = pgEnum("authenticity", AUTHENTICITY_VALUES);
export const visionJobStatusEnum = pgEnum("vision_job_status", VISION_JOB_STATUSES);
export const visionJobKindEnum = pgEnum("vision_job_kind", ["identity", "grouping"] as const);
export const visionUserActionEnum = pgEnum("vision_user_action", VISION_USER_ACTIONS);
export const visionEvalClassEnum = pgEnum("vision_eval_class", VISION_EVAL_CLASSES);
export const visionImproveKindEnum = pgEnum("vision_improve_kind", VISION_IMPROVE_KINDS);
export const visionImproveStatusEnum = pgEnum("vision_improve_status", VISION_IMPROVE_STATUSES);
export const visionImproveEntityTypeEnum = pgEnum(
  "vision_improve_entity_type",
  VISION_IMPROVE_ENTITY_TYPES,
);
export const visionImproveFieldEnum = pgEnum("vision_improve_field", VISION_IMPROVE_FIELDS);
export const messageKindEnum = pgEnum("message_kind", MESSAGE_KINDS);
export const bidStatusEnum = pgEnum("bid_status", BID_STATUSES);
export const systemReasonEnum = pgEnum("system_reason", SYSTEM_REASONS);

export const country = pgTable(
  "country",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** ISO 3166-1 alpha-2. United Kingdom is GB, not UK. */
    iso3166: text("iso3166").notNull(),
    /** ISO 3166-1 alpha-3. */
    iso3166Alpha3: text("iso3166_alpha3"),
    /** ISO 3166-1 numeric (UN M49), three digits with leading zeros. */
    iso3166Numeric: text("iso3166_numeric"),
    /** Exceptionally reserved ISO 3166-1 alpha-2 (UK for Great Britain). */
    iso3166Reserved: text("iso3166_reserved"),
    /** FIFA three-letter association code. Null when FIFA has no country-level code (e.g. UK). */
    fifa: text("fifa"),
    /** IOC three-letter code. */
    ioc: text("ioc"),
    validFrom: date("valid_from"),
    validTo: date("valid_to"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("country_iso3166_idx").on(table.iso3166),
    uniqueIndex("country_iso3166_alpha3_unique")
      .on(table.iso3166Alpha3)
      .where(sql`${table.iso3166Alpha3} IS NOT NULL`),
    uniqueIndex("country_iso3166_numeric_unique")
      .on(table.iso3166Numeric)
      .where(sql`${table.iso3166Numeric} IS NOT NULL`),
    uniqueIndex("country_fifa_unique").on(table.fifa).where(sql`${table.fifa} IS NOT NULL`),
    uniqueIndex("country_ioc_unique").on(table.ioc).where(sql`${table.ioc} IS NOT NULL`),
  ],
);

export const league = pgTable("league", {
  id: uuid("id").primaryKey().defaultRandom(),
  countryId: uuid("country_id")
    .notNull()
    .references(() => country.id),
  validFrom: date("valid_from"),
  validTo: date("valid_to"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const club = pgTable("club", {
  id: uuid("id").primaryKey().defaultRandom(),
  countryId: uuid("country_id")
    .notNull()
    .references(() => country.id),
  kind: clubKindEnum("kind").notNull().default("club"),
  successorClubId: uuid("successor_club_id").references((): AnyPgColumn => club.id),
  foundedOn: date("founded_on"),
  stadiumName: text("stadium_name"),
  stadiumCapacity: integer("stadium_capacity"),
  primaryColorHex: text("primary_color_hex"),
  secondaryColorHex: text("secondary_color_hex"),
  websiteUrl: text("website_url"),
  validFrom: date("valid_from"),
  validTo: date("valid_to"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const nationalTeam = pgTable("national_team", {
  id: uuid("id").primaryKey().defaultRandom(),
  countryId: uuid("country_id")
    .notNull()
    .references(() => country.id),
  gender: nationalTeamGenderEnum("gender").notNull(),
  foundedOn: date("founded_on"),
  confederation: text("confederation"),
  validFrom: date("valid_from"),
  validTo: date("valid_to"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const nationalTeamSeason = pgTable(
  "national_team_season",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    nationalTeamId: uuid("national_team_id")
      .notNull()
      .references(() => nationalTeam.id),
    seasonId: uuid("season_id")
      .notNull()
      .references(() => season.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("national_team_season_nt_season_unique").on(table.nationalTeamId, table.seasonId),
  ],
);

export const playerNationalTeamSeason = pgTable(
  "player_national_team_season",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    playerId: uuid("player_id")
      .notNull()
      .references(() => player.id),
    nationalTeamId: uuid("national_team_id")
      .notNull()
      .references(() => nationalTeam.id),
    seasonId: uuid("season_id")
      .notNull()
      .references(() => season.id),
    squadNumber: integer("squad_number"),
    position: text("position"),
    callUpClubId: uuid("call_up_club_id").references(() => club.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("player_national_team_season_unique").on(
      table.playerId,
      table.nationalTeamId,
      table.seasonId,
    ),
  ],
);

export const season = pgTable("season", {
  id: uuid("id").primaryKey().defaultRandom(),
  leagueId: uuid("league_id").references(() => league.id),
  label: text("label").notNull(),
  startsOn: date("starts_on").notNull(),
  endsOn: date("ends_on").notNull(),
  calendarKind: calendarKindEnum("calendar_kind").notNull(),
  /** The canonical season with the same label (0047), set by a trigger on insert. */
  canonicalSeasonId: uuid("canonical_season_id").references((): AnyPgColumn => canonicalSeason.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const teamSeason = pgTable(
  "team_season",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clubId: uuid("club_id")
      .notNull()
      .references(() => club.id),
    seasonId: uuid("season_id")
      .notNull()
      .references(() => season.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("team_season_club_season_unique").on(table.clubId, table.seasonId)],
);

export const player = pgTable("player", {
  id: uuid("id").primaryKey().defaultRandom(),
  dateOfBirth: date("date_of_birth"),
  heightCm: smallint("height_cm"),
  preferredFoot: preferredFootEnum("preferred_foot"),
  primaryCountryId: uuid("primary_country_id").references(() => country.id),
  placeOfBirth: text("place_of_birth"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Every citizenship a player holds, in source order.
 *
 * `player.primary_country_id` stays the single denormalized pointer to the main
 * citizenship. This table records the full set, so it carries `sort_order` (source page
 * order, 0 is the primary one) instead of an `is_primary` boolean that could contradict
 * `player.primary_country_id`.
 */
export const playerNationality = pgTable(
  "player_nationality",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    playerId: uuid("player_id")
      .notNull()
      .references(() => player.id),
    countryId: uuid("country_id")
      .notNull()
      .references(() => country.id),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("player_nationality_player_country_unique").on(table.playerId, table.countryId),
  ],
);

export const playerClubSeason = pgTable(
  "player_club_season",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    playerId: uuid("player_id")
      .notNull()
      .references(() => player.id),
    clubId: uuid("club_id")
      .notNull()
      .references(() => club.id),
    seasonId: uuid("season_id")
      .notNull()
      .references(() => season.id),
    squadNumber: integer("squad_number"),
    position: text("position"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("player_club_season_unique").on(table.playerId, table.clubId, table.seasonId),
  ],
);

export const manufacturer = pgTable("manufacturer", {
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const kit = pgTable("kit", {
  id: uuid("id").primaryKey().defaultRandom(),
  clubId: uuid("club_id").references(() => club.id),
  nationalTeamId: uuid("national_team_id").references(() => nationalTeam.id),
  seasonId: uuid("season_id")
    .notNull()
    .references(() => season.id),
  type: kitTypeEnum("type").notNull(),
  variant: text("variant"),
  manufacturerId: uuid("manufacturer_id").references(() => manufacturer.id),
  sponsorName: text("sponsor_name"),
  primaryColorHex: text("primary_color_hex"),
  secondaryColorHex: text("secondary_color_hex"),
  design: text("design"),
  colorNames: text("color_names"),
  competition: text("competition"),
  releasedOn: date("released_on"),
  description: text("description"),
  validFrom: date("valid_from"),
  validTo: date("valid_to"),
  /** The organization season that owns the kit (0048). Null until the data migration has run. */
  organizationSeasonId: uuid("organization_season_id").references(
    (): AnyPgColumn => organizationSeason.id,
  ),
  /** Goalkeeper kit number (gk-1, gk-2 ...). 0 = not numbered. Only gk may have anything but 0. */
  gkSlot: smallint("gk_slot").notNull().default(0),
  /** Normalized variant ('' = the standard edition, e.g. 'v2', 'european', 'cup'). */
  variantSlug: text("variant_slug").notNull().default(""),
  /** Edition number of the same type (home-2 = 2). */
  ordinal: smallint("ordinal").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const kitPhoto = pgTable("kit_photo", {
  id: uuid("id").primaryKey().defaultRandom(),
  kitId: uuid("kit_id")
    .notNull()
    .references(() => kit.id),
  objectKey: text("object_key").notNull(),
  rights: kitPhotoRightsEnum("rights").notNull().default("unresolved"),
  visibility: kitPhotoVisibilityEnum("visibility").notNull().default("admin_only"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const honour = pgTable(
  "honour",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    subjectType: honourSubjectTypeEnum("subject_type").notNull(),
    subjectId: uuid("subject_id").notNull(),
    seasonLabel: text("season_label"),
    title: text("title").notNull(),
    source: labelSourceEnum("source").notNull().default("seed"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("honour_subject_season_title_unique").on(
      table.subjectType,
      table.subjectId,
      sql`COALESCE(${table.seasonLabel}, '')`,
      table.title,
    ),
  ],
);

export const playerJerseyNumber = pgTable(
  "player_jersey_number",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    playerId: uuid("player_id")
      .notNull()
      .references(() => player.id),
    seasonId: uuid("season_id").references(() => season.id),
    seasonLabel: text("season_label"),
    clubId: uuid("club_id").references(() => club.id),
    nationalTeamId: uuid("national_team_id").references(() => nationalTeam.id),
    /**
     * Vendor id of the side the number was worn for, kept even when that club or national
     * team is not seeded yet. A career page names far more sides than a lane holds, so
     * this is both the row discriminator and the key a later run joins the FK on.
     */
    sideExternalId: text("side_external_id"),
    sideName: text("side_name"),
    squadNumber: integer("squad_number"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("player_jersey_number_upsert_unique").on(
      table.playerId,
      sql`COALESCE(${table.seasonLabel}, '')`,
      sql`COALESCE(${table.sideExternalId}, '')`,
      sql`COALESCE(${table.clubId}, '00000000-0000-0000-0000-000000000000'::uuid)`,
      sql`COALESCE(${table.nationalTeamId}, '00000000-0000-0000-0000-000000000000'::uuid)`,
      sql`COALESCE(${table.squadNumber}, -1)`,
    ),
  ],
);

export const playerPhoto = pgTable("player_photo", {
  id: uuid("id").primaryKey().defaultRandom(),
  playerId: uuid("player_id")
    .notNull()
    .references(() => player.id),
  objectKey: text("object_key").notNull(),
  rights: kitPhotoRightsEnum("rights").notNull().default("unresolved"),
  visibility: kitPhotoVisibilityEnum("visibility").notNull().default("admin_only"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const catalogMark = pgTable(
  "catalog_mark",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    entityType: catalogMarkEntityTypeEnum("entity_type").notNull(),
    entityId: uuid("entity_id").notNull(),
    objectKey: text("object_key").notNull(),
    rights: kitPhotoRightsEnum("rights").notNull().default("unresolved"),
    visibility: kitPhotoVisibilityEnum("visibility").notNull().default("admin_only"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("catalog_mark_entity_unique").on(table.entityType, table.entityId)],
);

export const catalogLabel = pgTable(
  "catalog_label",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    entityType: catalogEntityTypeEnum("entity_type").notNull(),
    entityId: uuid("entity_id").notNull(),
    locale: labelLocaleEnum("locale").notNull(),
    kind: labelKindEnum("kind").notNull(),
    text: text("text").notNull(),
    source: labelSourceEnum("source").notNull().default("seed"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("catalog_label_entity_locale_label_unique")
      .on(table.entityType, table.entityId, table.locale)
      .where(sql`kind = 'label'`),
    uniqueIndex("catalog_label_entity_locale_alias_text_unique")
      .on(table.entityType, table.entityId, table.locale, table.text)
      .where(sql`kind = 'alias'`),
  ],
);

export const externalId = pgTable(
  "external_id",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    entityType: externalIdEntityTypeEnum("entity_type").notNull(),
    entityId: uuid("entity_id").notNull(),
    system: text("system").notNull(),
    value: text("value").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("external_id_system_value_unique").on(table.system, table.value)],
);

export const user = pgTable(
  "user",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    name: text("name").notNull().default(""),
    handle: text("handle").notNull(),
    aboutMe: text("about_me"),
    avatarObjectKey: text("avatar_object_key"),
    image: text("image"),
    fullName: text("full_name"),
    phone: text("phone"),
    birthday: date("birthday"),
    emailVerified: boolean("email_verified").notNull().default(false),
    countryId: uuid("country_id").references(() => country.id),
    city: text("city"),
    showCity: boolean("show_city").notNull().default(false),
    locale: userLocaleEnum("locale").notNull().default("da"),
    appearance: appearanceModeEnum("appearance").notNull().default("system"),
    /** The Collector said yes to push in the app. The topic switches live in notification_preference. */
    pushEnabled: boolean("push_enabled").notNull().default(false),
    // The five below and privacyFavoriteNotifications were the old switches. Migration 0065 moved
    // the choices to notification_preference; nothing reads them.
    pushHighPriority: boolean("push_high_priority").notNull().default(true),
    pushOther: boolean("push_other").notNull().default(true),
    emailNews: boolean("email_news").notNull().default(false),
    emailHighPriority: boolean("email_high_priority").notNull().default(true),
    privacyPersonalised: boolean("privacy_personalised").notNull().default(true),
    privacyRecentlySeen: boolean("privacy_recently_seen").notNull().default(true),
    privacyFavoriteNotifications: boolean("privacy_favorite_notifications").notNull().default(true),
    newJerseysPrivate: boolean("new_jerseys_private").notNull().default(false),
    cookieAnalysis: boolean("cookie_analysis").notNull().default(false),
    cookieMarketing: boolean("cookie_marketing").notNull().default(false),
    role: userRoleEnum("role").notNull().default("user"),
    /** Suspended (ADR-0074): set with `suspendedBy` and `suspendedReason`, or none of them. */
    suspendedAt: timestamp("suspended_at", { withTimezone: true }),
    /** The Staff who suspended the User. No foreign key, as in the Staff audit log. */
    suspendedBy: uuid("suspended_by"),
    suspendedReason: text("suspended_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("user_email_unique").on(table.email),
    uniqueIndex("user_handle_unique").on(table.handle),
  ],
);

/** One installed app that can be reached by push; the token moves with whoever signs in. */
export const pushDevice = pgTable(
  "push_device",
  {
    token: text("token").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    platform: text("platform", { enum: ["ios", "android"] }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("push_device_user_id_idx").on(table.userId)],
);

/**
 * A push, or a mail keyed `mail:…`, that a Collector has had, by what it was about, so they never
 * get it twice.
 */
export const pushNotice = pgTable(
  "push_notice",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    dedupeKey: text("dedupe_key").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.dedupeKey] })],
);

/** One row per Collector once they change a switch; no row means the defaults in api-contract. */
export const notificationPreference = pgTable("notification_preference", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  /** Bid mails (05–07). The column keeps its name from when it covered messages too. */
  emailBids: boolean("email_bids_and_messages").notNull(),
  /** Message mail (08). */
  emailMessages: boolean("email_messages").notNull().default(true),
  emailWishMatches: boolean("email_wish_matches").notNull(),
  emailNews: boolean("email_news").notNull(),
  pushBids: boolean("push_bids").notNull(),
  pushMessages: boolean("push_messages").notNull(),
  pushWishMatches: boolean("push_wish_matches").notNull(),
  pushFavoriteOpened: boolean("push_favorite_opened").notNull().default(true),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * The one message mail a Collector is owed about a Conversation. A row exists from the first
 * unread message until the Collector opens the Conversation, so a Conversation mails at most once
 * until it is opened. `sentAt` is set when the 15 minutes are up, whether or not their switches
 * let the mail go.
 */
export const messageMail = pgTable(
  "message_mail",
  {
    conversationId: uuid("conversation_id")
      .notNull()
      .references((): AnyPgColumn => conversation.id, { onDelete: "cascade" }),
    recipientId: uuid("recipient_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    messageId: uuid("message_id")
      .notNull()
      .references((): AnyPgColumn => conversationMessage.id, { onDelete: "cascade" }),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.conversationId, table.recipientId] })],
);

/**
 * Waitlist signup: an e-mail left on the public landing page before the app is out. Not a
 * Collector and not linked to one. The e-mail is stored lower case and is the key, so a second
 * signup with the same address changes nothing.
 */
export const waitlistSignup = pgTable("waitlist_signup", {
  email: text("email").primaryKey(),
  source: text("source").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  /** The consent text shown at the first signup. Null: made under the launch-only promise. */
  consentTextVersion: text("consent_text_version", { enum: CONSENT_TEXT_VERSION_IDS }),
});

/**
 * The Consent ledger (migration 0077). Insert only: a trigger refuses UPDATE, DELETE and TRUNCATE.
 * The state of an address is its latest `confirmed`, `withdrawn` or `suppressed` event per
 * purpose; `requested` and `confirmation_sent` change nothing.
 */
export const marketingConsentEvent = pgTable(
  "marketing_consent_event",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    occurredAt: timestamp("occurred_at", { withTimezone: true })
      .notNull()
      .default(sql`clock_timestamp()`),
    // The subject, lower case. No foreign key: deleting the waitlist row keeps the proof.
    email: text("email").notNull(),
    userId: uuid("user_id"),
    purpose: text("purpose", { enum: CONSENT_PURPOSES }).notNull(),
    channel: text("channel", { enum: CONSENT_CHANNELS }).notNull(),
    event: text("event", { enum: CONSENT_EVENTS }).notNull(),
    requestId: uuid("request_id").notNull(),
    surface: text("surface", { enum: CONSENT_SURFACES }).notNull(),
    textVersion: text("text_version", { enum: CONSENT_TEXT_VERSION_IDS }),
  },
  (table) => [
    index("marketing_consent_event_subject_idx").on(table.email, table.purpose, table.occurredAt),
    index("marketing_consent_event_request_idx").on(table.requestId),
  ],
);

/**
 * The confirmation link of one consent request (migration 0078). Only the hash of the token is
 * stored. Mutable, unlike the Consent ledger, and no proof of anything by itself.
 */
export const marketingConsentToken = pgTable(
  "marketing_consent_token",
  {
    requestId: uuid("request_id").primaryKey(),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
  },
  (table) => [uniqueIndex("marketing_consent_token_hash_unique").on(table.tokenHash)],
);

export const identityProvider = pgTable(
  "identity_provider",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id),
    provider: identityLinkedProviderEnum("provider").notNull(),
    providerUserId: text("provider_user_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("identity_provider_user_provider_unique").on(table.userId, table.provider),
    uniqueIndex("identity_provider_provider_user_unique").on(table.provider, table.providerUserId),
  ],
);

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [uniqueIndex("session_token_unique").on(table.token)],
);

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: uuid("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const authEvent = pgTable("auth_event", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").references(() => user.id, { onDelete: "cascade" }),
  kind: authEventKindEnum("kind").notNull(),
  provider: identityLinkedProviderEnum("provider"),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const authThrottleHit = pgTable(
  "auth_throttle_hit",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bucket: text("bucket").notNull(),
    bucketKey: text("bucket_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("auth_throttle_hit_bucket_key_created_idx").on(
      table.bucket,
      table.bucketKey,
      table.createdAt,
    ),
  ],
);

export const authSecurityDetection = pgTable(
  "auth_security_detection",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sentinelId: text("sentinel_id").notNull(),
    kind: text("kind").notNull(),
    userId: uuid("user_id").references(() => user.id, { onDelete: "set null" }),
    summary: text("summary").notNull(),
    /** Sentinel's rating when it gives one of `AUTH_DETECTION_SEVERITIES`, else null. */
    severity: text("severity", { enum: AUTH_DETECTION_SEVERITIES }),
    detectedAt: timestamp("detected_at", { withTimezone: true }).notNull(),
    /** Set when Staff marks the detection reviewed; the reason is in the Staff audit log. */
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    // No foreign key, as in the Staff audit log: deleting a Staff member keeps the trail.
    reviewedBy: uuid("reviewed_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("auth_security_detection_sentinel_id_unique").on(table.sentinelId)],
);

export const patch = pgTable("patch", {
  id: uuid("id").primaryKey().defaultRandom(),
  seasonId: uuid("season_id")
    .notNull()
    .references(() => season.id),
  leagueId: uuid("league_id").references(() => league.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const userJersey = pgTable(
  "user_jersey",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id),
    clubId: uuid("club_id").references(() => club.id),
    nationalTeamId: uuid("national_team_id").references(() => nationalTeam.id),
    seasonId: uuid("season_id")
      .notNull()
      .references(() => season.id),
    playerId: uuid("player_id").references(() => player.id),
    catalogKitId: uuid("catalog_kit_id").references(() => kit.id),
    type: kitTypeEnum("type").notNull(),
    size: jerseySizeEnum("size").notNull(),
    /** Whole number 1–10: 1 is worn out, 10 is as new. */
    condition: smallint("condition").$type<JerseyCondition>().notNull(),
    authenticity: authenticityEnum("authenticity").notNull().default("unknown"),
    /** The Collector's own story about this UserJersey. */
    notes: text("notes"),
    signed: boolean("signed").notNull().default(false),
    draftId: uuid("draft_id"),
    biddingEnabled: boolean("bidding_enabled").notNull().default(false),
    private: boolean("private").notNull().default(false),
    /** Hidden by Staff (ADR-0074): set with `hiddenBy`, separate from the owner's visibility. */
    hiddenAt: timestamp("hidden_at", { withTimezone: true }),
    /** The Staff who hid it. No foreign key, as in the Staff audit log. */
    hiddenBy: uuid("hidden_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "user_jersey_side_xor",
      sql`(
        (${table.clubId} IS NOT NULL AND ${table.nationalTeamId} IS NULL)
        OR (${table.clubId} IS NULL AND ${table.nationalTeamId} IS NOT NULL)
      )`,
    ),
    check(
      "user_jersey_condition_range",
      sql`${table.condition} BETWEEN ${sql.raw(String(JERSEY_CONDITION_MIN))} AND ${sql.raw(String(JERSEY_CONDITION_MAX))}`,
    ),
    // Jersey visibility has three states; private and open for bids together is not one.
    check(
      "user_jersey_private_never_open_for_bids",
      sql`NOT (${table.private} AND ${table.biddingEnabled})`,
    ),
  ],
);

export const userJerseyPatch = pgTable(
  "user_jersey_patch",
  {
    userJerseyId: uuid("user_jersey_id")
      .notNull()
      .references(() => userJersey.id),
    patchId: uuid("patch_id")
      .notNull()
      .references(() => patch.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userJerseyId, table.patchId] })],
);

export const conversation = pgTable(
  "conversation",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lowerCollectorId: uuid("lower_collector_id")
      .notNull()
      .references(() => user.id),
    upperCollectorId: uuid("upper_collector_id")
      .notNull()
      .references(() => user.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("conversation_pair_unique").on(table.lowerCollectorId, table.upperCollectorId),
  ],
);

export const conversationParticipant = pgTable(
  "conversation_participant",
  {
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversation.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id),
    lastReadAt: timestamp("last_read_at", { withTimezone: true }),
    hiddenAt: timestamp("hidden_at", { withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.conversationId, table.userId] })],
);

export const moderationBlock = pgTable(
  "moderation_block",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    blockerId: uuid("blocker_id")
      .notNull()
      .references(() => user.id),
    blockedId: uuid("blocked_id")
      .notNull()
      .references(() => user.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("moderation_block_pair_unique").on(table.blockerId, table.blockedId)],
);

export const reportStatusEnum = pgEnum("report_status", REPORT_STATUSES);

export const moderationReport = pgTable(
  "moderation_report",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** No foreign key: a report outlives the account that filed it (migration 0070). */
    reporterId: uuid("reporter_id").notNull(),
    /** No foreign key: a report outlives the account it is about (migration 0070). */
    peerId: uuid("peer_id").notNull(),
    conversationId: uuid("conversation_id").references(() => conversation.id),
    /** The jersey it was filed from. No foreign key: the report outlives the jersey (0072). */
    userJerseyId: uuid("user_jersey_id"),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    status: reportStatusEnum("status").notNull().default("open"),
    /** The Staff who closed it. No foreign key, as in the Staff audit log. */
    closedBy: uuid("closed_by"),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    note: text("note"),
  },
  (table) => [
    index("moderation_report_status_created_idx").on(table.status, table.createdAt.desc()),
  ],
);

export const conversationMessage = pgTable(
  "conversation_message",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversation.id),
    senderId: uuid("sender_id")
      .notNull()
      .references(() => user.id),
    kind: messageKindEnum("kind").notNull(),
    body: text("body"),
    imageObjectKey: text("image_object_key"),
    replyToMessageId: uuid("reply_to_message_id").references(
      (): AnyPgColumn => conversationMessage.id,
    ),
    bidAmountDkk: integer("bid_amount_dkk"),
    bidStatus: bidStatusEnum("bid_status"),
    /** Set on `system` messages only (and always there). */
    systemReason: systemReasonEnum("system_reason"),
    /** The UserJersey the message is about. Null once that UserJersey is deleted. */
    userJerseyId: uuid("user_jersey_id").references(() => userJersey.id, { onDelete: "set null" }),
    /** Snapshot of that UserJersey when the message was sent; outlives the UserJersey. */
    jerseyClubId: uuid("jersey_club_id").references(() => club.id),
    jerseyNationalTeamId: uuid("jersey_national_team_id"),
    jerseySeasonId: uuid("jersey_season_id").references(() => season.id),
    jerseyType: kitTypeEnum("jersey_type"),
    jerseySize: jerseySizeEnum("jersey_size"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // Named by hand: the generated name is one character over the Postgres limit.
    foreignKey({
      name: "conversation_message_jersey_national_team_id_fk",
      columns: [table.jerseyNationalTeamId],
      foreignColumns: [nationalTeam.id],
    }),
    check(
      "conversation_message_bid_jersey_snapshot",
      sql`(
        ${table.kind} <> 'bid'
        OR (
          ${table.jerseySeasonId} IS NOT NULL
          AND ${table.jerseyType} IS NOT NULL
          AND ${table.jerseySize} IS NOT NULL
          AND (
            (${table.jerseyClubId} IS NOT NULL AND ${table.jerseyNationalTeamId} IS NULL)
            OR (${table.jerseyClubId} IS NULL AND ${table.jerseyNationalTeamId} IS NOT NULL)
          )
        )
      )`,
    ),
    // `kind::text`: Postgres refuses a new enum value in the transaction that adds it (0039).
    check(
      "conversation_message_system_reason",
      sql`((${table.kind}::text = 'system') = (${table.systemReason} IS NOT NULL))`,
    ),
  ],
);

export const userJerseyPhoto = pgTable(
  "user_jersey_photo",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userJerseyId: uuid("user_jersey_id")
      .notNull()
      .references(() => userJersey.id),
    objectKey: text("object_key").notNull(),
    role: photoRoleEnum("role").notNull(),
    source: photoSourceEnum("source").notNull(),
    /** Free Beskrivelse when role is other; null for universal roles. */
    label: text("label"),
    ocrStatus: ocrStatusEnum("ocr_status").notNull().default("none"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("user_jersey_photo_universal_role_unique")
      .on(table.userJerseyId, table.role)
      .where(sql`${table.role} IN ('front', 'back', 'left', 'right')`),
  ],
);

export const visionLog = pgTable("vision_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => user.id),
  draftId: uuid("draft_id"),
  userJerseyId: uuid("user_jersey_id").references(() => userJersey.id),
  kind: visionJobKindEnum("kind").notNull().default("identity"),
  status: visionJobStatusEnum("status").notNull().default("pending"),
  suggestedClubId: uuid("suggested_club_id").references(() => club.id),
  suggestedNationalTeamId: uuid("suggested_national_team_id").references(() => nationalTeam.id),
  suggestedSeasonId: uuid("suggested_season_id").references(() => season.id),
  suggestedCatalogKitId: uuid("suggested_catalog_kit_id").references(() => kit.id),
  suggestedType: kitTypeEnum("suggested_type"),
  suggestedPlayerId: uuid("suggested_player_id").references(() => player.id),
  suggestedPatchId: uuid("suggested_patch_id").references(() => patch.id),
  selectedClubId: uuid("selected_club_id").references(() => club.id),
  selectedNationalTeamId: uuid("selected_national_team_id").references(() => nationalTeam.id),
  selectedSeasonId: uuid("selected_season_id").references(() => season.id),
  selectedType: kitTypeEnum("selected_type"),
  selectedCatalogKitId: uuid("selected_catalog_kit_id").references(() => kit.id),
  selectedPlayerId: uuid("selected_player_id").references(() => player.id),
  selectedPatchId: uuid("selected_patch_id").references(() => patch.id),
  evalClass: visionEvalClassEnum("eval_class"),
  fieldHits: text("field_hits"),
  photoKeys: text("photo_keys"),
  visionRaw: text("vision_raw"),
  confidences: text("confidences"),
  groupingResult: text("grouping_result"),
  resultReadAt: timestamp("result_read_at", { withTimezone: true }),
  latencyMs: integer("latency_ms"),
  model: text("model"),
  userAction: visionUserActionEnum("user_action"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  // The queue (ADR-0093): tries made, when the job may run next, until when a worker holds it,
  // why it last failed (a short code), and what to run: photo-store keys and ids, never bytes.
  // Migration 0079 adds the partial index the worker claims through.
  attempts: integer("attempts").notNull().default(0),
  nextRunAt: timestamp("next_run_at", { withTimezone: true }),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  lastError: text("last_error"),
  payload: jsonb("payload"),
});

export const visionImprove = pgTable(
  "vision_improve",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: visionImproveKindEnum("kind").notNull(),
    status: visionImproveStatusEnum("status").notNull().default("proposed"),
    count: integer("count").notNull().default(1),
    fingerprint: text("fingerprint").notNull(),
    text: text("text"),
    entityType: visionImproveEntityTypeEnum("entity_type"),
    entityId: uuid("entity_id"),
    field: visionImproveFieldEnum("field"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("vision_improve_fingerprint_unique").on(table.fingerprint),
    index("vision_improve_status_idx").on(table.status),
  ],
);

/**
 * Length of every catalog-matching vector (ADR-0094). A model that returns another length cannot
 * be stored; changing it takes a migration.
 */
export const CATALOG_EMBEDDING_DIMENSIONS = 768;

/** One vector of a catalog Kit's text per model and model version (ADR-0094). Catalog data. */
export const kitEmbedding = pgTable(
  "kit_embedding",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kitId: uuid("kit_id")
      .notNull()
      .references(() => kit.id, { onDelete: "cascade" }),
    model: text("model").notNull(),
    modelVersion: text("model_version").notNull(),
    embedding: vector("embedding", { dimensions: CATALOG_EMBEDDING_DIMENSIONS }).notNull(),
    /** SHA-256 of the text that was embedded; a changed Kit text is embedded again. */
    sourceTextHash: text("source_text_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("kit_embedding_kit_model_version_unique").on(
      table.kitId,
      table.model,
      table.modelVersion,
    ),
    index("kit_embedding_hnsw_cosine_idx").using("hnsw", table.embedding.op("vector_cosine_ops")),
  ],
);

/**
 * A match the Collector confirmed: the vector of Vision's read text and the catalog Kit it was.
 * Belongs to the Collector and goes with the account or the Vision job (ADR-0094). No text column:
 * the read text itself is not kept.
 */
export const visionMatchLog = pgTable(
  "vision_match_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    visionJobId: uuid("vision_job_id")
      .notNull()
      .references(() => visionLog.id, { onDelete: "cascade" }),
    catalogKitId: uuid("catalog_kit_id")
      .notNull()
      .references(() => kit.id, { onDelete: "cascade" }),
    model: text("model").notNull(),
    modelVersion: text("model_version").notNull(),
    embedding: vector("embedding", { dimensions: CATALOG_EMBEDDING_DIMENSIONS }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("vision_match_log_user_idx").on(table.userId),
    index("vision_match_log_vision_job_idx").on(table.visionJobId),
  ],
);

export const jerseyDraft = pgTable(
  "jersey_draft",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id),
    userJerseyId: uuid("user_jersey_id").references(() => userJersey.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("jersey_draft_user_id_unique").on(table.userId, table.id)],
);

export const userJerseyFavorite = pgTable(
  "user_jersey_favorite",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    collectorId: uuid("collector_id")
      .notNull()
      .references(() => user.id),
    userJerseyId: uuid("user_jersey_id")
      .notNull()
      .references(() => userJersey.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("user_jersey_favorite_collector_jersey_unique").on(
      table.collectorId,
      table.userJerseyId,
    ),
  ],
);

/**
 * Another Collector's UserJersey this Collector has opened, once per jersey. Written only while
 * "user"."privacy_recently_seen" is on, and emptied when it is turned off.
 */
export const userJerseyView = pgTable(
  "user_jersey_view",
  {
    collectorId: uuid("collector_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    userJerseyId: uuid("user_jersey_id")
      .notNull()
      .references(() => userJersey.id, { onDelete: "cascade" }),
    viewedAt: timestamp("viewed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.collectorId, table.userJerseyId] })],
);

export const collectionShortcut = pgTable("collection_shortcut", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => user.id),
  name: text("name").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  countryId: uuid("country_id").references(() => country.id),
  leagueId: uuid("league_id").references(() => league.id),
  clubId: uuid("club_id").references(() => club.id),
  playerId: uuid("player_id").references(() => player.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const wishlistEntry = pgTable(
  "wishlist_entry",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id),
    clubId: uuid("club_id").references(() => club.id),
    nationalTeamId: uuid("national_team_id").references(() => nationalTeam.id),
    seasonId: uuid("season_id").references(() => season.id),
    type: kitTypeEnum("type"),
    size: jerseySizeEnum("size"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "wishlist_entry_side_xor",
      sql`NOT (${table.clubId} IS NOT NULL AND ${table.nationalTeamId} IS NOT NULL)`,
    ),
  ],
);

export const wishlistMatch = pgTable(
  "wishlist_match",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    wishlistEntryId: uuid("wishlist_entry_id")
      .notNull()
      .references(() => wishlistEntry.id, { onDelete: "cascade" }),
    userJerseyId: uuid("user_jersey_id")
      .notNull()
      .references(() => userJersey.id, { onDelete: "cascade" }),
    foundAt: timestamp("found_at", { withTimezone: true }).notNull().defaultNow(),
    seen: boolean("seen").notNull().default(false),
  },
  (table) => [
    uniqueIndex("wishlist_match_pair_unique").on(table.wishlistEntryId, table.userJerseyId),
  ],
);

export const entitlement = pgTable(
  "entitlement",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id),
    source: entitlementSourceEnum("source"),
    expires: timestamp("expires", { withTimezone: true }),
    trialUsed: boolean("trial_used").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("entitlement_user_id_unique").on(table.userId)],
);

export const offer = pgTable("offer", {
  id: uuid("id").primaryKey().defaultRandom(),
  monthProductId: text("month_product_id").notNull(),
  yearProductId: text("year_product_id").notNull(),
  trialEnabled: boolean("trial_enabled").notNull().default(false),
  trialDays: integer("trial_days").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const countryRelations = relations(country, ({ many }) => ({
  leagues: many(league),
  clubs: many(club),
  nationalTeams: many(nationalTeam),
  players: many(player),
  playerNationalities: many(playerNationality),
}));

export const nationalTeamRelations = relations(nationalTeam, ({ one, many }) => ({
  country: one(country, { fields: [nationalTeam.countryId], references: [country.id] }),
  nationalTeamSeasons: many(nationalTeamSeason),
  playerNationalTeamSeasons: many(playerNationalTeamSeason),
  jerseyNumbers: many(playerJerseyNumber),
}));

export const nationalTeamSeasonRelations = relations(nationalTeamSeason, ({ one }) => ({
  nationalTeam: one(nationalTeam, {
    fields: [nationalTeamSeason.nationalTeamId],
    references: [nationalTeam.id],
  }),
  season: one(season, { fields: [nationalTeamSeason.seasonId], references: [season.id] }),
}));

export const leagueRelations = relations(league, ({ one, many }) => ({
  country: one(country, { fields: [league.countryId], references: [country.id] }),
  seasons: many(season),
}));

export const clubRelations = relations(club, ({ one, many }) => ({
  country: one(country, { fields: [club.countryId], references: [country.id] }),
  successorClub: one(club, {
    fields: [club.successorClubId],
    references: [club.id],
    relationName: "successor",
  }),
  teamSeasons: many(teamSeason),
  kits: many(kit),
  playerClubSeasons: many(playerClubSeason),
  playerNationalTeamSeasons: many(playerNationalTeamSeason),
  jerseyNumbers: many(playerJerseyNumber),
}));

export const seasonRelations = relations(season, ({ one, many }) => ({
  league: one(league, { fields: [season.leagueId], references: [league.id] }),
  teamSeasons: many(teamSeason),
  nationalTeamSeasons: many(nationalTeamSeason),
  kits: many(kit),
  playerClubSeasons: many(playerClubSeason),
  playerNationalTeamSeasons: many(playerNationalTeamSeason),
  jerseyNumbers: many(playerJerseyNumber),
}));

export const kitRelations = relations(kit, ({ one, many }) => ({
  club: one(club, { fields: [kit.clubId], references: [club.id] }),
  nationalTeam: one(nationalTeam, {
    fields: [kit.nationalTeamId],
    references: [nationalTeam.id],
  }),
  season: one(season, { fields: [kit.seasonId], references: [season.id] }),
  manufacturer: one(manufacturer, {
    fields: [kit.manufacturerId],
    references: [manufacturer.id],
  }),
  photos: many(kitPhoto),
}));

export const playerRelations = relations(player, ({ one, many }) => ({
  primaryCountry: one(country, {
    fields: [player.primaryCountryId],
    references: [country.id],
  }),
  nationalities: many(playerNationality),
  clubSeasons: many(playerClubSeason),
  nationalTeamSeasons: many(playerNationalTeamSeason),
  jerseyNumbers: many(playerJerseyNumber),
  photos: many(playerPhoto),
}));

export const playerNationalityRelations = relations(playerNationality, ({ one }) => ({
  player: one(player, { fields: [playerNationality.playerId], references: [player.id] }),
  country: one(country, { fields: [playerNationality.countryId], references: [country.id] }),
}));

export const playerNationalTeamSeasonRelations = relations(playerNationalTeamSeason, ({ one }) => ({
  player: one(player, {
    fields: [playerNationalTeamSeason.playerId],
    references: [player.id],
  }),
  nationalTeam: one(nationalTeam, {
    fields: [playerNationalTeamSeason.nationalTeamId],
    references: [nationalTeam.id],
  }),
  season: one(season, {
    fields: [playerNationalTeamSeason.seasonId],
    references: [season.id],
  }),
  callUpClub: one(club, {
    fields: [playerNationalTeamSeason.callUpClubId],
    references: [club.id],
  }),
}));

export const playerClubSeasonRelations = relations(playerClubSeason, ({ one }) => ({
  player: one(player, { fields: [playerClubSeason.playerId], references: [player.id] }),
  club: one(club, { fields: [playerClubSeason.clubId], references: [club.id] }),
  season: one(season, { fields: [playerClubSeason.seasonId], references: [season.id] }),
}));

export const playerJerseyNumberRelations = relations(playerJerseyNumber, ({ one }) => ({
  player: one(player, { fields: [playerJerseyNumber.playerId], references: [player.id] }),
  season: one(season, { fields: [playerJerseyNumber.seasonId], references: [season.id] }),
  club: one(club, { fields: [playerJerseyNumber.clubId], references: [club.id] }),
  nationalTeam: one(nationalTeam, {
    fields: [playerJerseyNumber.nationalTeamId],
    references: [nationalTeam.id],
  }),
}));

export const playerPhotoRelations = relations(playerPhoto, ({ one }) => ({
  player: one(player, { fields: [playerPhoto.playerId], references: [player.id] }),
}));

export const userRelations = relations(user, ({ many }) => ({
  jerseys: many(userJersey),
  shortcuts: many(collectionShortcut),
  wishlistEntries: many(wishlistEntry),
  jerseyFavorites: many(userJerseyFavorite),
  sessions: many(session),
  accounts: many(account),
  authEvents: many(authEvent),
  authSecurityDetections: many(authSecurityDetection),
}));

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, { fields: [session.userId], references: [user.id] }),
}));

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, { fields: [account.userId], references: [user.id] }),
}));

export const authEventRelations = relations(authEvent, ({ one }) => ({
  user: one(user, { fields: [authEvent.userId], references: [user.id] }),
}));

export const authSecurityDetectionRelations = relations(authSecurityDetection, ({ one }) => ({
  user: one(user, { fields: [authSecurityDetection.userId], references: [user.id] }),
}));

export const userJerseyFavoriteRelations = relations(userJerseyFavorite, ({ one }) => ({
  collector: one(user, {
    fields: [userJerseyFavorite.collectorId],
    references: [user.id],
  }),
  userJersey: one(userJersey, {
    fields: [userJerseyFavorite.userJerseyId],
    references: [userJersey.id],
  }),
}));

export const collectionShortcutRelations = relations(collectionShortcut, ({ one }) => ({
  user: one(user, { fields: [collectionShortcut.userId], references: [user.id] }),
  country: one(country, { fields: [collectionShortcut.countryId], references: [country.id] }),
  league: one(league, { fields: [collectionShortcut.leagueId], references: [league.id] }),
  club: one(club, { fields: [collectionShortcut.clubId], references: [club.id] }),
  player: one(player, { fields: [collectionShortcut.playerId], references: [player.id] }),
}));

export const wishlistEntryRelations = relations(wishlistEntry, ({ one }) => ({
  user: one(user, { fields: [wishlistEntry.userId], references: [user.id] }),
  club: one(club, { fields: [wishlistEntry.clubId], references: [club.id] }),
  nationalTeam: one(nationalTeam, {
    fields: [wishlistEntry.nationalTeamId],
    references: [nationalTeam.id],
  }),
  season: one(season, { fields: [wishlistEntry.seasonId], references: [season.id] }),
}));

export const wishlistMatchRelations = relations(wishlistMatch, ({ one }) => ({
  wishlistEntry: one(wishlistEntry, {
    fields: [wishlistMatch.wishlistEntryId],
    references: [wishlistEntry.id],
  }),
  userJersey: one(userJersey, {
    fields: [wishlistMatch.userJerseyId],
    references: [userJersey.id],
  }),
}));

export const userJerseyRelations = relations(userJersey, ({ one, many }) => ({
  user: one(user, { fields: [userJersey.userId], references: [user.id] }),
  club: one(club, { fields: [userJersey.clubId], references: [club.id] }),
  nationalTeam: one(nationalTeam, {
    fields: [userJersey.nationalTeamId],
    references: [nationalTeam.id],
  }),
  season: one(season, { fields: [userJersey.seasonId], references: [season.id] }),
  player: one(player, { fields: [userJersey.playerId], references: [player.id] }),
  catalogKit: one(kit, { fields: [userJersey.catalogKitId], references: [kit.id] }),
  photos: many(userJerseyPhoto),
  patches: many(userJerseyPatch),
}));

export const userJerseyPatchRelations = relations(userJerseyPatch, ({ one }) => ({
  userJersey: one(userJersey, {
    fields: [userJerseyPatch.userJerseyId],
    references: [userJersey.id],
  }),
  patch: one(patch, { fields: [userJerseyPatch.patchId], references: [patch.id] }),
}));

export const patchRelations = relations(patch, ({ one }) => ({
  season: one(season, { fields: [patch.seasonId], references: [season.id] }),
  league: one(league, { fields: [patch.leagueId], references: [league.id] }),
}));

export const userJerseyPhotoRelations = relations(userJerseyPhoto, ({ one }) => ({
  userJersey: one(userJersey, {
    fields: [userJerseyPhoto.userJerseyId],
    references: [userJersey.id],
  }),
}));

export const visionLogRelations = relations(visionLog, ({ one }) => ({
  user: one(user, { fields: [visionLog.userId], references: [user.id] }),
  userJersey: one(userJersey, {
    fields: [visionLog.userJerseyId],
    references: [userJersey.id],
  }),
  suggestedClub: one(club, { fields: [visionLog.suggestedClubId], references: [club.id] }),
  suggestedNationalTeam: one(nationalTeam, {
    fields: [visionLog.suggestedNationalTeamId],
    references: [nationalTeam.id],
  }),
  suggestedSeason: one(season, {
    fields: [visionLog.suggestedSeasonId],
    references: [season.id],
  }),
  suggestedCatalogKit: one(kit, {
    fields: [visionLog.suggestedCatalogKitId],
    references: [kit.id],
  }),
  suggestedPlayer: one(player, {
    fields: [visionLog.suggestedPlayerId],
    references: [player.id],
  }),
  suggestedPatch: one(patch, {
    fields: [visionLog.suggestedPatchId],
    references: [patch.id],
  }),
  selectedClub: one(club, { fields: [visionLog.selectedClubId], references: [club.id] }),
  selectedNationalTeam: one(nationalTeam, {
    fields: [visionLog.selectedNationalTeamId],
    references: [nationalTeam.id],
  }),
  selectedSeason: one(season, {
    fields: [visionLog.selectedSeasonId],
    references: [season.id],
  }),
  selectedCatalogKit: one(kit, {
    fields: [visionLog.selectedCatalogKitId],
    references: [kit.id],
  }),
  selectedPlayer: one(player, {
    fields: [visionLog.selectedPlayerId],
    references: [player.id],
  }),
  selectedPatch: one(patch, {
    fields: [visionLog.selectedPatchId],
    references: [patch.id],
  }),
}));

export const jerseyDraftRelations = relations(jerseyDraft, ({ one }) => ({
  user: one(user, { fields: [jerseyDraft.userId], references: [user.id] }),
  userJersey: one(userJersey, {
    fields: [jerseyDraft.userJerseyId],
    references: [userJersey.id],
  }),
}));

// ---------------------------------------------------------------------------------------------
// Organization model (migration 0047), ADR-0072. An Organization has the same UUID as the
// existing club or national_team row. Names still live in catalog_label.
// ---------------------------------------------------------------------------------------------

export const ORGANIZATION_KINDS = ["club", "national_team"] as const;
export const COMPETITION_KINDS = [
  "league",
  "cup",
  "continental_club",
  "national_team_tournament",
  "friendly",
] as const;

export const organizationKindEnum = pgEnum("organization_kind", ORGANIZATION_KINDS);
export const competitionKindEnum = pgEnum("competition_kind", COMPETITION_KINDS);

export const organization = pgTable(
  "organization",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: organizationKindEnum("kind").notNull(),
    countryId: uuid("country_id")
      .notNull()
      .references(() => country.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("organization_kind_idx").on(table.kind)],
);

export const clubProfile = pgTable(
  "club_profile",
  {
    organizationId: uuid("organization_id")
      .primaryKey()
      .references(() => organization.id, { onDelete: "cascade" }),
    clubId: uuid("club_id")
      .notNull()
      .references(() => club.id),
    fkaTeamSlug: text("fka_team_slug"),
    fkaTeamId: text("fka_team_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("club_profile_club_unique").on(table.clubId),
    check("club_profile_same_uuid", sql`${table.organizationId} = ${table.clubId}`),
  ],
);

export const nationalTeamProfile = pgTable(
  "national_team_profile",
  {
    organizationId: uuid("organization_id")
      .primaryKey()
      .references(() => organization.id, { onDelete: "cascade" }),
    nationalTeamId: uuid("national_team_id")
      .notNull()
      .references(() => nationalTeam.id),
    fkaTeamSlug: text("fka_team_slug"),
    fkaTeamId: text("fka_team_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("national_team_profile_nt_unique").on(table.nationalTeamId),
    check(
      "national_team_profile_same_uuid",
      sql`${table.organizationId} = ${table.nationalTeamId}`,
    ),
  ],
);

/** One season per label ("2010/11", "2010"), independent of league. */
export const canonicalSeason = pgTable(
  "canonical_season",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    label: text("label").notNull(),
    startsOn: date("starts_on").notNull(),
    endsOn: date("ends_on").notNull(),
    calendarKind: calendarKindEnum("calendar_kind").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("canonical_season_label_unique").on(table.label)],
);

export const competition = pgTable(
  "competition",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: competitionKindEnum("kind").notNull(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    countryId: uuid("country_id").references(() => country.id),
    legacyLeagueId: uuid("legacy_league_id").references(() => league.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("competition_slug_unique").on(table.slug),
    uniqueIndex("competition_legacy_league_unique")
      .on(table.legacyLeagueId)
      .where(sql`${table.legacyLeagueId} IS NOT NULL`),
  ],
);

export const competitionSeason = pgTable(
  "competition_season",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    competitionId: uuid("competition_id")
      .notNull()
      .references(() => competition.id),
    seasonId: uuid("season_id")
      .notNull()
      .references(() => canonicalSeason.id),
    legacySeasonId: uuid("legacy_season_id").references(() => season.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("competition_season_unique").on(table.competitionId, table.seasonId),
    uniqueIndex("competition_season_legacy_unique")
      .on(table.legacySeasonId)
      .where(sql`${table.legacySeasonId} IS NOT NULL`),
  ],
);

/** The organization in one season. Owns kits via kit.organization_season_id. */
export const organizationSeason = pgTable(
  "organization_season",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id),
    seasonId: uuid("season_id")
      .notNull()
      .references(() => canonicalSeason.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("organization_season_unique").on(table.organizationId, table.seasonId),
    index("organization_season_season_idx").on(table.seasonId),
  ],
);

/** Participation: an organization in a competition season. */
export const team = pgTable(
  "team",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organization.id),
    competitionSeasonId: uuid("competition_season_id")
      .notNull()
      .references(() => competitionSeason.id),
    legacyTeamSeasonId: uuid("legacy_team_season_id").references(() => teamSeason.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("team_participation_unique").on(table.organizationId, table.competitionSeasonId),
    uniqueIndex("team_legacy_team_season_unique")
      .on(table.legacyTeamSeasonId)
      .where(sql`${table.legacyTeamSeasonId} IS NOT NULL`),
  ],
);

export const EXTERNAL_REF_ENTITY_KINDS = [
  "organization",
  "competition",
  "canonical_season",
  "manufacturer",
  "sponsor",
  "kit",
] as const;

/** External IDs for the new model (e.g. FKA team t1578, FKA competition l254, FKA manufacturer b12). */
export const externalRef = pgTable(
  "external_ref",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    source: text("source").notNull(),
    entityKind: text("entity_kind", { enum: EXTERNAL_REF_ENTITY_KINDS }).notNull(),
    externalId: text("external_id").notNull(),
    /** Null exactly when the value is dropped: it means nothing in master data (0075). */
    internalId: uuid("internal_id"),
    dropped: boolean("dropped").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("external_ref_dropped_check", sql`${table.dropped} = (${table.internalId} IS NULL)`),
    uniqueIndex("external_ref_source_kind_value_unique").on(
      table.source,
      table.entityKind,
      table.externalId,
    ),
    index("external_ref_internal_idx").on(table.entityKind, table.internalId),
  ],
);

// ---------------------------------------------------------------------------------------------
// Kit identity and provenance (migration 0048).
// ---------------------------------------------------------------------------------------------

export const kitImage = pgTable(
  "kit_image",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kitId: uuid("kit_id")
      .notNull()
      .references(() => kit.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["primary", "extra"] })
      .notNull()
      .default("primary"),
    sortOrder: smallint("sort_order").notNull().default(0),
    sourceImageUrl: text("source_image_url").notNull(),
    objectKey: text("object_key"),
    sha256: text("sha256"),
    contentType: text("content_type"),
    byteSize: integer("byte_size"),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }),
    width: integer("width"),
    height: integer("height"),
    fetchAttempts: smallint("fetch_attempts").notNull().default(0),
    lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true }),
    lastFetchError: text("last_fetch_error"),
    rights: kitPhotoRightsEnum("rights").notNull().default("unresolved"),
    visibility: kitPhotoVisibilityEnum("visibility").notNull().default("admin_only"),
    sourceUrlId: uuid("source_url_id").references((): AnyPgColumn => sourceUrl.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("kit_image_kit_source_url_unique").on(table.kitId, table.sourceImageUrl),
    uniqueIndex("kit_image_one_primary").on(table.kitId).where(sql`role = 'primary'`),
  ],
);

export const kitCompetition = pgTable(
  "kit_competition",
  {
    kitId: uuid("kit_id")
      .notNull()
      .references(() => kit.id, { onDelete: "cascade" }),
    competitionId: uuid("competition_id")
      .notNull()
      .references(() => competition.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ name: "kit_competition_pk", columns: [table.kitId, table.competitionId] }),
  ],
);

export const sponsor = pgTable(
  "sponsor",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("sponsor_slug_unique").on(table.slug)],
);

export const kitSponsor = pgTable(
  "kit_sponsor",
  {
    kitId: uuid("kit_id")
      .notNull()
      .references(() => kit.id, { onDelete: "cascade" }),
    sponsorId: uuid("sponsor_id")
      .notNull()
      .references(() => sponsor.id),
    placement: text("placement", { enum: ["front", "back", "sleeve", "shorts", "other"] })
      .notNull()
      .default("front"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({
      name: "kit_sponsor_pk",
      columns: [table.kitId, table.sponsorId, table.placement],
    }),
  ],
);

export const KIT_SOURCES = ["fka", "fkapi", "transfermarkt", "manual", "internet_archive"] as const;

/** Provenance per source. The upsert key is (source, external_id). */
export const kitSource = pgTable(
  "kit_source",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kitId: uuid("kit_id")
      .notNull()
      .references(() => kit.id, { onDelete: "cascade" }),
    source: text("source", { enum: KIT_SOURCES }).notNull(),
    externalId: text("external_id"),
    legacyRef: text("legacy_ref"),
    sourceUrlId: uuid("source_url_id").references((): AnyPgColumn => sourceUrl.id),
    rawPageId: uuid("raw_page_id").references((): AnyPgColumn => rawPage.id),
    parserVersion: text("parser_version"),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("kit_source_source_external_unique")
      .on(table.source, table.externalId)
      .where(sql`external_id IS NOT NULL`),
    uniqueIndex("kit_source_kit_legacy_unique")
      .on(table.kitId, table.source, table.legacyRef)
      .where(sql`external_id IS NULL`),
    index("kit_source_kit_idx").on(table.kitId),
  ],
);

// ---------------------------------------------------------------------------------------------
// URL registry and ingest operations (migration 0049).
// ---------------------------------------------------------------------------------------------

export const INGEST_SOURCES = ["fka", "transfermarkt"] as const;
export const SOURCE_ITEM_KINDS = ["kit", "gk_kit", "training", "merchandise", "other"] as const;
export const SOURCE_URL_STATUSES = ["new", "fetched", "failed", "ignored", "blocked"] as const;
export const SOURCE_MATCH_STATUSES = [
  "unmatched",
  "org_matched",
  "season_matched",
  "kit_linked",
  "rejected",
] as const;
export const SOURCE_MATCH_METHODS = [
  "csv_import",
  "slug_rule",
  "parsed_page",
  "legacy_kit",
  "manual",
] as const;
export const SOURCE_FETCH_METHODS = [
  "firecrawl_batch",
  "firecrawl_single",
  "manual_save",
  "internet_archive",
] as const;
export { INGEST_ITEM_STATUSES, INGEST_JOB_MODES, INGEST_JOB_SCOPES, INGEST_JOB_STATUSES };

export const ingestSourceEnum = pgEnum("ingest_source", INGEST_SOURCES);
export const sourceItemKindEnum = pgEnum("source_item_kind", SOURCE_ITEM_KINDS);
export const sourceUrlStatusEnum = pgEnum("source_url_status", SOURCE_URL_STATUSES);
export const sourceMatchStatusEnum = pgEnum("source_match_status", SOURCE_MATCH_STATUSES);
export const sourceMatchMethodEnum = pgEnum("source_match_method", SOURCE_MATCH_METHODS);
export const sourceFetchMethodEnum = pgEnum("source_fetch_method", SOURCE_FETCH_METHODS);
export const ingestJobScopeEnum = pgEnum("ingest_job_scope", INGEST_JOB_SCOPES);
export const ingestJobModeEnum = pgEnum("ingest_job_mode", INGEST_JOB_MODES);
export const ingestJobStatusEnum = pgEnum("ingest_job_status", INGEST_JOB_STATUSES);
export const ingestItemStatusEnum = pgEnum("ingest_item_status", INGEST_ITEM_STATUSES);

export const sitemapImport = pgTable(
  "sitemap_import",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    source: ingestSourceEnum("source").notNull().default("fka"),
    filename: text("filename").notNull(),
    fileSha256: text("file_sha256").notNull(),
    importedAt: timestamp("imported_at", { withTimezone: true }).notNull().defaultNow(),
    rowCount: integer("row_count").notNull().default(0),
    newCount: integer("new_count").notNull().default(0),
    seenAgainCount: integer("seen_again_count").notNull().default(0),
  },
  (table) => [uniqueIndex("sitemap_import_file_unique").on(table.source, table.fileSha256)],
);

export const sourceUrl = pgTable(
  "source_url",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    source: ingestSourceEnum("source").notNull(),
    externalId: text("external_id").notNull(),
    url: text("url").notNull(),
    slug: text("slug").notNull(),
    slugStem: text("slug_stem").notNull(),
    slugTeam: text("slug_team"),
    slugSeasonRaw: text("slug_season_raw"),
    slugRemainder: text("slug_remainder"),
    itemKind: sourceItemKindEnum("item_kind").notNull(),
    kitTypeHint: kitTypeEnum("kit_type_hint"),
    variantHint: text("variant_hint"),
    status: sourceUrlStatusEnum("status").notNull().default("new"),
    ignoreReason: text("ignore_reason"),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenInSitemapAt: timestamp("last_seen_in_sitemap_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
    lastFetchedOkAt: timestamp("last_fetched_ok_at", { withTimezone: true }),
    lastHttpStatus: integer("last_http_status"),
    lastFetchMethod: sourceFetchMethodEnum("last_fetch_method"),
    fetchAttempts: integer("fetch_attempts").notNull().default(0),
    creditsUsedTotal: integer("credits_used_total").notNull().default(0),
    firstImportId: uuid("first_import_id").references(() => sitemapImport.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("source_url_source_external_unique").on(table.source, table.externalId),
    uniqueIndex("source_url_source_url_unique").on(table.source, table.url),
    index("source_url_slug_stem_idx").on(table.source, table.slugStem),
    index("source_url_slug_team_idx").on(table.source, table.slugTeam),
    index("source_url_status_idx").on(table.status, table.itemKind),
    check(
      "source_url_ignored_has_reason",
      sql`${table.status} <> 'ignored' OR ${table.ignoreReason} IS NOT NULL`,
    ),
  ],
);

export const sourceUrlMatch = pgTable(
  "source_url_match",
  {
    sourceUrlId: uuid("source_url_id")
      .primaryKey()
      .references(() => sourceUrl.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id").references(() => organization.id),
    organizationSeasonId: uuid("organization_season_id").references(() => organizationSeason.id),
    kitId: uuid("kit_id").references(() => kit.id),
    matchStatus: sourceMatchStatusEnum("match_status").notNull().default("unmatched"),
    matchMethod: sourceMatchMethodEnum("match_method").notNull(),
    expectedSeasonLabel: text("expected_season_label"),
    expectedType: kitTypeEnum("expected_type"),
    expectedVariant: text("expected_variant"),
    expectedGkSlot: smallint("expected_gk_slot"),
    expectedVariantSlug: text("expected_variant_slug"),
    expectedOrdinal: smallint("expected_ordinal"),
    confidence: numeric("confidence", { precision: 4, scale: 3 }),
    matchedAt: timestamp("matched_at", { withTimezone: true }).notNull().defaultNow(),
    matchedBy: text("matched_by"),
  },
  (table) => [
    index("source_url_match_org_idx").on(table.organizationId),
    index("source_url_match_org_season_idx").on(table.organizationSeasonId),
    index("source_url_match_kit_idx").on(table.kitId),
  ],
);

export const sourceUrlMatchHistory = pgTable(
  "source_url_match_history",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sourceUrlId: uuid("source_url_id")
      .notNull()
      .references(() => sourceUrl.id, { onDelete: "cascade" }),
    previous: jsonb("previous"),
    next: jsonb("next").notNull(),
    changedAt: timestamp("changed_at", { withTimezone: true }).notNull().defaultNow(),
    changedBy: text("changed_by"),
  },
  (table) => [index("source_url_match_history_url_idx").on(table.sourceUrlId, table.changedAt)],
);

/** Immutable raw content. The row and the R2 objects are never overwritten. */
export const rawPage = pgTable(
  "raw_page",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sourceUrlId: uuid("source_url_id")
      .notNull()
      .references(() => sourceUrl.id),
    url: text("url").notNull(),
    httpStatus: integer("http_status").notNull(),
    sha256: text("sha256").notNull(),
    htmlObjectKey: text("html_object_key"),
    markdownObjectKey: text("markdown_object_key"),
    byteSize: integer("byte_size"),
    fetchMethod: sourceFetchMethodEnum("fetch_method").notNull(),
    providerRef: text("provider_ref"),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("raw_page_url_sha_unique").on(table.sourceUrlId, table.sha256)],
);

export const ingestJob = pgTable(
  "ingest_job",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    scopeKind: ingestJobScopeEnum("scope_kind").notNull(),
    scope: jsonb("scope").notNull(),
    mode: ingestJobModeEnum("mode").notNull(),
    status: ingestJobStatusEnum("status").notNull().default("queued"),
    statusReason: text("status_reason"),
    requestedBy: text("requested_by"),
    idempotencyKey: text("idempotency_key"),
    callbackUrl: text("callback_url"),
    maxCredits: integer("max_credits"),
    creditsEstimated: integer("credits_estimated").notNull().default(0),
    creditsUsed: integer("credits_used").notNull().default(0),
    itemTotal: integer("item_total").notNull().default(0),
    blockedCount: integer("blocked_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    pausedAt: timestamp("paused_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("ingest_job_idempotency_unique")
      .on(table.idempotencyKey)
      .where(sql`idempotency_key IS NOT NULL`),
    index("ingest_job_status_idx").on(table.status, table.createdAt),
  ],
);

export const ingestJobItem = pgTable(
  "ingest_job_item",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    jobId: uuid("job_id")
      .notNull()
      .references(() => ingestJob.id, { onDelete: "cascade" }),
    sourceUrlId: uuid("source_url_id")
      .notNull()
      .references(() => sourceUrl.id),
    status: ingestItemStatusEnum("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    creditsUsed: integer("credits_used").notNull().default(0),
    lastErrorCode: text("last_error_code"),
    rawPageId: uuid("raw_page_id").references(() => rawPage.id),
    lockedBy: text("locked_by"),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("ingest_job_item_job_url_unique").on(table.jobId, table.sourceUrlId),
    index("ingest_job_item_claim_idx").on(table.status, table.jobId, table.nextAttemptAt),
    index("ingest_job_item_url_idx").on(table.sourceUrlId),
  ],
);

/** The source log: one fetch attempt per row. */
export const sourceUrlFetch = pgTable(
  "source_url_fetch",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sourceUrlId: uuid("source_url_id")
      .notNull()
      .references(() => sourceUrl.id),
    jobItemId: uuid("job_item_id").references(() => ingestJobItem.id, { onDelete: "set null" }),
    method: sourceFetchMethodEnum("method").notNull(),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
    httpStatus: integer("http_status"),
    creditsUsed: integer("credits_used").notNull().default(0),
    errorCode: text("error_code"),
    errorMessage: text("error_message"),
    providerRef: text("provider_ref"),
    rawPageId: uuid("raw_page_id").references(() => rawPage.id),
  },
  (table) => [index("source_url_fetch_url_idx").on(table.sourceUrlId, table.fetchedAt)],
);

export const parseResult = pgTable(
  "parse_result",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    rawPageId: uuid("raw_page_id")
      .notNull()
      .references(() => rawPage.id),
    sourceUrlId: uuid("source_url_id")
      .notNull()
      .references(() => sourceUrl.id),
    parserName: text("parser_name").notNull(),
    parserVersion: integer("parser_version").notNull(),
    candidate: jsonb("candidate"),
    ok: boolean("ok").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("parse_result_page_parser_unique").on(
      table.rawPageId,
      table.parserName,
      table.parserVersion,
    ),
  ],
);

export { INGEST_ISSUE_STAGES };

/** The error list. Open errors are unique on fingerprint, so reruns do not duplicate them. */
export const ingestIssue = pgTable(
  "ingest_issue",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull(),
    severity: text("severity", { enum: ["error", "warning"] })
      .notNull()
      .default("error"),
    stage: text("stage", { enum: INGEST_ISSUE_STAGES }).notNull(),
    fingerprint: text("fingerprint").notNull(),
    sourceUrlId: uuid("source_url_id").references(() => sourceUrl.id),
    jobItemId: uuid("job_item_id").references(() => ingestJobItem.id, { onDelete: "set null" }),
    rawPageId: uuid("raw_page_id").references(() => rawPage.id),
    parseResultId: uuid("parse_result_id").references(() => parseResult.id),
    entityKind: text("entity_kind"),
    entityId: uuid("entity_id"),
    field: text("field"),
    message: text("message").notNull(),
    details: jsonb("details"),
    occurrences: integer("occurrences").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    resolvedBy: text("resolved_by"),
    resolution: text("resolution"),
  },
  (table) => [
    uniqueIndex("ingest_issue_open_fingerprint_unique")
      .on(table.fingerprint)
      .where(sql`resolved_at IS NULL`),
    index("ingest_issue_code_idx").on(table.code, table.severity).where(sql`resolved_at IS NULL`),
    index("ingest_issue_url_idx").on(table.sourceUrlId),
  ],
);

export const ingestIdempotencyKey = pgTable(
  "ingest_idempotency_key",
  {
    key: text("key").notNull(),
    route: text("route").notNull(),
    requestSha256: text("request_sha256").notNull(),
    statusCode: integer("status_code").notNull(),
    response: jsonb("response").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ name: "ingest_idempotency_key_pk", columns: [table.key, table.route] })],
);

export const INGEST_WEBHOOK_EVENTS = ["job.completed", "job.failed", "job.blocked"] as const;

export const ingestWebhookDelivery = pgTable(
  "ingest_webhook_delivery",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    jobId: uuid("job_id")
      .notNull()
      .references(() => ingestJob.id, { onDelete: "cascade" }),
    event: text("event", { enum: INGEST_WEBHOOK_EVENTS }).notNull(),
    url: text("url").notNull(),
    payload: jsonb("payload").notNull(),
    attempts: integer("attempts").notNull().default(0),
    lastStatusCode: integer("last_status_code"),
    lastError: text("last_error"),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("ingest_webhook_job_event_unique").on(table.jobId, table.event),
    index("ingest_webhook_pending_idx").on(table.nextAttemptAt).where(sql`delivered_at IS NULL`),
  ],
);

export const KIT_FETCH_RUN_STATES = ["running", "succeeded", "failed"] as const;

/** One Fetch kits in Admin: the listing ingest of one club and season (migration 0067). */
export const kitFetchRun = pgTable(
  "kit_fetch_run",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clubId: uuid("club_id")
      .notNull()
      .references(() => club.id, { onDelete: "cascade" }),
    seasonId: uuid("season_id")
      .notNull()
      .references(() => season.id, { onDelete: "cascade" }),
    state: text("state", { enum: KIT_FETCH_RUN_STATES }).notNull().default("running"),
    kitsUpserted: integer("kits_upserted"),
    photosWritten: integer("photos_written"),
    error: text("error"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    heartbeatAt: timestamp("heartbeat_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("kit_fetch_run_one_running")
      .on(table.clubId, table.seasonId)
      .where(sql`state = 'running'`),
    index("kit_fetch_run_club_season_idx").on(table.clubId, table.seasonId, table.startedAt),
    check(
      "kit_fetch_run_state_check",
      sql`(${table.state} = 'running' AND ${table.finishedAt} IS NULL)
        OR (${table.state} = 'succeeded' AND ${table.finishedAt} IS NOT NULL
          AND ${table.kitsUpserted} IS NOT NULL AND ${table.photosWritten} IS NOT NULL)
        OR (${table.state} = 'failed' AND ${table.finishedAt} IS NOT NULL AND ${table.error} IS NOT NULL)`,
    ),
  ],
);

/** The Staff audit log (migration 0068). Append-only: a trigger refuses UPDATE and DELETE. */
export const staffAudit = pgTable(
  "staff_audit",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    at: timestamp("at", { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
    // No foreign key: deleting a User keeps the trail.
    actorId: uuid("actor_id").notNull(),
    action: text("action", { enum: STAFF_AUDIT_ACTIONS }).notNull(),
    targetType: text("target_type", { enum: STAFF_AUDIT_TARGET_TYPES }).notNull(),
    targetId: uuid("target_id"),
    before: jsonb("before").$type<StaffAuditFields>(),
    after: jsonb("after").$type<StaffAuditFields>(),
    reason: text("reason"),
  },
  (table) => [
    index("staff_audit_at_idx").on(table.at, table.id),
    index("staff_audit_actor_idx").on(table.actorId, table.at),
    index("staff_audit_target_idx").on(table.targetType, table.targetId, table.at),
  ],
);
