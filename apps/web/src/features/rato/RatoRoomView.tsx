import { useState } from 'react';
import {
  RATO_MIN_PLAYERS,
  isRatoHandBlocked,
  sumRatoCards,
  type RatoRoomPlayer,
  type RatoRoomView as RoomView,
} from '@cdi/shared/games';
import { GameShell } from '../../components/GameShell.js';
import {
  ArrowLeftIcon,
  CardsIcon,
  CheckIcon,
  CrownIcon,
  NoEntryIcon,
  PlayIcon,
  QrCodeIcon,
} from '../../components/Icons.js';
import { QrCodeCard } from '../le99/QrCodeCard.js';
import { PRIMARY_BTN, SECONDARY_BTN } from '../tabletop/boardStyles.js';
import { PlayingCardView } from '../tabletop/PlayingCardView.js';
import { CardChips, PickableHand } from '../tabletop/SecretCards.js';

export type RatoAction = 'start' | 'play' | 'tie' | 'next' | 'kick';

export interface RatoRoomScreenProps {
  view: RoomView;
  isOnline: boolean;
  error: string | null;
  onAction: (action: RatoAction, payload?: Record<string, unknown>) => void;
  onLeave: () => void;
}

const sipsText = (count: number) => `${count} gorgée${count > 1 ? 's' : ''}`;

function InviteCard({ roomCode }: { roomCode: string }) {
  const path = `/room/${roomCode}`;
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  return <QrCodeCard roomCode={roomCode} shareUrl={`${origin}${path}`} />;
}

function Notice({ isOnline, error }: { isOnline: boolean; error: string | null }) {
  const message = isOnline ? error : 'Connexion perdue. On te remet à table…';
  return message ? (
    <p
      role="alert"
      className="cel-outline-sm rounded-[12px] bg-surface-slate-hi px-3 py-2.5 text-center text-[14px] font-bold text-ink-light"
    >
      {message}
    </p>
  ) : null;
}

