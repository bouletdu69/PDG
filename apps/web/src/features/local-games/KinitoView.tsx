import { useMemo, useState } from 'react';
import type { DifficultyLevel } from '@cdi/shared/catalog';
import {
  ALL_KINITO_SCORES_ORDERED,
  announceKinito,
  attemptBlindKinito,
  attemptKinito,
  believeKinito,
  challengeKinito,
  compareKinitoScores,
  continueAfterKinitoReversal,
  createKinitoState,
  finishKinitoGame,
  formatKinitoScoreLabel,
  formatPenaltyLabel,
  getE03Text,
  getKinitoTargetForDie,
  getLegalKinitoAnnouncements,
  isKinitoAttempt,
  isKinitoScore,
  mustShowKinitoRoll,
  nextKinitoRound,
  peekKinitoRoll,
  rollKinitoCup,
  setKinitoPlayerCount,
  showKinitoReversal,
  type KinitoState,
  type LocalGameFinishSummary,
} from '@cdi/shared/games';
import { HoldToReveal } from '../../components/HoldToReveal.js';
import { AlertIcon, CupIcon, DiceIcon, RefreshIcon, TrophyIcon } from '../../components/Icons.js';
import { DiceFace } from './DiceFace.js';
import { useDiceRoll } from './diceRoll.js';
import { DiceTray } from './DiceTray.js';
import { usePersistedLocalGameState } from './localGamePersistence.js';
import { getDefaultPlayerCount, usePlayerLabel } from '../players/playerNames.js';
import { PlayerCountStepper } from './PlayerCountStepper.js';

interface KinitoViewProps {
  initialDifficulty: DifficultyLevel;
  initialState?: KinitoState;
  onFinishSummary?: (summary: Omit<LocalGameFinishSummary, 'gameSlug' | 'duration_s'>) => void;
  onRestart?: () => void;
  onRequestExit: () => void;
}

