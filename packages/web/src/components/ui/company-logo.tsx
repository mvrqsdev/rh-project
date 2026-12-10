export interface CompanyLogoProps {
  name: string;
  /** URL assinada do server (expira em 1h), ou null sem logo. */
  logoUrl: string | null;
  size?: 'sm' | 'md';
}

/** A logo da empresa ou, sem logo, as iniciais do nome. */
export function CompanyLogo({ name, logoUrl, size = 'sm' }: CompanyLogoProps) {
  const box = size === 'sm' ? 'size-6 text-[10px]' : 'size-8 text-xs';
  if (logoUrl) {
    return (
      // URL assinada de outro host (o storage), que expira: o otimizador de
      // imagens do Next não ajuda aqui.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={logoUrl}
        alt=""
        className={`${box} shrink-0 rounded object-contain`}
      />
    );
  }

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join('');
  return (
    <span
      aria-hidden
      className={`${box} inline-flex shrink-0 items-center justify-center rounded bg-zinc-100 font-semibold text-zinc-500`}
    >
      {initials}
    </span>
  );
}
