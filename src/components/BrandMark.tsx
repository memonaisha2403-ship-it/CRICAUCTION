export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        width={compact ? 28 : 32}
        height={compact ? 28 : 32}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect width="36" height="36" rx="9" fill="#152238" stroke="#2563EB" strokeOpacity="0.65" strokeWidth="1.5" />
        <path
          d="M11 25L18 9L25 25"
          stroke="#3B82F6"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M13.5 20H22.5"
          stroke="#EAB308"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx="18" cy="9" r="2.2" fill="#F8FAFC" />
      </svg>
      <span className={`font-display font-bold tracking-tight text-white ${compact ? 'text-lg' : 'text-xl'}`}>
        CrestBid
      </span>
    </div>
  );
}
