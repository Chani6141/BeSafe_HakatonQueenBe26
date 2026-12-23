import type { ReactNode, SVGProps } from "react";

// Inline icons copied from the approved designs (24x24 grid, stroke style).
function Icon({ size, children, ...rest }: { size: number; children: ReactNode } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const ShieldCheckIcon = ({ size = 24 }: { size?: number }) => (
  <Icon size={size}>
    <path d="M12 2.5 4 5.5v6c0 5 3.4 8.6 8 10 4.6-1.4 8-5 8-10v-6z" />
    <path d="M8.5 12l2.5 2.5 4.5-5" />
  </Icon>
);
export const LockIcon = ({ size = 26 }: { size?: number }) => (
  <Icon size={size}>
    <rect x="5" y="10.5" width="14" height="10" rx="2" />
    <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
  </Icon>
);
export const EyeIcon = ({ size = 20 }: { size?: number }) => (
  <Icon size={size}>
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
  </Icon>
);
export const EyeOffIcon = ({ size = 20 }: { size?: number }) => (
  <Icon size={size}>
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
    <path d="M4 4l16 16" />
  </Icon>
);
export const ChevronIcon = ({ direction, size = 18 }: { direction: "left" | "right"; size?: number }) => (
  <Icon size={size} strokeWidth={2.2}>
    <path d={direction === "right" ? "M9 6l6 6-6 6" : "M15 6l-6 6 6 6"} />
  </Icon>
);
export const InfoIcon = ({ size = 16 }: { size?: number }) => (
  <Icon size={size}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5M12 8h.01" />
  </Icon>
);
export const AlertCircleIcon = ({ size = 18 }: { size?: number }) => (
  <Icon size={size} strokeWidth={2.2}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7.5v5.5M12 16.5h.01" />
  </Icon>
);
export const RulesIcon = ({ size = 18 }: { size?: number }) => (
  <Icon size={size}>
    <path d="M4 6h16M4 12h16M4 18h10" />
  </Icon>
);
export const ReportsIcon = ({ size = 18 }: { size?: number }) => (
  <Icon size={size}>
    <path d="M5 21V4h11l-1.5 4L16 12H5" />
  </Icon>
);
export const ChevronDownIcon = ({ size = 16 }: { size?: number }) => (
  <Icon size={size} strokeWidth={2.2}>
    <path d="m6 9 6 6 6-6" />
  </Icon>
);
export const RefreshIcon = ({ size = 16 }: { size?: number }) => (
  <Icon size={size} strokeWidth={2.2}>
    <path d="M20 12a8 8 0 1 1-2.6-5.9M20 4v4.5h-4.5" />
  </Icon>
);
export const StatsIcon = ({ size = 18 }: { size?: number }) => (
  <Icon size={size}>
    <path d="M5 20V11M12 20V4M19 20v-6" />
  </Icon>
);

// Severity icons from the rules-list design (high = octagon, medium = triangle, support = heart).
export const SeverityHighIcon = ({ size = 14 }: { size?: number }) => (
  <Icon size={size} strokeWidth={2.4}>
    <path d="M8 2.5h8l5.5 5.5v8L16 21.5H8L2.5 16V8zM12 7.5v5M12 16h.01" />
  </Icon>
);
export const SeverityMediumIcon = ({ size = 14 }: { size?: number }) => (
  <Icon size={size} strokeWidth={2.4}>
    <path d="M12 3.5 2.5 20h19zM12 10v4.5M12 17.2h.01" />
  </Icon>
);
/** Low is not drawn in the admin designs; same circle-with-i the extension uses for low severity. */
export const SeverityLowIcon = ({ size = 14 }: { size?: number }) => (
  <Icon size={size} strokeWidth={2.4}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5M12 8h.01" />
  </Icon>
);
export const SupportHeartIcon = ({ size = 14 }: { size?: number }) => (
  <Icon size={size} strokeWidth={2.4}>
    <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
  </Icon>
);
export const SignOutIcon = ({ size = 16 }: { size?: number }) => (
  <Icon size={size}>
    <path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" />
  </Icon>
);
export const CheckIcon = ({ size = 18 }: { size?: number }) => (
  <Icon size={size} strokeWidth={2.4}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Icon>
);
export const MinusCircleIcon = ({ size = 18 }: { size?: number }) => (
  <Icon size={size} strokeWidth={2.2}>
    <circle cx="12" cy="12" r="9" />
    <path d="M8 12h8" />
  </Icon>
);
/** Shield with an exclamation mark: the Watchlist entry in the sidebar (Watchlist boards). */
export const WatchlistIcon = ({ size = 20 }: { size?: number }) => (
  <Icon size={size}>
    <path d="M12 2.5 4 5.5v6c0 5 3.4 8.6 8 10 4.6-1.4 8-5 8-10v-6z" />
    <path d="M12 8v4.5" />
    <path d="M12 16h.01" />
  </Icon>
);
export const CloseIcon = ({ size = 20 }: { size?: number }) => (
  <Icon size={size}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Icon>
);
