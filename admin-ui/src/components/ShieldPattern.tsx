/** The faint repeating shield used behind the dark surfaces (login background, sidebar). */
export function ShieldPattern({ id, opacity }: { id: string; opacity: number }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      xmlns="http://www.w3.org/2000/svg"
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
    >
      <defs>
        <pattern id={id} width="72" height="72" patternUnits="userSpaceOnUse">
          <g fill="none" stroke="#C9A4F2" strokeOpacity={opacity} strokeWidth="1.4" strokeLinejoin="round" transform="translate(24 22)">
            <path d="M12 2.5 4 5.5v6c0 5 3.4 8.6 8 10 4.6-1.4 8-5 8-10v-6z" />
            <path d="M8.5 12l2.5 2.5 4.5-5" />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}
