'use server';

import { relogioApp } from '@/server/relogio';
import { db } from '@/server/db';
import {
  minhaDisponibilidade,
  responderDisponibilidade,
  type MinhaDisponibilidade,
  type Resultado,
} from '@/server/disponibilidade';
import { exigirMotorista } from '@/server/http-sessao';

const deps = () => ({ db, clock: relogioApp });

/** RF32 — devolve o resultado e os dados atualizados da tela (resposta e dia da janela). */
export async function acaoResponderDisponibilidade(entrada: {
  dia: string;
  disponivel: boolean;
  galpaoId: number | null;
  telefone: string;
  confirmarForaDoPrazo?: boolean;
}): Promise<{ resultado: Resultado; dados: MinhaDisponibilidade }> {
  const m = await exigirMotorista();
  const resultado = await responderDisponibilidade(deps(), m.id, entrada);
  return { resultado, dados: await minhaDisponibilidade(deps(), m.id) };
}
