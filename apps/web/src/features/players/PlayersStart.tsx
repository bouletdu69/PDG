import { usePlayerNames } from './playerNames.js';
import { PlayersEditor } from './PlayersEditor.js';

interface PlayersStartProps {
  onDone: () => void;
}

/** « Qui joue ce soir ? », à l'ouverture de l'appli ou avant le premier jeu. */
export function PlayersStart({ onDone }: PlayersStartProps) {
  const hasNames = usePlayerNames().length > 0;
  return (
    <div className="flex flex-col gap-3">
      <PlayersEditor />
      <button
        type="button"
        onClick={onDone}
        className="cel-outline-md cel-press min-h-[52px] w-full cursor-pointer rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black text-ink-on-amber uppercase"
      >
        {hasNames ? 'Commencer' : 'Jouer sans noms'}
      </button>
    </div>
  );
}
