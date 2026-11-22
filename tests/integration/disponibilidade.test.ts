import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { desativarMotorista, excluirMotorista, salvarConfiguracoes } from '@/server/cadastros';
import {
  FORA_DO_PRAZO,
  ULTIMAS_RESPOSTAS,
  PRAZO_ENCERRADO,
  confirmacoes,
  enviarLembretes,
  exportarConfirmacoes,
  minhaDisponibilidade,
  responderDisponibilidade,
} from '@/server/disponibilidade';
import type { EnviarPush } from '@/server/push';
import { cenario, db, limpar, novoMotorista, novoRelogio } from './helpers';

let c: Awaited<ReturnType<typeof cenario>>;
let clock: ReturnType<typeof novoRelogio>;
const deps = () => ({ db, clock });
const HORA = 3_600_000;
// T0 = quarta, 11/11/2026, 12:00 em São Paulo: a disponibilidade é para quinta, 12/11
const AMANHA = '2026-11-12';
const TEL = '(11) 98765-4321';

beforeEach(async () => {
  await limpar();
  c = await cenario();
  clock = novoRelogio();
});
afterAll(() => db.$disconnect());

const responder = (
  motoristaId: number,
  extra: Partial<{
    dia: string;
    disponivel: boolean;
    galpaoId: number | null;
    telefone: string;
    confirmarForaDoPrazo: boolean;
  }> = {},
) =>
  responderDisponibilidade(deps(), motoristaId, {
    dia: AMANHA,
    disponivel: true,
    galpaoId: c.galpao.id,
    telefone: TEL,
    ...extra,
  });

