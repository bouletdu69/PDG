import { useEffect, useMemo, useRef, useState } from 'react';
import {
  TAVERN_ZONES,
  computeCoverTransform,
  projectSceneRect,
  readSafeAreaInsets,
  resolvePinPositions,
  type SafeBoundsPx,
  type TavernZoneId,
  type ViewportSize,
} from '../../lib/sceneProjection.js';
import { BeerIcon, CardsIcon, FlameIcon } from '../../components/Icons.js';

interface TavernSceneProps {
  dimmed: boolean;
  onSelectZone: (zone: TavernZoneId) => void;
}

const PIN_STYLES: Record<TavernZoneId, string> = {
  bar: 'bg-accent-copper text-ink-on-copper',
  table: 'bg-diff-souka text-white',
  canape: 'bg-diff-nico text-white',
};

function ZoneIcon({ zone }: { zone: TavernZoneId }) {
  if (zone === 'bar') return <BeerIcon size={16} />;
  if (zone === 'table') return <CardsIcon size={16} />;
  return <FlameIcon size={16} />;
}

export function TavernScene({ dimmed, onSelectZone }: TavernSceneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [viewport, setViewport] = useState<ViewportSize>({ width: 390, height: 740 });
  const [insets, setInsets] = useState<SafeBoundsPx>({ top: 0, bottom: 0, left: 0, right: 0 });
  const [imageReady, setImageReady] = useState(true);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;

    const updateSize = () => {
      const rect = node.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewport({ width: rect.width, height: rect.height });
      }
      setInsets(readSafeAreaInsets());
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(node);
    window.addEventListener('orientationchange', updateSize);
    return () => {
      observer.disconnect();
      window.removeEventListener('orientationchange', updateSize);
    };
  }, []);

  const transform = useMemo(() => computeCoverTransform(viewport), [viewport]);

  const safeBounds = useMemo(
    () => ({
      top: Math.max(12, insets.top) + 44 + 12 + 24,
      bottom: Math.max(14, insets.bottom) + 48 + 12 + 24,
      left: Math.max(0, insets.left) + 64,
      right: Math.max(0, insets.right) + 64,
    }),
    [insets],
  );

  const pinPositions = useMemo(
    () => resolvePinPositions(TAVERN_ZONES, viewport, safeBounds, 60),
    [viewport, safeBounds],
  );

  return (
    <div
      ref={containerRef}
      inert={dimmed}
      aria-hidden={dimmed ? true : undefined}
      className="relative h-full w-full overflow-hidden bg-surface-night select-none"
    >
      {/* Subtle paper grain overlay */}
      <div className="tavern-grain pointer-events-none absolute inset-0 z-10" aria-hidden="true" />

      {/* Locked-frame 756x1344 WebP scene */}
      {imageReady ? (
        <img
          src="/images/taverne-scene.webp"
          alt="Intérieur illustré de La Taverne : une bande d'amis au Bar, autour de la Table de jeu et sur le Canapé"
          width={756}
          height={1344}
          decoding="async"
          fetchPriority="high"
          onError={() => setImageReady(false)}
          className={`tavern-scene-img pointer-events-none absolute inset-0 h-full w-full object-cover transition-[transform,filter] duration-200 ${
            dimmed ? 'brightness-50' : ''
          }`}
        />
      ) : (
        <div
          className="pointer-events-none absolute inset-0 bg-surface-night"
          aria-hidden="true"
        />
      )}

      {/* Subtle ambient cel-shading FX strictly locked to the 756x1344 scene coordinates */}
      <div
        className={`tavern-fx-layer pointer-events-none absolute z-[8] transition-[opacity,filter] duration-200 ${
          dimmed ? 'opacity-35 brightness-50' : ''
        }`}
        aria-hidden="true"
        style={{
          left: `${transform.offsetX}px`,
          top: `${transform.offsetY}px`,
          width: `${transform.renderedWidth}px`,
          height: `${transform.renderedHeight}px`,
        }}
      >
        {/* Hearth glow on floor */}
        <div
          className="fx-fire-glow absolute"
          style={{ left: '-2%', top: '53%', width: '34%', height: '22%' }}
        />

        {/* Crisp 2-tone cel-shaded flame */}
        <svg
          className="fx-flame absolute"
          style={{ left: '1.5%', top: '60%', width: '10.5%', height: '7%' }}
          viewBox="0 0 40 44"
          fill="none"
        >
          <path
            d="M20 3 C26 12 34 18 33 29 C32 37 26 42 20 42 C13 42 7 37 7 29 C6 19 14 14 20 3Z"
            fill="#ff7a18"
            opacity="0.82"
          />
          <path
            d="M20 14 C24 20 28 24 27 32 C26 37 23 40 20 40 C16 40 13 37 13 32 C12 25 16 21 20 14Z"
            fill="#ffd447"
            opacity="0.9"
          />
        </svg>

        {/* 3 slow warm hearth embers */}
        <span className="fx-spark absolute" style={{ left: '6%', top: '62%', animationDelay: '0s' }} />
        <span className="fx-spark absolute" style={{ left: '8%', top: '64%', animationDelay: '1.4s' }} />
        <span className="fx-spark absolute" style={{ left: '4.5%', top: '63%', animationDelay: '2.6s' }} />

        {/* 2 hanging lanterns & wall candle warm breath */}
        <div
          className="fx-lantern absolute"
          style={{ left: '28%', top: '22%', width: '22%', height: '14%', animationDelay: '0s' }}
        />
        <div
          className="fx-lantern absolute"
          style={{ left: '45%', top: '16%', width: '22%', height: '14%', animationDelay: '1.9s' }}
        />
        <div
          className="fx-lantern absolute"
          style={{ left: '14%', top: '39%', width: '12%', height: '8%', animationDelay: '0.8s' }}
        />

        {/* Bartender beer-foam micro bubbles */}
        <span className="fx-foam absolute" style={{ left: '68.5%', top: '35.5%', animationDelay: '0s' }} />
        <span className="fx-foam absolute" style={{ left: '70%', top: '36%', animationDelay: '1.5s' }} />

        {/* Cigarette smoke curling up from the ghost */}
        <svg
          className="absolute overflow-visible"
          style={{ left: '27.6%', top: '52.1%', width: '5.8%', height: '5.6%' }}
          viewBox="0 0 44 75"
          fill="none"
          stroke="#f1e9e2"
          strokeLinecap="round"
        >
          <path className="fx-smoke" d="M20 74 C12 60 30 52 22 38 C15 25 28 18 23 4" strokeWidth="4" />
          <path
            className="fx-smoke"
            d="M20 74 C28 62 14 52 23 40 C31 28 18 20 26 8"
            strokeWidth="3"
            style={{ animationDelay: '-2s' }}
          />
        </svg>

        {/* Friend asleep on the sofa */}
        <span className="fx-zzz absolute" style={{ left: '15%', top: '67%', animationDelay: '1.2s' }}>
          z
        </span>
      </div>

      {/* Direct locked hitboxes (pointer-only; keyboard uses visible pins below) */}
      {TAVERN_ZONES.map((zone) => {
        const rect = projectSceneRect(zone.hitbox, viewport);
        return (
          <button
            key={`hitbox-${zone.id}`}
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            onClick={() => onSelectZone(zone.id)}
            className="absolute z-[9] cursor-pointer rounded-[24px] border-0 bg-transparent"
            style={{
              left: `${rect.left}px`,
              top: `${rect.top}px`,
              width: `${rect.width}px`,
              height: `${rect.height}px`,
            }}
          />
        );
      })}

      {/* Floating cel-shaded zone pins (clamped inside HUD/dock safe frame) */}
      {TAVERN_ZONES.map((zone) => {
        const pos = pinPositions[zone.id];
        return (
          <button
            key={`pin-${zone.id}`}
            type="button"
            onClick={() => onSelectZone(zone.id)}
            aria-label={zone.ariaLabel}
            className={`cel-outline-sm cel-press absolute z-[14] inline-flex min-h-[48px] -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center gap-2 rounded-full px-3.5 py-2 font-display text-[13px] font-black tracking-[0.03em] whitespace-nowrap uppercase ${PIN_STYLES[zone.id]}`}
            style={{
              left: `${pos.x}px`,
              top: `${pos.y}px`,
            }}
          >
            <span className="grid h-6 w-6 place-items-center rounded-full bg-ink-outline text-primary-amber">
              <ZoneIcon zone={zone.id} />
            </span>
            <span>{zone.label}</span>
          </button>
        );
      })}
    </div>
  );
}
