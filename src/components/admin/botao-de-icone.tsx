'use client';

import { useEffect, useState, type ButtonHTMLAttributes } from 'react';

type Icone = 'inativar' | 'deletar';

function Desenho({ icone }: { icone: Icone }) {
  const comum = {
    width: 16,
    height: 16,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.5,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };
  return icone === 'inativar' ? (
    <svg {...comum}>
      <circle cx="8" cy="8" r="6" />
      <path d="m5.6 5.6 4.8 4.8M10.4 5.6l-4.8 4.8" />
    </svg>
  ) : (
    <svg {...comum}>
      <path d="M2.5 4.5h11M6 4.5V3a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1.5M4 4.5l.6 8a1 1 0 0 0 1 .9h4.8a1 1 0 0 0 1-.9l.6-8M6.5 7v4M9.5 7v4" />
    </svg>
  );
}

/**
 * Botão só com ícone das ações em linha (Inativar, Deletar). A dica aparece ao passar o mouse ou
 * ao focar pelo teclado, em posição fixa, para não ser cortada pela rolagem da tabela ou do modal.
 * O nome acessível é "<dica> <nome>", ex.: "Inativar bancada 07 do galpão F SDR".
 */
export function BotaoDeIcone({
  icone,
  dica,
  nome,
  className = '',
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-label'> & {
  icone: Icone;
  /** texto da dica e início do nome acessível */
  dica: string;
  /** o que sofre a ação: "bancada 07 do galpão F SDR" */
  nome: string;
}) {
  const [dicaAberta, setDicaAberta] = useState<{ x: number; y: number; abaixo: boolean } | null>(
    null,
  );

  function mostrar(botao: HTMLElement) {
    const r = botao.getBoundingClientRect();
    const abaixo = r.top < 40;
    setDicaAberta({ x: r.left + r.width / 2, y: abaixo ? r.bottom + 6 : r.top - 6, abaixo });
  }

  useEffect(() => {
    if (!dicaAberta) return;
    const fechar = () => setDicaAberta(null);
    window.addEventListener('scroll', fechar, true);
    window.addEventListener('resize', fechar);
    return () => {
      window.removeEventListener('scroll', fechar, true);
      window.removeEventListener('resize', fechar);
    };
  }, [dicaAberta]);

  return (
    <>
      <button
        type="button"
        {...props}
        aria-label={`${dica} ${nome}`}
        onMouseEnter={(e) => mostrar(e.currentTarget)}
        onMouseLeave={() => setDicaAberta(null)}
        onFocus={(e) => {
          // só pelo teclado: depois de um clique o foco não deve deixar a dica presa
          if (e.currentTarget.matches(':focus-visible')) mostrar(e.currentTarget);
        }}
        onBlur={() => setDicaAberta(null)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setDicaAberta(null);
        }}
        className={`inline-flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-md border border-border-strong text-danger disabled:opacity-40 max-lg:h-[44px] max-lg:w-[44px] ${className}`}
      >
        <Desenho icone={icone} />
      </button>
      {dicaAberta ? (
        <span
          aria-hidden
          style={{
            left: dicaAberta.x,
            top: dicaAberta.y,
            transform: dicaAberta.abaixo ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
          }}
          className="t-caption pointer-events-none fixed z-[60] whitespace-nowrap rounded-sm border border-border-strong bg-elevated px-sm py-xs text-text-primary shadow-[0_8px_20px_rgba(0,0,0,0.45)]"
        >
          {dica}
        </span>
      ) : null}
    </>
  );
}
