import { DownloadIcon, PlusIcon, ShareIcon } from '../../components/Icons.js';

const STEPS = [
  { icon: ShareIcon, text: 'Touche le bouton Partager de ton navigateur.' },
  { icon: PlusIcon, text: 'Choisis « Sur l’écran d’accueil ».' },
  { icon: DownloadIcon, text: 'Touche « Ajouter » : l’icône de La Taverne apparaît.' },
] as const;

/** Sur iPhone, seul le menu Partager permet d'installer l'appli. */
export function InstallGuide({ onDone }: { onDone: () => void }) {
  return (
    <div className="flex flex-col gap-3">
      <ol className="m-0 flex list-none flex-col gap-2.5 p-0">
        {STEPS.map(({ icon: Icon, text }, index) => (
          <li
            key={text}
            className="cel-outline-sm flex items-center gap-3 rounded-[14px] bg-surface-night p-3"
          >
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] border-2 border-ink-outline bg-primary-amber text-ink-on-amber">
              <Icon size={20} />
            </span>
            <span className="text-[16px] font-bold leading-[1.35] text-ink-light">
              {index + 1}. {text}
            </span>
          </li>
        ))}
      </ol>
      <button
        type="button"
        onClick={onDone}
        className="cel-outline-md cel-press min-h-[52px] w-full cursor-pointer rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black text-ink-on-amber uppercase"
      >
        Compris
      </button>
    </div>
  );
}
