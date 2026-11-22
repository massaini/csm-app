import { z } from 'zod';
import { Prisma } from '@/generated/prisma/client';
import {
  janelaDaDisponibilidade,
  lembreteLiberado,
  limitesDoDia,
  somarDiasAoDia,
} from '@/domain/dia';
import { somenteDigitos } from '@/domain/documentos';
import { diaPorExtenso, formatarDataHora, paraCsv } from '@/domain/formato';
import { enviarViaWebPush, type EnviarPush } from '@/server/push';
import {
  MAX_DIAS_CONFIRMACOES,
  type ColunaConfirmacao,
  type FiltrosConfirmacoes,
  type StatusConfirmacao,
} from '@/server/filtros-admin';
import type { Deps } from '@/server/senhas';

const hora = (d: Deps) => d.horaVirada ?? process.env.HORA_VIRADA ?? '00:00';

export type Erros = Record<string, string>;
export type Resultado = { ok: true } | { ok: false; erros: Erros };
const falha = (erros: Erros): { ok: false; erros: Erros } => ({ ok: false, erros });

/** "23:59": último minuto antes do prazo, no horário de São Paulo (vale para qualquer virada). */
export function horaLimite(prazo: Date): string {
  return formatarDataHora(new Date(prazo.getTime() - 60_000)).split(' ')[1];
}

/* ------------------------------------------------------------------ Motorista (RF32, RF33) */

export interface RespostaDoDia {
  disponivel: boolean;
  galpaoId: number | null;
  galpaoNome: string | null;
  atualizadaEm: string;
  /** RF32-CA6: enviada depois do prazo */
  foraDoPrazo: boolean;
}

export interface MinhaDisponibilidade {
  /** dia para o qual o motorista responde ("amanhã") */
  dia: string;
  /** fim do prazo (exclusivo), ISO */
  prazo: string;
  /** "23:59" */
  horaLimite: string;
  /**
   * RF32-CA6: o prazo de `dia` já passou; enviar pede "Enviar mesmo assim". A tela nunca diz
   * até quando a tolerância vai.
   */
  foraDoPrazo: boolean;
  motorista: { nome: string; cpf: string; telefone: string | null };
  resposta: RespostaDoDia | null;
  galpoes: { id: number; nome: string; endereco: string }[];
  /** RF33: respostas dos dias anteriores, da mais recente para a mais antiga */
  ultimas: { dia: string; disponivel: boolean; galpaoNome: string | null }[];
}

/** RF33-CA1: quantas respostas anteriores aparecem na tela. */
export const ULTIMAS_RESPOSTAS = 7;

export async function minhaDisponibilidade(
  deps: Deps,
  motoristaId: number,
): Promise<MinhaDisponibilidade> {
  const { db, clock } = deps;
  const { dia, prazo, foraDoPrazo } = janelaDaDisponibilidade(clock.agora(), hora(deps));
  const [m, resposta, ultimas, galpoes] = await Promise.all([
    db.motorista.findUniqueOrThrow({ where: { id: motoristaId } }),
    db.disponibilidade.findUnique({ where: { motoristaId_dia: { motoristaId, dia } } }),
    db.disponibilidade.findMany({
      where: { motoristaId, dia: { lt: dia } },
      orderBy: { dia: 'desc' },
      take: ULTIMAS_RESPOSTAS,
    }),
    db.galpao.findMany({ where: { ativo: true }, orderBy: { prefixoSenha: 'asc' } }),
  ]);
  return {
    dia,
    prazo: prazo.toISOString(),
    horaLimite: horaLimite(prazo),
    foraDoPrazo,
    motorista: { nome: m.nome, cpf: m.cpf, telefone: m.telefone },
    resposta: resposta
      ? {
          disponivel: resposta.disponivel,
          galpaoId: resposta.galpaoId,
          galpaoNome: resposta.galpaoNome,
          atualizadaEm: resposta.atualizadaEm.toISOString(),
          foraDoPrazo: resposta.foraDoPrazo,
        }
      : null,
    galpoes: galpoes.map((g) => ({ id: g.id, nome: g.nome, endereco: g.endereco })),
    ultimas: ultimas.map((u) => ({
      dia: u.dia,
      disponivel: u.disponivel,
      galpaoNome: u.galpaoNome,
    })),
  };
}

