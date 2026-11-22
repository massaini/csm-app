import { NextResponse } from 'next/server';
import { relogioApp } from '@/server/relogio';
import { db } from '@/server/db';
import { esquemaConsulta } from '@/server/filtros-admin';
import { usuarioAtual } from '@/server/http-sessao';
import { confirmacoes } from '@/server/disponibilidade';
import { filaAoVivo, historico } from '@/server/painel';

export const dynamic = 'force-dynamic';

/** Dados das telas do painel. POST para que nome/CPF nunca vão na URL (RNF02-CA4). */
export async function POST(req: Request) {
  const admin = await usuarioAtual('ADMIN');
  if (!admin || admin.deveTrocarSenha) {
    return NextResponse.json({ erro: 'nao_autenticado' }, { status: 401 });
  }
  const consulta = esquemaConsulta.safeParse(await req.json().catch(() => null));
  if (!consulta.success) return NextResponse.json({ erro: 'filtros_invalidos' }, { status: 400 });

  const deps = { db, clock: relogioApp };
  const c = consulta.data;
  const dados =
    c.tela === 'fila-ao-vivo'
      ? await filaAoVivo(deps, c.filtros)
      : c.tela === 'historico'
        ? await historico(deps, c.filtros)
        : await confirmacoes(deps, c.filtros);
  return NextResponse.json(dados, { headers: { 'Cache-Control': 'no-store' } });
}
