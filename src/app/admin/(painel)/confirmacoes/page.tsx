import { relogioApp } from '@/server/relogio';
import { janelaDaDisponibilidade, limitesDoDia, somarDiasAoDia, ultimosDias } from '@/domain/dia';
import { db } from '@/server/db';
import { exigirAdmin } from '@/server/http-sessao';
import { Confirmacoes } from './confirmacoes';

export const metadata = { title: 'Confirmações · Painel CSM' };

/** Tela `173:245` — Confirmações de Disponibilidade (RF34). */
export default async function PaginaConfirmacoes() {
  await exigirAdmin();
  const virada = process.env.HORA_VIRADA ?? '00:00';
  const agora = relogioApp.agora();
  const { dia: hoje } = limitesDoDia(agora, virada);
  const { dia: amanha } = janelaDaDisponibilidade(agora, virada);
  const galpoes = await db.galpao.findMany({
    where: { ativo: true },
    orderBy: { prefixoSenha: 'asc' },
    select: { id: true, nome: true },
  });
  // RF34-CA2: padrão = o dia que os motoristas estão respondendo agora
  const padrao = { diaInicio: amanha, diaFim: amanha };
  const ontem = somarDiasAoDia(hoje, -1);
  const atalhos = [
    { rotulo: 'Amanhã', ...padrao },
    { rotulo: 'Hoje', diaInicio: hoje, diaFim: hoje },
    { rotulo: 'Ontem', diaInicio: ontem, diaFim: ontem },
    { rotulo: 'Últimos 7 dias', ...ultimosDias(hoje, 7) },
  ];
  return <Confirmacoes padrao={padrao} atalhos={atalhos} galpoes={galpoes} />;
}
