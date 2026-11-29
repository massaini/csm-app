'use client';

import { useState } from 'react';
import { AlertBanner, Chip, MensagemDeErro } from '@/components/ui/basicos';
import { Button } from '@/components/ui/button';
import { Confirmacao } from '@/components/ui/confirmacao';
import { Field } from '@/components/ui/field';
import { Logo } from '@/components/ui/logo';
import { ModalDeErro } from '@/components/ui/modal-de-erro';
import { TabBar } from '@/components/ui/tab-bar';
import { formatarCpf, formatarTelefone } from '@/domain/documentos';
import { diaPorExtenso } from '@/domain/formato';
import type { MinhaDisponibilidade } from '@/server/disponibilidade';
import { acaoResponderDisponibilidade } from './actions';

type Etapa = 'inicio' | 'formulario' | 'enviado';

/** RF30-CA1: 1 envio + 3 repetições automáticas, depois de 1, 2 e 4 s. */
const ESPERAS_MS = [1_000, 2_000, 4_000];
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
const SEM_CONEXAO = 'Sem conexão. Verifique sua internet e tente novamente.';

/** "na sexta-feira, 25/09", "no sábado, 26/09" */
function noDia(dia: string) {
  const d = diaPorExtenso(dia);
  return `${d.semana.endsWith('feira') ? 'na' : 'no'} ${d.semana.toLowerCase()}, ${d.curto}`;
}

/** RF32/RF33 — telas `62:140` (início), `62:171`/`62:213`/`62:255` (formulário), `63:233`/`63:256`. */
export function TelaDisponibilidade({ inicial }: { inicial: MinhaDisponibilidade }) {
  const [dados, setDados] = useState(inicial);
  const [etapa, setEtapa] = useState<Etapa>('inicio');

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col">
      {etapa === 'inicio' ? (
        <Inicio dados={dados} aoResponder={() => setEtapa('formulario')} />
      ) : etapa === 'formulario' ? (
        <Formulario
          dados={dados}
          aoVoltar={() => setEtapa('inicio')}
          aoEnviar={(novos) => {
            setDados(novos);
            setEtapa('enviado');
          }}
          aoMudarDia={(novos) => setDados(novos)}
        />
      ) : (
        <Enviado dados={dados} aoVoltar={() => setEtapa('inicio')} />
      )}
      <TabBar ativa="disponibilidade" />
    </div>
  );
}

