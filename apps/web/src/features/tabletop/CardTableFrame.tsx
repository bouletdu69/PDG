import type { ReactNode } from 'react';
import type { DifficultyLevel, GameEntry } from '@cdi/shared/catalog';
import type { CardPlayerScore } from '@cdi/shared/games';
import { RefreshIcon, TrophyIcon } from '../../components/Icons.js';
import { PlayerCountStepper } from '../local-games/PlayerCountStepper.js';
import { personalizeMessage, usePlayerNames } from '../players/playerNames.js';
import { PRIMARY_BTN, SECONDARY_BTN } from './boardStyles.js';
import { ScoreList } from './CardPlayers.js';
import { TabletopRulesDrawer } from './TabletopRulesDrawer.js';

export interface CardTableFrameProps {
  game: GameEntry;
  difficulty: DifficultyLevel;
  onDifficultyChange: (next: DifficultyLevel) => void;
  isFinished: boolean;
  title: string;
  turn: number | null;
  verdict: string | null;
  isBadNews?: boolean;
  scores: readonly CardPlayerScore[];
  /** Affiche les gorgées données, même à zéro. */
  showGiven?: boolean;
  /** `null` quand la table ne peut pas changer à cet instant. */
  playerRange: { min: number; max: number } | null;
  onPlayerCountChange: (count: number) => void;
  onRestart: () => void;
  onFinish: () => void;
  onRequestExit: () => void;
  children: ReactNode;
}

/** Cadre commun des jeux de cartes à moteur dédié : titre, verdict, joueurs, scores et fin. */
export function CardTableFrame({
  game,
  difficulty,
  onDifficultyChange,
  isFinished,
  title,
  turn,
  verdict,
  isBadNews = false,
  scores,
  showGiven = true,
  playerRange,
  onPlayerCountChange,
  onRestart,
  onFinish,
  onRequestExit,
  children,
}: CardTableFrameProps) {
  const names = usePlayerNames();
  if (isFinished) {
    return (
      <div className="flex flex-col gap-3">
        <div className="cel-outline-md flex flex-col items-center gap-2 rounded-[18px] bg-surface-slate p-5 text-center">
          <TrophyIcon size={32} className="text-primary-amber" />
          <h2 className="font-display text-[22px] font-black text-ink-light">Partie terminée</h2>
        </div>
        <ScoreList scores={scores} turn={null} showGiven={showGiven} />
        <button type="button" onClick={onRestart} className={PRIMARY_BTN}>
          <RefreshIcon size={18} />
          <span>Rejouer</span>
        </button>
        <button type="button" onClick={onRequestExit} className={SECONDARY_BTN}>
          Retour à la fiche
        </button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <TabletopRulesDrawer
        game={game}
        selectedDifficulty={difficulty}
        onDifficultyChange={onDifficultyChange}
      />
      <div className="cel-outline-md flex flex-col gap-3 rounded-[18px] bg-surface-felt p-3.5">
        <p className="text-center font-display text-[18px] font-black text-ink-light">{title}</p>
        <p
          role="status"
          aria-live="polite"
          className={
            verdict
              ? `rounded-[12px] border-[2.5px] border-ink-outline px-3 py-2 text-center text-[15px] font-extrabold ${
                  isBadNews ? 'bg-diff-nico text-white' : 'bg-surface-paper text-ink-paper'
                }`
              : 'sr-only'
          }
        >
          {verdict ? personalizeMessage(verdict, names) : ''}
        </p>
        {children}
      </div>
      {playerRange ? (
        <PlayerCountStepper
          value={scores.length}
          min={playerRange.min}
          max={playerRange.max}
          onChange={onPlayerCountChange}
        />
      ) : null}
      <ScoreList scores={scores} turn={turn} showGiven={showGiven} />
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={onRestart} className={SECONDARY_BTN}>
          <RefreshIcon size={16} />
          <span>Recommencer</span>
        </button>
        <button type="button" onClick={onFinish} className={SECONDARY_BTN}>
          <TrophyIcon size={16} />
          <span>Terminer</span>
        </button>
      </div>
    </div>
  );
}
