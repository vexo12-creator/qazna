export function BrandLogo({ size = 28 }: { size?: number }) {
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
      <circle cx="18" cy="18" r="16.5" stroke="#E7B94D" strokeWidth="1.75" fill="#151515" />
      <path
        d="M18 7.5L27 14L18 28.5L9 14L18 7.5Z"
        stroke="#E7B94D"
        strokeWidth="1.75"
        strokeLinejoin="round"
        fill="rgba(231,185,77,0.14)"
      />
      <path d="M13.5 14L18 11L22.5 14L18 21.5L13.5 14Z" fill="#E7B94D" />
    </svg>
  );
}
