'use client';

import { useState } from 'react';
import {
  BarraDeBusca,
  estadoInicial,
  proximaOrdem,
  textoDoPeriodo,
  type AtalhoDePeriodo,
  type Campo,
  type EstadoBusca,
  type Periodo,
} from '@/components/admin/busca';
import {
  BotaoExportar,
  CabecalhoDaTela,
  Kpi,
  LinhaDeKpis,
  Paginacao,
  Tabela,
  useConsulta,
} from '@/components/admin/comum';
import { Chip, MensagemDeErro } from '@/components/ui/basicos';
import { formatarCpf } from '@/domain/documentos';
import { formatarDia, formatarDiaHora } from '@/domain/formato';
import type { confirmacoes } from '@/server/disponibilidade';
import {
  STATUS_CONFIRMACAO,
  type ColunaConfirmacao,
  type Consulta,
  type StatusConfirmacao,
} from '@/server/filtros-admin';

type Dados = Awaited<ReturnType<typeof confirmacoes>>;
type OrdemConfirmacao = { coluna: ColunaConfirmacao; direcao: 'asc' | 'desc' };

const ROTULO: Record<StatusConfirmacao, string> = {
  CONFIRMADO: 'Confirmado',
  NAO_CONFIRMADO: 'Não confirmado',
  SEM_RESPOSTA: 'Sem resposta',
};
const CHIP: Record<StatusConfirmacao, 'success' | 'danger' | 'neutral'> = {
  CONFIRMADO: 'success',
  NAO_CONFIRMADO: 'danger',
  SEM_RESPOSTA: 'neutral',
};

