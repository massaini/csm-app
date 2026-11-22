import { NextResponse } from 'next/server';
import { relogioApp } from '@/server/relogio';
import { db } from '@/server/db';
import { esquemaConsulta } from '@/server/filtros-admin';
import { usuarioAtual } from '@/server/http-sessao';
import { exportarConfirmacoes } from '@/server/disponibilidade';
import { formatarDataHora } from '@/domain/formato';
import { exportarCsv } from '@/server/painel';

export const dynamic = 'force-dynamic';

/** `confirmacoes_2026-11-22_1430.csv`, no mesmo formato das outras telas (RF22-CA3). */
function nome(tela: string): string {
  const [d, h] = formatarDataHora(relogioApp.agora()).split(' ');
  const [dd, mm, aaaa] = d.split('/');
  return `${tela}_${aaaa}-${mm}-${dd}_${h.replace(':', '')}.csv`;
}

/** RF22 — CSV das linhas do filtro atual. POST: os filtros vão no corpo (RF22-CA5). */
export async function POST(req: Request) {
  const admin = await usuarioAtual('ADMIN');
  if (!admin || admin.deveTrocarSenha) {
    return NextResponse.json({ erro: 'nao_autenticado' }, { status: 401 });
  }
  const consulta = esquemaConsulta.safeParse(await req.json().catch(() => null));
  if (!consulta.success) return NextResponse.json({ erro: 'filtros_invalidos' }, { status: 400 });

  const deps = { db, clock: relogioApp };
  const c = consulta.data;
  const r =
    c.tela === 'confirmacoes'
      ? {
          ok: true as const,
          csv: await exportarConfirmacoes(deps, c.filtros),
          nomeArquivo: nome(c.tela),
        }
      : await exportarCsv(deps, c.tela, c.filtros);
  if (!r.ok) {
    return NextResponse.json(
      { erro: 'muitas_linhas', mensagem: 'Refine o período para exportar' },
      { status: 422 },
    );
  }
  await db.auditoria.create({
    data: {
      atorTipo: 'ADMIN',
      atorId: admin.id,
      acao: 'painel.exportar',
      alvoTipo: consulta.data.tela,
    },
  });
  return new NextResponse(r.csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${r.nomeArquivo}"`,
      'Cache-Control': 'no-store',
    },
  });
}
