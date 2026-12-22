import { useMemo, useState } from 'react';
import type { DifficultyLevel } from '@cdi/shared/catalog';
import {
  ALL_KINITO_SCORES_ORDERED,
  announceKinito,
  believeKinito,
  challengeKinito,
  compareKinitoScores,
  concedeKinito,
  createKinitoState,
  finishKinitoGame,
  formatKinitoScoreLabel,
  formatPenaltyLabel,
  getAnonymousPlayerLabel,
  getE03Text,
  getLegalKinitoAnnouncements,
  isKinitoScore,
  nextKinitoRound,
  rollKinitoCup,
  setKinitoPlayerCount,
  type KinitoState,
  type LocalGameFinishSummary,
} from '@cdi/shared/games';
import { HoldToReveal } from '../../components/HoldToReveal.js';
import { AlertIcon, CupIcon, DiceIcon, RefreshIcon, TrophyIcon } from '../../components/Icons.js';
import { DiceFace } from './DiceFace.js';
import { usePersistedLocalGameState } from './localGamePersistence.js';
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
  const [state, setState] = usePersistedLocalGameState<KinitoState>(
    'kinito',
    initialState,
    () => createKinitoState({ playerCount: 3, difficulty: initialDifficulty }),
  );
  const [selectedBluffScore, setSelectedBluffScore] = useState<number | null>(null);
  const [hasPeekedCurrentRoll, setHasPeekedCurrentRoll] = useState(false);

  const announcerLabel = getAnonymousPlayerLabel(state.announcerIndex);
  const receiverLabel = getAnonymousPlayerLabel(state.receiverIndex);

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
    effectiveAnnounceScore !== null &&
    (state.previousAnnouncement === null ||
      compareKinitoScores(effectiveAnnounceScore, state.previousAnnouncement) > 0 ||
      (isKinitoScore(state.previousAnnouncement) && isKinitoScore(effectiveAnnounceScore)));

  const handleRoll = () => {
    setSelectedBluffScore(null);
    setHasPeekedCurrentRoll(false);
    setState((prev) => rollKinitoCup(prev));
  };

  const handleAnnounceSelected = () => {
    if (effectiveAnnounceScore === null) return;
    setSelectedBluffScore(null);
    setHasPeekedCurrentRoll(false);
    setState((prev) => announceKinito(prev, effectiveAnnounceScore));
  };

  const handleAnnounceTrueRoll = () => {
    if (!state.currentRoll || !hasPeekedCurrentRoll) return;
    const score = state.currentRoll.score;
    setSelectedBluffScore(null);
    setHasPeekedCurrentRoll(false);
    setState((prev) => announceKinito(prev, score));
  };

  const handleBelieve = () => {
    setSelectedBluffScore(null);
    setHasPeekedCurrentRoll(false);
    setState((prev) => believeKinito(prev));
  };

  const handleChallenge = () => {
    setState((prev) => challengeKinito(prev));
  };

  const handleConcede = () => {
    setState((prev) => concedeKinito(prev));
  };

  const handleNextRound = () => {
    setSelectedBluffScore(null);
    setHasPeekedCurrentRoll(false);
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
    setHasPeekedCurrentRoll(false);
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
                  {getAnonymousPlayerLabel(idx)}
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
        </>
      ) : null}

      {state.phase === 'secret_roll' && state.currentRoll ? (
        <>
          <HoldToReveal
            hiddenLabel={getE03Text('kinito', 'holdLabel')}
            revealedLabel={getE03Text('kinito', 'releaseLabel')}
            onRevealChange={(revealed) => {
              if (revealed) {
                setHasPeekedCurrentRoll(true);
              }
            }}
          >
            {(revealed) => (
              <div className="cel-outline-md flex min-h-[160px] flex-col items-center justify-center gap-2.5 rounded-[14px] bg-surface-felt p-4 text-center text-ink-light">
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
                        {compareKinitoScores(state.currentRoll.score, state.previousAnnouncement) > 0 ||
                        (isKinitoScore(state.previousAnnouncement) &&
                          isKinitoScore(state.currentRoll.score))
                          ? 'Score suffisant pour annoncer honnêtement.'
                          : 'Trop bas : annonce plus haut pour bluffer.'}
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
              </div>
            )}
          </HoldToReveal>

          <button
            type="button"
            disabled={!hasPeekedCurrentRoll}
            onClick={handleAnnounceTrueRoll}
            className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[15px] font-black tracking-[0.02em] text-ink-on-amber uppercase disabled:cursor-not-allowed disabled:opacity-45"
          >
            <span>Annoncer mon vrai lancer</span>
          </button>
          {!hasPeekedCurrentRoll ? (
            <p className="text-center text-[14px] font-medium text-ink-muted">
              Maintiens le gobelet pour voir tes dés avant d’annoncer ton vrai lancer.
            </p>
          ) : null}

          <div className="cel-outline-sm flex flex-col gap-2.5 rounded-[14px] bg-surface-slate p-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-display text-[14px] font-extrabold text-ink-light uppercase">
                Ou annoncer un score précis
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
        </>
      ) : null}

      {state.phase === 'announced' && state.announcedScore !== null ? (
        <>
          <div className="cel-outline-md flex flex-col items-center gap-3 rounded-[14px] bg-surface-felt p-5 text-center text-ink-light">
            <p className="font-mono text-[12px] font-bold tracking-[0.3px] text-ink-light uppercase">
              {announcerLabel} annonce
            </p>
            <p className="rounded-[14px] border-[3px] border-ink-outline bg-surface-paper px-6 py-2 font-mono text-[32px] font-bold text-ink-paper tabular-nums shadow-[0_4px_0_#0e0b14]">
              {state.announcedScore}
            </p>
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
              {isKinitoScore(state.announcedScore)
                ? 'Je crois · Refaire un Kinito'
                : 'Je crois · Lancer plus haut'}
            </button>
            {isKinitoScore(state.announcedScore) ? (
              <button
                type="button"
                onClick={handleConcede}
                className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-[14px] bg-diff-india px-4 font-display text-[15px] font-black tracking-[0.02em] text-ink-on-amber uppercase"
              >
                Accepter le Kinito · Cul sec
              </button>
            ) : null}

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
                ? 'Annonce vraie !'
                : state.lastResolution.kind === 'bluff'
                  ? 'Bluff démasqué !'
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
              {state.lastResolution.announcedScore}
            </p>

            <div className="w-full rounded-[12px] border-[2.5px] border-ink-outline bg-surface-night px-4 py-3">
              <p className="font-display text-[17px] font-black text-primary-amber uppercase">
                {getAnonymousPlayerLabel(state.lastResolution.loserIndex)} boit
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
                {getAnonymousPlayerLabel(idx)}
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
