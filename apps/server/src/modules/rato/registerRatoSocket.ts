import crypto from 'node:crypto';
import {
  RATO_MAX_PLAYERS,
  RATO_MIN_PLAYERS,
  RATO_ROOM_CODE_LENGTH,
  addRatoPlayer,
  createRatoGame,
  nextRatoRound,
  pickRatoTieWinner,
  playRatoCards,
  removeRatoPlayer,
  type RatoAck,
  type RatoGame,
  type RatoRoomView,
  type RatoSession,
} from '@cdi/shared/games';
import {
  LE99_ROOM_CODE_ALPHABET,
  le99PlayerIdSchema,
  le99PseudoSchema,
  le99ReconnectTokenSchema,
  le99RoomCodeSchema,
} from '@cdi/shared/le99';
import type { FastifyInstance } from 'fastify';
import type { Server, Socket } from 'socket.io';
import { createRoomRateLimiter } from '../rooms/rateLimiter.js';
import { resolveClientIp } from '../rooms/registerRoomsSocket.js';

const MAX_ROOMS = 50;
const MINUTE = 60_000;
const INACTIVITY_MS = 45 * MINUTE;

export interface RatoModuleOptions {
  /** Délai avant de retirer un joueur déconnecté, pour ne pas bloquer la table. */
  readonly graceMs?: number;
  readonly sweepIntervalMs?: number;
}

interface RatoSeat {
  readonly id: string;
  readonly pseudo: string;
  readonly token: string;
  socketId: string | null;
  offlineSinceMs: number;
}

interface RatoRoom {
  readonly code: string;
  readonly seats: RatoSeat[];
  hostId: string;
  game: RatoGame | null;
  touchedAtMs: number;
}

const fail = (code: string, message: string): RatoAck<never> => ({ ok: false, code, message });
const DONE: RatoAck = { ok: true, data: null };

function field(payload: unknown, key: string): unknown {
  return payload && typeof payload === 'object'
    ? (payload as Record<string, unknown>)[key]
    : undefined;
}

function isSameToken(a: string, b: string): boolean {
  const hash = (value: string) => crypto.createHash('sha256').update(value).digest();
  return crypto.timingSafeEqual(hash(a), hash(b));
}

/** Liste blanche : la main des autres et leurs choix en cours ne sortent jamais d'ici. */
function projectView(room: RatoRoom, seat: RatoSeat): RatoRoomView {
  const { game } = room;
  const isRevealed = game !== null && game.step !== 'choose';
  return {
    roomCode: room.code,
    phase: game ? 'playing' : 'waiting',
    you: seat.id,
    hostId: room.hostId,
    players: room.seats.map((entry) => ({
      id: entry.id,
      pseudo: entry.pseudo,
      isConnected: entry.socketId !== null,
      hasPlayed: Boolean(game?.plays[entry.id]),
      given: game?.given[entry.id] ?? 0,
    })),
    step: game?.step ?? 'choose',
    turn: game?.turn ?? 0,
    trumps: game?.trumps ?? [],
    hand: game?.hands[seat.id] ?? [],
    played: game?.plays[seat.id] ?? null,
    plays: isRevealed ? game.plays : null,
    tied: game?.tied ?? [],
    winner: game?.winner ?? null,
  };
}