const esquemaResposta = z.object({
  dia: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  disponivel: z.boolean(),
  galpaoId: z.number().int().positive().nullable(),
  telefone: z.string().max(30),
  /** RF32-CA6: o motorista viu o aviso de fora do prazo e tocou "Enviar mesmo assim" */
  confirmarForaDoPrazo: z.boolean().optional(),
});

export const PRAZO_ENCERRADO =
  'O prazo para responder esse dia terminou. Confira o novo dia e responda de novo.';

/**
 * RF32-CA6: chave de erro que a tela trata como "abrir a confirmação", não como mensagem.
 * O texto não diz até quando a tolerância vai.
 */
export const FORA_DO_PRAZO = 'foraDoPrazo';

/**
 * RF32 — grava (ou troca) a resposta do motorista. Só aceita o dia da janela atual (RF32-CA2);
 * um dia que já saiu da janela recebe `PRAZO_ENCERRADO`. Depois do prazo, dentro da tolerância,
 * só grava com `confirmarForaDoPrazo`, e a resposta fica marcada (RF32-CA6). O telefone é o do
 * cadastro; se mudar, o cadastro muda junto (RF32-CA4).
 */
export async function responderDisponibilidade(
  deps: Deps,
  motoristaId: number,
  entrada: z.input<typeof esquemaResposta>,
): Promise<Resultado> {
  const { db, clock } = deps;
  const v = esquemaResposta.safeParse(entrada);
  if (!v.success) return falha({ geral: 'Resposta inválida. Atualize a tela e tente de novo.' });
  const agora = clock.agora();
  const { dia, foraDoPrazo } = janelaDaDisponibilidade(agora, hora(deps));
  if (v.data.dia !== dia) return falha({ geral: PRAZO_ENCERRADO });

  const erros: Erros = {};
  const telefone = somenteDigitos(v.data.telefone);
  if (telefone.length < 10 || telefone.length > 11) {
    erros.telefone = 'Telefone com DDD (10 ou 11 dígitos)';
  }
  let galpaoNome: string | null = null;
  if (v.data.disponivel) {
    const g = v.data.galpaoId
      ? await db.galpao.findUnique({ where: { id: v.data.galpaoId } })
      : null;
    if (!g?.ativo) erros.galpaoId = 'Escolha o galpão em que vai carregar';
    else galpaoNome = g.nome;
  }
  if (Object.keys(erros).length) return falha(erros);
  // os erros de preenchimento vêm antes: o aviso de prazo só aparece para um envio válido
  if (foraDoPrazo && !v.data.confirmarForaDoPrazo) {
    return falha({ [FORA_DO_PRAZO]: 'O prazo para responder terminou.' });
  }

  const m = await db.motorista.findUnique({ where: { id: motoristaId } });
  if (!m?.ativo) return falha({ geral: 'Seu acesso foi desativado. Fale com o administrador.' });

  const galpaoId = v.data.disponivel ? v.data.galpaoId : null;
  await db.$transaction(async (tx) => {
    await tx.disponibilidade.upsert({
      where: { motoristaId_dia: { motoristaId, dia } },
      update: {
        disponivel: v.data.disponivel,
        galpaoId,
        galpaoNome,
        foraDoPrazo,
        atualizadaEm: agora,
      },
      create: {
        motoristaId,
        dia,
        disponivel: v.data.disponivel,
        galpaoId,
        galpaoNome,
        foraDoPrazo,
        motoristaNome: m.nome,
        respondidaEm: agora,
        atualizadaEm: agora,
      },
    });
    await tx.auditoria.create({
      data: {
        atorTipo: 'MOTORISTA',
        atorId: motoristaId,
        acao: 'disponibilidade.responder',
        alvoTipo: 'DISPONIBILIDADE',
        alvoId: dia,
        dados: { disponivel: v.data.disponivel, galpao: galpaoNome, foraDoPrazo },
        instante: agora,
      },
    });
    if (telefone !== m.telefone) {
      await tx.motorista.update({ where: { id: motoristaId }, data: { telefone } });
      // só registra que mudou; o número não vai para a auditoria
      await tx.auditoria.create({
        data: {
          atorTipo: 'MOTORISTA',
          atorId: motoristaId,
          acao: 'motorista.telefone',
          alvoTipo: 'MOTORISTA',
          alvoId: String(motoristaId),
          dados: Prisma.JsonNull,
          instante: agora,
        },
      });
    }
  });
  return { ok: true };
}

