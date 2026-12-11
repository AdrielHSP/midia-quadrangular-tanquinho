type P = { className?: string };
const base = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

export const Simbolo = ({ className }: P) => (
  <svg viewBox="0 0 100 100" className={className} {...base} strokeWidth={5} strokeLinecap="butt" aria-hidden>
    <path d="M50 0V100M0 50H100" />
    <path d="M25 8V42M13 19H37" />
    <path d="M59 12C60 22 63 29 70 31L76 23C79 19 84 18 88 20L93 21L89 24C89 31 85 37 77 39L71 45L66 41L68 38C62 37 59 32 59 24Z" />
    <path d="M12 59H38L37 63C35 72 31 76 28 78L30 87L34 91H16L20 87L22 78C19 76 15 72 13 63Z" />
    <path d="M61 64L67 75L75 59L83 75L89 64L87 84H63Z" />
    <path d="M63 91H87" />
  </svg>
);
export const IcInicio = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base}><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /></svg>
);
export const IcEscala = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5" /><path d="M16 11l2 2 4-4" /></svg>
);
export const IcAgenda = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
);
export const IcArtes = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base}><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="9" cy="9" r="2" /><path d="M21 15l-5-5L5 21" /></svg>
);
export const IcMidia = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base}><path d="M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z" /><circle cx="12" cy="13" r="4" /></svg>
);
export const IcPerfil = ({ className }: P) => (
  <svg viewBox="0 0 24 24" className={className} {...base}><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4 4.2-6 8-6s7 2 8 6" /></svg>
);