describe('motorista responde (RF32)', () => {
  it('RF32-CA1: a tela mostra o dia seguinte, o prazo, os dados do cadastro e os galpões ativos', async () => {
    const m = await novoMotorista(c.regiao.id, 'João');
    await db.galpao.create({
      data: {
        nome: 'Fechado',
        endereco: 'x',
        prefixoSenha: 'Z',
        localId: c.local.id,
        ativo: false,
      },
    });
    const d = await minhaDisponibilidade(deps(), m.id);
    expect(d).toMatchObject({
      dia: AMANHA,
      prazo: '2026-11-12T03:00:00.000Z',
      horaLimite: '23:59',
      motorista: { nome: m.nome, cpf: m.cpf },
      resposta: null,
      ultimas: [],
    });
    expect(d.galpoes.map((g) => g.nome)).toEqual(['F SDR']);
  });

  it('RF32-CA2: no prazo, muda a resposta quantas vezes quiser; na virada, passa a pedir confirmação', async () => {
    const m = await novoMotorista(c.regiao.id);
    expect(await responder(m.id)).toEqual({ ok: true });
    clock.avancar(HORA);
    expect(await responder(m.id, { disponivel: false })).toEqual({ ok: true });
    const r = await db.disponibilidade.findUniqueOrThrow({
      where: { motoristaId_dia: { motoristaId: m.id, dia: AMANHA } },
    });
    // uma linha só por dia; a primeira resposta guarda o horário original
    expect(r).toMatchObject({
      disponivel: false,
      galpaoId: null,
      galpaoNome: null,
      foraDoPrazo: false,
    });
    expect(r.respondidaEm.toISOString()).toBe('2026-11-11T15:00:00.000Z');
    expect(r.atualizadaEm.toISOString()).toBe('2026-11-11T16:00:00.000Z');

    // 00:00 de 12/11: o prazo de quinta acabou; sem a confirmação, nada muda
    clock.avancar(11 * HORA);
    expect(await responder(m.id)).toEqual({
      ok: false,
      erros: { [FORA_DO_PRAZO]: 'O prazo para responder terminou.' },
    });
    expect(
      (await db.disponibilidade.findFirstOrThrow({ where: { motoristaId: m.id } })).disponivel,
    ).toBe(false);
  });

  it('RF32-CA6: até 4 h depois do prazo aceita com "Enviar mesmo assim", marcado; depois o dia trava', async () => {
    const m = await novoMotorista(c.regiao.id);
    clock.avancar(13 * HORA); // 01:00 de quinta, 12/11
    const tela = await minhaDisponibilidade(deps(), m.id);
    expect(tela).toMatchObject({ dia: AMANHA, foraDoPrazo: true, horaLimite: '23:59' });
    // erros de preenchimento vêm antes do aviso de prazo
    expect(await responder(m.id, { telefone: '12' })).toEqual({
      ok: false,
      erros: { telefone: 'Telefone com DDD (10 ou 11 dígitos)' },
    });
    expect((await responder(m.id)).ok).toBe(false);
    expect(await responder(m.id, { confirmarForaDoPrazo: true })).toEqual({ ok: true });
    expect(
      await db.disponibilidade.findFirstOrThrow({ where: { motoristaId: m.id } }),
    ).toMatchObject({ dia: AMANHA, foraDoPrazo: true });
    expect((await minhaDisponibilidade(deps(), m.id)).resposta?.foraDoPrazo).toBe(true);

    // 04:00: quinta trava e a tela passa para sexta, de novo no prazo
    clock.avancar(3 * HORA);
    expect(await responder(m.id, { confirmarForaDoPrazo: true })).toEqual({
      ok: false,
      erros: { geral: PRAZO_ENCERRADO },
    });
    expect(await minhaDisponibilidade(deps(), m.id)).toMatchObject({
      dia: '2026-11-13',
      foraDoPrazo: false,
      resposta: null,
    });
    expect(await responder(m.id, { dia: '2026-11-13' })).toEqual({ ok: true });
    expect(
      (
        await db.disponibilidade.findUniqueOrThrow({
          where: { motoristaId_dia: { motoristaId: m.id, dia: '2026-11-13' } },
        })
      ).foraDoPrazo,
    ).toBe(false);
  });

  it('RF32-CA3: "Estarei" exige galpão ativo; telefone com DDD; desativado não responde', async () => {
    const m = await novoMotorista(c.regiao.id);
    expect(await responder(m.id, { galpaoId: null })).toEqual({
      ok: false,
      erros: { galpaoId: 'Escolha o galpão em que vai carregar' },
    });
    await db.galpao.update({ where: { id: c.galpao.id }, data: { ativo: false } });
    expect((await responder(m.id)).ok).toBe(false);
    // "Não estarei" não pede galpão (tela 10B)
    expect(await responder(m.id, { disponivel: false, galpaoId: null })).toEqual({ ok: true });
    expect(await responder(m.id, { disponivel: false, telefone: '1234' })).toEqual({
      ok: false,
      erros: { telefone: 'Telefone com DDD (10 ou 11 dígitos)' },
    });
    await desativarMotorista(deps(), c.admin.id, m.id);
    expect((await responder(m.id, { disponivel: false })).ok).toBe(false);
  });

  it('RF32-CA4: nome e CPF vêm do cadastro; mudar o telefone atualiza o cadastro, sem o número na auditoria', async () => {
    const m = await novoMotorista(c.regiao.id);
    await responder(m.id, { telefone: '(11) 91234-5678' });
    expect((await db.motorista.findUniqueOrThrow({ where: { id: m.id } })).telefone).toBe(
      '11912345678',
    );
    const aud = await db.auditoria.findFirstOrThrow({ where: { acao: 'motorista.telefone' } });
    expect(aud).toMatchObject({ atorTipo: 'MOTORISTA', atorId: m.id, dados: null });
    // o mesmo telefone de novo não gera outra auditoria
    await responder(m.id, { telefone: '11912345678' });
    expect(await db.auditoria.count({ where: { acao: 'motorista.telefone' } })).toBe(1);
    expect(await db.auditoria.count({ where: { acao: 'disponibilidade.responder' } })).toBe(2);
  });
});

