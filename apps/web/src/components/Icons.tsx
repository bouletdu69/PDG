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

export function ShieldIcon(props: IconProps) {
  return (
    <SvgBase {...props}>
      <path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3Z" />
      <path d="M12 8v5" />
      <path d="M12 16.5h.01" />
    </SvgBase>
  );
}
