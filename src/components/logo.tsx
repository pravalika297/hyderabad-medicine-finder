export function LogoMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="medifind-mark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--primary)" />
          <stop offset="1" stopColor="var(--secondary)" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#medifind-mark)" />
      <path
        d="M32 12c-9.4 0-17 7.3-17 16.4C15 40.2 32 53 32 53s17-12.8 17-24.600C49 19.300 41.400 12 32 12z"
        fill="var(--primary-foreground)"
      />
      <path d="M29 20h6v5.500h5.500v6H35V37h-6v-5.500h-5.500v-6H29z" fill="var(--primary)" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark />
      <span className="font-display text-lg font-extrabold tracking-tight text-foreground">
        MediFind <span className="text-secondary">AI</span>
      </span>
    </span>
  );
}