/* -------------------------------------------------------------- Painel Confirmações (RF34) */

export interface LinhaConfirmacao {
  chave: string;
  dia: string;
  motoristaId: number;
  nome: string;
  cpf: string;
  galpao: string | null;
  status: StatusConfirmacao;
  /** última alteração da resposta, ISO; nula sem resposta */
  horario: string | null;
  /** RF34-CA7: respondeu depois do prazo ("i" amarelo no painel) */
  foraDoPrazo: boolean;
}

export const POR_PAGINA_CONFIRMACOES = 50;

const ORDEM_STATUS: Record<StatusConfirmacao, number> = {
  CONFIRMADO: 0,
  NAO_CONFIRMADO: 1,
  SEM_RESPOSTA: 2,
};

function diasDoPeriodo(inicio: string, fim: string): string[] {
  const dias: string[] = [];
  for (let d = inicio; d <= fim && dias.length < MAX_DIAS_CONFIRMACOES; d = somarDiasAoDia(d, 1)) {
    dias.push(d);
  }
  return dias;
}

function comparar(c: ColunaConfirmacao, a: LinhaConfirmacao, b: LinhaConfirmacao): number {
  switch (c) {
    case 'dia':
      return a.dia.localeCompare(b.dia);
    case 'nome':
      return a.nome.localeCompare(b.nome, 'pt-BR');
    case 'galpao':
      return (a.galpao ?? '￿').localeCompare(b.galpao ?? '￿', 'pt-BR');
    case 'status':
      return ORDEM_STATUS[a.status] - ORDEM_STATUS[b.status];
    case 'horario':
      return (a.horario ?? '￿').localeCompare(b.horario ?? '￿');
  }
}

