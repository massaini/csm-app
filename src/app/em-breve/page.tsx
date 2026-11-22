import { redirect } from 'next/navigation';
import { TabBar } from '@/components/ui/tab-bar';
import { exigirMotorista } from '@/server/http-sessao';

export const metadata = { title: 'Em breve · CSM Fila Digital' };

/** RF16-CA2 — aba Demonstrativo (fase futura). Disponibilidade já tem tela própria (RF32). */
export default async function PaginaEmBreve({ searchParams }: PageProps<'/em-breve'>) {
  await exigirMotorista();
  const { aba } = await searchParams;
  // links antigos da aba Disponibilidade levam para a tela nova
  if (aba === 'disponibilidade') redirect('/disponibilidade');
  const ativa = 'demonstrativo';
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col">
      <main className="flex flex-1 flex-col items-center justify-center gap-md px-xl text-center">
        <h1 className="t-title-l">Em breve</h1>
        <p className="t-body-m text-text-secondary">Esta função chega na próxima versão do app.</p>
      </main>
      <TabBar ativa={ativa} />
    </div>
  );
}
