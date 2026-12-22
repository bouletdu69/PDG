import {
  LE99_CLIENT_EVENTS,
  LE99_PROTOCOL_VERSION,
  LE99_SERVER_EVENTS,
  type Le99Ack,
  type Le99Difficulty,
  type Le99ErrorEnvelope,
  type Le99ExpiryWarningPayload,
  type Le99HandPayload,
  type Le99JackChoice,
  type Le99PublicRoomState,
  type Le99RoomExpiredPayload,
  type Le99ScoreContestedPayload,
  type Le99SessionData,
} from '@cdi/shared/le99-client';
import { io, type Socket } from 'socket.io-client';

export interface Le99RoomClientHandlers {
  onState?: (state: Le99PublicRoomState) => void;
  onHand?: (hand: Le99HandPayload) => void;
  onScoreContested?: (payload: Le99ScoreContestedPayload) => void;
  onExpiryWarning?: (payload: Le99ExpiryWarningPayload) => void;
  onRoomExpired?: (payload: Le99RoomExpiredPayload) => void;
  onRoomError?: (payload: Le99ErrorEnvelope) => void;
  onConnectError?: () => void;
  onDisconnect?: () => void;
}

export interface Le99RoomClient {
  createRoom(pseudo: string, difficulty: Le99Difficulty): Promise<Le99Ack<Le99SessionData>>;
  joinRoom(roomCode: string, pseudo: string): Promise<Le99Ack<Le99SessionData>>;
  leaveRoom(roomCode: string): Promise<Le99Ack<{ ok: true }>>;
  setDifficulty(roomCode: string, difficulty: Le99Difficulty): Promise<Le99Ack<{ ok: true }>>;
  startGame(roomCode: string): Promise<Le99Ack<{ ok: true }>>;
  restartGame(roomCode: string): Promise<Le99Ack<{ ok: true }>>;
  playCard(input: {
    roomCode: string;
    turnId: number;
    actionId: string;
    cardId: string;
    jackChoice?: Le99JackChoice;
  }): Promise<Le99Ack<{ ok: true }>>;
  contestScore(roomCode: string, actionId: string): Promise<Le99Ack<{ ok: true }>>;
  disconnect(): void;
}

function emitWithAck<T>(
  socket: Socket,
  event: string,
  payload: unknown,
  timeoutMs = 8000,
): Promise<Le99Ack<T>> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (response: Le99Ack<T>) => {
      if (settled) return;
      settled = true;
      globalThis.clearTimeout(timer);
      socket.off('connect_error', onConnectError);
      socket.off('disconnect', onDisconnect);
      resolve(response);
    };
    const onConnectError = () => {
      finish({
        ok: false,
        error: {
          code: 'INVALID_PAYLOAD',
          message: 'Connexion temps réel impossible pour le moment.',
        },
      });
    };
    const onDisconnect = () => {
      finish({
        ok: false,
        error: {
          code: 'INVALID_PAYLOAD',
          message: 'Connexion temps réel interrompue. Réessaie.',
        },
      });
    };
    const timer = globalThis.setTimeout(() => {
      finish({
        ok: false,
        error: {
          code: 'INVALID_PAYLOAD',
          message: 'Le serveur met trop de temps à répondre. Réessaie.',
        },
      });
    }, timeoutMs);

    socket.once('connect_error', onConnectError);
    socket.once('disconnect', onDisconnect);

    socket.emit(event, payload, (response: Le99Ack<T>) => {
      finish(response);
    });
  });
}

export function createLe99RoomClient(handlers: Le99RoomClientHandlers = {}): Le99RoomClient {
  const socket: Socket = io({
    path: '/socket.io',
    transports: ['websocket', 'polling'],
    withCredentials: true,
    reconnection: false,
    timeout: 8000,
  });

  if (handlers.onState) {
    socket.on(LE99_SERVER_EVENTS.ROOM_STATE, handlers.onState);
  }
  if (handlers.onHand) {
    socket.on(LE99_SERVER_EVENTS.HAND, handlers.onHand);
  }
  if (handlers.onScoreContested) {
    socket.on(LE99_SERVER_EVENTS.SCORE_CONTESTED, handlers.onScoreContested);
  }
  if (handlers.onExpiryWarning) {
    socket.on(LE99_SERVER_EVENTS.EXPIRY_WARNING, handlers.onExpiryWarning);
  }
  if (handlers.onRoomExpired) {
    socket.on(LE99_SERVER_EVENTS.ROOM_EXPIRED, handlers.onRoomExpired);
  }
  if (handlers.onRoomError) {
    socket.on(LE99_SERVER_EVENTS.ROOM_ERROR, handlers.onRoomError);
  }
  if (handlers.onConnectError) {
    socket.on('connect_error', handlers.onConnectError);
  }
  if (handlers.onDisconnect) {
    socket.on('disconnect', handlers.onDisconnect);
  }

  return {
    createRoom: (pseudo, difficulty) =>
      emitWithAck<Le99SessionData>(socket, LE99_CLIENT_EVENTS.CREATE_ROOM, {
        protocolVersion: LE99_PROTOCOL_VERSION,
        pseudo,
        difficulty,
      }),
    joinRoom: (roomCode, pseudo) =>
      emitWithAck<Le99SessionData>(socket, LE99_CLIENT_EVENTS.JOIN_ROOM, {
        protocolVersion: LE99_PROTOCOL_VERSION,
        roomCode,
        pseudo,
      }),
    leaveRoom: (roomCode) =>
      emitWithAck<{ ok: true }>(socket, LE99_CLIENT_EVENTS.LEAVE_ROOM, {
        protocolVersion: LE99_PROTOCOL_VERSION,
        roomCode,
      }),
    setDifficulty: (roomCode, difficulty) =>
      emitWithAck<{ ok: true }>(socket, LE99_CLIENT_EVENTS.SET_DIFFICULTY, {
        protocolVersion: LE99_PROTOCOL_VERSION,
        roomCode,
        difficulty,
      }),
    startGame: (roomCode) =>
      emitWithAck<{ ok: true }>(socket, LE99_CLIENT_EVENTS.START_GAME, {
        protocolVersion: LE99_PROTOCOL_VERSION,
        roomCode,
      }),
    restartGame: (roomCode) =>
      emitWithAck<{ ok: true }>(socket, LE99_CLIENT_EVENTS.RESTART_GAME, {
        protocolVersion: LE99_PROTOCOL_VERSION,
        roomCode,
      }),
    playCard: ({ roomCode, turnId, actionId, cardId, jackChoice }) =>
      emitWithAck<{ ok: true }>(socket, LE99_CLIENT_EVENTS.PLAY_CARD, {
        protocolVersion: LE99_PROTOCOL_VERSION,
        roomCode,
        turnId,
        actionId,
        cardId,
        ...(jackChoice !== undefined ? { jackChoice } : {}),
      }),
    contestScore: (roomCode, actionId) =>
      emitWithAck<{ ok: true }>(socket, LE99_CLIENT_EVENTS.CONTEST_SCORE, {
        protocolVersion: LE99_PROTOCOL_VERSION,
        roomCode,
        actionId,
      }),
    disconnect: () => {
      socket.removeAllListeners();
      socket.disconnect();
    },
  };
}
