import * as React from "react";

interface Props extends React.SVGProps<SVGSVGElement> {
  className?: string;
  strokeWidth?: number;
}

/**
 * FitQuill brand mark: a quill pen whose writing tip is drawing a cardiogram
 * wave — one upward spike (R) and one downward spike (S), then baseline.
 * Lucide-compatible: uses `currentColor` and accepts the same stroke/className
 * props as lucide-react icons.
 */
export function QuillIcon({
  className,
  strokeWidth = 2,
  ...rest
}: Props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      {...rest}
    >
      {/* Vane (feather body). */}
      <path d="M20.24 12.24a6 6 0 0 0-8.49-8.49L5 10.5V19h8.5z" />
      {/* Rachis (spine) extending past the body to a writing tip. */}
      <line x1="16" x2="2" y1="8" y2="22" />
      {/* Mid-feather barb division. */}
      <line x1="17.5" x2="9" y1="15" y2="15" />
      {/* Writing trace emerging from the tip — a tiny ECG-style wave: short
          baseline, R-spike up, S-spike down, return to baseline. */}
      <path d="M2.5 22 L4 22 L5 18.5 L6 23 L7 22 L10 22" />
    </svg>
  );
}
