import type { ReactNode } from 'react';
import { ExternalLink } from 'lucide-react';
import { sanitizeExternalUrl } from '../utils/parse';

export interface SafeLinkProps {
  href: string | null | undefined;
  children: ReactNode;
  ariaLabel?: string;
  fallbackText?: string;
  className?: string;
  showIcon?: boolean;
}

/**
 * External link component that validates URLs via `sanitizeExternalUrl`,
 * forces `target="_blank" rel="noopener noreferrer"`, and guarantees a >=44px touch target.
 */
export function SafeLink({
  href,
  children,
  ariaLabel,
  fallbackText,
  className = '',
  showIcon = true,
}: SafeLinkProps) {
  const safeUrl = sanitizeExternalUrl(href);

  if (!safeUrl) {
    return fallbackText ? (
      <span className="text-xs" style={{ color: 'var(--color-ink-muted)' }}>
        {fallbackText}
      </span>
    ) : null;
  }

  return (
    <a
      href={safeUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={ariaLabel}
      className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium underline-offset-2 transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 ${className}`}
      style={{
        color: 'var(--color-brand-primary)',
        outlineColor: 'var(--color-brand-primary)',
      }}
    >
      <span>{children}</span>
      {showIcon ? <ExternalLink aria-hidden="true" className="h-4 w-4 shrink-0" /> : null}
    </a>
  );
}
