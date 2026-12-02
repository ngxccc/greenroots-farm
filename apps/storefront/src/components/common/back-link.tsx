"use client";

import type { MouseEvent } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

interface BackLinkProps {
  readonly href: string;
  readonly label?: string;
  readonly className?: string;
}

export function canNavigateBackInHistory(
  historyLength: number,
  referrer: string,
  currentOrigin: string,
): boolean {
  if (historyLength <= 1) {
    return false;
  }

  if (!referrer) {
    return true;
  }

  try {
    return new URL(referrer).origin === currentOrigin;
  } catch {
    return false;
  }
}

export function BackLink({
  href,
  label = "Quay lại",
  className,
}: BackLinkProps) {
  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    ) {
      return;
    }

    if (
      typeof window !== "undefined" &&
      canNavigateBackInHistory(
        window.history.length,
        document.referrer,
        window.location.origin,
      )
    ) {
      event.preventDefault();
      window.history.back();
    }
  }

  return (
    <div className={className}>
      <Link
        href={href}
        onClick={handleClick}
        className="inline-flex items-center gap-1.5 rounded text-sm font-medium text-gray-600 transition-colors hover:text-gray-900 focus-visible:ring-2 focus-visible:ring-brand-forest focus-visible:outline-none"
      >
        <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </Link>
    </div>
  );
}