/** Todas as linhas do filtro, já ordenadas (o painel pagina; a exportação usa todas). */
async function linhasDeConfirmacao(deps: Deps, f: FiltrosConfirmacoes) {
  const { db, clock } = deps;
  const agora = clock.agora();
  const janela = janelaDaDisponibilidade(agora, hora(deps));
  const diaInicio = f.diaInicio ?? janela.dia;
  const diaFim = f.diaFim ?? janela.dia;
  const dias = diasDoPeriodo(diaInicio, diaFim);
  const ultimoDia = dias[dias.length - 1];

  // motoristas ativos hoje + quem respondeu no período (mesmo desativado depois)
  const respostas = await db.disponibilidade.findMany({
    where: { dia: { gte: diaInicio, lte: ultimoDia } },
  });
  const motoristas = await db.motorista.findMany({
    where: {
      OR: [{ ativo: true }, { id: { in: [...new Set(respostas.map((r) => r.motoristaId))] } }],
    },
    select: { id: true, nome: true, cpf: true },
  });
  const porChave = new Map(respostas.map((r) => [`${r.dia}:${r.motoristaId}`, r]));

  const todas: LinhaConfirmacao[] = [];
  for (const dia of dias) {
    for (const m of motoristas) {
      const r = porChave.get(`${dia}:${m.id}`);
      todas.push({
        chave: `${dia}:${m.id}`,
        dia,
        motoristaId: m.id,
        nome: r?.motoristaNome ?? m.nome,
        cpf: m.cpf,
        galpao: r?.disponivel ? r.galpaoNome : null,
        status: !r ? 'SEM_RESPOSTA' : r.disponivel ? 'CONFIRMADO' : 'NAO_CONFIRMADO',
        horario: r?.atualizadaEm.toISOString() ?? null,
        foraDoPrazo: !!r?.foraDoPrazo,
      });
    }
  }

  // KPIs: o período inteiro; galpão, situação e nome só filtram a tabela (como na 6.0)
  const conta = (s: StatusConfirmacao) => todas.filter((l) => l.status === s).length;
  const kpis = {
    confirmados: conta('CONFIRMADO'),
    naoConfirmados: conta('NAO_CONFIRMADO'),
    semResposta: conta('SEM_RESPOSTA'),
    taxaDeResposta: todas.length
      ? Math.round(((todas.length - conta('SEM_RESPOSTA')) / todas.length) * 100)
      : null,
  };

  const termo = (f.texto ?? '').trim().toLocaleLowerCase('pt-BR');
  const galpoes = f.galpaoIds?.length ? new Set(f.galpaoIds) : null;
  const status = f.status?.length ? new Set(f.status) : null;
  const nomesDosGalpoes = galpoes
    ? new Set(
        (await db.galpao.findMany({ where: { id: { in: [...galpoes] } } })).map((g) => g.nome),
      )
    : null;
  const filtradas = todas.filter(
    (l) =>
      (!termo || l.nome.toLocaleLowerCase('pt-BR').includes(termo)) &&
      (!status || status.has(l.status)) &&
      (!nomesDosGalpoes || (l.galpao !== null && nomesDosGalpoes.has(l.galpao))),
  );

  const ordem = f.ordem;
  filtradas.sort(
    (a, b) =>
      (ordem ? comparar(ordem.coluna, a, b) * (ordem.direcao === 'asc' ? 1 : -1) : 0) ||
      a.dia.localeCompare(b.dia) ||
      a.nome.localeCompare(b.nome, 'pt-BR'),
  );

  return {
    agora,
    janela,
    diaInicio,
    diaFim: ultimoDia,
    cortado: dias.length < diasTotais(diaInicio, diaFim),
    kpis,
    filtradas,
  };
}

function diasTotais(inicio: string, fim: string): number {
  const [a1, m1, d1] = inicio.split('-').map(Number);
  const [a2, m2, d2] = fim.split('-').map(Number);
  return Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / 86_400_000) + 1;
}

/** RF34 — painel Confirmações de Disponibilidade, paginado de 50 em 50. */
export async function confirmacoes(deps: Deps, f: FiltrosConfirmacoes) {
  const r = await linhasDeConfirmacao(deps, f);
  const total = r.filtradas.length;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA_CONFIRMACOES));
  const pagina = Math.min(Math.max(1, f.pagina ?? 1), paginas);
  const sp = diaPorExtenso(r.janela.dia);
  return {
    agora: r.agora.toISOString(),
    /** dia que os motoristas estão respondendo agora, e até quando */
    janela: {
      dia: r.janela.dia,
      texto: `${sp.semana}, ${sp.extenso.replace(/ de \d{4}$/, '')}`,
      horaLimite: horaLimite(r.janela.prazo),
      /** o prazo do dia da janela já passou (madrugada): o subtítulo diz "encerrado" */
      prazoEncerrado: r.janela.foraDoPrazo,
    },
    diaInicio: r.diaInicio,
    diaFim: r.diaFim,
    /** o período pedido passou de 31 dias e foi cortado */
    cortado: r.cortado,
    kpis: r.kpis,
    linhas: r.filtradas.slice(
      (pagina - 1) * POR_PAGINA_CONFIRMACOES,
      pagina * POR_PAGINA_CONFIRMACOES,
    ),
    total,
    pagina,
    paginas,
  };
}

export const ROTULO_CONFIRMACAO: Record<StatusConfirmacao, string> = {
  CONFIRMADO: 'Confirmado',
  NAO_CONFIRMADO: 'Não confirmado',
  SEM_RESPOSTA: 'Sem resposta',
};

