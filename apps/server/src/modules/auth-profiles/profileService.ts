import {
  DEFAULT_AVATAR_ID,
  DEFAULT_GUEST_PSEUDO,
  PROFILE_PSEUDO_MAX,
  PROFILE_PSEUDO_MIN,
  normalizePseudo,
  type ProfileData,
  type UpdateProfileInput,
} from '@cdi/shared/profile';
import {
  SESSION_HISTORY_LIMIT,
  mapDbToMode,
  mapModeToDb,
  type ArchivedGameSession,
  type GameSessionInput,
  type SessionRecordResponse,
} from '@cdi/shared/session';
import { and, desc, eq } from 'drizzle-orm';
import type { AuthDb } from './db.js';
import { accounts, favorites, gameSessions, profiles, sessions, users } from './schema.js';

export interface ProfileService {
  getOrCreateProfile(userId: string): Promise<ProfileData | null>;
  updateProfile(userId: string, input: UpdateProfileInput): Promise<ProfileData | null>;
  deleteAccountAndData(userId: string): Promise<boolean>;
  listFavorites(userId: string): Promise<string[]>;
  addFavorite(userId: string, gameSlug: string): Promise<string[]>;
  removeFavorite(userId: string, gameSlug: string): Promise<string[]>;
  listFinishedSessions(userId: string, limit?: number): Promise<ArchivedGameSession[]>;
  archiveFinishedSession(
    userId: string,
    input: GameSessionInput,
  ): Promise<SessionRecordResponse>;
}

function toArchivedGameSession(row: typeof gameSessions.$inferSelect): ArchivedGameSession {
  return {
    id: row.id,
    clientSessionId: row.clientSessionId,
    gameSlug: row.gameSlug,
    mode: mapDbToMode(row.mode),
    difficulty: row.difficulty,
    outcome: row.outcome,
    duration_s: row.durationS,
    playerCount: row.playerCount,
    playedAt: row.playedAt.toISOString(),
  };
}

function deriveInitialPseudo(rawName: string | null | undefined): string {
  const cleaned = normalizePseudo(rawName ?? '');
  if (cleaned.length < PROFILE_PSEUDO_MIN) {
    return DEFAULT_GUEST_PSEUDO;
  }
  return cleaned.slice(0, PROFILE_PSEUDO_MAX).trim();
}

function toProfileData(
  profile: typeof profiles.$inferSelect,
  email: string | null,
): ProfileData {
  return {
    userId: profile.userId,
    pseudo: profile.pseudo,
    avatarId: profile.avatarId,
    status: profile.status,
    email,
    updatedAt: profile.updatedAt.toISOString(),
  };
}