/** Joueurs du salon ; l'hôte peut retirer un absent pour ne pas bloquer la table. */
function PlayerList({ view, onAction }: Pick<RatoRoomScreenProps, 'view' | 'onAction'>) {
  const isPlaying = view.phase === 'playing';
  const getStatus = (player: RatoRoomPlayer): string => {
    if (!player.isConnected) return 'absent';
    if (!isPlaying) return 'prêt';
    if (view.step === 'choose') return player.hasPlayed ? 'a validé' : 'choisit…';
    return `${player.given} données`;
  };
  return (
    <ul
      aria-label="Joueurs du salon"
      className="cel-outline-sm m-0 flex list-none flex-col gap-1 rounded-[14px] bg-surface-slate p-2.5"
    >
      {view.players.map((player) => (
        <li key={player.id} className="flex min-h-9 items-center justify-between gap-2 px-1.5">
          <span className="flex min-w-0 items-center gap-1.5 font-display text-[15px] font-extrabold text-ink-light">
            <span className="truncate">{player.pseudo}</span>
            {player.id === view.you ? <span className="text-ink-muted">(toi)</span> : null}
            {player.id === view.hostId ? (
              <CrownIcon size={15} className="shrink-0 text-primary-amber" />
            ) : null}
          </span>
          {!player.isConnected && view.you === view.hostId ? (
            <button
              type="button"
              onClick={() => onAction('kick', { playerId: player.id })}
              className="cel-outline-sm cel-press min-h-[48px] cursor-pointer rounded-[10px] bg-surface-slate-hi px-3 font-display text-[13px] font-extrabold text-ink-light"
            >
              Retirer
            </button>
          ) : (
            <span className="shrink-0 font-mono text-[12px] font-bold text-primary-amber tabular-nums">
              {getStatus(player)}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

function HandPicker({ view, onAction }: Pick<RatoRoomScreenProps, 'view' | 'onAction'>) {
  const [picked, setPicked] = useState<readonly string[]>([]);
  const pot = sumRatoCards(view.trumps);
  const total = sumRatoCards(view.hand.filter((card) => picked.includes(card.id)));
  const isBlocked = isRatoHandBlocked(view.hand, pot);
  const isTooHigh = total > pot;
  return (
    <>
      <PickableHand hand={view.hand} picked={picked} onChange={setPicked} />
      <p aria-live="polite" className="text-center text-[15px] font-extrabold text-ink-light">
        {isBlocked
          ? 'Toutes tes cartes dépassent l’atout.'
          : picked.length === 0
            ? 'Touche les cartes que tu joues.'
            : isTooHigh
              ? `${total} : trop haut, il faut ${pot} au maximum.`
              : `${total} sur ${pot}`}
      </p>
      {isBlocked ? (
        <button
          type="button"
          onClick={() => onAction('play', { turn: view.turn, cardIds: [] })}
          className={PRIMARY_BTN}
        >
          <NoEntryIcon size={24} />
          <span>Impossible de jouer</span>
        </button>
      ) : (
        <button
          type="button"
          disabled={picked.length === 0 || isTooHigh}
          onClick={() => onAction('play', { turn: view.turn, cardIds: picked })}
          className={PRIMARY_BTN}
        >
          <CheckIcon size={18} />
          <span>Valider</span>
        </button>
      )}
    </>
  );
}

function RevealedPlays({ view }: { view: RoomView }) {
  return (
    <ul aria-label="Cartes jouées" className="m-0 flex list-none flex-col gap-2 p-0">
      {view.players.map((player) => {
        const cards = view.plays?.[player.id];
        if (!cards) return null;
        return (
          <li
            key={player.id}
            className={`flex items-center justify-between gap-2 rounded-[12px] px-2.5 py-2 ${
              player.id === view.winner ? 'bg-diff-souka' : 'bg-surface-night/60'
            }`}
          >
            <span className="min-w-0 truncate font-display text-[15px] font-extrabold text-ink-light">
              {player.pseudo}
            </span>
            {cards.length > 0 ? (
              <span className="flex shrink-0 items-center gap-1.5">
                <CardChips cards={cards} />
                <span className="min-w-7 text-right font-mono text-[15px] font-bold text-primary-amber tabular-nums">
                  {sumRatoCards(cards)}
                </span>
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-[14px] font-bold text-ink-light">
                <NoEntryIcon size={20} /> impossible
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Lobby({ view, isOnline, error, onAction, onLeave }: RatoRoomScreenProps) {
  const isHost = view.you === view.hostId;
  const missing = RATO_MIN_PLAYERS - view.players.filter((player) => player.isConnected).length;
  return (
    <section
      aria-labelledby="rato-lobby-title"
      className="cel-outline-drawer flex flex-col gap-3.5 rounded-[22px] bg-surface-slate p-4 text-ink-light"
    >
      <h1 id="rato-lobby-title" className="font-display text-[22px] font-black uppercase">
        Salon du rato
      </h1>
      <Notice isOnline={isOnline} error={error} />
      <InviteCard roomCode={view.roomCode} />
      <PlayerList view={view} onAction={onAction} />
      {isHost ? (
        <button
          type="button"
          disabled={missing > 0 || !isOnline}
          onClick={() => onAction('start')}
          className={PRIMARY_BTN}
        >
          <PlayIcon size={18} />
          <span>{missing > 0 ? 'Il faut être au moins 2' : 'Lancer la partie'}</span>
        </button>
      ) : (
        <p className="text-center text-[15px] font-semibold text-ink-muted">
          L’hôte va lancer la partie.
        </p>
      )}
      <button type="button" onClick={onLeave} className={SECONDARY_BTN}>
        <ArrowLeftIcon size={16} />
        <span>Quitter le salon</span>
      </button>
    </section>
  );
}

function Table({ view, isOnline, error, onAction, onLeave }: RatoRoomScreenProps) {
  const [isInviting, setIsInviting] = useState(false);
  const pot = sumRatoCards(view.trumps);
  const winner = view.players.find((player) => player.id === view.winner);
  const waiting = view.players.filter((player) => !player.hasPlayed);
  const isChoosing = view.step === 'choose';
  const title = isChoosing
    ? view.played
      ? 'C’est validé'
      : 'Choisis tes cartes en secret'
    : view.step === 'tie'
      ? 'Égalité : chifoudoigt !'
      : winner
        ? `${winner.id === view.you ? 'Tu gagnes et distribues' : `${winner.pseudo} gagne et distribue`} ${sipsText(pot)} !`
        : 'Manche terminée';

  return (
    <GameShell
      title="Le rato"
      subtitle={`Salon ${view.roomCode}`}
      exitConfirmTitle="Quitter le salon ?"
      exitConfirmDescription="Les autres continuent sans toi."
      onExit={onLeave}
    >
      <div className="flex flex-col gap-3">
        <Notice isOnline={isOnline} error={error} />
        {/* Hors ligne, un coup serait perdu : tout attend le retour à table. */}
        <fieldset disabled={!isOnline} className="contents">
          <div className="cel-outline-md flex flex-col gap-3 rounded-[18px] bg-surface-felt p-3.5">
            <p
              role="status"
              aria-live="polite"
              className="text-center font-display text-[18px] font-black text-ink-light"
            >
              {title}
            </p>
            <div className="flex items-center justify-center gap-3">
              <div className="flex flex-wrap justify-center gap-1.5">
                {view.trumps.map((card) => (
                  <PlayingCardView key={card.id} card={card} size="xs" />
                ))}
              </div>
              <p className="font-display text-[19px] font-black text-primary-amber">
                {sipsText(pot)} en jeu
              </p>
            </div>
            {isChoosing && view.trumps.length > 1 ? (
              <p className="text-center text-[14px] font-bold text-ink-light">
                Personne ne pouvait jouer : un atout s’est ajouté.
              </p>
            ) : null}

            {!isChoosing ? (
              <RevealedPlays view={view} />
            ) : view.played ? (
              <>
                <div className="flex min-h-9 items-center justify-center gap-1.5">
                  {view.played.length > 0 ? (
                    <CardChips cards={view.played} />
                  ) : (
                    <NoEntryIcon size={34} />
                  )}
                </div>
                <p className="text-center text-[14px] font-bold text-ink-light">
                  On attend {waiting.map((player) => player.pseudo).join(', ')}.
                </p>
              </>
            ) : (
              <HandPicker key={view.turn} view={view} onAction={onAction} />
            )}

            {view.step === 'tie' ? (
              <>
                <p className="text-center font-display text-[15px] font-black text-primary-amber">
                  Qui a gagné le chifoudoigt ?
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {view.players
                    .filter((player) => view.tied.includes(player.id))
                    .map((player) => (
                      <button
                        key={player.id}
                        type="button"
                        onClick={() => onAction('tie', { turn: view.turn, playerId: player.id })}
                        className={SECONDARY_BTN}
                      >
                        {player.pseudo}
                      </button>
                    ))}
                </div>
              </>
            ) : null}
            {view.step === 'reveal' ? (
              <button
                type="button"
                onClick={() => onAction('next', { turn: view.turn })}
                className={PRIMARY_BTN}
              >
                <CardsIcon size={18} />
                <span>Manche suivante</span>
              </button>
            ) : null}
          </div>
          <PlayerList view={view} onAction={onAction} />
        </fieldset>
        <button
          type="button"
          aria-expanded={isInviting}
          onClick={() => setIsInviting((prev) => !prev)}
          className={SECONDARY_BTN}
        >
          <QrCodeIcon size={18} />
          <span>{isInviting ? 'Cacher le QR code' : 'Inviter un joueur'}</span>
        </button>
        {isInviting ? <InviteCard roomCode={view.roomCode} /> : null}
      </div>
    </GameShell>
  );
}

export function RatoRoomScreen(props: RatoRoomScreenProps) {
  return props.view.phase === 'waiting' ? <Lobby {...props} /> : <Table {...props} />;
}
