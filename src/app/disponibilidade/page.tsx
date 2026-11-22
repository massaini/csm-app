import { relogioApp } from '@/server/relogio';
import { db } from '@/server/db';
import { minhaDisponibilidade } from '@/server/disponibilidade';
import { exigirMotorista } from '@/server/http-sessao';
import { TelaDisponibilidade } from './tela-disponibilidade';

export const metadata = { title: 'Disponibilidade · CSM Fila Digital' };

/** Telas `62:140`…`63:256` — Disponibilidade para o dia seguinte (RF32, RF33). */
export default async function PaginaDisponibilidade() {
  const motorista = await exigirMotorista();
  const dados = await minhaDisponibilidade({ db, clock: relogioApp }, motorista.id);
  return <TelaDisponibilidade inicial={dados} />;
}
