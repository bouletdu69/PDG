import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import {
  LE99_CLIENT_EVENTS,
  LE99_ERROR_CODES,
  LE99_GAME_SLUG,
  LE99_HOST_RESCUE_DELAY_MS,
  LE99_HOST_TRANSFER_DELAY_MS,
  LE99_PROTOCOL_VERSION,
  LE99_RECONNECT_GRACE_MS,
  LE99_SERVER_EVENTS,
  le99HostKickPayloadSchema,
  le99HostSkipPayloadSchema,
  le99ReconnectPayloadSchema,
  type Le99Ack,
  type Le99HandPayload,
  type Le99HostTransferredPayload,
  type Le99PlayerReconnectedPayload,
  type Le99PublicRoomState,
  type Le99ReconnectSessionData,
  type Le99SessionData,
  type Le99SessionEvictedPayload,
} from '@cdi/shared/le99';
import { telemetryEventSchema } from '@cdi/shared/telemetry';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../../app.js';
import {
  createRoomManager,
  type RoomFinishTelemetryEvent,
  type RoomReconnectTelemetryEvent,
} from './roomManager.js';

function makeDeterministicRng(seed = 424242): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function connectClient(baseUrl: string): Promise<ClientSocket> {
  return new Promise((resolve, reject) => {
    const socket = ioClient(baseUrl, {
      path: '/socket.io',
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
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

function emitAck<T>(socket: ClientSocket, event: string, payload: unknown): Promise<Le99Ack<T>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout waiting ack for "${event}"`)), 4000);
    socket.emit(event, payload, (res: Le99Ack<T>) => {
      clearTimeout(timer);
      resolve(res);
    });
  });
}

function waitForEvent<T>(socket: ClientSocket, event: string, timeoutMs = 4000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, onEvent);
      reject(new Error(`Timeout waiting for "${event}"`));
    }, timeoutMs);
    const onEvent = (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    };
    socket.once(event, onEvent);
  });
}

describe('shared Zod schemas for 4.2 resilience events', () => {
  it('validates strict payloads and rejects extra fields', () => {
    expect(
      le99ReconnectPayloadSchema.safeParse({
        protocolVersion: LE99_PROTOCOL_VERSION,
        roomCode: 'k9px',
        reconnectToken: 'a'.repeat(32),
      }).success,
    ).toBe(true);
    expect(
      le99ReconnectPayloadSchema.safeParse({
        protocolVersion: LE99_PROTOCOL_VERSION,
        roomCode: 'K9PX',
        reconnectToken: 'a'.repeat(32),
        extra: true,
      }).success,
    ).toBe(false);

    expect(
      le99HostSkipPayloadSchema.safeParse({
        protocolVersion: LE99_PROTOCOL_VERSION,
        roomCode: 'K9PX',
        targetPlayerId: 'player-1',
        turnId: 1,
        actionId: 'skip:1',
      }).success,
    ).toBe(true);
    expect(
      le99HostKickPayloadSchema.safeParse({
        protocolVersion: LE99_PROTOCOL_VERSION,
        roomCode: 'K9PX',
        targetPlayerId: 'player-1',
        actionId: 'kick:1',
      }).success,
    ).toBe(true);
  });
});

describe('rooms / roomManager resilience state machine (INV-4, INV-5, AD-6, OKR-3)', () => {
  it('reconnects within < 5 s keeping exact hand and turn, and emits room_reconnect telemetry', () => {
    let clockMs = 1_000_000;
    const reconnects: RoomReconnectTelemetryEvent[] = [];
    const reconnectedNotifications: Le99PlayerReconnectedPayload[] = [];

    const manager = createRoomManager({
      now: () => clockMs,
      rng: makeDeterministicRng(11),
      onRoomReconnect: (ev) => reconnects.push(ev),
      onPlayerReconnected: (p) => reconnectedNotifications.push(p),
    });

    const host = manager.createRoom({ pseudo: 'Chloe', difficulty: 'india', socketId: 's-host' });
    expect(host.ok).toBe(true);
    if (!host.ok) return;
    const code = host.data.room.roomCode;

    const p2 = manager.joinRoom({ roomCode: code, pseudo: 'Sam', socketId: 's-p2' });
    expect(p2.ok).toBe(true);
    if (!p2.ok) return;

    const started = manager.startGame({ roomCode: code, playerId: host.data.player.playerId });
    expect(started.ok).toBe(true);
    if (!started.ok) return;

    const originalHand = started.data.handsBySocket.find((h) => h.socketId === 's-p2')?.payload.cards;
    expect(originalHand?.length).toBe(4);
    const originalTurnPlayer = started.data.publicState.currentTurnPlayerId;
    const originalTurnId = started.data.publicState.turnId;

    // Coupure réseau à t = 0
    const disc = manager.handleSocketDisconnect('s-p2');
    expect(disc).not.toBeNull();
    expect(disc?.publicState.players.find((p) => p.playerId === p2.data.player.playerId)?.isConnected).toBe(false);

    // Reconnexion à t = 2 s (< 5 s)
    clockMs += 2_000;
    const recon = manager.reconnectPlayer({
      roomCode: code,
      reconnectToken: p2.data.player.reconnectToken,
      socketId: 's-p2-new',
    });
    expect(recon.ok).toBe(true);
    if (!recon.ok) return;

    expect(recon.data.reconnect_ms).toBe(2_000);
    expect(recon.data.evictedSocketId).toBeNull();
    expect(recon.data.hand?.cards).toEqual(originalHand);
    expect(recon.data.publicState.currentTurnPlayerId).toBe(originalTurnPlayer);
    expect(recon.data.publicState.turnId).toBe(originalTurnId);
    expect(recon.data.publicState.players.find((p) => p.playerId === p2.data.player.playerId)?.isConnected).toBe(true);

    // Vérifier absence de fuite INV-4 dans la projection publique
    const serialized = JSON.stringify(recon.data.publicState);
    expect(serialized).not.toContain(p2.data.player.reconnectToken);
    expect(serialized).not.toContain('currentTotal');

    // Télémétrie OKR-3 conforme Zod
    expect(reconnects).toHaveLength(1);
    const parsedTel = telemetryEventSchema.safeParse({
      event: 'room_reconnect',
      timestamp: reconnects[0]!.timestamp,
      gameSlug: LE99_GAME_SLUG,
      success: reconnects[0]!.success,
      reconnect_ms: reconnects[0]!.reconnect_ms,
    });
    expect(parsedTel.success).toBe(true);
    expect(reconnectedNotifications).toHaveLength(1);
  });

  it('does not pollute room_reconnect telemetry on multi-tab takeover or unknown/random token probes', () => {
    let clockMs = 2_000_000;
    const reconnectTelemetry: RoomReconnectTelemetryEvent[] = [];
    const reconnectedEvents: Le99PlayerReconnectedPayload[] = [];
    const manager = createRoomManager({
      now: () => clockMs,
      rng: makeDeterministicRng(22),
      onRoomReconnect: (ev) => reconnectTelemetry.push(ev),
      onPlayerReconnected: (p) => reconnectedEvents.push(p),
    });

    const host = manager.createRoom({ pseudo: 'Host', difficulty: 'india', socketId: 's-1' });
    if (!host.ok) return;
    const code = host.data.room.roomCode;
    const p2 = manager.joinRoom({ roomCode: code, pseudo: 'Lea', socketId: 's-2-old' });
    if (!p2.ok) return;

    // Sondes inconnues / jeton aléatoire : zéro pollution OKR-3
    expect(
      manager.reconnectPlayer({ roomCode: 'ZZZZ', reconnectToken: 'x'.repeat(32), socketId: 's-x1' }).ok,
    ).toBe(false);
    expect(
      manager.reconnectPlayer({ roomCode: code, reconnectToken: 'y'.repeat(32), socketId: 's-x2' }).ok,
    ).toBe(false);
    expect(reconnectTelemetry).toHaveLength(0);

    // Multi-onglets sur joueur déjà connecté : zéro room_reconnect et zéro toast
    const recon = manager.reconnectPlayer({
      roomCode: code,
      reconnectToken: p2.data.player.reconnectToken,
      socketId: 's-2-new',
    });
    expect(recon.ok).toBe(true);
    if (!recon.ok) return;

    expect(recon.data.evictedSocketId).toBe('s-2-old');
    expect(manager.getSocketBinding('s-2-old')).toBeNull();
    expect(manager.getSocketBinding('s-2-new')).toEqual({
      roomCode: code,
      playerId: p2.data.player.playerId,
    });
    expect(reconnectTelemetry).toHaveLength(0);
    expect(reconnectedEvents).toHaveLength(0);

    // L'ancien disconnect doit être totalement ignoré
    const phantom = manager.handleSocketDisconnect('s-2-old');
    expect(phantom).toBeNull();

    const state = manager.getPublicState(code);
    expect(state?.players.find((p) => p.playerId === p2.data.player.playerId)?.isConnected).toBe(true);
  });

  it('enforces 25 s rescue delay strictly from active turn arrival (never off-turn)', () => {
    let clockMs = 3_000_000;
    const rescueBroadcasts: Le99PublicRoomState[] = [];
    const manager = createRoomManager({
      now: () => clockMs,
      rng: makeDeterministicRng(33),
      onRescueStateChanged: (_code, state) => rescueBroadcasts.push(state),
    });

    const host = manager.createRoom({ pseudo: 'Host', difficulty: 'india', socketId: 's-host' });
    if (!host.ok) return;
    const code = host.data.room.roomCode;
    const p2 = manager.joinRoom({ roomCode: code, pseudo: 'P2', socketId: 's-p2' });
    const p3 = manager.joinRoom({ roomCode: code, pseudo: 'P3', socketId: 's-p3' });
    if (!p2.ok || !p3.ok) return;

    const started = manager.startGame({ roomCode: code, playerId: host.data.player.playerId });
    if (!started.ok) return;

    // Host a la main (index 0). P2 (index 1) et P3 (index 2) sont hors tour.
    expect(started.data.publicState.currentTurnPlayerId).toBe(host.data.player.playerId);
    manager.handleSocketDisconnect('s-p2');

    // À t = 30 s, P2 est toujours hors tour → hostRescueReady DOIT rester false !
    clockMs += 30_000;
    manager.sweepLifecycle();
    const stateOffTurn = manager.getPublicState(code)!;
    const p2OffTurn = stateOffTurn.players.find((p) => p.playerId === p2.data.player.playerId)!;
    expect(p2OffTurn.hostRescueReady).toBe(false);
    expect(rescueBroadcasts).toHaveLength(0);

    // Tentative prématurée de kick hors tour → HOST_RESCUE_NOT_READY
    const earlyKick = manager.hostKickPlayer({
      roomCode: code,
      hostPlayerId: host.data.player.playerId,
      targetPlayerId: p2.data.player.playerId,
      actionId: 'kick-early',
    });
    expect(earlyKick.ok).toBe(false);
    if (!earlyKick.ok) expect(earlyKick.code).toBe(LE99_ERROR_CODES.HOST_RESCUE_NOT_READY);

    // Host joue une carte (non-Dame) pour passer le tour à P2
    const hostHand = manager.getRoom(code)!.engine!.hands[host.data.player.playerId]!;
    const playable = hostHand.find((c) => c.rank !== 'Q' && c.rank !== 'J');
    expect(playable).toBeDefined();
    if (!playable) return;
    const played = manager.playCard({
      roomCode: code,
      playerId: host.data.player.playerId,
      turnId: stateOffTurn.turnId,
      actionId: 'play-1',
      cardId: playable.id,
    });
    expect(played.ok).toBe(true);
    if (!played.ok) return;

    expect(played.data.publicState.currentTurnPlayerId).toBe(p2.data.player.playerId);

    // Juste à l'arrivée du tour de P2 (t = 0 du tour) : toujours false !
    const atTurnArrival = manager.getPublicState(code)!.players.find(
      (p) => p.playerId === p2.data.player.playerId,
    )!;
    expect(atTurnArrival.hostRescueReady).toBe(false);

    const earlySkip = manager.hostSkipPlayer({
      roomCode: code,
      hostPlayerId: host.data.player.playerId,
      targetPlayerId: p2.data.player.playerId,
      turnId: played.data.publicState.turnId,
      actionId: 'skip-early',
    });
    expect(earlySkip.ok).toBe(false);
    if (!earlySkip.ok) expect(earlySkip.code).toBe(LE99_ERROR_CODES.HOST_RESCUE_NOT_READY);

    // t = +20 s puis départ d'un joueur hors tour (P3) : ne doit PAS réinitialiser le timer 25 s de P2 !
    clockMs += 20_000;
    const p3Left = manager.leaveRoom({ roomCode: code, playerId: p3.data.player.playerId });
    expect(p3Left.ok).toBe(true);

    // t = +4 s (24 s au total depuis l'arrivée du tour de P2) : encore false
    clockMs += 4_000;
    manager.sweepLifecycle();
    expect(
      manager.getPublicState(code)!.players.find((p) => p.playerId === p2.data.player.playerId)!
        .hostRescueReady,
    ).toBe(false);

    // t = +1 s (25 s exact au total depuis l'arrivée du tour de P2) : true !
    clockMs += 1_000;
    manager.sweepLifecycle();
    expect(rescueBroadcasts).toHaveLength(1);
    expect(
      manager.getPublicState(code)!.players.find((p) => p.playerId === p2.data.player.playerId)!
        .hostRescueReady,
    ).toBe(true);

    // Rejoignons pas, vérifions simplement skip sur P2 (il reste Host & P2)
    const skipped = manager.hostSkipPlayer({
      roomCode: code,
      hostPlayerId: host.data.player.playerId,
      targetPlayerId: p2.data.player.playerId,
      turnId: played.data.publicState.turnId,
      actionId: 'skip-ok',
    });
    expect(skipped.ok).toBe(true);
    if (!skipped.ok) return;
    expect(skipped.data.publicState.currentTurnPlayerId).toBe(host.data.player.playerId);

    // Idempotence actionId
    const dupSkip = manager.hostSkipPlayer({
      roomCode: code,
      hostPlayerId: host.data.player.playerId,
      targetPlayerId: p2.data.player.playerId,
      turnId: played.data.publicState.turnId,
      actionId: 'skip-ok',
    });
    expect(dupSkip.ok).toBe(false);
    if (!dupSkip.ok) expect(dupSkip.code).toBe(LE99_ERROR_CODES.DUPLICATE_ACTION);
  });

  it('transfers host automatically in lobby and playing with consistent state at callback time', () => {
    let clockMs = 4_000_000;
    const transfers: Le99HostTransferredPayload[] = [];
    const stateAtTransfer: Array<Le99PublicRoomState | null> = [];
    const manager = createRoomManager({
      now: () => clockMs,
      rng: makeDeterministicRng(44),
      onHostTransferred: (p) => {
        transfers.push(p);
        stateAtTransfer.push(manager.getPublicState(p.roomCode));
      },
    });

    // Cas 1 : lobby, coupure hôte 25 s -> transfert au plus ancien connecté
    const h1 = manager.createRoom({ pseudo: 'H1', difficulty: 'india', socketId: 's-h1' });
    if (!h1.ok) return;
    const lobbyCode = h1.data.room.roomCode;
    clockMs += 100;
    const j1 = manager.joinRoom({ roomCode: lobbyCode, pseudo: 'Oldest', socketId: 's-j1' });
    clockMs += 100;
    const j2 = manager.joinRoom({ roomCode: lobbyCode, pseudo: 'Newest', socketId: 's-j2' });
    if (!j1.ok || !j2.ok) return;

    manager.handleSocketDisconnect('s-h1');
    clockMs += LE99_HOST_TRANSFER_DELAY_MS - 1_000;
    manager.sweepLifecycle();
    expect(manager.getPublicState(lobbyCode)?.hostPlayerId).toBe(h1.data.player.playerId);

    clockMs += 1_000;
    manager.sweepLifecycle();
    expect(manager.getPublicState(lobbyCode)?.hostPlayerId).toBe(j1.data.player.playerId);
    expect(transfers).toHaveLength(1);
    expect(transfers[0]).toMatchObject({
      roomCode: lobbyCode,
      newHostPlayerId: j1.data.player.playerId,
      reason: 'disconnect_timeout',
    });

    // Cas 2 : en partie (2 joueurs restants après départ de h1), départ volontaire du nouvel hôte j1
    // -> onHostTransferred doit voir j1 retiré de playerOrder, cartes rendues et phase === 'finished' !
    const start = manager.startGame({ roomCode: lobbyCode, playerId: j1.data.player.playerId });
    expect(start.ok).toBe(true);
    if (!start.ok) return;
    const deckBeforeLeave = start.data.publicState.deckCount;
    const left = manager.leaveRoom({ roomCode: lobbyCode, playerId: j1.data.player.playerId });
    expect(left.ok).toBe(true);
    expect(manager.getPublicState(lobbyCode)?.hostPlayerId).toBe(j2.data.player.playerId);
    expect(transfers).toHaveLength(2);
    expect(transfers[1]).toMatchObject({
      roomCode: lobbyCode,
      newHostPlayerId: j2.data.player.playerId,
      reason: 'leave',
    });
    expect(stateAtTransfer[1]?.playerOrder).not.toContain(j1.data.player.playerId);
    expect(stateAtTransfer[1]?.phase).toBe('finished');
    expect(stateAtTransfer[1]?.deckCount).toBe(deckBeforeLeave + 4);
  });

  it('expires absent player at 120 s, returns 4 cards under deck, finishes if < 2 left, rejects with SESSION_EXPIRED, and emits valid room_finish', () => {
    let clockMs = 5_000_000;
    const finishes: RoomFinishTelemetryEvent[] = [];
    const graceExpirations: string[] = [];

    const manager = createRoomManager({
      now: () => clockMs,
      rng: makeDeterministicRng(55),
      onRoomFinish: (ev) => finishes.push(ev),
      onPlayerGraceExpired: (_code, playerId) => graceExpirations.push(playerId),
    });

    const host = manager.createRoom({ pseudo: 'Host', difficulty: 'nico', socketId: 's-host' });
    if (!host.ok) return;
    const code = host.data.room.roomCode;
    const p2 = manager.joinRoom({ roomCode: code, pseudo: 'Ghost', socketId: 's-ghost' });
    if (!p2.ok) return;

    const started = manager.startGame({ roomCode: code, playerId: host.data.player.playerId });
    if (!started.ok) return;
    const initialDeckCount = started.data.publicState.deckCount;

    manager.handleSocketDisconnect('s-ghost');

    // t = 119 s : encore en grâce
    clockMs += LE99_RECONNECT_GRACE_MS - 1_000;
    manager.sweepLifecycle();
    expect(graceExpirations).toHaveLength(0);
    expect(manager.getPublicState(code)?.phase).toBe('playing');

    // t = 120 s : retrait auto, +4 cartes sous la pioche, clôture auto (< 2 joueurs)
    clockMs += 1_000;
    manager.sweepLifecycle();
    expect(graceExpirations).toEqual([p2.data.player.playerId]);

    const afterState = manager.getPublicState(code)!;
    expect(afterState.phase).toBe('finished');
    expect(afterState.deckCount).toBe(initialDeckCount + 4);
    expect(afterState.players).toHaveLength(1);

    // Reconnexion tardive -> SESSION_EXPIRED terminal
    const lateReconnect = manager.reconnectPlayer({
      roomCode: code,
      reconnectToken: p2.data.player.reconnectToken,
      socketId: 's-ghost-late',
    });
    expect(lateReconnect.ok).toBe(false);
    if (!lateReconnect.ok) expect(lateReconnect.code).toBe(LE99_ERROR_CODES.SESSION_EXPIRED);

    // Télémétrie OKR-3 : playerCount doit être 2 (roundInitialPlayerCount), jamais 1 !
    expect(finishes).toHaveLength(1);
    expect(finishes[0]!.playerCount).toBe(2);
    expect(finishes[0]!.reason).toBe('grace_expired');
    const parsedFinish = telemetryEventSchema.safeParse({
      event: 'room_finish',
      timestamp: finishes[0]!.timestamp,
      gameSlug: LE99_GAME_SLUG,
      playerCount: finishes[0]!.playerCount,
      duration_s: finishes[0]!.duration_s,
    });
    expect(parsedFinish.success).toBe(true);
  });

  it('closes round with room_finish telemetry on host_kick when dropping 2 -> 1 player', () => {
    let clockMs = 6_000_000;
    const finishes: RoomFinishTelemetryEvent[] = [];
    const manager = createRoomManager({
      now: () => clockMs,
      rng: makeDeterministicRng(66),
      onRoomFinish: (ev) => finishes.push(ev),
    });

    const p1 = manager.createRoom({ pseudo: 'P1', difficulty: 'india', socketId: 's-1' });
    if (!p1.ok) return;
    const code = p1.data.room.roomCode;
    const p2 = manager.joinRoom({ roomCode: code, pseudo: 'P2', socketId: 's-2' });
    if (!p2.ok) return;

    const started = manager.startGame({ roomCode: code, playerId: p1.data.player.playerId });
    if (!started.ok) return;
    const deckBefore = started.data.publicState.deckCount;

    // Déconnecter P1 (qui a le tour 1) ; P2 devient hôte après 25 s et kick P1
    manager.handleSocketDisconnect('s-1');
    clockMs += LE99_HOST_RESCUE_DELAY_MS;
    manager.sweepLifecycle();

    const state = manager.getPublicState(code)!;
    expect(state.hostPlayerId).toBe(p2.data.player.playerId);
    expect(state.players.find((p) => p.playerId === p1.data.player.playerId)?.hostRescueReady).toBe(true);

    const kicked = manager.hostKickPlayer({
      roomCode: code,
      hostPlayerId: p2.data.player.playerId,
      targetPlayerId: p1.data.player.playerId,
      actionId: 'kick-1',
    });
    expect(kicked.ok).toBe(true);
    if (!kicked.ok) return;
    expect(kicked.data.roundFinished).toBe(true);
    expect(kicked.data.publicState.phase).toBe('finished');
    expect(kicked.data.publicState.deckCount).toBe(deckBefore + 4);

    // Ancien hôte expulsé → SESSION_EXPIRED
    const back = manager.reconnectPlayer({
      roomCode: code,
      reconnectToken: p1.data.player.reconnectToken,
      socketId: 's-1-new',
    });
    expect(back.ok).toBe(false);
    if (!back.ok) expect(back.code).toBe(LE99_ERROR_CODES.SESSION_EXPIRED);

    expect(finishes).toHaveLength(1);
    expect(finishes[0]!.playerCount).toBe(2);
    expect(finishes[0]!.reason).toBe('host_kick');
  });

  it('bounds expiredTokens, deduplicates grace_expired failed reconnect telemetry, and skips leave/kick pollution', () => {
    let clockMs = 7_000_000;
    const reconnects: RoomReconnectTelemetryEvent[] = [];
    const manager = createRoomManager({
      now: () => clockMs,
      rng: makeDeterministicRng(77),
      onRoomReconnect: (ev) => reconnects.push(ev),
    });

    const host = manager.createRoom({ pseudo: 'Host', difficulty: 'india', socketId: 's-host' });
    if (!host.ok) return;
    const code = host.data.room.roomCode;

    // 205 cycles join/leave : expiredTokens doit rester borné à 200
    let lastLeftToken = '';
    for (let i = 0; i < 205; i += 1) {
      const joined = manager.joinRoom({ roomCode: code, pseudo: `Temp${i}`, socketId: `s-temp-${i}` });
      expect(joined.ok).toBe(true);
      if (!joined.ok) return;
      lastLeftToken = joined.data.player.reconnectToken;
      expect(manager.leaveRoom({ roomCode: code, playerId: joined.data.player.playerId }).ok).toBe(true);
    }
    expect(manager.getRoom(code)!.expiredTokens.size).toBe(200);

    // Reconnexion après départ volontaire : SESSION_EXPIRED sans polluer room_reconnect
    const leftRecon = manager.reconnectPlayer({
      roomCode: code,
      reconnectToken: lastLeftToken,
      socketId: 's-after-leave',
    });
    expect(leftRecon.ok).toBe(false);
    if (!leftRecon.ok) expect(leftRecon.code).toBe(LE99_ERROR_CODES.SESSION_EXPIRED);
    expect(reconnects).toHaveLength(0);

    // Expiration de grâce 120 s : 2 tentatives successives -> 1 seul room_reconnect { success: false }
    const p2 = manager.joinRoom({ roomCode: code, pseudo: 'Ghost', socketId: 's-ghost' });
    if (!p2.ok) return;
    manager.handleSocketDisconnect('s-ghost');
    clockMs += LE99_RECONNECT_GRACE_MS;
    manager.sweepLifecycle();

    expect(
      manager.reconnectPlayer({
        roomCode: code,
        reconnectToken: p2.data.player.reconnectToken,
        socketId: 's-ghost-1',
      }).ok,
    ).toBe(false);
    expect(
      manager.reconnectPlayer({
        roomCode: code,
        reconnectToken: p2.data.player.reconnectToken,
        socketId: 's-ghost-2',
      }).ok,
    ).toBe(false);
    expect(reconnects).toHaveLength(1);
    expect(reconnects[0]!.success).toBe(false);
  });

  it('notifies host transfer on reconnect from null host and emits room_finish on room expiry while playing', () => {
    let clockMs = 8_000_000;
    const transfers: Le99HostTransferredPayload[] = [];
    const finishes: RoomFinishTelemetryEvent[] = [];
    const manager = createRoomManager({
      now: () => clockMs,
      rng: makeDeterministicRng(88),
      onHostTransferred: (p) => transfers.push(p),
      onRoomFinish: (ev) => finishes.push(ev),
    });

    const host = manager.createRoom({ pseudo: 'Host', difficulty: 'india', socketId: 's-h' });
    if (!host.ok) return;
    const code = host.data.room.roomCode;
    const p2 = manager.joinRoom({ roomCode: code, pseudo: 'Sam', socketId: 's-2' });
    const p3 = manager.joinRoom({ roomCode: code, pseudo: 'Lea', socketId: 's-3' });
    if (!p2.ok || !p3.ok) return;

    expect(manager.startGame({ roomCode: code, playerId: host.data.player.playerId }).ok).toBe(true);

    // P2 et P3 coupent puis l'hôte part -> hostPlayerId === null
    manager.handleSocketDisconnect('s-2');
    manager.handleSocketDisconnect('s-3');
    expect(manager.leaveRoom({ roomCode: code, playerId: host.data.player.playerId }).ok).toBe(true);
    expect(manager.getPublicState(code)?.hostPlayerId).toBeNull();
    expect(transfers).toHaveLength(0);

    // canReconnect ne doit ni muter disconnectedAtMs ni transférer l'hôte
    clockMs += 2_000;
    const check = manager.canReconnect({ roomCode: code, reconnectToken: p2.data.player.reconnectToken });
    expect(check.ok).toBe(true);
    expect(manager.getPublicState(code)?.hostPlayerId).toBeNull();
    expect(manager.getRoom(code)?.players.find((p) => p.playerId === p2.data.player.playerId)?.isConnected).toBe(false);

    // Reconnexion réelle de P2 -> reprise d'hôte avec notification
    const recon = manager.reconnectPlayer({
      roomCode: code,
      reconnectToken: p2.data.player.reconnectToken,
      socketId: 's-2-new',
    });
    expect(recon.ok).toBe(true);
    expect(manager.getPublicState(code)?.hostPlayerId).toBe(p2.data.player.playerId);
    expect(transfers).toHaveLength(1);
    expect(transfers[0]).toMatchObject({
      roomCode: code,
      previousHostPlayerId: null,
      newHostPlayerId: p2.data.player.playerId,
      reason: 'disconnect_timeout',
    });

    // Expiration d'inactivité pendant phase === 'playing' -> room_finish avec reason 'expired'
    clockMs += 2 * 60 * 60 * 1_000;
    manager.sweepExpiredRooms();
    expect(manager.getRoom(code)).toBeNull();
    expect(finishes).toHaveLength(1);
    expect(finishes[0]!.reason).toBe('expired');
    expect(finishes[0]!.playerCount).toBe(3);
  });
});

describe('rooms / Socket.IO integration with telemetryStore JSONL', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()?.();
    }
  });

  it('handles reconnect, multi-tab eviction, host transfer on leave, and persists JSONL telemetry', async () => {
    const tmpWebDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cdi-web-42-'));
    const tmpTelDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cdi-tel-42-'));
    await fs.writeFile(path.join(tmpWebDir, 'index.html'), '<html><body>ok</body></html>', 'utf8');

    const app = await buildApp({
      webDistDir: tmpWebDir,
      telemetryDir: tmpTelDir,
      rooms: { lifecycleIntervalMs: 100 },
    });
    await app.listen({ port: 0, host: '127.0.0.1' });
    const address = app.server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${address.port}`;

    const sockets: ClientSocket[] = [];
    cleanups.push(async () => {
      for (const s of sockets) s.disconnect();
      await app.close();
      await fs.rm(tmpWebDir, { recursive: true, force: true });
      await fs.rm(tmpTelDir, { recursive: true, force: true });
    });

    const host = await connectClient(baseUrl);
    const p2 = await connectClient(baseUrl);
    const p3 = await connectClient(baseUrl);
    sockets.push(host, p2, p3);

    const created = await emitAck<Le99SessionData>(host, LE99_CLIENT_EVENTS.CREATE_ROOM, {
      protocolVersion: LE99_PROTOCOL_VERSION,
      pseudo: 'Chloe',
      difficulty: 'india',
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const code = created.data.roomCode;

    const j2 = await emitAck<Le99SessionData>(p2, LE99_CLIENT_EVENTS.JOIN_ROOM, {
      protocolVersion: LE99_PROTOCOL_VERSION,
      roomCode: code,
      pseudo: 'Sam',
    });
    const j3 = await emitAck<Le99SessionData>(p3, LE99_CLIENT_EVENTS.JOIN_ROOM, {
      protocolVersion: LE99_PROTOCOL_VERSION,
      roomCode: code,
      pseudo: 'Lea',
    });
    expect(j2.ok && j3.ok).toBe(true);
    if (!j2.ok || !j3.ok) return;

    const p2HandPromise = waitForEvent<Le99HandPayload>(p2, LE99_SERVER_EVENTS.HAND);
    const started = await emitAck<{ ok: true }>(host, LE99_CLIENT_EVENTS.START_GAME, {
      protocolVersion: LE99_PROTOCOL_VERSION,
      roomCode: code,
    });
    expect(started.ok).toBe(true);
    const p2InitialHand = await p2HandPromise;
    expect(p2InitialHand.cards).toHaveLength(4);

    // Multi-onglets sur p2 : nouvel onglet expulse l'ancien proprement sans polluer room_reconnect
    const evictedPromise = waitForEvent<Le99SessionEvictedPayload>(p2, LE99_SERVER_EVENTS.SESSION_EVICTED);
    const p2Tab2 = await connectClient(baseUrl);
    sockets.push(p2Tab2);

    const reconAck = await emitAck<Le99ReconnectSessionData>(p2Tab2, LE99_CLIENT_EVENTS.RECONNECT, {
      protocolVersion: LE99_PROTOCOL_VERSION,
      roomCode: code,
      reconnectToken: j2.data.reconnectToken,
    });
    expect(reconAck.ok).toBe(true);
    if (!reconAck.ok) return;
    expect(reconAck.data.hand?.cards).toEqual(p2InitialHand.cards);

    const evicted = await evictedPromise;
    expect(evicted.reason).toBe('multi_tab');

    // Déconnexion réelle puis reconnexion sur p2Tab3 -> room_reconnect JSONL écrit
    const tab2Closed = new Promise<void>((resolve) => {
      p2Tab2.once('disconnect', () => resolve());
    });
    p2Tab2.disconnect();
    await tab2Closed;
    const p2Tab3 = await connectClient(baseUrl);
    sockets.push(p2Tab3);
    const realReconAck = await emitAck<Le99ReconnectSessionData>(p2Tab3, LE99_CLIENT_EVENTS.RECONNECT, {
      protocolVersion: LE99_PROTOCOL_VERSION,
      roomCode: code,
      reconnectToken: j2.data.reconnectToken,
    });
    expect(realReconAck.ok).toBe(true);
    if (!realReconAck.ok) return;
    expect(realReconAck.data.hand?.cards).toEqual(p2InitialHand.cards);

    // Départ volontaire de l'hôte -> room:host_transferred à la table
    const transferPromise = waitForEvent<Le99HostTransferredPayload>(p2Tab3, LE99_SERVER_EVENTS.HOST_TRANSFERRED);
    const left = await emitAck<{ ok: true }>(host, LE99_CLIENT_EVENTS.LEAVE_ROOM, {
      protocolVersion: LE99_PROTOCOL_VERSION,
      roomCode: code,
    });
    expect(left.ok).toBe(true);
    const transferred = await transferPromise;
    expect(transferred.reason).toBe('leave');
    expect(transferred.newHostPlayerId).toBe(j2.data.playerId);

    // Vérifier l'écriture JSONL room_reconnect (1 seule entrée issue de la vraie reconnexion)
    await vi.waitFor(async () => {
      const files = await fs.readdir(tmpTelDir);
      const jsonl = files.find((f) => f.endsWith('.jsonl'));
      expect(jsonl).toBeTruthy();
      const raw = await fs.readFile(path.join(tmpTelDir, jsonl!), 'utf8');
      const events = raw
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line) as unknown);
      const valid = events.map((ev) => telemetryEventSchema.safeParse(ev));
      expect(valid.every((v) => v.success)).toBe(true);
      expect(events.filter((e) => (e as { event?: string }).event === 'room_reconnect')).toHaveLength(1);
    });
  });
});
