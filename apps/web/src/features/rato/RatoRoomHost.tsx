import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  RATO_GAME_SLUG,
  type RatoAck,
  type RatoRoomView,
  type RatoSession,
} from '@cdi/shared/games';
import type { GameSessionInput } from '@cdi/shared/session-client';
import { io, type Socket } from 'socket.io-client';
import { buildRatoSession, updateRatoTally, type RatoTally } from './ratoTally.js';
import { ArrowLeftIcon, QrCodeIcon } from '../../components/Icons.js';
import { flushTelemetryBuffer, recordGameLaunch } from '../../lib/telemetry.js';
import {
  clearRoomToken,
  readLastGuestPseudo,
  readRoomToken,
  saveLastGuestPseudo,
  saveRoomToken,
} from '../le99/roomStorage.js';
import { acquireActiveGameLock } from '../pwa/activeGameRegistry.js';
import { PRIMARY_BTN, SECONDARY_BTN } from '../tabletop/boardStyles.js';
import { RatoRoomScreen, type RatoAction } from './RatoRoomView.js';

export interface RatoRoomHostProps {
  /** `null` pour créer un salon, sinon le code de `/room/:code`. */
  roomCode: string | null;
  authenticatedPseudo?: string | null;
  /** Sans compte, l'archivage est ignoré par le profil. */
  onArchiveSession?: (session: GameSessionInput) => Promise<unknown> | unknown;
  onRoomCreated: (roomCode: string) => void;
  onExitHome: () => void;
}

const NO_NETWORK = 'Connexion impossible pour le moment. Réessaie.';

