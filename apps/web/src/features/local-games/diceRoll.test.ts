import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DiceFace } from './DiceFace.js';
import { DiceTray } from './DiceTray.js';

function renderDie(rolling: boolean, props: { still?: boolean; hidden?: boolean } = {}): string {
  return renderToStaticMarkup(
    createElement(DiceTray, {
      rolling,
      className: 'tray',
      children: createElement(DiceFace, { value: 6, label: 'Dé 1 : 6', ...props }),
    }),
  );
}

describe('dice roll', () => {
  it('does not announce the result while a die is rolling', () => {
    const html = renderDie(true);
    expect(html).toContain('dice-rolling');
    expect(html).toContain('dice-tumble');
    expect(html).not.toContain('Dé 1 : 6');
  });

  it('keeps a locked die still, shakes a hidden one, and settles after the roll', () => {
    expect(renderDie(true, { still: true })).toContain('Dé 1 : 6');
    expect(renderDie(true, { still: true })).not.toContain('dice-tumble');
    expect(renderDie(true, { hidden: true })).toContain('dice-shake');
    expect(renderDie(false)).toContain('Dé 1 : 6');
    expect(renderDie(false)).not.toContain('dice-rolling');
  });
});
