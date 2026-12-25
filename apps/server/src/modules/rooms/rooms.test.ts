import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import {
  LE99_CLIENT_EVENTS,
  LE99_ERROR_CODES,
  LE99_PROTOCOL_VERSION,
  LE99_ROOM_CODE_RE,
  LE99_SERVER_EVENTS,
  type Le99Ack,
  type Le99ExpiryWarningPayload,
  type Le99HandPayload,
  type Le99PublicRoomState,
  type Le99RoomExpiredPayload,
  type Le99ScoreContestedPayload,
  type Le99SessionData,
} from '@cdi/shared/le99';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../../app.js';
import type { AuthProfilesController } from '../auth-profiles/routes.js';
import type { AuthProfilesInternalService } from '../auth-profiles/service.js';
import { createRoomManager } from './roomManager.js';

function makeDeterministicRng(seed = 12345): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function createMockInternalService(
  overrides: Partial<AuthProfilesInternalService> = {},
): AuthProfilesInternalService {
  return {
    getConnectedProfile: vi.fn(async (userId: string) => ({
      userId,
      pseudo: 'SamConnecte',
      avatarId: 'cat-tavern',
      status: 'actif' as const,
    })),
    archiveFinishedSession: vi.fn(async (_userId, input) => ({
      archived: true as const,
      session: {
        id: 'sess-1',
        clientSessionId: input.clientSessionId,
        gameSlug: input.gameSlug,
        mode: input.mode,
        difficulty: input.difficulty,
        outcome: input.outcome,
        duration_s: input.duration_s ?? null,
        playerCount: input.playerCount ?? null,
        playedAt: input.playedAt,
      },
    })),
    listFavorites: vi.fn(async () => []),
    setFavorite: vi.fn(async () => []),
    listFinishedSessions: vi.fn(async () => []),
    ...overrides,
  };
}

function waitForEvent<T>(socket: ClientSocket, event: string, timeoutMs = 4000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, onEvent);
      reject(new Error(`Timeout waiting for event "${event}"`));
    }, timeoutMs);
    const onEvent = (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    };
    socket.once(event, onEvent);
  });
}

function waitForState(
  socket: ClientSocket,
  predicate: (state: Le99PublicRoomState) => boolean,
  timeoutMs = 4000,
): Promise<Le99PublicRoomState> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(LE99_SERVER_EVENTS.ROOM_STATE, onState);
      reject(new Error('Timeout waiting for matching ROOM_STATE'));
    }, timeoutMs);
    const onState = (state: Le99PublicRoomState) => {
      if (!predicate(state)) return;
      clearTimeout(timer);
      socket.off(LE99_SERVER_EVENTS.ROOM_STATE, onState);
      resolve(state);
    };
    socket.on(LE99_SERVER_EVENTS.ROOM_STATE, onState);
  });
}

