import { FUSO } from './dia';

const dataHora = new Intl.DateTimeFormat('pt-BR', {
  timeZone: FUSO,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** "dd/mm/aaaa hh:mm" no fuso de São Paulo (RF22-CA3, RNF04-CA4). */
export function formatarDataHora(d: Date): string {
  return dataHora.format(d).replace(',', '');
}

/** "dd/mm hh:mm", usado nas tabelas do painel. */
export function formatarDiaHora(d: Date): string {
  const [data, hora] = formatarDataHora(d).split(' ');
  return `${data.slice(0, 5)} ${hora}`;
}

/** "AAAA-MM-DD" → "dd/mm/aaaa". */
export function formatarDia(dia: string): string {
  const [a, m, d] = dia.split('-');
  return `${d}/${m}/${a}`;
}

/** Célula de CSV segura: neutraliza fórmulas (RF22-CA4) e escapa aspas e separadores. */
function celula(valor: string | number | null | undefined): string {
  let v = valor === null || valor === undefined ? '' : String(valor);
  if (/^[=+\-@]/.test(v)) v = `'${v}`;
  return /[";\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** CSV para o Excel em pt-BR: UTF-8 com BOM, separador ";", CRLF (RF22-CA3). */
export function paraCsv(cabecalho: string[], linhas: (string | number | null)[][]): string {
  const corpo = [cabecalho, ...linhas].map((l) => l.map(celula).join(';')).join('\r\n');
  return `﻿${corpo}\r\n`;
}

/** Contagem regressiva "m:ss", arredondando para cima e sem passar de zero (RF13, RF17). */
export function formatarContagem(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Cronômetro "hh:mm:ss" do carregamento, contado desde a chamada (RF14). */
export function formatarCronometro(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
}

const SEMANA = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
];
const MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

/**
 * RF32-CA1 — "2026-09-25" → semana "Sexta-feira", extenso "25 de setembro de 2026", curto
 * "25/09". O dia é uma data de calendário: não passa por fuso.
 */
export function diaPorExtenso(dia: string): { semana: string; extenso: string; curto: string } {
  const [a, m, d] = dia.split('-').map(Number);
  const semana = SEMANA[new Date(Date.UTC(a, m - 1, d)).getUTCDay()];
  return {
    semana,
    extenso: `${d} de ${MESES[m - 1]} de ${a}`,
    curto: `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`,
  };
}