function Inicio({ dados, aoResponder }: { dados: MinhaDisponibilidade; aoResponder: () => void }) {
  const d = diaPorExtenso(dados.dia);
  const r = dados.resposta;
  return (
    <main className="flex flex-1 flex-col gap-base px-xl pb-xl pt-xl">
      <Logo largura={80} />
      <h1 className="t-title-l">Disponibilidade</h1>
      <p className="t-body-m text-text-secondary">
        Informe se você estará disponível para trabalhar no próximo dia.
      </p>

      <section
        aria-label="Dia da disponibilidade"
        className="flex flex-col items-center gap-xs rounded-lg border border-border-strong/60 bg-surface px-base py-xl text-center"
      >
        <p className="t-overline text-text-muted">Disponibilidade para</p>
        <p className="t-display-m text-primary">{d.semana}</p>
        <p className="t-body-l text-text-secondary">{d.extenso}</p>
      </section>

      {/* RF32-CA6: depois do prazo, só o aviso; a tela não diz até quando ainda aceita */}
      <AlertBanner icone="!">
        {dados.foraDoPrazo
          ? `O prazo para responder terminou às ${dados.horaLimite}.`
          : `Responda até ${dados.horaLimite} de hoje.`}
      </AlertBanner>

      {r ? (
        <div className="flex flex-col gap-sm rounded-lg border border-border-strong/60 bg-surface p-base">
          <p className="t-overline text-text-muted">Sua resposta</p>
          <div>
            <Chip tom={r.disponivel ? 'success' : 'danger'}>
              {r.disponivel ? 'Estarei disponível' : 'Não estarei disponível'}
            </Chip>
          </div>
          {r.disponivel && r.galpaoNome ? <p className="t-body-m">Galpão {r.galpaoNome}</p> : null}
          <p className="t-body-s text-text-muted">
            {r.foraDoPrazo
              ? 'Enviada fora do prazo.'
              : dados.foraDoPrazo
                ? 'O prazo para mudar a resposta terminou.'
                : `Você pode mudar a resposta até ${dados.horaLimite} de hoje.`}
          </p>
        </div>
      ) : null}

      {dados.ultimas.length > 0 ? (
        <section aria-labelledby="ultimas" className="flex flex-col gap-sm">
          <h2 id="ultimas" className="t-overline mt-sm text-text-muted">
            Últimas respostas
          </h2>
          <ul className="flex flex-col divide-y divide-border rounded-lg border border-border-strong/60 bg-surface">
            {dados.ultimas.map((u) => {
              const du = diaPorExtenso(u.dia);
              return (
                <li
                  key={u.dia}
                  className="flex items-center justify-between gap-base px-base py-md"
                >
                  <span className="t-body-m">
                    {du.semana}, {du.curto}
                  </span>
                  <span className={`t-body-s ${u.disponivel ? 'text-success' : 'text-danger'}`}>
                    {u.disponivel ? `Disponível · ${u.galpaoNome ?? ''}` : 'Não disponível'}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <Button className="mt-auto" onClick={aoResponder}>
        {r ? 'Alterar resposta' : 'Enviar Situação de Disponibilidade'}
      </Button>
    </main>
  );
}

function Formulario({
  dados,
  aoVoltar,
  aoEnviar,
  aoMudarDia,
}: {
  dados: MinhaDisponibilidade;
  aoVoltar: () => void;
  aoEnviar: (novos: MinhaDisponibilidade) => void;
  aoMudarDia: (novos: MinhaDisponibilidade) => void;
}) {
  const r = dados.resposta;
  const [disponivel, setDisponivel] = useState<boolean | null>(r ? r.disponivel : null);
  const [galpaoId, setGalpaoId] = useState<number | null>(
    r?.galpaoId ?? dados.galpoes[0]?.id ?? null,
  );
  const [telefone, setTelefone] = useState(formatarTelefone(dados.motorista.telefone ?? ''));
  const [erros, setErros] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  const [semConexao, setSemConexao] = useState(false);
  const [confirmarAtraso, setConfirmarAtraso] = useState(false);
  const d = diaPorExtenso(dados.dia);
  const galpao = dados.galpoes.find((g) => g.id === galpaoId) ?? null;

  async function enviar(mesmoAssim = false) {
    if (disponivel === null) return;
    setConfirmarAtraso(false);
    setErros({});
    setSemConexao(false);
    setEnviando(true);
    try {
      for (let tentativa = 0; ; tentativa++) {
        try {
          const { resultado, dados: novos } = await acaoResponderDisponibilidade({
            dia: dados.dia,
            disponivel,
            galpaoId: disponivel ? galpaoId : null,
            telefone,
            confirmarForaDoPrazo: mesmoAssim,
          });
          if (resultado.ok) return aoEnviar(novos);
          // RF32-CA6: passou do prazo: pede a confirmação e reenvia com ela
          if (resultado.erros.foraDoPrazo) {
            if (novos.dia === dados.dia) aoMudarDia(novos);
            return setConfirmarAtraso(true);
          }
          // RF32-CA2: passou da virada com o formulário aberto: a tela vai para o dia novo
          if (novos.dia !== dados.dia) aoMudarDia(novos);
          return setErros(resultado.erros);
        } catch {
          if (tentativa >= ESPERAS_MS.length) return setSemConexao(true);
          await espera(ESPERAS_MS[tentativa]);
        }
      }
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="flex flex-1 flex-col gap-base px-xl pb-xl pt-xl">
      <header className="flex items-center gap-md">
        <button
          type="button"
          aria-label="Voltar"
          onClick={aoVoltar}
          className="-ml-md flex h-[44px] w-[44px] items-center justify-center text-text-primary"
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
          >
            <path d="M19 12H5M11 6l-6 6 6 6" />
          </svg>
        </button>
        <h1 className="t-title-l">Disponibilidade</h1>
      </header>
      <div>
        <Chip tom="primary">
          {d.semana} · {d.curto}
        </Chip>
      </div>

      <div role="radiogroup" aria-label="Você estará disponível?" className="flex flex-col gap-md">
        <EscolhaDisponibilidade
          tom="success"
          marcada={disponivel === true}
          aoEscolher={() => setDisponivel(true)}
        >
          Estarei Disponível
        </EscolhaDisponibilidade>
        <EscolhaDisponibilidade
          tom="danger"
          marcada={disponivel === false}
          aoEscolher={() => setDisponivel(false)}
        >
          Não estarei Disponível
        </EscolhaDisponibilidade>
      </div>

      {/* RF32-CA4 (P32): nome e CPF vêm do cadastro; só o telefone se edita aqui */}
      <Field label="Nome completo" name="nome" value={dados.motorista.nome} readOnly />
      <Field label="CPF" name="cpf" value={formatarCpf(dados.motorista.cpf)} readOnly />
      <Field
        label="Número de telefone"
        name="telefone"
        inputMode="tel"
        autoComplete="tel"
        placeholder="(00) 00000-0000"
        value={telefone}
        onChange={(e) => setTelefone(formatarTelefone(e.target.value))}
        erro={erros.telefone}
      />

      {disponivel ? (
        <fieldset className="flex flex-col gap-sm">
          <legend className="t-caption mb-xs uppercase text-text-muted">
            Galpão de carregamento
          </legend>
          {/* `Galpão Select` do Figma: segmentos iguais, um por galpão */}
          <div className="flex gap-[2px]">
            {dados.galpoes.map((g) => {
              const marcado = g.id === galpaoId;
              return (
                <label
                  key={g.id}
                  className={`t-caption flex min-h-[44px] min-w-0 flex-1 cursor-pointer items-center justify-center rounded-md border px-xs text-center font-semibold ${
                    marcado
                      ? 'border-2 border-primary bg-elevated text-primary'
                      : 'border-border bg-surface text-text-primary'
                  }`}
                >
                  <input
                    type="radio"
                    name="galpao"
                    value={g.id}
                    checked={marcado}
                    onChange={() => setGalpaoId(g.id)}
                    className="sr-only"
                  />
                  {g.nome}
                </label>
              );
            })}
          </div>
          {galpao ? (
            <p className="t-body-s flex items-center gap-xs text-text-secondary">
              <svg
                aria-hidden
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
              >
                <path d="M8 14.5s4.5-4.2 4.5-8a4.5 4.5 0 0 0-9 0c0 3.8 4.5 8 4.5 8Z" />
                <circle cx="8" cy="6.5" r="1.5" />
              </svg>
              {galpao.endereco}
            </p>
          ) : null}
          {erros.galpaoId ? <MensagemDeErro>{erros.galpaoId}</MensagemDeErro> : null}
        </fieldset>
      ) : null}

      <ModalDeErro mensagem={erros.geral} aoFechar={() => setErros({ ...erros, geral: '' })} />
      {semConexao ? (
        <div className="flex flex-col gap-sm">
          <MensagemDeErro>{SEM_CONEXAO}</MensagemDeErro>
          <Button kind="secondary" onClick={() => void enviar()}>
            Tentar novamente
          </Button>
        </div>
      ) : null}

      <Button
        className="mt-auto"
        disabled={disponivel === null || enviando}
        onClick={() => void enviar()}
      >
        {enviando ? 'Enviando…' : 'Enviar'}
      </Button>

      <Confirmacao
        aberta={confirmarAtraso}
        titulo="Fora do prazo"
        texto={`O prazo para informar a disponibilidade ${noDia(dados.dia)} terminou às ${dados.horaLimite}. Sua resposta vai chegar à CSM marcada como fora do prazo.`}
        confirmar="Enviar mesmo assim"
        voltar="Cancelar"
        pendente={enviando}
        aoFechar={() => setConfirmarAtraso(false)}
        aoConfirmar={() => void enviar(true)}
      />
    </main>
  );
}

/** `Choice Button` do Figma: contorno colorido; marcado, fundo cheio. */
function EscolhaDisponibilidade({
  tom,
  marcada,
  aoEscolher,
  children,
}: {
  tom: 'success' | 'danger';
  marcada: boolean;
  aoEscolher: () => void;
  children: string;
}) {
  const cor =
    tom === 'success'
      ? marcada
        ? 'border-success bg-success text-on-primary'
        : 'border-success bg-surface text-success'
      : marcada
        ? 'border-danger bg-danger text-on-primary' // texto escuro: branco sobre o vermelho não passa no contraste (WCAG AA)
        : 'border-danger bg-surface text-danger';
  return (
    <button
      type="button"
      role="radio"
      aria-checked={marcada}
      onClick={aoEscolher}
      className={`t-button-l h-[52px] w-full rounded-md border-2 ${cor}`}
    >
      {children}
    </button>
  );
}

function Enviado({ dados, aoVoltar }: { dados: MinhaDisponibilidade; aoVoltar: () => void }) {
  const disponivel = dados.resposta?.disponivel ?? true;
  const dia = noDia(dados.dia);
  return (
    <main className="flex flex-1 flex-col items-center px-xl pb-xl pt-3xl text-center">
      <div
        aria-hidden
        className={`mt-3xl flex h-[120px] w-[120px] items-center justify-center rounded-full ${
          disponivel ? 'bg-success/15' : 'bg-elevated'
        }`}
      >
        <div
          className={`flex h-[80px] w-[80px] items-center justify-center rounded-full ${
            disponivel ? 'bg-success' : 'bg-border-strong'
          }`}
        >
          {disponivel ? (
            <svg
              width="36"
              height="36"
              viewBox="0 0 24 24"
              fill="none"
              stroke="var(--color-on-primary)"
              strokeWidth="3"
            >
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          ) : (
            <svg
              width="36"
              height="36"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <rect x="4" y="5" width="16" height="15" rx="2" />
              <path d="M4 10h16M9 3v4M15 3v4M10 13l4 4M14 13l-4 4" />
            </svg>
          )}
        </div>
      </div>
      <h1 className="t-title-l mt-xl">
        {disponivel ? 'Disponibilidade enviada' : 'Indisponibilidade registrada'}
      </h1>
      <p className="t-body-m mt-md text-text-secondary">
        {disponivel
          ? `Você confirmou que estará disponível ${dia}.`
          : `Registramos que você não estará disponível ${dia}.`}
      </p>
      <Button className="mt-auto" onClick={aoVoltar}>
        Voltar ao início
      </Button>
    </main>
  );
}