describe('histórico do motorista (RF33)', () => {
  it('RF33-CA1: mostra as últimas respostas dos dias anteriores, da mais recente para a mais antiga', async () => {
    const m = await novoMotorista(c.regiao.id);
    for (let i = 1; i <= ULTIMAS_RESPOSTAS + 2; i++) {
      await db.disponibilidade.create({
        data: {
          motoristaId: m.id,
          dia: `2026-11-${String(i).padStart(2, '0')}`,
          disponivel: i % 2 === 0,
          galpaoId: i % 2 === 0 ? c.galpao.id : null,
          galpaoNome: i % 2 === 0 ? 'F SDR' : null,
          motoristaNome: m.nome,
          respondidaEm: clock.agora(),
          atualizadaEm: clock.agora(),
        },
      });
    }
    await responder(m.id); // a resposta de amanhã não entra nas "últimas"
    const d = await minhaDisponibilidade(deps(), m.id);
    expect(d.resposta).toMatchObject({ disponivel: true, galpaoNome: 'F SDR' });
    expect(d.ultimas).toHaveLength(ULTIMAS_RESPOSTAS);
    expect(d.ultimas[0]).toEqual({ dia: '2026-11-09', disponivel: false, galpaoNome: null });
    expect(d.ultimas.at(-1)?.dia).toBe('2026-11-03');
  });
});

