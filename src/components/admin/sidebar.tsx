'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useId, useState } from 'react';
import { useDialogoModal } from '@/components/ui/dialogo';
import { Logo } from '@/components/ui/logo';

type Icone =
  | 'fila'
  | 'atendimentos'
  | 'motoristas'
  | 'bancadas'
  | 'bancada'
  | 'regiao'
  | 'administradores'
  | 'confirmacoes'
  | 'demonstrativos';

/** Ícones de 16 px da `Sidebar` do Figma; os itens que o Figma não tem seguem o mesmo traço. */
function IconeDoItem({ icone }: { icone: Icone }) {
  const comum = {
    width: 16,
    height: 16,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.5,
    strokeLinecap: 'round' as const,
    'aria-hidden': true,
    className: 'shrink-0',
  };
  switch (icone) {
    case 'fila':
      return (
        <svg {...comum}>
          <circle cx="8" cy="8" r="6" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'atendimentos':
      return (
        <svg {...comum}>
          <path d="M2 4h12M2 8h12M2 12h12" />
        </svg>
      );
    case 'motoristas':
      return (
        <svg {...comum}>
          <circle cx="8" cy="5.5" r="2.5" />
          <path d="M3 14c.6-2.6 2.6-4 5-4s4.4 1.4 5 4" />
        </svg>
      );
    case 'bancadas':
      return (
        <svg {...comum}>
          <rect x="2" y="2" width="5" height="5" rx="1" />
          <rect x="9" y="2" width="5" height="5" rx="1" />
          <rect x="2" y="9" width="5" height="5" rx="1" />
          <rect x="9" y="9" width="5" height="5" rx="1" />
        </svg>
      );
    case 'bancada':
      return (
        <svg {...comum}>
          <path d="M2 6h12M3 6v7M13 6v7M2 9.5h12" />
          <path d="M4 3h8l1 3H3z" />
        </svg>
      );
    case 'regiao':
      return (
        <svg {...comum}>
          <path d="M8 14.5s4.5-4.2 4.5-8a4.5 4.5 0 0 0-9 0c0 3.8 4.5 8 4.5 8Z" />
          <circle cx="8" cy="6.5" r="1.5" />
        </svg>
      );
    case 'administradores':
      return (
        <svg {...comum}>
          <path d="M8 1.5 13.5 3.5v4c0 3.2-2.3 5.6-5.5 7-3.2-1.4-5.5-3.8-5.5-7v-4z" />
        </svg>
      );
    case 'confirmacoes':
      return (
        <svg {...comum}>
          <path d="m2.5 8.5 3.5 3.5 7.5-8" />
        </svg>
      );
    case 'demonstrativos':
      return (
        <svg {...comum}>
          <path d="M4 14V9M8 14V5M12 14V2" />
        </svg>
      );
  }
}

interface Item {
  href: string;
  rotulo: string;
  icone: Icone;
  /** fase futura ou fatia ainda não entregue: aparece desabilitado com "Em breve" */
  emBreve?: boolean;
  apenasSuper?: boolean;
  /** grupo que abre no próprio menu lateral (RF25-CA9) */
  filhos?: Filho[];
}

interface Filho {
  href: string;
  rotulo: string;
  icone: Icone;
}

const ITENS: Item[] = [
  { href: '/admin', rotulo: 'Fila ao Vivo', icone: 'fila' },
  { href: '/admin/historico', rotulo: 'Histórico', icone: 'atendimentos' },
  { href: '/admin/motoristas', rotulo: 'Motoristas', icone: 'motoristas' },
  {
    href: '#bancadas-regioes',
    rotulo: 'Bancadas e Regiões',
    icone: 'bancadas',
    filhos: [
      { href: '/admin/bancadas', rotulo: 'Bancadas', icone: 'bancada' },
      { href: '/admin/regioes', rotulo: 'Regiões', icone: 'regiao' },
    ],
  },
  {
    href: '/admin/administradores',
    rotulo: 'Administradores',
    icone: 'administradores',
    apenasSuper: true,
  },
  { href: '/admin/confirmacoes', rotulo: 'Confirmações', icone: 'confirmacoes' },
  { href: '#demonstrativos', rotulo: 'Demonstrativos', icone: 'demonstrativos', emBreve: true },
];

/** padding lateral de 16 px: o ícone fica no centro do menu recolhido (72 px) */
const ITEM_DO_MENU =
  't-body-m flex min-h-[44px] items-center gap-md overflow-hidden whitespace-nowrap rounded-md px-base py-sm';

/** Item que abre os subitens logo abaixo dele; começa aberto quando a tela atual é um deles. */
function Grupo({ item, filhos, atual }: { item: Item; filhos: Filho[]; atual: string }) {
  const dentro = filhos.some((f) => f.href === atual);
  const [aberto, setAberto] = useState(dentro);
  const idDaLista = useId();
  return (
    <div className="flex flex-col gap-xs">
      <button
        type="button"
        aria-expanded={aberto}
        aria-controls={idDaLista}
        onClick={() => setAberto((a) => !a)}
        className={`${ITEM_DO_MENU} text-left hover:bg-elevated/60 ${
          dentro ? 'menu-grupo-atual text-primary' : 'text-text-secondary'
        }`}
      >
        <IconeDoItem icone={item.icone} />
        <span className="menu-texto">{item.rotulo}</span>
        <span
          aria-hidden
          className={`menu-texto ml-auto transition-transform ${aberto ? 'rotate-180' : ''}`}
        >
          ▾
        </span>
      </button>
      {aberto ? (
        <ul id={idDaLista} className="menu-subitens flex flex-col gap-xs">
          {filhos.map((f) => (
            <li key={f.href}>
              <Link
                href={f.href}
                aria-current={atual === f.href ? 'page' : undefined}
                className={`t-body-m flex min-h-[44px] items-center gap-md rounded-md py-sm pl-[28px] pr-md ${
                  atual === f.href
                    ? 'bg-elevated text-primary'
                    : 'text-text-secondary hover:bg-elevated/60'
                }`}
              >
                <IconeDoItem icone={f.icone} />
                {f.rotulo}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

interface DadosDoMenu {
  nome: string;
  papel: 'ADMIN' | 'SUPER_ADMIN';
  sair: () => Promise<void>;
}

/** Logo, navegação e rodapé com o admin logado; o mesmo conteúdo nos dois formatos do menu. */
function ConteudoDoMenu({ nome, papel, sair }: DadosDoMenu) {
  const atual = usePathname();
  return (
    <>
      <div className="menu-logo overflow-hidden px-xl pb-xl pt-2xl">
        <Logo largura={96} />
      </div>
      <hr className="border-border" />
      <nav aria-label="Painel" className="flex flex-col gap-xs p-md">
        {ITENS.filter((i) => !i.apenasSuper || papel === 'SUPER_ADMIN').map((i) =>
          i.filhos ? (
            <Grupo key={i.href} item={i} filhos={i.filhos} atual={atual} />
          ) : i.emBreve ? (
            <span key={i.href} aria-disabled className={`${ITEM_DO_MENU} text-text-muted/70`}>
              <IconeDoItem icone={i.icone} />
              <span className="menu-texto">{i.rotulo}</span>
              <span className="menu-texto t-caption ml-auto">Em breve</span>
            </span>
          ) : (
            <Link
              key={i.href}
              href={i.href}
              aria-current={atual === i.href ? 'page' : undefined}
              className={`${ITEM_DO_MENU} ${
                atual === i.href
                  ? 'bg-elevated text-primary'
                  : 'text-text-secondary hover:bg-elevated/60'
              }`}
            >
              <IconeDoItem icone={i.icone} />
              <span className="menu-texto">{i.rotulo}</span>
            </Link>
          ),
        )}
      </nav>
      <div className="mt-auto overflow-hidden border-t border-border p-[18px]">
        <div className="flex items-center gap-md">
          <span
            aria-hidden
            className="t-body-m-strong flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-full bg-primary text-on-primary"
          >
            {nome.slice(0, 1).toUpperCase()}
          </span>
          <div className="menu-texto min-w-0 whitespace-nowrap">
            <p className="t-body-m-strong truncate">{nome}</p>
            <p className="t-caption text-text-muted">
              {papel === 'SUPER_ADMIN' ? 'Super-administrador' : 'Administrador'}
            </p>
          </div>
        </div>
        <form action={sair} className="menu-texto mt-sm">
          <button
            type="submit"
            className="t-body-s inline-flex min-h-[44px] min-w-[44px] items-center text-text-secondary underline"
          >
            Sair
          </button>
        </form>
      </div>
    </>
  );
}

/** Celular e telas de toque: barra no topo e o menu num <dialog> lateral (RNF04-CA6). */
function MenuDoCelular(dados: DadosDoMenu) {
  const [aberto, setAberto] = useState(false);
  const ref = useDialogoModal(aberto);
  return (
    <header className="sticky top-0 z-30 flex items-center gap-md border-b border-border bg-surface px-md py-sm trilho:hidden">
      <button
        type="button"
        aria-label="Abrir menu"
        aria-haspopup="dialog"
        aria-expanded={aberto}
        onClick={() => setAberto(true)}
        className="flex h-[44px] w-[44px] items-center justify-center rounded-md hover:bg-elevated"
      >
        <svg
          aria-hidden
          width="22"
          height="22"
          viewBox="0 0 22 22"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <path d="M3 6h16M3 11h16M3 16h16" />
        </svg>
      </button>
      <Logo largura={56} />
      <dialog
        ref={ref}
        aria-label="Menu"
        onClose={() => setAberto(false)}
        onClick={(e) => {
          // toque fora (no fundo) ou num link fecha o menu
          if (e.target === e.currentTarget || (e.target as Element).closest('a')) setAberto(false);
        }}
        className="m-0 h-dvh max-h-none w-[280px] max-w-[85vw] border-r border-border bg-surface p-0 text-text-primary backdrop:bg-black/70"
      >
        {aberto ? (
          <div className="relative flex min-h-full flex-col">
            <button
              type="button"
              aria-label="Fechar menu"
              onClick={() => setAberto(false)}
              className="t-title-m absolute right-sm top-sm flex h-[44px] w-[44px] items-center justify-center rounded-md text-text-secondary hover:bg-elevated"
            >
              ×
            </button>
            <ConteudoDoMenu {...dados} />
          </div>
        ) : null}
      </dialog>
    </header>
  );
}

/**
 * `Sidebar` do Figma. Com mouse e tela ≥ 1024 px, trilho de 72 px que expande para 260 px sobre
 * o conteúdo no hover ou com foco de teclado (RNF04-CA5); nos demais casos, o menu do celular.
 */
export function Sidebar(dados: DadosDoMenu) {
  return (
    <>
      <MenuDoCelular {...dados} />
      {/* o espaçador de 72 px mantém o conteúdo parado quando o menu abre por cima */}
      <div className="hidden w-[72px] shrink-0 trilho:block">
        <aside className="menu-trilho fixed left-0 top-0 z-40 flex h-dvh flex-col overflow-y-auto overflow-x-hidden border-r border-border bg-surface">
          <ConteudoDoMenu {...dados} />
        </aside>
      </div>
    </>
  );
}
