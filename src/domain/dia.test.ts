import { describe, expect, it } from 'vitest';
import {
  codigoSenha,
  janelaDaDisponibilidade,
  lembreteLiberado,
  limitesDoDia,
  quinzenaDoDia,
  somarDiasAoDia,
  ultimosDias,
} from './dia';

const iso = (d: Date) => d.toISOString();

describe('dia operacional (America/Sao_Paulo)', () => {
  it('Dia operacional: 23:30 em São Paulo ainda é o dia local, não o dia UTC seguinte', () => {
    const l = limitesDoDia(new Date('2026-11-11T02:30:00Z'));
    expect(l.dia).toBe('2026-11-10');
    expect(iso(l.inicio)).toBe('2026-11-10T03:00:00.000Z');
    expect(iso(l.fim)).toBe('2026-11-11T03:00:00.000Z');
  });

  it('Dia operacional: a virada às 00:00 local começa o dia seguinte (limite exclusivo no fim)', () => {
    expect(limitesDoDia(new Date('2026-11-11T02:59:59Z')).dia).toBe('2026-11-10');
    expect(limitesDoDia(new Date('2026-11-11T03:00:00Z')).dia).toBe('2026-11-11');
  });

  it('Dia operacional: respeita HORA_VIRADA diferente de 00:00', () => {
    const antes = limitesDoDia(new Date('2026-11-11T05:00:00Z'), '04:00');
    expect(antes.dia).toBe('2026-11-10');
    expect(iso(antes.inicio)).toBe('2026-11-10T07:00:00.000Z');
    expect(limitesDoDia(new Date('2026-11-11T07:00:00Z'), '04:00').dia).toBe('2026-11-11');
  });

  it('Dia operacional: rejeita HORA_VIRADA inválida', () => {
    expect(() => limitesDoDia(new Date(), '25:00')).toThrow(/HORA_VIRADA/);
    expect(() => limitesDoDia(new Date(), 'meia-noite')).toThrow(/HORA_VIRADA/);
  });

  it('Dia operacional: funciona na virada de mês e de ano', () => {
    expect(limitesDoDia(new Date('2027-01-01T01:00:00Z')).dia).toBe('2026-12-31');
    expect(limitesDoDia(new Date('2026-03-01T02:00:00Z')).dia).toBe('2026-02-28');
  });
});

describe('quinzena e períodos', () => {
  it('RF20-CA3: atalho "Quinzena atual" vai dos dias 1–15 ou 16–último do mês', () => {
    expect(quinzenaDoDia('2026-10-12')).toEqual({ diaInicio: '2026-10-01', diaFim: '2026-10-15' });
    expect(quinzenaDoDia('2026-10-16')).toEqual({ diaInicio: '2026-10-16', diaFim: '2026-10-31' });
    expect(quinzenaDoDia('2026-02-20')).toEqual({ diaInicio: '2026-02-16', diaFim: '2026-02-28' });
    expect(quinzenaDoDia('2028-02-20').diaFim).toBe('2028-02-29');
  });

  it('RF20-CA3: últimos 7 dias incluem hoje nos dois extremos', () => {
    expect(ultimosDias('2026-10-12', 7)).toEqual({ diaInicio: '2026-10-06', diaFim: '2026-10-12' });
    expect(ultimosDias('2026-03-03', 7)).toEqual({ diaInicio: '2026-02-25', diaFim: '2026-03-03' });
  });
});

describe('código da senha', () => {
  it('Código: prefixo do galpão + sequência com 3 dígitos', () => {
    expect(codigoSenha('A', 1)).toBe('A-001');
    expect(codigoSenha('E', 42)).toBe('E-042');
    expect(codigoSenha('B', 1000)).toBe('B-1000');
  });
});

describe('disponibilidade', () => {
  it('RF32-CA2: responde para o dia seguinte, no prazo até 23:59 de hoje', () => {
    // 12:00 e 23:59 de 24/09 em São Paulo: responde para 25/09, no prazo
    expect(janelaDaDisponibilidade(new Date('2026-09-24T15:00:00Z'))).toMatchObject({
      dia: '2026-09-25',
      foraDoPrazo: false,
    });
    const ultima = janelaDaDisponibilidade(new Date('2026-09-25T02:59:59Z'));
    expect(ultima).toMatchObject({ dia: '2026-09-25', foraDoPrazo: false });
    expect(iso(ultima.prazo)).toBe('2026-09-25T03:00:00.000Z');
    expect(iso(ultima.limite)).toBe('2026-09-25T07:00:00.000Z');
  });

  it('RF32-CA6: de 00:00 a 03:59 o dia ainda aceita resposta, fora do prazo; às 04:00 passa ao seguinte', () => {
    expect(janelaDaDisponibilidade(new Date('2026-09-25T03:00:00Z'))).toMatchObject({
      dia: '2026-09-25',
      foraDoPrazo: true,
    });
    expect(janelaDaDisponibilidade(new Date('2026-09-25T06:59:59Z'))).toMatchObject({
      dia: '2026-09-25',
      foraDoPrazo: true,
    });
    expect(janelaDaDisponibilidade(new Date('2026-09-25T07:00:00Z'))).toMatchObject({
      dia: '2026-09-26',
      foraDoPrazo: false,
    });
    // com virada às 04:00, a tolerância vai até as 08:00
    expect(janelaDaDisponibilidade(new Date('2026-09-25T10:30:00Z'), '04:00')).toMatchObject({
      dia: '2026-09-25',
      foraDoPrazo: true,
    });
    expect(janelaDaDisponibilidade(new Date('2026-09-25T11:00:00Z'), '04:00').dia).toBe(
      '2026-09-26',
    );
  });

  it('RF32-CA2: virada de mês e de ano', () => {
    expect(somarDiasAoDia('2026-12-31', 1)).toBe('2027-01-01');
    expect(somarDiasAoDia('2026-03-01', -1)).toBe('2026-02-28');
    expect(janelaDaDisponibilidade(new Date('2026-12-31T15:00:00Z')).dia).toBe('2027-01-01');
  });

  it('RF35-CA1: o lembrete fica liberado do horário configurado até a virada', () => {
    // 17:59 de São Paulo = 20:59Z; 18:00 = 21:00Z
    expect(lembreteLiberado(new Date('2026-09-24T20:59:00Z'), '18:00')).toBe(false);
    expect(lembreteLiberado(new Date('2026-09-24T21:00:00Z'), '18:00')).toBe(true);
    expect(lembreteLiberado(new Date('2026-09-25T02:59:00Z'), '18:00')).toBe(true);
    // depois da virada, é outro dia: só a partir das 18:00 de novo
    expect(lembreteLiberado(new Date('2026-09-25T03:00:00Z'), '18:00')).toBe(false);
    // com virada às 04:00, um lembrete às 02:00 cai no fim do dia operacional
    expect(lembreteLiberado(new Date('2026-09-25T04:30:00Z'), '02:00', '04:00')).toBe(false);
    expect(lembreteLiberado(new Date('2026-09-26T05:30:00Z'), '02:00', '04:00')).toBe(true);
  });
});
