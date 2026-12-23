import type { ReactNode } from 'react';
import { DiceRollingContext } from './diceRoll.js';

interface DiceTrayProps {
  rolling: boolean;
  className: string;
  children: ReactNode;
}

/** Tapis de dés : pendant le lancer, seuls les dés restent visibles pour garder le suspense. */
export function DiceTray({ rolling, className, children }: DiceTrayProps) {
  return (
    <DiceRollingContext.Provider value={rolling}>
      <div className={`${className} ${rolling ? 'dice-rolling' : ''}`}>{children}</div>
    </DiceRollingContext.Provider>
  );
}