/** RF34 — quem confirmou, quem não vem e quem não respondeu, por dia. */
export function Confirmacoes({
  padrao,
  atalhos,
  galpoes,
}: {
  padrao: Periodo;
  atalhos: AtalhoDePeriodo[];
  galpoes: { id: number; nome: string }[];
}) {
  const [busca, setBusca] = useState<EstadoBusca>(estadoInicial({ periodo: padrao }));
  const [ordem, setOrdem] = useState<OrdemConfirmacao | null>(null);
  const [pagina, setPagina] = useState(1);
  const periodo = busca.periodo ?? padrao;
  const consulta: Consulta = {
    tela: 'confirmacoes',
    filtros: {
      texto: busca.texto,
      galpaoIds: (busca.selecoes.galpao ?? []).map(Number),
      status: (busca.selecoes.status ?? []) as StatusConfirmacao[],
      diaInicio: periodo.diaInicio,
      diaFim: periodo.diaFim,
      pagina,
      ...(ordem ? { ordem } : {}),
    },
  };
  // as respostas chegam ao longo do dia: a tela recarrega sozinha (RF34-CA6)
  const { dados, erro } = useConsulta<Dados>(consulta, 15_000);

  const mudarBusca = (e: EstadoBusca) => {
    setBusca(e);
    setPagina(1);
  };

  const campos: Campo[] = [
    { chave: 'nome', rotulo: 'Nome', tipo: 'texto' },
    { chave: 'periodo', rotulo: 'Período', tipo: 'periodo', atalhos },
    {
      chave: 'galpao',
      rotulo: 'Galpão',
      tipo: 'opcoes',
      opcoes: galpoes.map((g) => ({ valor: String(g.id), rotulo: g.nome })),
    },
    {
      chave: 'status',
      rotulo: 'Situação',
      tipo: 'opcoes',
      opcoes: STATUS_CONFIRMACAO.map((s) => ({ valor: s, rotulo: ROTULO[s] })),
    },
  ];

  const umDiaSo = periodo.diaInicio === periodo.diaFim;
  let subtitulo = textoDoPeriodo(periodo);
  if (dados && umDiaSo && periodo.diaInicio === dados.janela.dia) {
    subtitulo = `Para ${dados.janela.texto.toLowerCase()} · ${
      dados.janela.prazoEncerrado
        ? `Prazo encerrado às ${dados.janela.horaLimite}`
        : `Prazo: hoje às ${dados.janela.horaLimite}`
    }`;
  } else if (dados?.cortado) {
    subtitulo += ' · período limitado a 31 dias';
  }

  return (
    <main>
      <CabecalhoDaTela
        titulo="Confirmações de Disponibilidade"
        subtitulo={subtitulo}
        acao={<BotaoExportar consulta={consulta} />}
      />
      <LinhaDeKpis>
        <Kpi rotulo="Confirmados" valor={dados?.kpis.confirmados ?? '—'} />
        <Kpi rotulo="Não confirmados" valor={dados?.kpis.naoConfirmados ?? '—'} />
        <Kpi rotulo="Sem resposta" valor={dados?.kpis.semResposta ?? '—'} />
        <Kpi
          rotulo="Taxa de resposta"
          valor={dados?.kpis.taxaDeResposta == null ? '—' : `${dados.kpis.taxaDeResposta}%`}
          destaque
        />
      </LinhaDeKpis>

      <BarraDeBusca campos={campos} estado={busca} aoMudar={mudarBusca} periodoPadrao={padrao} />

      {erro ? (
        <MensagemDeErro className="mt-base">Sem conexão com o servidor.</MensagemDeErro>
      ) : null}
      <Tabela
        carregando={!dados}
        falhou={erro && !dados}
        vazia="Nenhum motorista neste filtro"
        ordem={ordem}
        aoOrdenar={(c) => {
          setOrdem(proximaOrdem(ordem, c) as OrdemConfirmacao);
          setPagina(1);
        }}
        colunas={[
          ...(umDiaSo ? [] : [{ titulo: 'Dia', ordenar: 'dia' }]),
          { titulo: 'Nome', ordenar: 'nome' },
          { titulo: 'CPF' },
          { titulo: 'Galpão', ordenar: 'galpao' },
          { titulo: 'Status', ordenar: 'status' },
          { titulo: 'Horário da resposta', classe: 'text-right', ordenar: 'horario' },
        ]}
      >
        {(dados?.linhas ?? []).map((l) => (
          <tr key={l.chave} className="t-body-m">
            {umDiaSo ? null : (
              <td className="t-body-s whitespace-nowrap px-base py-md text-text-secondary">
                {formatarDia(l.dia)}
              </td>
            )}
            <td className="t-body-m-strong px-base py-md">{l.nome}</td>
            <td className="t-body-s whitespace-nowrap px-base py-md tabular-nums text-text-secondary">
              {formatarCpf(l.cpf)}
            </td>
            <td className="t-body-s px-base py-md text-text-secondary">{l.galpao ?? '—'}</td>
            <td className="px-base py-md">
              <span className="flex items-center gap-sm">
                <Chip tom={CHIP[l.status]}>{ROTULO[l.status]}</Chip>
                {l.foraDoPrazo ? <ForaDoPrazo /> : null}
              </span>
            </td>
            <td className="t-body-s whitespace-nowrap px-base py-md text-right tabular-nums text-text-secondary">
              {l.horario ? formatarDiaHora(new Date(l.horario)) : '—'}
            </td>
          </tr>
        ))}
      </Tabela>
      {dados ? (
        <Paginacao
          pagina={dados.pagina}
          paginas={dados.paginas}
          total={dados.total}
          aoMudar={setPagina}
        />
      ) : null}
    </main>
  );
}

/** RF34-CA7: "i" amarelo de informação ao lado do status de quem respondeu depois do prazo. */
function ForaDoPrazo() {
  return (
    <span
      role="img"
      aria-label="Respondeu fora do prazo"
      title="Respondeu fora do prazo"
      className="t-caption flex h-[20px] w-[20px] shrink-0 items-center justify-center rounded-full bg-primary font-bold text-on-primary"
    >
      i
    </span>
  );
}
