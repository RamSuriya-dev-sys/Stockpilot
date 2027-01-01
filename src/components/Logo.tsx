export function BrandMark({ size = 32, inverted = false }: { size?: number; inverted?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        width="36"
        height="36"
        rx="8"
        fill={inverted ? '#FFFFFF' : '#142D4E'}
      />
      <path
        d="M10 22.5L18 27L26 22.5V13.5L18 9L10 13.5V22.5Z"
        stroke={inverted ? '#142D4E' : '#FFFFFF'}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M10 13.5L18 18L26 13.5"
        stroke={inverted ? '#142D4E' : '#FFFFFF'}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M18 18V27"
        stroke={inverted ? '#0D9488' : '#2DD4BF'}
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