export function RatoRoomHost({
  roomCode,
  authenticatedPseudo = null,
  onArchiveSession,
  onRoomCreated,
  onExitHome,
}: RatoRoomHostProps) {
  const [pseudo, setPseudo] = useState(
    () => authenticatedPseudo?.trim() || readLastGuestPseudo() || '',
  );
  const [view, setView] = useState<RatoRoomView | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const tallyRef = useRef<RatoTally | null>(null);
  const onArchiveRef = useRef(onArchiveSession);
  onArchiveRef.current = onArchiveSession;
  const sessionRef = useRef<{ roomCode: string; token: string } | null>(null);

  const send = useCallback(
    async <T,>(event: string, payload: Record<string, unknown> = {}): Promise<RatoAck<T>> => {
      try {
        const socket = socketRef.current;
        // Créer ou rejoindre peut attendre la connexion ; un coup, non : il partirait sans sa place.
        const canWait = event === 'create' || event === 'join';
        if (!socket || (!socket.connected && !canWait)) throw new Error('offline');
        return (await socket.timeout(6000).emitWithAck(event, payload)) as RatoAck<T>;
      } catch {
        return { ok: false, code: 'TRANSPORT', message: NO_NETWORK };
      }
    },
    [],
  );

  /** Le rato n'a pas de fin : la partie s'archive quand la table se vide ou qu'on la quitte. */
  const archiveTable = useCallback(() => {
    const session = tallyRef.current && buildRatoSession(tallyRef.current, Date.now());
    tallyRef.current = null;
    if (session) void onArchiveRef.current?.(session);
  }, []);

  const forgetSession = useCallback((message: string | null) => {
    archiveTable();
    if (sessionRef.current) clearRoomToken(sessionRef.current.roomCode);
    sessionRef.current = null;
    setView(null);
    setError(message);
  }, [archiveTable]);

  /** Reprend sa place après une coupure, un écran verrouillé ou un rechargement. */
  const resume = useCallback(async () => {
    const session = sessionRef.current;
    if (!session) {
      setIsOnline(true);
      return;
    }
    const response = await send<RatoSession>('resume', session);
    if (sessionRef.current !== session) return;
    if (!response.ok && (response.code === 'TRANSPORT' || response.code === 'RATE_LIMIT')) {
      // Une nouvelle connexion relancera `resume` ; sinon on réessaie sur celle-ci.
      if (socketRef.current?.connected) window.setTimeout(() => void resumeRef.current(), 1500);
      return;
    }
    setIsOnline(true);
    if (response.ok) setError(null);
    else forgetSession(response.message);
  }, [send, forgetSession]);

  const resumeRef = useRef(resume);
  resumeRef.current = resume;

  useEffect(() => {
    const socket = io('/rato', {
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      reconnectionDelay: 400,
      reconnectionDelayMax: 3000,
      timeout: 8000,
    });
    socketRef.current = socket;
    socket.on('connect', () => void resume());
    socket.on('disconnect', () => setIsOnline(false));
    socket.on('connect_error', () => setIsOnline(false));
    socket.on('state', (next: RatoRoomView) => {
      if (sessionRef.current && sessionRef.current.roomCode !== next.roomCode) return;
      if (next.phase === 'playing') {
        tallyRef.current = updateRatoTally(tallyRef.current, next, Date.now());
      } else {
        archiveTable();
      }
      setView(next);
    });
    socket.on('evicted', () => {
      // L'autre onglet garde le jeton : on ne l'efface pas.
      tallyRef.current = null;
      sessionRef.current = null;
      setView(null);
      setError('Ta partie continue dans un autre onglet.');
    });
    socket.on('closed', () => forgetSession("Ce salon n'est plus actif."));
    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [resume, forgetSession, archiveTable]);

  useEffect(() => {
    if (!roomCode || sessionRef.current?.roomCode === roomCode) return;
    archiveTable();
    const hadSeat = sessionRef.current !== null;
    const stored = readRoomToken(roomCode);
    sessionRef.current = stored ? { roomCode, token: stored.token } : null;
    setView(null);
    // En changeant de salon, on coupe la place de l'ancien ; `connect` relance `resume`.
    if (hadSeat) socketRef.current?.disconnect().connect();
    else if (socketRef.current?.connected) void resume();
  }, [roomCode, resume, archiveTable]);

  const isSeated = view !== null;
  const isPlaying = view?.phase === 'playing';
  useEffect(() => (isSeated ? acquireActiveGameLock() : undefined), [isSeated]);
  useEffect(() => {
    if (!isPlaying) return;
    recordGameLaunch({ gameSlug: RATO_GAME_SLUG, zone: 'table_de_jeu', mode: 'jouable_multi' });
    void flushTelemetryBuffer();
  }, [isPlaying]);

  const handleEnter = async (event: FormEvent) => {
    event.preventDefault();
    setIsBusy(true);
    setError(null);
    const response = await send<RatoSession>(
      roomCode ? 'join' : 'create',
      roomCode ? { roomCode, pseudo } : { pseudo },
    );
    setIsBusy(false);
    if (!response.ok) {
      setError(response.message);
      return;
    }
    const { data } = response;
    sessionRef.current = { roomCode: data.roomCode, token: data.token };
    saveRoomToken(data.roomCode, { token: data.token, playerId: '', pseudo: data.pseudo });
    saveLastGuestPseudo(pseudo);
    if (!roomCode) onRoomCreated(data.roomCode);
  };

  const handleAction = async (action: RatoAction, payload?: Record<string, unknown>) => {
    const response = await send(action, payload);
    // `STALE` : quelqu'un a été plus rapide, l'écran est déjà à jour.
    setError(response.ok || response.code === 'STALE' ? null : response.message);
  };

  const handleLeave = async () => {
    if (socketRef.current?.connected) await send('leave');
    forgetSession(null);
    onExitHome();
  };

  if (view) {
    return (
      <RatoRoomScreen
        view={view}
        isOnline={isOnline}
        error={error}
        onAction={(action, payload) => void handleAction(action, payload)}
        onLeave={() => void handleLeave()}
      />
    );
  }

  return (
    <section
      aria-labelledby="rato-entry-title"
      className="cel-outline-drawer my-auto flex flex-col gap-4 rounded-[22px] bg-surface-slate p-5 text-ink-light"
    >
      <h1 id="rato-entry-title" className="font-display text-[22px] font-black uppercase">
        {roomCode ? `Le rato : rejoindre ${roomCode}` : 'Le rato : créer un salon'}
      </h1>
      <p className="text-[15px] font-medium text-ink-muted">
        Chacun joue sur son téléphone, sans compte. Choisis ton pseudo.
      </p>
      <form onSubmit={(event) => void handleEnter(event)} className="flex flex-col gap-3">
        <label htmlFor="rato-pseudo" className="font-display text-[14px] font-extrabold">
          Pseudo
        </label>
        <input
          id="rato-pseudo"
          type="text"
          minLength={2}
          maxLength={16}
          required
          autoComplete="nickname"
          value={pseudo}
          onChange={(event) => setPseudo(event.target.value)}
          placeholder="Ex. Sam"
          className="h-12 rounded-[12px] border-[2.5px] border-ink-outline bg-surface-night px-3 font-body text-[16px] font-semibold text-ink-light placeholder:text-ink-muted/60"
        />
        {error ? (
          <p
            role="alert"
            className="cel-outline-sm rounded-[12px] bg-diff-nico px-3 py-2 text-[14px] font-semibold text-white"
          >
            {error}
          </p>
        ) : null}
        <button type="submit" disabled={isBusy} className={PRIMARY_BTN}>
          <QrCodeIcon size={18} />
          <span>{isBusy ? 'Connexion…' : roomCode ? 'Entrer dans le salon' : 'Créer un salon QR'}</span>
        </button>
        <button type="button" onClick={onExitHome} className={SECONDARY_BTN}>
          <ArrowLeftIcon size={16} />
          <span>Retour à la Taverne</span>
        </button>
      </form>
    </section>
  );
}