export function createProfileService(db: AuthDb): ProfileService {
  async function getOrCreateProfile(userId: string): Promise<ProfileData | null> {
    const [userRow] = await db
      .select({ id: users.id, name: users.name, email: users.email })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!userRow) {
      return null;
    }

    const [existing] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .limit(1);

    if (existing) {
      return toProfileData(existing, userRow.email);
    }

    const initialPseudo = deriveInitialPseudo(userRow.name);
    await db
      .insert(profiles)
      .values({
        userId: userRow.id,
        pseudo: initialPseudo,
        avatarId: DEFAULT_AVATAR_ID,
        status: 'incomplet',
      })
      .onConflictDoNothing({ target: profiles.userId });

    const [created] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .limit(1);

    return created ? toProfileData(created, userRow.email) : null;
  }

  async function updateProfile(
    userId: string,
    input: UpdateProfileInput,
  ): Promise<ProfileData | null> {
    const current = await getOrCreateProfile(userId);
    if (!current) {
      return null;
    }

    const nextPseudo = input.pseudo ?? current.pseudo;
    const nextAvatarId = input.avatarId ?? current.avatarId;

    const [updated] = await db
      .update(profiles)
      .set({
        pseudo: nextPseudo,
        avatarId: nextAvatarId,
        status: 'actif',
        updatedAt: new Date(),
      })
      .where(eq(profiles.userId, userId))
      .returning();

    return updated ? toProfileData(updated, current.email) : null;
  }

  async function deleteAccountAndData(userId: string): Promise<boolean> {
    return db.transaction(async (tx) => {
      // Explicit cascade cleanup across every E02 table owned by auth-profiles.
      await tx.delete(favorites).where(eq(favorites.userId, userId));
      await tx.delete(gameSessions).where(eq(gameSessions.userId, userId));
      await tx.delete(profiles).where(eq(profiles.userId, userId));
      await tx.delete(sessions).where(eq(sessions.userId, userId));
      await tx.delete(accounts).where(eq(accounts.userId, userId));

      const deletedUsers = await tx
        .delete(users)
        .where(eq(users.id, userId))
        .returning({ id: users.id });

      return deletedUsers.length > 0;
    });
  }

  async function listFavorites(userId: string): Promise<string[]> {
    const rows = await db
      .select({ gameSlug: favorites.gameSlug })
      .from(favorites)
      .where(eq(favorites.userId, userId))
      .orderBy(desc(favorites.createdAt));

    return rows.map((row) => row.gameSlug);
  }

  async function addFavorite(userId: string, gameSlug: string): Promise<string[]> {
    await db
      .insert(favorites)
      .values({ userId, gameSlug })
      .onConflictDoNothing({ target: [favorites.userId, favorites.gameSlug] });

    return listFavorites(userId);
  }

  async function removeFavorite(userId: string, gameSlug: string): Promise<string[]> {
    await db
      .delete(favorites)
      .where(and(eq(favorites.userId, userId), eq(favorites.gameSlug, gameSlug)));

    return listFavorites(userId);
  }

  async function listFinishedSessions(
    userId: string,
    limit: number = SESSION_HISTORY_LIMIT,
  ): Promise<ArchivedGameSession[]> {
    const boundedLimit = Number.isFinite(limit)
      ? Math.max(1, Math.min(SESSION_HISTORY_LIMIT, Math.trunc(limit)))
      : SESSION_HISTORY_LIMIT;
    const rows = await db
      .select()
      .from(gameSessions)
      .where(eq(gameSessions.userId, userId))
      .orderBy(desc(gameSessions.playedAt), desc(gameSessions.createdAt))
      .limit(boundedLimit);

    return rows.map(toArchivedGameSession);
  }

  async function archiveFinishedSession(
    userId: string,
    input: GameSessionInput,
  ): Promise<SessionRecordResponse> {
    if (input.status !== 'terminee') {
      return { archived: false, reason: 'SESSION_IGNORED' };
    }

    const playedAtDate = new Date(input.playedAt);

    await db
      .insert(gameSessions)
      .values({
        userId,
        clientSessionId: input.clientSessionId,
        gameSlug: input.gameSlug,
        mode: mapModeToDb(input.mode),
        difficulty: input.difficulty,
        outcome: input.outcome,
        durationS: input.duration_s ?? null,
        playerCount: input.playerCount ?? null,
        playedAt: playedAtDate,
      })
      .onConflictDoNothing({
        target: [gameSessions.userId, gameSessions.clientSessionId],
      });

    const [stored] = await db
      .select()
      .from(gameSessions)
      .where(
        and(
          eq(gameSessions.userId, userId),
          eq(gameSessions.clientSessionId, input.clientSessionId),
        ),
      )
      .limit(1);

    if (!stored) {
      throw new Error('Impossible de relire la session archivée.');
    }

    return {
      archived: true,
      session: toArchivedGameSession(stored),
    };
  }

  return {
    getOrCreateProfile,
    updateProfile,
    deleteAccountAndData,
    listFavorites,
    addFavorite,
    removeFavorite,
    listFinishedSessions,
    archiveFinishedSession,
  };
}
