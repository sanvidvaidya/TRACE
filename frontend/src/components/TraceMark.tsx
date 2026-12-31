import React from 'react';

/** The logo: a T with a piece missing. The red piece slides in and turns green once the plan is ready. */
export const TraceMark: React.FC<{ closed: boolean; className?: string }> = ({ closed, className }) => (
  <svg viewBox="0 0 39 42" className={className} aria-hidden="true" fill="currentColor">
    <path d="M0 0H38V9H23.5V18H14.5V9H0Z M14.5 30H23.5V42H14.5Z" />
    <rect className="piece" data-closed={closed} x="14.5" y="18" width="9" height="12" />
  </svg>
);
