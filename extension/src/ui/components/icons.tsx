import type { SVGProps } from "react";

/**
 * Icons copied from the approved designs (original HTML exports): 24x24 viewBox, stroke-only,
 * round caps and joins, stroke width 2.2. Paths are unchanged.
 * They are decorative (aria-hidden): the meaning is carried by the visible label and the
 * button's aria-label, so severity is never conveyed by shape or color alone.
 */
export interface IconProps extends Omit<SVGProps<SVGSVGElement>, "children"> {
  /** Rendered size in px. The badge uses 16. */
  size?: number;
}

function Icon({ size = 16, children, ...rest }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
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

/** Low severity: circle with "i". */
export function InfoCircleIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </Icon>
  );
}

/** Medium severity: triangle with "!". */
export function TriangleAlertIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 3.5 2.5 20h19z" />
      <path d="M12 10v4.5M12 17.2h.01" />
    </Icon>
  );
}

/** High severity: octagon with "!". */
export function OctagonAlertIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M8 2.5h8l5.5 5.5v8L16 21.5H8L2.5 16V8z" />
      <path d="M12 7.5v5M12 16h.01" />
    </Icon>
  );
}

/** self_harm support variant: heart. */
export function HeartIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
    </Icon>
  );
}

/** Shield with a check: the Warnly mark in the popover header (stroke 2, as in the design). */
export function ShieldCheckIcon({ size = 20, ...props }: IconProps) {
  return (
    <Icon size={size} strokeWidth={2} {...props}>
      <path d="M12 2.5 4 5.5v6c0 5 3.4 8.6 8 10 4.6-1.4 8-5 8-10v-6z" />
      <path d="M8.5 12l2.5 2.5 4.5-5" />
    </Icon>
  );
}

/** Flag: the Report button (size 18, stroke 2, as in the design). */
export function FlagIcon({ size = 18, ...props }: IconProps) {
  return (
    <Icon size={size} strokeWidth={2} {...props}>
      <path d="M5 21V4h11l-1.5 4L16 12H5" />
    </Icon>
  );
}

/** Phone handset: the ERAN row (stroke 2, as in the design). */
export function PhoneIcon({ size = 20, ...props }: IconProps) {
  return (
    <Icon size={size} strokeWidth={2} {...props}>
      <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />
    </Icon>
  );
}

/** Two people: "tell an adult you trust". */
export function PeopleIcon({ size = 20, ...props }: IconProps) {
  return (
    <Icon size={size} strokeWidth={2} {...props}>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 20a6 6 0 0 1 12 0" />
      <circle cx="17" cy="9" r="2.5" />
      <path d="M16 14.5a5 5 0 0 1 5 5.5" />
    </Icon>
  );
}

/** Speech bubble: the SAHAR row (stroke 2, as in the design). */
export function ChatIcon({ size = 20, ...props }: IconProps) {
  return (
    <Icon size={size} strokeWidth={2} {...props}>
      <path d="M4 5h16v11H9l-5 4z" />
    </Icon>
  );
}

/** Open arc: the "Sending…" spinner (rotated by CSS; static under reduced motion). */
export function SpinnerIcon({ size = 18, ...props }: IconProps) {
  return (
    <Icon size={size} strokeWidth={2.4} {...props}>
      <path d="M12 3a9 9 0 1 0 9 9" />
    </Icon>
  );
}

/** Check mark: "already reported" and the success snackbar. */
export function CheckIcon({ size = 18, ...props }: IconProps) {
  return (
    <Icon size={size} {...props}>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </Icon>
  );
}

/** Circle with "!": the failure snackbar. */
export function AlertCircleIcon({ size = 18, ...props }: IconProps) {
  return (
    <Icon size={size} {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5v5.5M12 16.5h.01" />
    </Icon>
  );
}

/** Copy: two overlapping squares (the Copy button of the composer warning). */
export function CopyIcon({ size = 15, ...props }: IconProps) {
  return (
    <Icon size={size} strokeWidth={2} {...props}>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" />
    </Icon>
  );
}

/** Chevron of the "Show all" expander: points up when open, down when closed. */
export function ChevronIcon({ open, ...props }: IconProps & { open: boolean }) {
  return (
    <Icon {...props}>
      <path d={open ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"} />
    </Icon>
  );
}

/** Close "X" (stroke 2, as in the design). */
export function CloseIcon({ size = 18, ...props }: IconProps) {
  return (
    <Icon size={size} strokeWidth={2} {...props}>
      <path d="M6 6l12 12M18 6 6 18" />
    </Icon>
  );
}
