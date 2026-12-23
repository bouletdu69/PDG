export const SCENE_WIDTH = 756;
export const SCENE_HEIGHT = 1344;

export interface ViewportSize {
  readonly width: number;
  readonly height: number;
}

export interface SceneRectPct {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface ScenePointPct {
  readonly x: number;
  readonly y: number;
}

export interface SafeBoundsPx {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
}

export interface RenderedRectPx {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface RenderedPointPx {
  readonly x: number;
  readonly y: number;
}

export interface TavernCoverTransform {
  readonly scale: number;
  readonly renderedWidth: number;
  readonly renderedHeight: number;
  readonly offsetX: number;
  readonly offsetY: number;
}

export type TavernZoneId = 'bar' | 'table' | 'canape';

export interface TavernZoneSpec {
  readonly id: TavernZoneId;
  readonly label: string;
  readonly ariaLabel: string;
  readonly hitbox: SceneRectPct;
  readonly pin: ScenePointPct;
}

export const TAVERN_ZONES: readonly TavernZoneSpec[] = [
  {
    id: 'bar',
    label: 'Le Bar',
    ariaLabel: 'Ouvrir Le Bar',
    hitbox: { left: 48, top: 24, width: 48, height: 26 },
    pin: { x: 80, y: 44.5 },
  },
  {
    id: 'table',
    label: 'Table',
    ariaLabel: 'Ouvrir la Table de jeu',
    hitbox: { left: 30, top: 46, width: 56, height: 24 },
    pin: { x: 65, y: 58.5 },
  },
  {
    id: 'canape',
    label: 'Canapé',
    ariaLabel: 'Ouvrir le Coin canapé',
    hitbox: { left: 2, top: 66, width: 48, height: 24 },
    pin: { x: 22, y: 83 },
  },
];

export function computeCoverTransform(viewport: ViewportSize): TavernCoverTransform {
  const safeWidth = Math.max(1, viewport.width);
  const safeHeight = Math.max(1, viewport.height);
  const scale = Math.max(safeWidth / SCENE_WIDTH, safeHeight / SCENE_HEIGHT);
  const renderedWidth = SCENE_WIDTH * scale;
  const renderedHeight = SCENE_HEIGHT * scale;
  const offsetX = (safeWidth - renderedWidth) / 2;
  const offsetY = (safeHeight - renderedHeight) / 2;
  return { scale, renderedWidth, renderedHeight, offsetX, offsetY };
}

export function projectSceneRect(rect: SceneRectPct, viewport: ViewportSize): RenderedRectPx {
  const { renderedWidth, renderedHeight, offsetX, offsetY } = computeCoverTransform(viewport);
  return {
    left: offsetX + (rect.left / 100) * renderedWidth,
    top: offsetY + (rect.top / 100) * renderedHeight,
    width: (rect.width / 100) * renderedWidth,
    height: (rect.height / 100) * renderedHeight,
  };
}

export function projectScenePoint(point: ScenePointPct, viewport: ViewportSize): RenderedPointPx {
  const { renderedWidth, renderedHeight, offsetX, offsetY } = computeCoverTransform(viewport);
  return {
    x: offsetX + (point.x / 100) * renderedWidth,
    y: offsetY + (point.y / 100) * renderedHeight,
  };
}

export function clampPinToSafeFrame(
  point: RenderedPointPx,
  viewport: ViewportSize,
  safeBounds: SafeBoundsPx,
): RenderedPointPx {
  const minX = safeBounds.left;
  const maxX = Math.max(minX, viewport.width - safeBounds.right);
  const minY = safeBounds.top;
  const maxY = Math.max(minY, viewport.height - safeBounds.bottom);

  return {
    x: Math.min(maxX, Math.max(minX, point.x)),
    y: Math.min(maxY, Math.max(minY, point.y)),
  };
}

export function resolvePinPositions(
  zones: readonly TavernZoneSpec[],
  viewport: ViewportSize,
  safeBounds: SafeBoundsPx,
  minVerticalGap = 60,
): Record<TavernZoneId, RenderedPointPx> {
  const minY = safeBounds.top;
  const maxY = Math.max(minY, viewport.height - safeBounds.bottom);

  const items = zones
    .map((zone) => ({
      id: zone.id,
      point: clampPinToSafeFrame(projectScenePoint(zone.pin, viewport), viewport, safeBounds),
    }))
    .sort((a, b) => a.point.y - b.point.y);

  const available = maxY - minY;
  const effectiveGap =
    items.length > 1 ? Math.min(minVerticalGap, available / (items.length - 1)) : 0;

  const adjustedYs = items.map((item) => item.point.y);

  for (let i = 1; i < adjustedYs.length; i += 1) {
    const prev = adjustedYs[i - 1] ?? minY;
    const curr = adjustedYs[i] ?? minY;
    if (curr < prev + effectiveGap) {
      adjustedYs[i] = prev + effectiveGap;
    }
  }

  const lastIndex = adjustedYs.length - 1;
  if (lastIndex >= 0 && (adjustedYs[lastIndex] ?? minY) > maxY) {
    adjustedYs[lastIndex] = maxY;
    for (let i = lastIndex - 1; i >= 0; i -= 1) {
      const next = adjustedYs[i + 1] ?? maxY;
      const curr = adjustedYs[i] ?? minY;
      if (curr > next - effectiveGap) {
        adjustedYs[i] = next - effectiveGap;
      }
    }
  }

  const result = {} as Record<TavernZoneId, RenderedPointPx>;
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (!item) continue;
    const clampedY = Math.min(maxY, Math.max(minY, adjustedYs[i] ?? item.point.y));
    result[item.id] = { x: item.point.x, y: clampedY };
  }

  return result;
}

export function readSafeAreaInsets(): SafeBoundsPx {
  if (typeof document === 'undefined' || !document.body) {
    return { top: 0, bottom: 0, left: 0, right: 0 };
  }
  const probe = document.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText = [
    'position:fixed',
    'visibility:hidden',
    'pointer-events:none',
    'top:0',
    'left:0',
    'width:0',
    'height:0',
    'padding-top:env(safe-area-inset-top,0px)',
    'padding-bottom:env(safe-area-inset-bottom,0px)',
    'padding-left:env(safe-area-inset-left,0px)',
    'padding-right:env(safe-area-inset-right,0px)',
  ].join(';');
  document.body.appendChild(probe);
  try {
    const computed = window.getComputedStyle(probe);
    const parsePx = (value: string) => {
      const num = Number.parseFloat(value);
      return Number.isFinite(num) ? num : 0;
    };
    return {
      top: parsePx(computed.paddingTop),
      bottom: parsePx(computed.paddingBottom),
      left: parsePx(computed.paddingLeft),
      right: parsePx(computed.paddingRight),
    };
  } finally {
    probe.remove();
  }
}
