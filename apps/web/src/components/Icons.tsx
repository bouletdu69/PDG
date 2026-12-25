interface IconProps {
  className?: string;
  size?: number;
}

function SvgBase({
  size = 18,
  className,
  children,
}: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {children}
    </svg>
  );
}

export function BeerIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M17 11h1a3 3 0 0 1 0 6h-1" />
      <path d="M5 8h12v10a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V8Z" />
      <path d="M5 8a3 3 0 0 1 3-3h1a3 3 0 0 1 6 0h1a3 3 0 0 1 1 5.8" />
    </SvgBase>
  );
}

export function CardsIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <rect x="4" y="4" width="11" height="16" rx="2" />
      <path d="M15 7h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-7" />
    </SvgBase>
  );
}

export function FlameIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M12 3q1 4 4 6.5t3 5.5a7 7 0 1 1-14 0q0-3 2-5.5t2-3.5q.5 2.5 3 3-1-3 0-6Z" />
    </SvgBase>
  );
}

export function GridIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </SvgBase>
  );
}

export function HomeIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M3 10.5L12 3l9 7.5" />
      <path d="M5 9.5V20h14V9.5" />
    </SvgBase>
  );
}

export function UserIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <circle cx="12" cy="8" r="4" />
      <path d="M5 20a7 7 0 0 1 14 0" />
    </SvgBase>
  );
}

export function UsersIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
      <circle cx="17" cy="9" r="2.5" />
      <path d="M18.5 14.5a4.5 4.5 0 0 1 3 4.5" />
    </SvgBase>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M18 6L6 18M6 6l12 12" />
    </SvgBase>
  );
}

export function QrCodeIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <path d="M14 14h3v3h-3zM20 14v3M14 20h6" />
    </SvgBase>
  );
}

export function ArrowLeftIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M19 12H5" />
      <path d="M11 6l-6 6 6 6" />
    </SvgBase>
  );
}

export function SearchIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </SvgBase>
  );
}

export function ShieldIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3Z" />
      <path d="M12 8v5" />
      <path d="M12 16.5h.01" />
    </SvgBase>
  );
}

export function DiceIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="M9 9h.01M15 9h.01M12 12h.01M9 15h.01M15 15h.01" />
    </SvgBase>
  );
}

export function WifiOffIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M2 2l20 20" />
      <path d="M8.5 16.5a5 5 0 0 1 7 0" />
      <path d="M5 12.8a10 10 0 0 1 5.2-2.6" />
      <path d="M12 20h.01" />
    </SvgBase>
  );
}

export function RefreshIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M20 11a8 8 0 1 0-2.3 5.7L20 14.5" />
      <path d="M20 4v7h-7" />
    </SvgBase>
  );
}

export function EyeIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" />
      <circle cx="12" cy="12" r="3" />
    </SvgBase>
  );
}

export function EyeOffIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M3 3l18 18" />
      <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
      <path d="M9.9 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-4.3 4.9" />
      <path d="M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a10.4 10.4 0 0 0 5.4-1.5" />
    </SvgBase>
  );
}

export function LogOutIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="M16 17l5-5-5-5" />
      <path d="M21 12H9" />
    </SvgBase>
  );
}

export function TrashIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M3 6h18" />
      <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6M14 11v6" />
    </SvgBase>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M20 6L9 17l-5-5" />
    </SvgBase>
  );
}

export function FileTextIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
      <path d="M14 2v6h6" />
      <path d="M8 13h8M8 17h5" />
    </SvgBase>
  );
}

export function StarIcon({ filled = false, ...props }: IconProps & { filled?: boolean }) {
  return (
    <SvgBase {...props}>
      <path
        d="M12 3.2l2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17.1 6.6 20l1-6.1-4.4-4.3 6.1-.9L12 3.2Z"
        fill={filled ? 'currentColor' : 'none'}
      />
    </SvgBase>
  );
}

export function HistoryIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
      <path d="M12 7v5l3 2" />
    </SvgBase>
  );
}

export function PlayIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M7 5l12 7-12 7V5Z" fill="currentColor" />
    </SvgBase>
  );
}

export function PauseIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M8 5v14M16 5v14" strokeWidth={4} />
    </SvgBase>
  );
}

export function MinusIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M5 12h14" />
    </SvgBase>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M12 5v14M5 12h14" />
    </SvgBase>
  );
}

export function CupIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M5 17h14" />
      <path d="M7 17l1.5-10h7L17 17" />
      <path d="M9.5 7V5.5a2.5 2.5 0 0 1 5 0V7" />
    </SvgBase>
  );
}

export function TrophyIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" />
      <path d="M7 6H4v2a3 3 0 0 0 3 3" />
      <path d="M17 6h3v2a3 3 0 0 1-3 3" />
      <path d="M12 14v4M8 20h8" />
    </SvgBase>
  );
}

export function AlertIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M12 3l10 18H2L12 3Z" />
      <path d="M12 10v4" />
      <path d="M12 17.5h.01" />
    </SvgBase>
  );
}

export function CopyIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </SvgBase>
  );
}

export function RotateCwIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M21 12a9 9 0 1 1-2.64-6.36L21 8" />
      <path d="M21 3v5h-5" />
    </SvgBase>
  );
}

export function RotateCcwIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M3 12a9 9 0 1 0 2.64-6.36L3 8" />
      <path d="M3 3v5h5" />
    </SvgBase>
  );
}

export function CrownIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M3 18h18l-1.5-10-4.5 4-3-6-3 6-4.5-4L3 18Z" />
    </SvgBase>
  );
}

export function ScaleIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M12 3v18M5 7h14" />
      <path d="M7 7l-3 7h6L7 7Z" />
      <path d="M17 7l-3 7h6l-3-7Z" />
      <path d="M8 21h8" />
    </SvgBase>
  );
}

export function HelpCircleIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.4 9.5a2.7 2.7 0 0 1 5.2.9c0 1.8-2.6 2.1-2.6 3.7" />
      <path d="M12 17.2h.01" />
    </SvgBase>
  );
}

export function MessageSquareIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z" />
      <path d="M8 9h8M8 13h5" />
    </SvgBase>
  );
}

export function ShareIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M12 15V3M8 7l4-4 4 4" />
      <path d="M8 11H6a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-2" />
    </SvgBase>
  );
}

export function DownloadIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M12 3v12M7 10l5 5 5-5M5 21h14" />
    </SvgBase>
  );
}

/** Panneau sens interdit. */
export function NoEntryIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <circle cx="12" cy="12" r="10.5" fill="#C62433" stroke="#FFFFFF" strokeWidth="2" />
      <rect x="6" y="10" width="12" height="4" rx="1" fill="#FFFFFF" />
    </svg>
  );
}