function emitAck<T>(socket: ClientSocket, event: string, payload: unknown): Promise<Le99Ack<T>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout waiting ack for "${event}"`)), 4000);
    socket.emit(event, payload, (res: Le99Ack<T>) => {
      clearTimeout(timer);
      resolve(res);
    });
  });
}

function connectClient(baseUrl: string, extraHeaders: Record<string, string> = {}): Promise<ClientSocket> {
  return new Promise((resolve, reject) => {
    const socket = ioClient(baseUrl, {
      path: '/socket.io',
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
      extraHeaders,
    });
    const timer = setTimeout(() => {
      socket.disconnect();
      reject(new Error('Timeout connecting socket'));
    }, 4000);
    socket.once('connect', () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.once('connect_error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

describe('rooms / roomManager unit guarantees (AD-5, E04-REQ-02, E04-REQ-03, E04-REQ-11)', () => {
  it('enforces room capacity (50), player cap (10), homonym suffixes, expiry warnings and room expiration', () => {
    let clockMs = 1_000_000;
    const warnings: Le99ExpiryWarningPayload[] = [];
    const expirations: Le99RoomExpiredPayload[] = [];

    const manager = createRoomManager({
      maxRooms: 50,
      maxPlayers: 10,
      inactivityTimeoutMs: 30 * 60 * 1000,
      maxLifetimeMs: 2 * 60 * 60 * 1000,
      expiryWarningMs: 5 * 60 * 1000,
      now: () => clockMs,
      onExpiryWarning: (p) => warnings.push(p),
      onRoomExpired: (p) => expirations.push(p),
    });

    const first = manager.createRoom({ pseudo: 'Sam', difficulty: 'india', socketId: 's-host' });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(LE99_ROOM_CODE_RE.test(first.data.room.roomCode)).toBe(true);

    // Homonymes: Sam -> Sam 2 -> Sam 3
    const j2 = manager.joinRoom({ roomCode: first.data.room.roomCode, pseudo: 'Sam', socketId: 's-2' });
    const j3 = manager.joinRoom({ roomCode: first.data.room.roomCode, pseudo: 'sam', socketId: 's-3' });
    expect(j2.ok && j2.data.player.pseudo).toBe('Sam 2');
    expect(j3.ok && j3.data.player.pseudo).toBe('sam 3');

    // Fill up to 10 players, reject 11th
    for (let i = 4; i <= 10; i += 1) {
      const joined = manager.joinRoom({
        roomCode: first.data.room.roomCode,
        pseudo: `J${i}`,
        socketId: `s-${i}`,
      });
      expect(joined.ok).toBe(true);
    }
    const eleventh = manager.joinRoom({
      roomCode: first.data.room.roomCode,
      pseudo: 'J11',
      socketId: 's-11',
    });
    expect(eleventh.ok).toBe(false);
    if (!eleventh.ok) expect(eleventh.code).toBe(LE99_ERROR_CODES.ROOM_FULL);

    // Fill up to 50 rooms, reject 51st
    for (let i = 2; i <= 50; i += 1) {
      const created = manager.createRoom({
        pseudo: `Host${i}`,
        difficulty: 'souka',
        socketId: `h-${i}`,
      });
      expect(created.ok).toBe(true);
    }
    const overflow = manager.createRoom({
      pseudo: 'Overflow',
      difficulty: 'nico',
      socketId: 'h-51',
    });
    expect(overflow.ok).toBe(false);
    if (!overflow.ok) expect(overflow.code).toBe(LE99_ERROR_CODES.ROOM_CAPACITY_REACHED);

    // Warning 5 min before inactivity expiry (26 min elapsed -> 4 min remaining)
    clockMs += 26 * 60 * 1000;
    manager.sweepExpiredRooms();
    expect(warnings.some((w) => w.roomCode === first.data.room.roomCode && w.reason === 'inactivity')).toBe(true);

    // Expire after 30 min inactivity
    clockMs += 5 * 60 * 1000;
    manager.sweepExpiredRooms();
    expect(expirations.some((e) => e.roomCode === first.data.room.roomCode && e.reason === 'inactivity')).toBe(true);
    const missing = manager.joinRoom({
      roomCode: first.data.room.roomCode,
      pseudo: 'Late',
      socketId: 's-late',
    });
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.code).toBe(LE99_ERROR_CODES.ROOM_NOT_FOUND);

    // Verify 2 h max lifetime expiry even with recent activity
    const longRoom = manager.createRoom({ pseudo: 'Long', difficulty: 'india', socketId: 's-long' });
    expect(longRoom.ok).toBe(true);
    if (!longRoom.ok) return;
    const longStart = clockMs;
    for (let step = 1; step <= 4; step += 1) {
      clockMs = longStart + step * 25 * 60 * 1000;
      manager.touchActivity(longRoom.data.room, clockMs);
    }
    clockMs = longStart + 116 * 60 * 1000;
    manager.sweepExpiredRooms();
    expect(
      warnings.some((w) => w.roomCode === longRoom.data.room.roomCode && w.reason === 'max_lifetime'),
    ).toBe(true);
    clockMs = longStart + 121 * 60 * 1000;
    manager.sweepExpiredRooms();
    expect(
      expirations.some((e) => e.roomCode === longRoom.data.room.roomCode && e.reason === 'max_lifetime'),
    ).toBe(true);
  });

  it('rejects joining an in_progress room and transfers host immediately on voluntary leave', () => {
    const manager = createRoomManager({ rng: makeDeterministicRng(99) });
    const host = manager.createRoom({ pseudo: 'Hote', difficulty: 'india', socketId: 's1' });
    expect(host.ok).toBe(true);
    if (!host.ok) return;
    const code = host.data.room.roomCode;

    const p2 = manager.joinRoom({ roomCode: code, pseudo: 'P2', socketId: 's2' });
    const p3 = manager.joinRoom({ roomCode: code, pseudo: 'P3', socketId: 's3' });
    expect(p2.ok && p3.ok).toBe(true);
    if (!p2.ok || !p3.ok) return;

    const started = manager.startGame({ roomCode: code, playerId: host.data.player.playerId });
    expect(started.ok).toBe(true);

    const lateJoin = manager.joinRoom({ roomCode: code, pseudo: 'Intruder', socketId: 's4' });
    expect(lateJoin.ok).toBe(false);
    if (!lateJoin.ok) expect(lateJoin.code).toBe(LE99_ERROR_CODES.ROOM_ALREADY_STARTED);

    const left = manager.leaveRoom({ roomCode: code, playerId: host.data.player.playerId });
    expect(left.ok).toBe(true);
    if (!left.ok || !left.data.publicState) return;
    expect(left.data.publicState.hostPlayerId).toBe(p2.data.player.playerId);
  });

  it('rejoins same room in-place for sole occupant without losing room and rejects contest before first move', () => {
    const manager = createRoomManager({ rng: makeDeterministicRng(7) });
    const created = manager.createRoom({ pseudo: 'Sam', difficulty: 'india', socketId: 's-sole' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const code = created.data.room.roomCode;

    const rejoined = manager.joinRoom({ roomCode: code, pseudo: 'Sam', socketId: 's-sole' });
    expect(rejoined.ok).toBe(true);
    if (!rejoined.ok) return;
    expect(rejoined.data.player.pseudo).toBe('Sam');
    expect(rejoined.data.previousLeave).toBeNull();
    expect(rejoined.data.publicState.hostPlayerId).toBe(rejoined.data.player.playerId);
    expect(manager.getPublicState(code)).not.toBeNull();
    expect(manager.getRoomCount()).toBe(1);

    const p2 = manager.joinRoom({ roomCode: code, pseudo: 'Alex', socketId: 's-2' });
    expect(p2.ok).toBe(true);
    if (!p2.ok) return;

    const started = manager.startGame({ roomCode: code, playerId: rejoined.data.player.playerId });
    expect(started.ok).toBe(true);

    const earlyContest = manager.contestScore({
      roomCode: code,
      playerId: rejoined.data.player.playerId,
      actionId: 'early-contest',
    });
    expect(earlyContest.ok).toBe(false);
    if (!earlyContest.ok) expect(earlyContest.code).toBe(LE99_ERROR_CODES.GAME_NOT_PLAYING);
  });

  it('archives finished rounds as terminee for authenticated players and swallows DB errors cleanly', async () => {
    const failingArchive = vi.fn(async () => {
      throw new Error('cdi-db down');
    });
    const internal = createMockInternalService({
      archiveFinishedSession: failingArchive,
    });

    const manager = createRoomManager({
      rng: makeDeterministicRng(1),
      authProfilesInternal: internal,
    });

    const host = manager.createRoom({
      pseudo: 'Chloe',
      difficulty: 'nico',
      socketId: 's1',
      connectedProfile: {
        userId: 'user-secret-123',
        pseudo: 'Chloe',
        avatarId: 'cat-tavern',
        status: 'actif',
      },
    });
    expect(host.ok).toBe(true);
    if (!host.ok) return;

    const p2 = manager.joinRoom({
      roomCode: host.data.room.roomCode,
      pseudo: 'Sam',
      socketId: 's2',
    });
    const ghostLobby = manager.joinRoom({
      roomCode: host.data.room.roomCode,
      pseudo: 'Ghost',
      socketId: 's3',
      connectedProfile: {
        userId: 'user-ghost-999',
        pseudo: 'Ghost',
        avatarId: 'cat-tavern',
        status: 'actif',
      },
    });
    expect(p2.ok && ghostLobby.ok).toBe(true);
    if (!p2.ok || !ghostLobby.ok) return;

    // Disconnect ghostLobby BEFORE starting so it is NOT in playerOrder.
    manager.handleSocketDisconnect('s3');

    const started = manager.startGame({
      roomCode: host.data.room.roomCode,
      playerId: host.data.player.playerId,
    });
    expect(started.ok).toBe(true);

    // Force deterministic 99 finish state.
    const room = manager.getRoom(host.data.room.roomCode)!;
    room.engine = {
      ...room.engine!,
      currentTotal: 98,
      currentTurnIndex: 0,
      turnId: 5,
      hands: {
        [host.data.player.playerId]: [{ id: 'A_spades', suit: 'spades', rank: 'A' }],
        [p2.data.player.playerId]: [{ id: '2_hearts', suit: 'hearts', rank: '2' }],
      },
    };

    const res = manager.playCard({
      roomCode: room.roomCode,
      playerId: host.data.player.playerId,
      turnId: 5,
      actionId: 'win-action-1',
      cardId: 'A_spades',
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.roundFinished).toBe(true);
    expect(res.data.publicState.phase).toBe('finished');

    // Allow microtask catch handler to settle.
    await Promise.resolve();
    expect(failingArchive).toHaveBeenCalledTimes(1);
    expect(failingArchive).toHaveBeenCalledWith(
      'user-secret-123',
      expect.objectContaining({
        gameSlug: 'le-99',
        mode: 'jouable_multi',
        difficulty: 'nico',
        status: 'terminee',
        outcome: 'exact_99',
        playerCount: 2,
      }),
    );
  });

  it('archives finish when leaveRoom drops below minPlayers and scopes actionIds per player/kind', async () => {
    const archiveSpy = vi.fn(async (_userId, input) => ({
      archived: true as const,
      session: {
        id: 'sess-finish',
        clientSessionId: input.clientSessionId,
        gameSlug: input.gameSlug,
        mode: input.mode,
        difficulty: input.difficulty,
        outcome: input.outcome,
        duration_s: input.duration_s ?? null,
        playerCount: input.playerCount ?? null,
        playedAt: input.playedAt,
      },
    }));
    const internal = createMockInternalService({ archiveFinishedSession: archiveSpy });
    const manager = createRoomManager({ rng: makeDeterministicRng(2), authProfilesInternal: internal });

    const p1 = manager.createRoom({
      pseudo: 'Chloe',
      difficulty: 'india',
      socketId: 's1',
      connectedProfile: {
        userId: 'user-p1',
        pseudo: 'Chloe',
        avatarId: 'cat-tavern',
        status: 'actif',
      },
    });
    expect(p1.ok).toBe(true);
    if (!p1.ok) return;
    const code = p1.data.room.roomCode;
    const p2 = manager.joinRoom({ roomCode: code, pseudo: 'Sam', socketId: 's2' });
    expect(p2.ok).toBe(true);
    if (!p2.ok) return;

    const started = manager.startGame({ roomCode: code, playerId: p1.data.player.playerId });
    expect(started.ok).toBe(true);

    // Play first card with actionId 'same-id', then contest from both players with the same raw actionId.
    const p1Card = manager.getRoom(code)!.engine!.hands[p1.data.player.playerId]![0]!;
    const playRes = manager.playCard({
      roomCode: code,
      playerId: p1.data.player.playerId,
      turnId: 1,
      actionId: 'same-id',
      cardId: p1Card.id,
      ...(p1Card.rank === 'J' ? { jackChoice: 'plus10' } : {}),
    });
    expect(playRes.ok).toBe(true);

    // Same raw actionId across different players/kinds must not collide.
    const c1 = manager.contestScore({ roomCode: code, playerId: p1.data.player.playerId, actionId: 'same-id' });
    const c2 = manager.contestScore({ roomCode: code, playerId: p2.data.player.playerId, actionId: 'same-id' });
    expect(c1.ok).toBe(true);
    expect(c2.ok).toBe(true);
    const c1Dup = manager.contestScore({ roomCode: code, playerId: p1.data.player.playerId, actionId: 'same-id' });
    expect(c1Dup.ok).toBe(false);
    if (!c1Dup.ok) expect(c1Dup.code).toBe(LE99_ERROR_CODES.DUPLICATE_ACTION);

    // p2 leaves -> round drops below minPlayers -> phase finished and archived as 'finish'.
    const left = manager.leaveRoom({ roomCode: code, playerId: p2.data.player.playerId });
    expect(left.ok).toBe(true);
    if (!left.ok || !left.data.publicState) return;
    expect(left.data.publicState.phase).toBe('finished');

    await Promise.resolve();
    expect(archiveSpy).toHaveBeenCalledTimes(1);
    expect(archiveSpy).toHaveBeenCalledWith(
      'user-p1',
      expect.objectContaining({
        status: 'terminee',
        outcome: 'finish',
        playerCount: 1,
        result: 'won',
      }),
    );
  });
});

describe('Socket.IO 4-socket security & real-time integration (INV-4, OQ-3, E04-REQ-04..07)', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop();
      if (fn) await fn();
    }
  });

  it('isolates private hands across 4 real sockets, hides cumulative total, rejects duplicates/stale turns, and handles contestation + rate limit', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cdi-rooms-test-'));
    await fs.writeFile(path.join(tmpDir, 'index.html'), '<html></html>');

    const internal = createMockInternalService();
    const authProfiles: AuthProfilesController = {
      ensureReady: async () => true,
      isDbReachable: async () => true,
      getSessionUser: async () => null,
      getSessionUserFromCookieHeader: async (cookieHeader) =>
        cookieHeader?.includes('session=valid-user') ? { id: 'user-private-id-xyz' } : null,
      handleAuthRequest: async () => new Response('ok'),
      getSignOutSetCookies: async () => [],
      profileService: {} as AuthProfilesController['profileService'],
    };

    const app = await buildApp({
      webDistDir: tmpDir,
      logger: false,
      authProfiles,
      authProfilesInternal: internal,
      rooms: {
        rng: makeDeterministicRng(2026),
        contestRateLimit: { max: 2, windowMs: 60_000 },
        createRoomRateLimit: { max: 3, windowMs: 60_000 },
      },
    });
    await app.listen({ port: 0, host: '127.0.0.1' });
    const addr = app.server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    const sockets: ClientSocket[] = [];
    cleanups.push(async () => {
      for (const s of sockets) {
        s.removeAllListeners();
        s.disconnect();
      }
      await app.close();
      await fs.rm(tmpDir, { recursive: true, force: true });
    });

    const s1 = await connectClient(baseUrl, { cookie: 'session=valid-user' });
    const s2 = await connectClient(baseUrl);
    const s3 = await connectClient(baseUrl);
    const s4 = await connectClient(baseUrl);
    sockets.push(s1, s2, s3, s4);

    // Track every single server event sent to each socket for raw JSON audit.
    const allServerEvents = Object.values(LE99_SERVER_EVENTS);
    const rawFramesBySocket = [s1, s2, s3, s4].map((sock) => {
      const frames: Array<{ event: string; raw: string }> = [];
      for (const event of allServerEvents) {
        sock.on(event, (p) => frames.push({ event, raw: JSON.stringify(p) }));
      }
      return frames;
    });

    // Create room (host authenticated)
    const createRes = await emitAck<Le99SessionData>(s1, LE99_CLIENT_EVENTS.CREATE_ROOM, {
      protocolVersion: LE99_PROTOCOL_VERSION,
      pseudo: 'Chloe',
      difficulty: 'india',
    });
    expect(createRes.ok).toBe(true);
    if (!createRes.ok) return;
    const roomCode = createRes.data.roomCode;
    expect(LE99_ROOM_CODE_RE.test(roomCode)).toBe(true);

    // Join 3 guests (including homonym)
    const j2 = await emitAck<Le99SessionData>(s2, LE99_CLIENT_EVENTS.JOIN_ROOM, {
      protocolVersion: LE99_PROTOCOL_VERSION,
      roomCode,
      pseudo: 'Sam',
    });
    const j3 = await emitAck<Le99SessionData>(s3, LE99_CLIENT_EVENTS.JOIN_ROOM, {
      protocolVersion: LE99_PROTOCOL_VERSION,
      roomCode,
      pseudo: 'Sam',
    });
    const j4 = await emitAck<Le99SessionData>(s4, LE99_CLIENT_EVENTS.JOIN_ROOM, {
      protocolVersion: LE99_PROTOCOL_VERSION,
      roomCode,
      pseudo: 'Lea',
    });
    expect(j2.ok && j3.ok && j4.ok).toBe(true);
    if (!j2.ok || !j3.ok || !j4.ok) return;
    expect(j2.data.pseudo).toBe('Sam');
    expect(j3.data.pseudo).toBe('Sam 2');

    // Start game and wait for all 4 private hands + state
    const handPromises = [s1, s2, s3, s4].map((sock) =>
      waitForEvent<Le99HandPayload>(sock, LE99_SERVER_EVENTS.HAND),
    );
    const statePromise = waitForState(s1, (st) => st.phase === 'playing' && st.turnId === 1);

    const startRes = await emitAck<{ ok: true }>(s1, LE99_CLIENT_EVENTS.START_GAME, {
      protocolVersion: LE99_PROTOCOL_VERSION,
      roomCode,
    });
    expect(startRes.ok).toBe(true);

    const hands = await Promise.all(handPromises);
    const startedState = await statePromise;

    // Each socket receives strictly 4 distinct cards, disjoint across all 4 players.
    const allCardIds = new Set<string>();
    for (const hand of hands) {
      expect(hand.cards).toHaveLength(4);
      for (const card of hand.cards) {
        expect(allCardIds.has(card.id)).toBe(false);
        allCardIds.add(card.id);
      }
    }
    expect(allCardIds.size).toBe(16);

    // Raw JSON security audit (INV-4 & OQ-3):
    // Socket i MUST NOT see any card id from socket j (j !== i), nor userId/email/reconnectToken/currentTotal.
    const forbiddenFields = [
      'currentTotal',
      'reconnectToken',
      'userId',
      'user-private-id-xyz',
      'email',
      'hands',
      '"deck"',
    ];
    for (let i = 0; i < 4; i += 1) {
      const joinedRaw = rawFramesBySocket[i]!.map((f) => f.raw).join('\n');
      for (const forbidden of forbiddenFields) {
        expect(joinedRaw).not.toContain(forbidden);
      }
      for (let j = 0; j < 4; j += 1) {
        if (i === j) continue;
        for (const otherCard of hands[j]!.cards) {
          expect(joinedRaw).not.toContain(`"${otherCard.id}"`);
        }
      }
    }

    // Attempt to play someone else's card -> rejected
    const activeHand = hands[0]!;
    const otherCard = hands[1]!.cards[0]!;
    const cheatRes = await emitAck<{ ok: true }>(s1, LE99_CLIENT_EVENTS.PLAY_CARD, {
      protocolVersion: LE99_PROTOCOL_VERSION,
      roomCode,
      turnId: startedState.turnId,
      actionId: 'cheat-1',
      cardId: otherCard.id,
    });
    expect(cheatRes.ok).toBe(false);
    if (!cheatRes.ok) expect(cheatRes.error.code).toBe(LE99_ERROR_CODES.CARD_NOT_IN_HAND);

    // Valid play (choose Jack with plus10 if present, otherwise first card)
    const firstCard = activeHand.cards[0]!;
    const nextStatePromise = waitForState(s2, (st) => st.turnId === startedState.turnId + 1);
    const playRes = await emitAck<{ ok: true }>(s1, LE99_CLIENT_EVENTS.PLAY_CARD, {
      protocolVersion: LE99_PROTOCOL_VERSION,
      roomCode,
      turnId: startedState.turnId,
      actionId: 'move-1',
      cardId: firstCard.id,
      ...(firstCard.rank === 'J' ? { jackChoice: 'plus10' } : {}),
    });
    expect(playRes.ok).toBe(true);
    const afterPlayState = await nextStatePromise;
    expect(afterPlayState.turnId).toBe(startedState.turnId + 1);
    expect(JSON.stringify(afterPlayState)).not.toContain('currentTotal');

    // Duplicate actionId -> DUPLICATE_ACTION
    const dupRes = await emitAck<{ ok: true }>(s1, LE99_CLIENT_EVENTS.PLAY_CARD, {
      protocolVersion: LE99_PROTOCOL_VERSION,
      roomCode,
      turnId: startedState.turnId,
      actionId: 'move-1',
      cardId: firstCard.id,
      ...(firstCard.rank === 'J' ? { jackChoice: 'plus10' } : {}),
    });
    expect(dupRes.ok).toBe(false);
    if (!dupRes.ok) expect(dupRes.error.code).toBe(LE99_ERROR_CODES.DUPLICATE_ACTION);

    // Stale turnId with new actionId -> STALE_TURN
    const staleRes = await emitAck<{ ok: true }>(s2, LE99_CLIENT_EVENTS.PLAY_CARD, {
      protocolVersion: LE99_PROTOCOL_VERSION,
      roomCode,
      turnId: startedState.turnId,
      actionId: 'stale-1',
      cardId: hands[1]!.cards[0]!.id,
    });
    expect(staleRes.ok).toBe(false);
    if (!staleRes.ok) expect(staleRes.error.code).toBe(LE99_ERROR_CODES.STALE_TURN);

    // Contest score -> reveals actualTotal once + rate limit after 2 calls
    const contestPromise = waitForEvent<Le99ScoreContestedPayload>(
      s3,
      LE99_SERVER_EVENTS.SCORE_CONTESTED,
    );
    const c1 = await emitAck<{ ok: true }>(s2, LE99_CLIENT_EVENTS.CONTEST_SCORE, {
      protocolVersion: LE99_PROTOCOL_VERSION,
      roomCode,
      actionId: 'contest-1',
    });
    expect(c1.ok).toBe(true);
    const contested = await contestPromise;
    expect(typeof contested.actualTotal).toBe('number');
    expect(contested.difficulty).toBe('india');
    expect(contested.contestedByPseudo).toBe('Sam');

    const c2 = await emitAck<{ ok: true }>(s2, LE99_CLIENT_EVENTS.CONTEST_SCORE, {
      protocolVersion: LE99_PROTOCOL_VERSION,
      roomCode,
      actionId: 'contest-2',
    });
    expect(c2.ok).toBe(true);

    const c3 = await emitAck<{ ok: true }>(s2, LE99_CLIENT_EVENTS.CONTEST_SCORE, {
      protocolVersion: LE99_PROTOCOL_VERSION,
      roomCode,
      actionId: 'contest-3',
    });
    expect(c3.ok).toBe(false);
    if (!c3.ok) expect(c3.error.code).toBe(LE99_ERROR_CODES.RATE_LIMIT_EXCEEDED);

    // Post-PLAY_CARD + SCORE_CONTESTED raw JSON audit across ALL server events:
    // - actualTotal may appear ONLY inside SCORE_CONTESTED
    // - firstCard.id is now publicly played; all other hidden cards stay strictly isolated
    for (let i = 0; i < 4; i += 1) {
      for (const frame of rawFramesBySocket[i]!) {
        for (const forbidden of forbiddenFields) {
          expect(frame.raw).not.toContain(forbidden);
        }
        if (frame.event !== LE99_SERVER_EVENTS.SCORE_CONTESTED) {
          expect(frame.raw).not.toContain('actualTotal');
        }
        for (let j = 0; j < 4; j += 1) {
          if (i === j) continue;
          for (const otherCard of hands[j]!.cards) {
            if (otherCard.id === firstCard.id) continue;
            expect(frame.raw).not.toContain(`"${otherCard.id}"`);
          }
        }
      }
    }

    // Burst createRoom rate limit
    const extraSock = await connectClient(baseUrl);
    sockets.push(extraSock);
    const r1 = await emitAck(extraSock, LE99_CLIENT_EVENTS.CREATE_ROOM, {
      protocolVersion: LE99_PROTOCOL_VERSION,
      pseudo: 'Burst1',
      difficulty: 'souka',
    });
    const r2 = await emitAck(extraSock, LE99_CLIENT_EVENTS.CREATE_ROOM, {
      protocolVersion: LE99_PROTOCOL_VERSION,
      pseudo: 'Burst2',
      difficulty: 'souka',
    });
    const r3 = await emitAck(extraSock, LE99_CLIENT_EVENTS.CREATE_ROOM, {
      protocolVersion: LE99_PROTOCOL_VERSION,
      pseudo: 'Burst3',
      difficulty: 'souka',
    });
    // s1 already consumed 1 create slot for the same IP (127.0.0.1), so r3 hits max=3!
    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);
    expect(r3.ok).toBe(false);
    if (!r3.ok) expect(r3.error.code).toBe(LE99_ERROR_CODES.RATE_LIMIT_EXCEEDED);
  });
});