describe('painel Confirmações (RF34)', () => {
  async function tresMotoristas() {
    const ana = await novoMotorista(c.regiao.id, 'Ana');
    const bruno = await novoMotorista(c.regiao.id, 'Bruno');
    const carla = await novoMotorista(c.regiao.id, 'Carla');
    await responder(ana.id);
    await responder(bruno.id, { disponivel: false, galpaoId: null });
    return { ana, bruno, carla };
  }

  it('RF34-CA1: cada motorista ativo aparece como Confirmado, Não confirmado ou Sem resposta, com KPIs', async () => {
    const { ana, bruno, carla } = await tresMotoristas();
    const d = await confirmacoes(deps(), {});
    expect(d.janela).toEqual({
      dia: AMANHA,
      texto: 'Quinta-feira, 12 de novembro',
      horaLimite: '23:59',
      prazoEncerrado: false,
    });
    expect(d.kpis).toEqual({
      confirmados: 1,
      naoConfirmados: 1,
      semResposta: 1,
      taxaDeResposta: 67,
    });
    const porId = Object.fromEntries(d.linhas.map((l) => [l.motoristaId, l]));
    expect(porId[ana.id]).toMatchObject({ status: 'CONFIRMADO', galpao: 'F SDR' });
    expect(porId[bruno.id]).toMatchObject({ status: 'NAO_CONFIRMADO', galpao: null });
    expect(porId[carla.id]).toMatchObject({ status: 'SEM_RESPOSTA', galpao: null, horario: null });
    expect(porId[ana.id].horario).toBe('2026-11-11T15:00:00.000Z');
  });

  it('RF34-CA2: o padrão é o dia que está sendo respondido; o período vira motorista × dia, até 31 dias', async () => {
    await tresMotoristas();
    const dois = await confirmacoes(deps(), { diaInicio: '2026-11-11', diaFim: AMANHA });
    expect(dois.total).toBe(6);
    expect(dois.kpis.semResposta).toBe(4);
    const longo = await confirmacoes(deps(), { diaInicio: '2026-10-01', diaFim: '2026-12-31' });
    expect(longo).toMatchObject({ cortado: true, diaFim: '2026-10-31', total: 3 * 31 });
  });

  it('RF34-CA3: nome, galpão e situação filtram a tabela, não os KPIs; ordena e pagina de 50 em 50', async () => {
    const { ana } = await tresMotoristas();
    const soConfirmados = await confirmacoes(deps(), { status: ['CONFIRMADO'] });
    expect(soConfirmados.linhas.map((l) => l.motoristaId)).toEqual([ana.id]);
    expect(soConfirmados.kpis.semResposta).toBe(1);
    expect((await confirmacoes(deps(), { galpaoIds: [c.galpao.id] })).total).toBe(1);
    expect((await confirmacoes(deps(), { texto: 'brun' })).total).toBe(1);
    const porStatus = await confirmacoes(deps(), { ordem: { coluna: 'status', direcao: 'desc' } });
    expect(porStatus.linhas.map((l) => l.status)).toEqual([
      'SEM_RESPOSTA',
      'NAO_CONFIRMADO',
      'CONFIRMADO',
    ]);
    for (let i = 0; i < 50; i++) await novoMotorista(c.regiao.id, 'Extra');
    const p2 = await confirmacoes(deps(), { pagina: 2 });
    expect(p2).toMatchObject({ total: 53, paginas: 2, pagina: 2 });
    expect(p2.linhas).toHaveLength(3);
  });

  it('RF34-CA4: quem respondeu e depois foi desativado continua no dia; desativado sem resposta sai', async () => {
    const { ana, carla } = await tresMotoristas();
    await desativarMotorista(deps(), c.admin.id, ana.id);
    await desativarMotorista(deps(), c.admin.id, carla.id);
    const ids = (await confirmacoes(deps(), {})).linhas.map((l) => l.motoristaId);
    expect(ids).toContain(ana.id);
    expect(ids).not.toContain(carla.id);
  });

  it('RF34-CA5: exporta todas as linhas do filtro, sem CPF', async () => {
    const { ana } = await tresMotoristas();
    const csv = await exportarConfirmacoes(deps(), {});
    const linhas = csv.trim().split('\r\n');
    expect(csv.startsWith('﻿')).toBe(true); // BOM para o Excel (RF22-CA3)
    expect(linhas[0]).toBe('Dia;Motorista;Galpão;Situação;Horário da resposta;Fora do prazo');
    expect(linhas).toHaveLength(4);
    expect(csv).toContain(`12/11/2026;${ana.nome};F SDR;Confirmado;11/11/2026 12:00;`);
    expect(csv).not.toContain(ana.cpf);
  });

  it('RF34-CA7: quem respondeu depois do prazo vem marcado; na madrugada, o prazo aparece encerrado', async () => {
    const noPrazo = await novoMotorista(c.regiao.id, 'Ana');
    const atrasado = await novoMotorista(c.regiao.id, 'Bruno');
    await responder(noPrazo.id);
    clock.avancar(14 * HORA); // 02:00 de quinta
    await responder(atrasado.id, { confirmarForaDoPrazo: true });
    const d = await confirmacoes(deps(), {});
    expect(d.janela).toMatchObject({ dia: AMANHA, prazoEncerrado: true });
    const porId = Object.fromEntries(d.linhas.map((l) => [l.motoristaId, l]));
    expect(porId[noPrazo.id].foraDoPrazo).toBe(false);
    expect(porId[atrasado.id]).toMatchObject({ status: 'CONFIRMADO', foraDoPrazo: true });
    const csv = await exportarConfirmacoes(deps(), {});
    expect(csv).toContain('Horário da resposta;Fora do prazo');
    expect(csv).toContain(`${atrasado.nome};F SDR;Confirmado;12/11/2026 02:00;Sim`);
  });

  it('RF24-CA9: motorista com resposta de disponibilidade tem histórico e não é excluído', async () => {
    const m = await novoMotorista(c.regiao.id);
    await responder(m.id);
    expect(
      await excluirMotorista(deps(), { id: c.admin.id, papel: 'SUPER_ADMIN' }, m.id),
    ).toMatchObject({ ok: false, erros: { geral: expect.stringContaining('Use Desativar') } });
  });
});

