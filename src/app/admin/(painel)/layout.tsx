import { Sidebar } from '@/components/admin/sidebar';
import { sairAdmin } from '@/app/acesso-actions';
import { exigirAdmin } from '@/server/http-sessao';

/** Layout das telas do painel (`04 · Administrador`): menu lateral (ou do topo) + conteúdo. */
export default async function LayoutPainel({ children }: LayoutProps<'/admin'>) {
  const admin = await exigirAdmin();
  return (
    <div className="flex min-h-dvh flex-col trilho:flex-row">
      <Sidebar nome={admin.nome} papel={admin.papel ?? 'ADMIN'} sair={sairAdmin} />
      <div className="min-w-0 flex-1 px-base py-xl sm:px-xl lg:px-3xl lg:py-2xl">{children}</div>
    </div>
  );
}
