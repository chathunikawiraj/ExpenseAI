import React, { useState, type InputHTMLAttributes } from 'react';
import { Eye, EyeOff } from 'lucide-react';

type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>;

export const PasswordInput: React.FC<PasswordInputProps> = ({ className, ...props }) => {
  const [isVisible, setIsVisible] = useState(false);

  return (
    <div className="relative">
      <input
        {...props}
        type={isVisible ? 'text' : 'password'}
        className={className}
      />
      <button
        type="button"
        onClick={() => setIsVisible((visible) => !visible)}
        aria-label={isVisible ? 'Hide password' : 'Show password'}
        aria-pressed={isVisible}
        className="absolute inset-y-0 right-0 flex items-center justify-center px-3 text-navy-muted hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-r-2xl"
      >
        {isVisible
          ? <EyeOff className="w-4 h-4" aria-hidden="true" />
          : <Eye className="w-4 h-4" aria-hidden="true" />}
      </button>
    </div>
  );
};