describe('lembrete por push (RF35)', () => {
  type Envio = {
    endpoint: string;
    carga: string;
    opcoes: { TTL: number; topic: string; urgency: string };
  };

  async function cenarioDoLembrete() {
    const enviados: Envio[] = [];
    const enviar: EnviarPush = async (i, carga, opcoes) => {
      enviados.push({ endpoint: i.endpoint, carga, opcoes });
      return i.endpoint.includes('sumiu') ? 410 : 201;
    };
    const semResposta = await novoMotorista(c.regiao.id, 'Sem resposta');
    const respondeu = await novoMotorista(c.regiao.id, 'Respondeu');
    const inativo = await novoMotorista(c.regiao.id, 'Inativo');
    await db.motorista.update({ where: { id: inativo.id }, data: { ativo: false } });
    await responder(respondeu.id);
    for (const [id, endpoint] of [
      [semResposta.id, 'https://push/a'],
      [semResposta.id, 'https://push/sumiu'],
      [respondeu.id, 'https://push/b'],
      [inativo.id, 'https://push/c'],
    ] as const) {
      await db.pushSubscription.create({
        data: { endpoint, p256dh: 'p', auth: 'a', motoristaId: id },
      });
    }
    return { enviados, enviar, semResposta };
  }

  it('RF35-CA1: a partir do horário, avisa só quem está ativo e não respondeu o dia seguinte', async () => {
    const { enviados, enviar } = await cenarioDoLembrete();
    // 12:00: ainda não é hora (padrão 18:00)
    expect((await enviarLembretes({ ...deps(), enviar })).rodou).toBe(false);
    clock.avancar(6 * HORA); // 18:00
    const r = await enviarLembretes({ ...deps(), enviar });
    expect(r).toEqual({ rodou: true, motoristas: 1, enviados: 1, removidos: 1 });
    expect(enviados.map((e) => e.endpoint).sort()).toEqual([
      'https://push/a',
      'https://push/sumiu',
    ]);
    const carga = JSON.parse(enviados[0].carga);
    expect(carga).toMatchObject({ url: '/disponibilidade' });
    expect(carga.corpo).toBe('Você vai trabalhar quinta-feira, 12/11? Responda até 23:59.');
    // até a virada (03:00Z) faltam 6 h; tópico curto (RF18-CA4)
    expect(enviados[0].opcoes).toEqual({ TTL: 6 * 3600, urgency: 'normal', topic: 'disp20261112' });
    // inscrição que o serviço de push não reconhece mais é apagada
    expect(await db.pushSubscription.count({ where: { endpoint: 'https://push/sumiu' } })).toBe(0);
  });

  it('RF35-CA2: um lembrete por dia, mesmo com duas instâncias rodando o job ao mesmo tempo', async () => {
    const { enviados, enviar } = await cenarioDoLembrete();
    clock.avancar(7 * HORA);
    const [a, b] = await Promise.all([
      enviarLembretes({ ...deps(), enviar }),
      enviarLembretes({ ...deps(), enviar }),
    ]);
    expect([a.rodou, b.rodou].sort()).toEqual([false, true]);
    expect((await enviarLembretes({ ...deps(), enviar })).rodou).toBe(false);
    expect(enviados).toHaveLength(2);
    expect(
      await db.lembreteDisponibilidade.findUniqueOrThrow({ where: { dia: '2026-11-11' } }),
    ).toMatchObject({
      enviados: 1,
    });
    // no dia seguinte, no horário, sai de novo
    clock.avancar(24 * HORA);
    expect((await enviarLembretes({ ...deps(), enviar })).rodou).toBe(true);
  });

  it('RF35-CA3: o horário do lembrete se ajusta em Configurações (hh:mm), com auditoria', async () => {
    const { enviar } = await cenarioDoLembrete();
    const base = {
      toleranciaMin: 5,
      carenciaSeg: 30,
      tempoPadraoMin: 15,
      ocupacaoMaxMin: 120,
      raios: {},
    };
    expect(
      await salvarConfiguracoes(deps(), c.admin.id, { ...base, lembreteDisponibilidade: '25:00' }),
    ).toEqual({ ok: false, erros: { lembreteDisponibilidade: 'Use o formato hh:mm' } });
    expect(
      (await salvarConfiguracoes(deps(), c.admin.id, { ...base, lembreteDisponibilidade: '12:00' }))
        .ok,
    ).toBe(true);
    expect((await enviarLembretes({ ...deps(), enviar })).rodou).toBe(true); // são 12:00
    const aud = await db.auditoria.findFirstOrThrow({ where: { acao: 'configuracao.alterar' } });
    expect(aud.dados).toMatchObject({
      lembreteDisponibilidade: { antes: '18:00', depois: '12:00' },
    });
  });
});
