import { useState, type FormEvent } from 'react';
import { CheckIcon, CloseIcon, UsersIcon } from '../../components/Icons.js';
import {
  addPlayerName,
  PLAYER_NAME_MAX_LENGTH,
  leaveMyName,
  setMyName,
  setPlayerNames,
  useMyName,
  usePlayerNames,
} from './playerNames.js';
import { readCachedProfile } from '../profile/profileCache.js';

export function PlayersEditor() {
  const names = usePlayerNames();
  const myName = useMyName();
  const [hasAccount] = useState(() => readCachedProfile() !== null);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const result = addPlayerName(names, draft);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setPlayerNames(result.names);
    setDraft('');
    setError(null);
  };

  return (
    <section
      aria-label="Les joueurs"
      className="cel-outline-sm flex flex-col gap-3 rounded-[14px] bg-surface-night p-4"
    >
      <div className="flex items-center gap-2">
        <UsersIcon size={20} className="text-primary-amber" />
        <h3 className="font-display text-[16px] font-extrabold text-ink-light">
          Les joueurs{names.length > 0 ? ` (${names.length})` : ''}
        </h3>
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          value={draft}
          maxLength={PLAYER_NAME_MAX_LENGTH}
          autoComplete="off"
          aria-label="Nom du joueur"
          placeholder="Nom du joueur"
          onChange={(event) => {
            setDraft(event.target.value);
            setError(null);
          }}
          className="min-h-[48px] min-w-0 flex-1 rounded-[12px] border-[2.5px] border-ink-outline bg-surface-slate px-3 text-[16px] font-semibold text-ink-light placeholder:text-ink-muted"
        />
        <button
          type="submit"
          className="cel-outline-sm cel-press min-h-[48px] shrink-0 cursor-pointer rounded-[12px] bg-primary-amber px-4 font-display text-[14px] font-black text-ink-on-amber uppercase"
        >
          Ajouter
        </button>
      </form>
      {error ? (
        <p role="alert" className="text-[14px] font-bold text-primary-amber">
          {error}
        </p>
      ) : null}

      {names.length > 0 ? (
        <ol className="m-0 grid list-none grid-cols-2 gap-2 p-0">
          {names.map((name, index) => (
            <li
              key={name}
              className="flex min-w-0 items-center justify-between rounded-[12px] border-2 border-ink-outline bg-surface-slate pl-3"
            >
              {hasAccount ? (
                <button
                  type="button"
                  aria-pressed={name === myName}
                  aria-label={`${name}, c’est moi`}
                  onClick={() => (name === myName ? leaveMyName() : setMyName(name))}
                  className="flex min-h-[48px] min-w-0 flex-1 cursor-pointer flex-col items-start justify-center gap-0.5 text-left"
                >
                  <span className="max-w-full truncate text-[15px] font-bold text-ink-light">{name}</span>
                  {name === myName ? (
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-[8px] bg-primary-amber px-1.5 py-0.5 text-[12px] font-black text-ink-on-amber">
                      <CheckIcon size={11} />
                      moi
                    </span>
                  ) : null}
                </button>
              ) : (
                <span className="truncate text-[15px] font-bold text-ink-light">{name}</span>
              )}
              <button
                type="button"
                aria-label={`Retirer ${name}`}
                onClick={() => {
                  setPlayerNames(names.filter((_, i) => i !== index));
                  if (name === myName) leaveMyName();
                }}
                className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center text-ink-muted"
              >
                <CloseIcon size={16} />
              </button>
            </li>
          ))}
        </ol>
      ) : null}
      <p className="text-[14px] font-medium leading-[1.42] text-ink-muted">
        Mets-les dans l&apos;ordre de la table. Les noms restent sur ce téléphone.
        {hasAccount ? ' Touche ton nom pour que la partie compte dans tes stats.' : ''}
      </p>
    </section>
  );
}
