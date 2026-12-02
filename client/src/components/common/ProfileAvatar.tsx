import React from 'react';

interface ProfileAvatarProps {
  name: string;
  avatarUrl?: string | null;
  className: string;
}

export const ProfileAvatar: React.FC<ProfileAvatarProps> = ({ name, avatarUrl, className }) => (
  <div
    role="img"
    aria-label={`${name || 'User'}'s profile picture`}
    className={`flex items-center justify-center overflow-hidden rounded-full bg-purple-100 font-bold text-primary ${className}`}
  >
    {avatarUrl ? (
      <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
    ) : (
      <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden="true">
        <circle cx="50" cy="38" r="28" fill="#201A14" />
        <circle cx="50" cy="46" r="22" fill="#FBD38D" />
        <rect x="44" y="64" width="12" height="12" fill="#F6AD55" />
        <circle cx="42" cy="45" r="7" fill="none" stroke="#F0782F" strokeWidth="2.5" />
        <circle cx="58" cy="45" r="7" fill="none" stroke="#F0782F" strokeWidth="2.5" />
        <line x1="49" y1="45" x2="51" y2="45" stroke="#F0782F" strokeWidth="2.5" />
        <path d="M 45 56 Q 50 61 55 56" fill="none" stroke="#7B341E" strokeWidth="2" strokeLinecap="round" />
        <path d="M 22 95 Q 50 72 78 95 Z" fill="#F0782F" />
        <path d="M 44 80 L 50 95 L 56 80 Z" fill="#FFFFFF" />
      </svg>
    )}
  </div>
);
