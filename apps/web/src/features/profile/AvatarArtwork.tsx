import { getAvatarById } from '@cdi/shared/profile-client';

interface AvatarArtworkProps {
  avatarId: string;
  size?: number;
  className?: string;
}

function renderMascotPaths(avatarId: string, accent: string) {
  switch (avatarId) {
    case 'renard-bar':
      return (
        <>
          <path d="M5 9L7 4l4 3h2l4-3 2 5v5a7 7 0 0 1-14 0V9Z" fill={accent} stroke="#0E0B14" />
          <path d="M8 14l4 3 4-3" fill="#FDF7EC" stroke="#0E0B14" />
          <circle cx="9.5" cy="11.5" r="1" fill="#0E0B14" stroke="none" />
          <circle cx="14.5" cy="11.5" r="1" fill="#0E0B14" stroke="none" />
        </>
      );
    case 'chouette-table':
      return (
        <>
          <rect x="5" y="5" width="14" height="14" rx="6" fill="#484058" stroke="#0E0B14" />
          <circle cx="9.5" cy="11" r="2.5" fill={accent} stroke="#0E0B14" />
          <circle cx="14.5" cy="11" r="2.5" fill={accent} stroke="#0E0B14" />
          <circle cx="9.5" cy="11" r="0.9" fill="#0E0B14" stroke="none" />
          <circle cx="14.5" cy="11" r="0.9" fill="#0E0B14" stroke="none" />
          <path d="M12 13l-1.5 2.5h3L12 13Z" fill="#FFB800" stroke="#0E0B14" />
        </>
      );
    case 'ours-fute':
      return (
        <>
          <circle cx="7" cy="7" r="2.5" fill={accent} stroke="#0E0B14" />
          <circle cx="17" cy="7" r="2.5" fill={accent} stroke="#0E0B14" />
          <circle cx="12" cy="13" r="6.5" fill={accent} stroke="#0E0B14" />
          <ellipse cx="12" cy="15" rx="3" ry="2.2" fill="#F6EDE0" stroke="#0E0B14" />
          <circle cx="9.5" cy="11.5" r="1" fill="#0E0B14" stroke="none" />
          <circle cx="14.5" cy="11.5" r="1" fill="#0E0B14" stroke="none" />
        </>
      );
    case 'grenouille-de':
      return (
        <>
          <circle cx="8" cy="7.5" r="2.6" fill={accent} stroke="#0E0B14" />
          <circle cx="16" cy="7.5" r="2.6" fill={accent} stroke="#0E0B14" />
          <ellipse cx="12" cy="14" rx="7" ry="5.2" fill="#2CB56D" stroke="#0E0B14" />
          <circle cx="8" cy="7.5" r="1" fill="#0E0B14" stroke="none" />
          <circle cx="16" cy="7.5" r="1" fill="#0E0B14" stroke="none" />
          <path d="M8.5 14.5q3.5 2.5 7 0" stroke="#0E0B14" />
        </>
      );
    case 'corbeau-carte':
      return (
        <>
          <circle cx="12" cy="12" r="6.5" fill="#32294A" stroke="#0E0B14" />
          <path d="M12 10l5 2.5-5 2.5V10Z" fill={accent} stroke="#0E0B14" />
          <circle cx="9.5" cy="10.5" r="1.4" fill="#FDF7EC" stroke="#0E0B14" />
          <circle cx="9.5" cy="10.5" r="0.6" fill="#0E0B14" stroke="none" />
        </>
      );
    case 'loutre-mousse':
      return (
        <>
          <ellipse cx="12" cy="13" rx="6.8" ry="6" fill="#C87624" stroke="#0E0B14" />
          <ellipse cx="12" cy="15" rx="4.2" ry="3" fill="#F6EDE0" stroke="#0E0B14" />
          <path d="M9 6.5a2 2 0 0 1 6 0" fill={accent} stroke="#0E0B14" />
          <circle cx="9.5" cy="11.5" r="1" fill="#0E0B14" stroke="none" />
          <circle cx="14.5" cy="11.5" r="1" fill="#0E0B14" stroke="none" />
        </>
      );
    case 'dragon-feu':
      return (
        <>
          <path d="M7 9L5.5 4.5 9.5 7M17 9l1.5-4.5L14.5 7" fill={accent} stroke="#0E0B14" />
          <path d="M6 10a6 6 0 0 1 12 0v4a6 6 0 0 1-12 0v-4Z" fill="#C92434" stroke="#0E0B14" />
          <path d="M9 15.5l3-1.5 3 1.5" stroke={accent} />
          <circle cx="9.5" cy="11.5" r="1.1" fill={accent} stroke="none" />
          <circle cx="14.5" cy="11.5" r="1.1" fill={accent} stroke="none" />
        </>
      );
    case 'chat-nocturne':
    default:
      return (
        <>
          <path d="M6 10l1.2-5.2 4.3 3h1l4.3-3L18 10v4a6 6 0 0 1-12 0v-4Z" fill="#181423" stroke="#0E0B14" />
          <circle cx="9.5" cy="12" r="1.4" fill={accent} stroke="none" />
          <circle cx="14.5" cy="12" r="1.4" fill={accent} stroke="none" />
          <path d="M11 15l1 1 1-1" stroke="#FDF7EC" />
        </>
      );
  }
}

export function AvatarArtwork({ avatarId, size = 36, className }: AvatarArtworkProps) {
  const avatar = getAvatarById(avatarId);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
      aria-label={avatar.label}
      className={className}
      style={{
        backgroundColor: avatar.bgHex,
        borderRadius: '10px',
      }}
    >
      {renderMascotPaths(avatar.id, avatar.accentHex)}
    </svg>
  );
}
