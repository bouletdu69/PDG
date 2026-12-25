import { useMemo, useState } from 'react';
import { CheckIcon, CopyIcon, ShareIcon } from '../../components/Icons.js';
import { buildQrSvgData } from './qrCodeSvg.js';

interface QrCodeCardProps {
  roomCode: string;
  shareUrl: string;
}

export function QrCodeCard({ roomCode, shareUrl }: QrCodeCardProps) {
  const [copied, setCopied] = useState(false);

  const qr = useMemo(() => {
    const encodedCode = encodeURIComponent(roomCode);
    const candidates: string[] = [shareUrl];
    if (typeof window !== 'undefined') {
      const originUrl = `${window.location.origin}/room/${encodedCode}`;
      if (originUrl.length < shareUrl.length) {
        candidates.push(originUrl);
      }
    }
    candidates.push(`/room/${encodedCode}`);

    let lastError: unknown;
    for (const candidate of candidates) {
      try {
        return buildQrSvgData(candidate, {
          quietZone: 4,
          darkColor: '#0E0B14',
          lightColor: '#FFFFFF',
        });
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError ?? new Error('Impossible de générer le QR code.');
  }, [shareUrl, roomCode]);

  const handleCopy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      }
    } catch {
      // Ignore silently on insecure contexts.
    }
  };

  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const handleShare = async () => {
    try {
      await navigator.share({
        title: 'La Taverne',
        text: `Rejoins ma partie à La Taverne, salon ${roomCode} :`,
        url: shareUrl,
      });
    } catch (error) {
      // Fermer le menu de partage n'est pas une erreur.
      if ((error as { name?: string } | null)?.name !== 'AbortError') await handleCopy();
    }
  };

  return (
    <div className="cel-outline-md flex flex-col items-center gap-3 rounded-[18px] bg-surface-paper p-4 text-ink-paper">
      <div className="rounded-[12px] border-[2.5px] border-ink-outline bg-white p-2">
        <svg
          width={184}
          height={184}
          viewBox={`0 0 ${qr.viewBoxSize} ${qr.viewBoxSize}`}
          shapeRendering="crispEdges"
          role="img"
          aria-label={`QR code pour rejoindre le salon ${roomCode}`}
          className="block h-[184px] w-[184px]"
        >
          <rect width={qr.viewBoxSize} height={qr.viewBoxSize} fill={qr.lightColor} />
          <path d={qr.pathD} fill={qr.darkColor} />
        </svg>
      </div>

      <div className="flex w-full items-center justify-between gap-2">
        <div className="flex flex-col">
          <span className="font-mono text-[12px] font-bold tracking-[0.3px] text-ink-paper-soft uppercase">
            Code salon
          </span>
          <span className="font-mono text-[22px] font-bold tracking-[0.16em] text-ink-paper tabular-nums">
            {roomCode}
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            void handleCopy();
          }}
          className="cel-outline-sm cel-press inline-flex min-h-[48px] shrink-0 cursor-pointer items-center gap-1.5 rounded-[12px] bg-surface-slate px-3.5 font-display text-[13px] font-black tracking-[0.02em] text-ink-light uppercase"
        >
          {copied ? <CheckIcon size={16} /> : <CopyIcon size={16} />}
          <span>{copied ? 'Copié' : 'Copier'}</span>
        </button>
      </div>

      {canShare ? (
        <button
          type="button"
          onClick={() => {
            void handleShare();
          }}
          className="cel-outline-md cel-press inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-primary-amber px-4 font-display text-[16px] font-black text-ink-on-amber uppercase"
        >
          <ShareIcon size={18} />
          <span>Inviter</span>
        </button>
      ) : null}
    </div>
  );
}