export function KinitoView({
  initialDifficulty,
  initialState,
  onFinishSummary,
  onRestart,
  onRequestExit,
}: KinitoViewProps) {
  const playerLabel = usePlayerLabel();
  const [state, setState] = usePersistedLocalGameState<KinitoState>(
    'kinito',
    initialState,
    () => createKinitoState({ playerCount: getDefaultPlayerCount(3), difficulty: initialDifficulty }),
  );
  const isRolling = useDiceRoll(state.currentRoll);
  const [selectedBluffScore, setSelectedBluffScore] = useState<number | null>(null);
  const hasPeekedCurrentRoll = state.hasPeeked === true;
  const [isAttemptOpen, setIsAttemptOpen] = useState(false);

  const announcerLabel = playerLabel(state.announcerIndex);
  const receiverLabel = playerLabel(state.receiverIndex);

  const legalAnnouncements = useMemo(
    () => getLegalKinitoAnnouncements(state.previousAnnouncement),
    [state.previousAnnouncement],
  );

  // Aucune pré-sélection du vrai lancer : évite toute fuite ST-5 au repos.
  const effectiveAnnounceScore =
    selectedBluffScore !== null && ALL_KINITO_SCORES_ORDERED.includes(selectedBluffScore)
      ? selectedBluffScore
      : null;

  const canBeLegalSelection =
    hasPeekedCurrentRoll &&
    effectiveAnnounceScore !== null &&
    (state.previousAnnouncement === null ||
      compareKinitoScores(effectiveAnnounceScore, state.previousAnnouncement) >= 0);

  const handleRoll = () => {
    setSelectedBluffScore(null);
    setIsAttemptOpen(false);
    setState((prev) => rollKinitoCup(prev));
  };

  const handleAnnounceSelected = () => {
    if (effectiveAnnounceScore === null) return;
    setSelectedBluffScore(null);
    setIsAttemptOpen(false);
    setState((prev) => announceKinito(prev, effectiveAnnounceScore));
  };

  const mustShow = hasPeekedCurrentRoll && mustShowKinitoRoll(state);
  // Ces choix trahissent les dés : ils restent repliés derrière un bouton identique pour tous.
  const isolatableDice =
    hasPeekedCurrentRoll && state.currentRoll && !mustShow
      ? [...new Set([state.currentRoll.die1, state.currentRoll.die2])].filter(
          (die) => getKinitoTargetForDie(die) !== null,
        )
      : [];

  const handleAttempt = (die: (typeof isolatableDice)[number]) => {
    setSelectedBluffScore(null);
    setIsAttemptOpen(false);
    setState((prev) => attemptKinito(prev, die));
  };

  const handleBlindAttempt = () => {
    setSelectedBluffScore(null);
    setIsAttemptOpen(false);
    setState((prev) => attemptBlindKinito(prev));
  };

  const handleShowReversal = () => {
    setSelectedBluffScore(null);
    setIsAttemptOpen(false);
    setState((prev) => showKinitoReversal(prev));
  };

  const handleBelieve = () => {
    setSelectedBluffScore(null);
    setIsAttemptOpen(false);
    setState((prev) => believeKinito(prev));
  };

  const handleChallenge = () => {
    setState((prev) => challengeKinito(prev));
  };

  const handleNextRound = () => {
    setSelectedBluffScore(null);
    setIsAttemptOpen(false);
    setState((prev) => nextKinitoRound(prev));
  };

  const handleFinish = () => {
    if (state.phase === 'finished') return;
    setState((prev) => finishKinitoGame(prev));
    onFinishSummary?.({
      difficulty: state.difficulty,
      status: 'terminee',
      outcome: `${state.roundNumber} manche${state.roundNumber > 1 ? 's' : ''}`,
      playerCount: state.playerCount,
    });
  };

  const handleRestart = () => {
    if (state.phase !== 'finished') return;
    setSelectedBluffScore(null);
    setIsAttemptOpen(false);
    onRestart?.();
    setState(createKinitoState({ playerCount: state.playerCount, difficulty: state.difficulty }));
  };

  const totalCulSec = state.playerStats.reduce((sum, entry) => sum + entry.culSec, 0);

  if (state.phase === 'finished') {
    return (
      <div className="flex flex-col gap-3.5">
        <div className="cel-outline-md flex flex-col items-center gap-2 rounded-[14px] bg-surface-felt p-5 text-center text-ink-light">
          <TrophyIcon size={32} className="text-primary-amber" />
          <h2 className="font-display text-[22px] font-black text-primary-amber uppercase">
            {getE03Text('host', 'finishedTitle')}
          </h2>
          <p className="font-mono text-[13px] font-bold text-ink-light tabular-nums">
            {state.roundNumber} manche{state.roundNumber > 1 ? 's' : ''} · {totalCulSec} cul sec
          </p>
        </div>

        <div className="cel-outline-sm flex flex-col gap-2 rounded-[14px] bg-surface-slate p-3.5">
          <h3 className="font-display text-[15px] font-extrabold text-ink-light uppercase">
            Bilan de la table
          </h3>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {state.playerStats.map((entry, idx) => (
              <li
                key={idx}
                className="flex items-center justify-between rounded-[10px] border-2 border-ink-outline bg-surface-night px-3 py-2 text-[14px]"
              >
                <span className="font-display font-extrabold text-ink-light">
                  {playerLabel(idx)}
                </span>
                <span className="font-mono text-[12px] font-bold text-primary-amber tabular-nums">
                  {entry.sips} gorg. · {entry.culSec} cul sec
                </span>
              </li>
            ))}
          </ul>
        </div>

        <button
          type="button"
          onClick={handleRestart}
          className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black tracking-[0.02em] text-ink-on-amber uppercase"
        >
          <RefreshIcon size={18} />
          <span>{getE03Text('host', 'replay')}</span>
        </button>

        <button
          type="button"
          onClick={onRequestExit}
          className="cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[14px] bg-surface-slate-hi px-4 font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
        >
          {getE03Text('host', 'backToCard')}
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3.5">
      {/* Round & active players HUD */}
      <div className="cel-outline-sm flex items-center justify-between gap-2 rounded-[14px] bg-surface-slate px-3.5 py-2.5">
        <div>
          <p className="font-mono text-[12px] font-bold tracking-[0.3px] text-primary-amber uppercase tabular-nums">
            Manche {state.roundNumber} · Règle unique
          </p>
          <p className="font-display text-[16px] font-black text-ink-light">
            {state.phase === 'announced' ? `Tour de ${receiverLabel}` : `Tour de ${announcerLabel}`}
          </p>
          {state.direction === -1 ? (
            <p className="text-[13px] font-semibold text-ink-muted">Sens inversé</p>
          ) : null}
        </div>
        {state.previousAnnouncement !== null && state.phase === 'secret_roll' ? (
          <div className="rounded-[10px] border-2 border-ink-outline bg-surface-night px-2.5 py-1 text-right">
            <p className="font-mono text-[12px] font-bold text-ink-muted uppercase">À battre</p>
            <p className="font-mono text-[16px] font-bold text-primary-amber tabular-nums">
              {state.previousAnnouncement}
            </p>
          </div>
        ) : null}
      </div>

      {state.phase === 'ready' ? (
        <>
          <PlayerCountStepper
            value={state.playerCount}
            onChange={(count) => setState((prev) => setKinitoPlayerCount(prev, count))}
          />

          <div className="cel-outline-md flex min-h-[168px] flex-col items-center justify-center gap-3 rounded-[14px] bg-surface-felt p-5 text-center">
            <div className="flex items-center gap-4">
              <DiceFace value={1} hidden label="Dé 1 prêt à lancer" />
              <DiceFace value={1} hidden label="Dé 2 prêt à lancer" />
            </div>
            <p className="text-[15px] font-semibold text-ink-light">
              Passe le téléphone à <strong>{announcerLabel}</strong> pour secouer le gobelet.
            </p>
          </div>

          <button
            type="button"
            onClick={handleRoll}
            className="cel-outline-md cel-press inline-flex min-h-[54px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black tracking-[0.02em] text-ink-on-amber uppercase"
          >
            <DiceIcon size={20} />
            <span>{getE03Text('kinito', 'readyPrompt')}</span>
          </button>

          <div className="cel-outline-sm flex flex-col gap-2.5 rounded-[14px] bg-surface-slate p-3.5">
            <p className="text-[14px] font-medium text-ink-muted">
              À l’aveugle : les 2 dés sont relancés, personne ne les regarde et tu annonces un Kinito.
            </p>
            <button
              type="button"
              onClick={handleBlindAttempt}
              className="cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[12px] bg-diff-nico px-4 font-display text-[14px] font-black tracking-[0.02em] text-white uppercase"
            >
              Kinito à l’aveugle
            </button>
          </div>
        </>
      ) : null}

      {state.phase === 'secret_roll' && state.currentRoll ? (
        <>
          <HoldToReveal
            hiddenLabel={getE03Text('kinito', 'holdLabel')}
            revealedLabel={getE03Text('kinito', 'releaseLabel')}
            onRevealChange={(revealed) => {
              if (revealed) {
                setState((prev) => peekKinitoRoll(prev));
              }
            }}
          >
            {(revealed) => (
              <DiceTray rolling={isRolling} className="cel-outline-md flex min-h-[160px] flex-col items-center justify-center gap-2.5 rounded-[14px] bg-surface-felt p-4 text-center text-ink-light">
                {revealed && state.currentRoll ? (
                  <>
                    <div className="flex items-center gap-4">
                      <DiceFace
                        value={state.currentRoll.die1}
                        accent={isKinitoScore(state.currentRoll.score)}
                      />
                      <DiceFace
                        value={state.currentRoll.die2}
                        accent={isKinitoScore(state.currentRoll.score)}
                      />
                    </div>
                    <p className="font-mono text-[18px] font-bold text-primary-amber tabular-nums">
                      {formatKinitoScoreLabel(state.currentRoll.score)}
                    </p>
                    {state.previousAnnouncement !== null ? (
                      <p className="text-[14px] font-semibold text-ink-light">
                        {compareKinitoScores(state.currentRoll.score, state.previousAnnouncement) >= 0
                          ? 'Score suffisant pour annoncer honnêtement.'
                          : 'Trop bas : annonce au moins aussi haut pour bluffer.'}
                      </p>
                    ) : null}
                  </>
                ) : (
                  <>
                    <div className="flex items-center gap-4">
                      <DiceFace value={1} hidden label="Dé 1 masqué sous gobelet" />
                      <DiceFace value={1} hidden label="Dé 2 masqué sous gobelet" />
                    </div>
                    <p className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-ink-light">
                      <CupIcon size={16} />
                      <span>{getE03Text('kinito', 'closedCup')}</span>
                    </p>
                  </>
                )}
              </DiceTray>
            )}
          </HoldToReveal>

          {!hasPeekedCurrentRoll ? (
            <p className="text-center text-[14px] font-medium text-ink-muted">
              Maintiens le gobelet pour voir tes dés avant d’annoncer.
            </p>
          ) : null}

          {mustShow ? (
            <div className="cel-outline-sm flex flex-col gap-2.5 rounded-[14px] bg-surface-slate p-3.5 text-center">
              <p className="text-[15px] font-semibold text-ink-light">
                Tu as fait 51 : obligé de montrer les dés. Le sens change et le joueur d’avant repart
                de zéro.
              </p>
              <button
                type="button"
                onClick={handleShowReversal}
                className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-[14px] bg-primary-amber px-4 font-display text-[15px] font-black tracking-[0.02em] text-ink-on-amber uppercase"
              >
                Montrer le 51
              </button>
            </div>
          ) : (
          <div className="cel-outline-sm flex flex-col gap-2.5 rounded-[14px] bg-surface-slate p-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-display text-[14px] font-extrabold text-ink-light uppercase">
                Annonce un score, vrai ou faux
              </p>
              <span className="font-mono text-[12px] font-bold text-ink-muted tabular-nums">
                {legalAnnouncements.length} valides
              </span>
            </div>

            <div className="grid grid-cols-5 gap-2">
              {legalAnnouncements.map((score) => {
                const selected = effectiveAnnounceScore === score;
                const kinito = isKinitoScore(score);
                return (
                  <button
                    key={score}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setSelectedBluffScore(score)}
                    className={`cel-press inline-flex min-h-[48px] cursor-pointer items-center justify-center rounded-[10px] border-[2.5px] font-mono text-[13px] font-bold tabular-nums shadow-[0_3px_0_#0e0b14] ${
                      selected
                        ? 'border-ink-light bg-primary-amber text-ink-on-amber'
                        : kinito
                          ? 'border-ink-outline bg-diff-nico text-white'
                          : 'border-ink-outline bg-surface-night text-ink-light'
                    }`}
                  >
                    {score}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={!canBeLegalSelection}
              onClick={handleAnnounceSelected}
              className="cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[12px] bg-surface-slate-hi px-4 font-display text-[14px] font-black tracking-[0.02em] text-ink-light uppercase disabled:cursor-not-allowed disabled:opacity-45"
            >
              {effectiveAnnounceScore !== null
                ? `Annoncer ${effectiveAnnounceScore}`
                : 'Choisis un score ci-dessus'}
            </button>
          </div>
          )}

          {!mustShow ? (
            <div className="cel-outline-sm flex flex-col gap-2.5 rounded-[14px] bg-surface-slate p-3.5">
              <p className="font-display text-[14px] font-extrabold text-ink-light uppercase">
                Ou tenter le Kinito
              </p>
              <p className="text-[14px] font-medium text-ink-muted">
                À l’aveugle : les 2 dés sont relancés, personne ne les regarde et tu annonces un Kinito.
              </p>
              <button
                type="button"
                onClick={handleBlindAttempt}
                className="cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[12px] bg-diff-nico px-4 font-display text-[14px] font-black tracking-[0.02em] text-white uppercase"
              >
                Kinito à l’aveugle
              </button>
              {hasPeekedCurrentRoll ? (
              <>
              <p className="text-[14px] font-medium text-ink-muted">
                Garde un dé devant tout le monde, l’autre est remélangé et tu ne le regardes pas.
              </p>
              <button
                type="button"
                aria-expanded={isAttemptOpen}
                onClick={() => setIsAttemptOpen((open) => !open)}
                className="cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[12px] bg-surface-slate-hi px-4 font-display text-[14px] font-black tracking-[0.02em] text-ink-light uppercase"
              >
                {isAttemptOpen ? 'Cacher mes dés' : 'Choisir le dé à garder'}
              </button>
              {isAttemptOpen && isolatableDice.length === 0 ? (
                <p className="text-[14px] font-semibold text-ink-light">
                  Impossible : il te faut un 1, un 2, un 5 ou un 6.
                </p>
              ) : null}
              {(isAttemptOpen ? isolatableDice : []).map((die) => (
                <button
                  key={die}
                  type="button"
                  onClick={() => handleAttempt(die)}
                  className="cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[12px] bg-diff-nico px-4 font-display text-[14px] font-black tracking-[0.02em] text-white uppercase"
                >
                  Garder le {die} · Viser {getKinitoTargetForDie(die)}
                </button>
              ))}
              </>
              ) : null}
            </div>
          ) : null}
        </>
      ) : null}

      {state.phase === 'reversal' && state.currentRoll ? (
        <>
          <div className="cel-outline-md flex flex-col items-center gap-3 rounded-[14px] bg-surface-felt p-5 text-center text-ink-light">
            <div className="flex items-center gap-4">
              <DiceFace value={state.currentRoll.die1} />
              <DiceFace value={state.currentRoll.die2} />
            </div>
            <p className="font-display text-[20px] font-black text-primary-amber uppercase">
              {isKinitoAttempt(state) ? '51 : Kinito annulé, on change de sens' : '51 : on change de sens'}
            </p>
            <p className="text-[15px] font-semibold text-ink-light">
              {isKinitoAttempt(state) ? 'Tout le monde boit 1 gorgée.' : 'Personne ne boit.'} <strong>{receiverLabel}</strong> repart de zéro.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setState((prev) => continueAfterKinitoReversal(prev))}
            className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black tracking-[0.02em] text-ink-on-amber uppercase"
          >
            Passer à {receiverLabel}
          </button>
        </>
      ) : null}

      {state.phase === 'announced' && state.announcedScore !== null ? (
        <>
          <div className="cel-outline-md flex flex-col items-center gap-3 rounded-[14px] bg-surface-felt p-5 text-center text-ink-light">
            <p className="font-mono text-[12px] font-bold tracking-[0.3px] text-ink-light uppercase">
              {announcerLabel} {isKinitoAttempt(state) ? 'tente le Kinito' : 'annonce'}
            </p>
            <p className="rounded-[14px] border-[3px] border-ink-outline bg-surface-paper px-6 py-2 font-mono text-[32px] font-bold text-ink-paper tabular-nums shadow-[0_4px_0_#0e0b14]">
              {state.blindKinito ? '21 ou 65' : state.announcedScore}
            </p>
            {state.isolatedDie ? (
              <>
                <div className="flex items-center gap-4">
                  <DiceFace value={state.isolatedDie} />
                  <DiceFace value={1} hidden label="Dé remélangé, caché" />
                </div>
                <p className="text-[14px] font-semibold text-ink-light">
                  L’autre dé a été remélangé : personne ne l’a vu.
                </p>
              </>
            ) : null}
            {state.blindKinito ? (
              <>
                <div className="flex items-center gap-4">
                  <DiceFace value={1} hidden label="Dé 1 relancé, caché" />
                  <DiceFace value={1} hidden label="Dé 2 relancé, caché" />
                </div>
                <p className="text-[14px] font-semibold text-ink-light">
                  Les 2 dés ont été relancés : personne ne les a vus.
                </p>
              </>
            ) : null}
            {isKinitoScore(state.announcedScore) ? (
              <span className="inline-flex items-center gap-1.5 rounded-[10px] border-2 border-ink-outline bg-diff-nico px-3 py-1 font-mono text-[12px] font-bold text-white uppercase">
                <AlertIcon size={15} />
                Kinito ! Défaite = cul sec
              </span>
            ) : null}
            <p className="text-[15px] font-medium text-ink-light">
              Passe le téléphone à <strong>{receiverLabel}</strong>. Tu crois ou tu soulèves ?
            </p>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={handleBelieve}
              className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-[14px] bg-diff-souka px-4 font-display text-[15px] font-black tracking-[0.02em] text-white uppercase"
            >
              Je crois · Faire mieux ou égal
            </button>

            <button
              type="button"
              onClick={handleChallenge}
              className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-[14px] bg-diff-nico px-4 font-display text-[15px] font-black tracking-[0.02em] text-white uppercase"
            >
              Je ne crois pas · Soulever
            </button>
          </div>
        </>
      ) : null}

      {state.phase === 'revealed' && state.lastResolution ? (
        <>
          <div className="cel-outline-md flex flex-col items-center gap-3 rounded-[14px] bg-surface-felt p-5 text-center text-ink-light">
            <span
              className={`rounded-[10px] border-2 border-ink-outline px-3 py-1 font-mono text-[12px] font-bold uppercase ${
                state.lastResolution.kind === 'bluff' || state.lastResolution.kind === 'faute'
                  ? 'bg-diff-nico text-white'
                  : 'bg-primary-amber text-ink-on-amber'
              }`}
            >
              {state.lastResolution.kind === 'honest'
                ? isKinitoAttempt(state) ? 'Kinito réussi !' : 'Annonce vraie !'
                : state.lastResolution.kind === 'bluff'
                  ? isKinitoAttempt(state) ? 'Kinito raté !' : 'Bluff démasqué !'
                  : state.lastResolution.kind === 'faute'
                    ? 'Faute de jeu !'
                    : 'Kinito accepté'}
            </span>

            <div className="flex items-center gap-4">
              <DiceFace
                value={state.lastResolution.actualRoll.die1}
                accent={isKinitoScore(state.lastResolution.actualRoll.score)}
              />
              <DiceFace
                value={state.lastResolution.actualRoll.die2}
                accent={isKinitoScore(state.lastResolution.actualRoll.score)}
              />
            </div>

            <p className="font-mono text-[16px] font-bold text-ink-light tabular-nums">
              Réel : {state.lastResolution.actualRoll.score} · Annoncé :{' '}
              {state.blindKinito ? '21 ou 65' : state.lastResolution.announcedScore}
            </p>

            <div className="w-full rounded-[12px] border-[2.5px] border-ink-outline bg-surface-night px-4 py-3">
              <p className="font-display text-[17px] font-black text-primary-amber uppercase">
                {playerLabel(state.lastResolution.loserIndex)} boit
              </p>
              <p className="font-mono text-[14px] font-bold text-ink-light tabular-nums">
                {formatPenaltyLabel(state.lastResolution.penalty)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleNextRound}
            className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black tracking-[0.02em] text-ink-on-amber uppercase"
          >
            Manche suivante
          </button>

          <button
            type="button"
            onClick={handleFinish}
            className="cel-outline-sm cel-press inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[14px] bg-surface-slate-hi px-4 font-display text-[14px] font-extrabold tracking-[0.02em] text-ink-light uppercase"
          >
            Terminer la partie
          </button>
        </>
      ) : null}

      {/* Compact scoreboard */}
      <div className="cel-outline-sm flex flex-col gap-1.5 rounded-[14px] bg-surface-slate p-3">
        <p className="font-mono text-[12px] font-bold tracking-[0.3px] text-ink-muted uppercase">
          Compteur de table
        </p>
        <div className="grid grid-cols-2 gap-2">
          {state.playerStats.map((entry, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between rounded-[10px] border-2 border-ink-outline bg-surface-night px-2.5 py-1.5 text-[13px]"
            >
              <span className="font-display font-bold text-ink-light">
                {playerLabel(idx)}
              </span>
              <span className="font-mono text-[12px] font-bold text-primary-amber tabular-nums">
                {entry.sips}g{entry.culSec > 0 ? ` · ${entry.culSec}CS` : ''}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
