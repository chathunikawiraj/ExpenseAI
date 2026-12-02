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
      <span aria-hidden="true">{name.trim().charAt(0).toUpperCase() || 'U'}</span>
    )}
  </div>
);