/** RF34-CA5 / RF22 — CSV de todas as linhas do filtro, sem CPF. */
export async function exportarConfirmacoes(deps: Deps, f: FiltrosConfirmacoes) {
  const { filtradas } = await linhasDeConfirmacao(deps, f);
  return paraCsv(
    ['Dia', 'Motorista', 'Galpão', 'Situação', 'Horário da resposta', 'Fora do prazo'],
    filtradas.map((l) => [
      `${l.dia.slice(8, 10)}/${l.dia.slice(5, 7)}/${l.dia.slice(0, 4)}`,
      l.nome,
      l.galpao ?? '',
      ROTULO_CONFIRMACAO[l.status],
      l.horario ? formatarDataHora(new Date(l.horario)) : '',
      l.foraDoPrazo ? 'Sim' : '',
    ]),
  );
}

/* ------------------------------------------------------------------------ Lembrete (RF35) */

export interface ResumoDoLembrete {
  /** false: fora do horário ou outro processo já mandou o lembrete de hoje */
  rodou: boolean;
  motoristas: number;
  enviados: number;
  removidos: number;
}

const NAO_RODOU: ResumoDoLembrete = { rodou: false, motoristas: 0, enviados: 0, removidos: 0 };

/**
 * RF35 — a partir do horário configurado, uma vez por dia operacional, avisa por push quem
 * ainda não respondeu a disponibilidade do dia seguinte. A trava é o INSERT de
 * `LembreteDisponibilidade`: com duas instâncias, só uma consegue gravar e envia.
 */
export async function enviarLembretes(
  deps: Deps & { enviar?: EnviarPush },
): Promise<ResumoDoLembrete> {
  const { db, clock } = deps;
  const agora = clock.agora();
  const cfg = await db.configuracao.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
  if (!lembreteLiberado(agora, cfg.lembreteDisponibilidade, hora(deps))) return NAO_RODOU;

  const { dia: hoje } = limitesDoDia(agora, hora(deps));
  try {
    await db.lembreteDisponibilidade.create({ data: { dia: hoje, enviadoEm: agora } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return NAO_RODOU;
    throw e;
  }

  const { dia, prazo } = janelaDaDisponibilidade(agora, hora(deps));
  const motoristas = await db.motorista.findMany({
    where: { ativo: true, disponibilidades: { none: { dia } } },
    select: { id: true, inscricoes: true },
  });
  const sp = diaPorExtenso(dia);
  const topico = `disp${dia.replace(/-/g, '')}`; // RF18-CA4: ≤ 32 caracteres
  const carga = JSON.stringify({
    titulo: 'Disponibilidade de amanhã',
    corpo: `Você vai trabalhar ${sp.semana.toLowerCase()}, ${sp.curto}? Responda até ${horaLimite(prazo)}.`,
    url: '/disponibilidade',
    tag: topico,
  });
  const opcoes = {
    TTL: Math.max(60, Math.floor((prazo.getTime() - agora.getTime()) / 1000)),
    urgency: 'normal' as const,
    topic: topico,
  };
  const enviar = deps.enviar ?? enviarViaWebPush;

  let enviados = 0;
  let removidos = 0;
  for (const m of motoristas) {
    for (const s of m.inscricoes) {
      let status: number | null = null;
      try {
        status = await enviar(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          carga,
          opcoes,
        );
      } catch (e) {
        console.error(
          JSON.stringify({
            nivel: 'erro',
            evento: 'push.lembrete',
            motoristaId: m.id,
            erro: String(e),
          }),
        );
      }
      if (status !== null && status >= 200 && status < 300) enviados++;
      if (status === 404 || status === 410) {
        await db.pushSubscription.deleteMany({ where: { id: s.id } });
        removidos++;
      }
    }
  }
  await db.lembreteDisponibilidade.update({ where: { dia: hoje }, data: { enviados } });
  return { rodou: true, motoristas: motoristas.length, enviados, removidos };
}