/** Salons du rato, en mémoire et isolés de ceux du 99 par leur propre espace Socket.IO. */
export function registerRatoSocket(
  app: FastifyInstance,
  io: Server,
  options: RatoModuleOptions = {},
): void {
  const graceMs = options.graceMs ?? 2 * MINUTE;
  const nsp = io.of('/rato');
  const rooms = new Map<string, RatoRoom>();
  const seatBySocket = new Map<string, { readonly room: RatoRoom; readonly seat: RatoSeat }>();
  const limiter = createRoomRateLimiter();

  function broadcast(room: RatoRoom): void {
    for (const seat of room.seats) {
      if (seat.socketId) nsp.to(seat.socketId).emit('state', projectView(room, seat));
    }
  }

  /** L'hôte doit être joignable : lui seul lance la partie et retire un absent. */
  function ensureHost(room: RatoRoom): void {
    if (room.seats.some((seat) => seat.id === room.hostId && seat.socketId)) return;
    const next = room.seats.find((seat) => seat.socketId) ?? room.seats[0];
    if (next) room.hostId = next.id;
  }

  function removeSeat(room: RatoRoom, seat: RatoSeat): void {
    const index = room.seats.indexOf(seat);
    if (index === -1) return;
    room.seats.splice(index, 1);
    if (seat.socketId) seatBySocket.delete(seat.socketId);
    if (room.seats.length === 0) {
      rooms.delete(room.code);
      return;
    }
    if (room.game) {
      room.game =
        room.seats.length < RATO_MIN_PLAYERS ? null : removeRatoPlayer(room.game, seat.id);
    }
    ensureHost(room);
    broadcast(room);
  }

  function sitDown(room: RatoRoom, seat: RatoSeat, socket: Socket): RatoAck<RatoSession> {
    seat.socketId = socket.id;
    seatBySocket.set(socket.id, { room, seat });
    room.touchedAtMs = Date.now();
    ensureHost(room);
    broadcast(room);
    return { ok: true, data: { roomCode: room.code, token: seat.token, pseudo: seat.pseudo } };
  }

  function leaveCurrent(socket: Socket): void {
    const current = seatBySocket.get(socket.id);
    if (current) removeSeat(current.room, current.seat);
  }

  function createSeat(room: RatoRoom, pseudo: string): RatoSeat {
    const taken = new Set(room.seats.map((seat) => seat.pseudo.toLowerCase()));
    let name = pseudo;
    for (let suffix = 2; taken.has(name.toLowerCase()); suffix += 1) {
      name = `${pseudo.slice(0, 13)} ${suffix}`;
    }
    const seat: RatoSeat = {
      id: crypto.randomUUID(),
      pseudo: name,
      token: crypto.randomBytes(24).toString('base64url'),
      socketId: null,
      offlineSinceMs: 0,
    };
    room.seats.push(seat);
    return seat;
  }

  function createCode(): string {
    for (;;) {
      const code = Array.from(
        { length: RATO_ROOM_CODE_LENGTH },
        () => LE99_ROOM_CODE_ALPHABET[crypto.randomInt(LE99_ROOM_CODE_ALPHABET.length)],
      ).join('');
      if (!rooms.has(code)) return code;
    }
  }

  function enter(socket: Socket, payload: unknown, isCreate: boolean): RatoAck<RatoSession> {
    const pseudo = le99PseudoSchema.safeParse(field(payload, 'pseudo'));
    if (!pseudo.success) {
      return fail('INVALID_PSEUDO', 'Ton pseudo doit faire entre 2 et 16 caractères.');
    }
    if (isCreate) {
      leaveCurrent(socket);
      if (rooms.size >= MAX_ROOMS) {
        return fail('FULL', 'La taverne est pleine pour le moment. Réessaie plus tard.');
      }
      const room: RatoRoom = {
        code: createCode(),
        seats: [],
        hostId: '',
        game: null,
        touchedAtMs: Date.now(),
      };
      rooms.set(room.code, room);
      return sitDown(room, createSeat(room, pseudo.data), socket);
    }
    const code = le99RoomCodeSchema.safeParse(field(payload, 'roomCode'));
    const room = code.success ? rooms.get(code.data) : undefined;
    if (!room) return fail('ROOM_NOT_FOUND', "Ce salon n'est plus actif.");
    if (seatBySocket.get(socket.id)?.room === room) {
      return fail('ALREADY_IN', 'Tu es déjà dans ce salon.');
    }
    if (room.seats.length >= RATO_MAX_PLAYERS) {
      return fail('FULL', `Ce salon est complet (${RATO_MAX_PLAYERS} joueurs max).`);
    }
    leaveCurrent(socket);
    const seat = createSeat(room, pseudo.data);
    if (room.game) room.game = addRatoPlayer(room.game, seat.id);
    return sitDown(room, seat, socket);
  }

  function resume(socket: Socket, payload: unknown): RatoAck<RatoSession> {
    const code = le99RoomCodeSchema.safeParse(field(payload, 'roomCode'));
    const token = le99ReconnectTokenSchema.safeParse(field(payload, 'token'));
    const room = code.success ? rooms.get(code.data) : undefined;
    if (!room) return fail('ROOM_NOT_FOUND', "Ce salon n'est plus actif.");
    const seat = token.success
      ? room.seats.find((entry) => isSameToken(entry.token, token.data))
      : undefined;
    if (!seat) return fail('SESSION_EXPIRED', "Tu n'es plus dans ce salon. Rejoins-le.");
    const current = seatBySocket.get(socket.id);
    if (current && current.seat !== seat) leaveCurrent(socket);
    if (seat.socketId && seat.socketId !== socket.id) {
      seatBySocket.delete(seat.socketId);
      nsp.to(seat.socketId).emit('evicted');
    }
    return sitDown(room, seat, socket);
  }

  /** Coup de jeu : `null` si l'action n'est plus possible. */
  function act(game: RatoGame, seat: RatoSeat, type: string, payload: unknown): RatoGame | null {
    if (field(payload, 'turn') !== game.turn) return null;
    if (type === 'next') return nextRatoRound(game);
    if (type === 'tie') {
      const winner = le99PlayerIdSchema.safeParse(field(payload, 'playerId'));
      return winner.success ? pickRatoTieWinner(game, winner.data) : null;
    }
    const cardIds = field(payload, 'cardIds');
    return Array.isArray(cardIds) &&
      cardIds.length <= 3 &&
      cardIds.every((id): id is string => typeof id === 'string')
      ? playRatoCards(game, seat.id, cardIds)
      : null;
  }

  nsp.on('connection', (socket) => {
    const ip = resolveClientIp(socket);
    const on = (
      event: string,
      max: number,
      run: (payload: unknown) => RatoAck | RatoAck<RatoSession>,
    ) =>
      socket.on(event, (payload: unknown, ack?: unknown) => {
        const response = limiter.consume(event, ip, { max, windowMs: MINUTE })
          ? run(payload)
          : fail('RATE_LIMIT', 'Trop de tentatives. Réessaie dans un instant.');
        if (typeof ack === 'function') ack(response);
      });

    on('create', 12, (payload) => enter(socket, payload, true));
    on('join', 40, (payload) => enter(socket, payload, false));
    on('resume', 200, (payload) => resume(socket, payload));
    on('leave', 60, () => {
      leaveCurrent(socket);
      return DONE;
    });
    on('start', 60, () => {
      const current = seatBySocket.get(socket.id);
      if (!current || current.room.game) return fail('STALE', 'La partie est déjà lancée.');
      const { room, seat } = current;
      if (room.hostId !== seat.id) return fail('NOT_HOST', "Seul l'hôte peut lancer la partie.");
      if (room.seats.filter((entry) => entry.socketId).length < RATO_MIN_PLAYERS) {
        return fail('NOT_ENOUGH', `Il faut au moins ${RATO_MIN_PLAYERS} joueurs.`);
      }
      room.game = createRatoGame(room.seats.map((entry) => entry.id));
      room.touchedAtMs = Date.now();
      broadcast(room);
      return DONE;
    });
    on('kick', 60, (payload) => {
      const current = seatBySocket.get(socket.id);
      if (!current || current.room.hostId !== current.seat.id) {
        return fail('NOT_HOST', "Seul l'hôte peut retirer un joueur.");
      }
      const target = current.room.seats.find((seat) => seat.id === field(payload, 'playerId'));
      if (!target || target.socketId) return fail('STALE', 'Ce joueur est de retour.');
      removeSeat(current.room, target);
      return DONE;
    });
    for (const type of ['play', 'tie', 'next']) {
      on(type, 600, (payload) => {
        const current = seatBySocket.get(socket.id);
        if (!current?.room.game) return fail('STALE', "La partie n'est pas en cours.");
        const next = act(current.room.game, current.seat, type, payload);
        if (!next) return fail('STALE', 'La table a déjà avancé.');
        current.room.game = next;
        current.room.touchedAtMs = Date.now();
        broadcast(current.room);
        return DONE;
      });
    }

    socket.on('disconnect', () => {
      const current = seatBySocket.get(socket.id);
      seatBySocket.delete(socket.id);
      if (!current || current.seat.socketId !== socket.id) return;
      current.seat.socketId = null;
      current.seat.offlineSinceMs = Date.now();
      ensureHost(current.room);
      broadcast(current.room);
    });
  });

  const sweep = setInterval(() => {
    const now = Date.now();
    limiter.prune();
    for (const room of [...rooms.values()]) {
      if (now - room.touchedAtMs > INACTIVITY_MS) {
        for (const seat of room.seats) {
          if (!seat.socketId) continue;
          seatBySocket.delete(seat.socketId);
          nsp.to(seat.socketId).emit('closed');
        }
        rooms.delete(room.code);
        continue;
      }
      for (const seat of [...room.seats]) {
        if (!seat.socketId && now - seat.offlineSinceMs > graceMs) removeSeat(room, seat);
      }
    }
  }, options.sweepIntervalMs ?? 5_000);
  sweep.unref();
  app.addHook('onClose', async () => clearInterval(sweep));
}
