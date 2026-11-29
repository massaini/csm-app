'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import {
  BarraDeBusca,
  estadoInicial,
  filtrarLocal,
  ordenarLocal,
  proximaOrdem,
  type Campo,
  type EstadoBusca,
  type Ordem,
} from '@/components/admin/busca';
import { CabecalhoDaTela, FALHA_AO_ENVIAR, Tabela, tentar } from '@/components/admin/comum';
import { Chip } from '@/components/ui/basicos';
import { Button } from '@/components/ui/button';
import { Confirmacao } from '@/components/ui/confirmacao';
import { Dialogo, SenhaTemporaria } from '@/components/ui/dialogo';
import { ItemDoMenu, Menu, SeparadorDoMenu } from '@/components/ui/menu';
import { Field } from '@/components/ui/field';
import { ModalDeErro } from '@/components/ui/modal-de-erro';
import { formatarCpf, formatarTelefone } from '@/domain/documentos';
import type { MotoristaListado } from '@/server/cadastros';
import {
  alterarAtivoMotorista,
  buscarMotoristas,
  excluirMotorista,
  liberarGeracaoDeSenha,
  redefinirSenhaMotorista,
  salvarMotorista,
} from '../cadastros-actions';

type Regiao = { id: number; codigo: string; nome: string };

type Pendente = {
  tipo: 'desativar' | 'redefinir' | 'liberar' | 'excluir';
  m: MotoristaListado;
} | null;

const TITULO: Record<NonNullable<Pendente>['tipo'], string> = {
  desativar: 'Desativar motorista?',
  redefinir: 'Redefinir senha?',
  liberar: 'Liberar geração de senha?',
  excluir: 'Excluir motorista?',
};

function textoDaConfirmacao(p: NonNullable<Pendente>) {
  const nome = p.m.nome;
  switch (p.tipo) {
    case 'desativar':
      return `${nome} perde o acesso agora e a senha ativa dele, se houver, é cancelada.`;
    case 'redefinir':
      return `${nome} sai de todos os aparelhos e recebe uma senha temporária nova.`;
    case 'liberar':
      return `${nome} poderá gerar uma senha sem estar no raio do pátio. A liberação vale para uma única entrada na fila; para entrar de novo, será preciso liberar outra vez.`;
    case 'excluir':
      return `${nome} sai do cadastro. Não dá para desfazer. Se ele já gerou senhas, use Desativar: o histórico precisa dele.`;
  }
}

const SITUACOES = ['Ativo', 'Inativo', 'Troca pendente', 'Liberado'] as const;

function situacoes(m: MotoristaListado): string[] {
  return [
    m.ativo ? 'Ativo' : 'Inativo',
    ...(m.ativo && m.deveTrocarSenha ? ['Troca pendente'] : []),
    ...(m.liberado ? ['Liberado'] : []),
  ];
}

/** RF24 — cadastro de motoristas (tela nova, montada com o DS). */
export function Motoristas({
  inicial,
  regioes,
  podeExcluir = false,
}: {
  inicial: MotoristaListado[];
  regioes: Regiao[];
  /** RF24-CA9: só o super-admin vê "Excluir" */
  podeExcluir?: boolean;
}) {
  const router = useRouter();
  const [lista, setLista] = useState(inicial);
  const [busca, setBusca] = useState<EstadoBusca>(estadoInicial());
  const [ordem, setOrdem] = useState<Ordem | null>({ coluna: 'nome', direcao: 'asc' });
  const [editando, setEditando] = useState<MotoristaListado | 'novo' | null>(null);
  const [senha, setSenha] = useState<{ para: string; senha: string } | null>(null);
  const [pendente, setPendente] = useState<Pendente>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  // a lista inteira fica no cliente; busca e filtros não geram requisição nem entram na URL
  async function recarregar() {
    const r = await tentar(() => buscarMotoristas(''));
    if (r) setLista(r);
    setErro(r ? null : FALHA_AO_ENVIAR);
  }

  const campos: Campo[] = [
    { chave: 'nome', rotulo: 'Nome', tipo: 'texto' },
    { chave: 'cpf', rotulo: 'CPF', tipo: 'texto' },
    { chave: 'telefone', rotulo: 'Telefone', tipo: 'texto' },
    {
      chave: 'regiao',
      rotulo: 'Região',
      tipo: 'opcoes',
      opcoes: regioes.map((r) => ({ valor: String(r.id), rotulo: `${r.codigo} · ${r.nome}` })),
    },
    {
      chave: 'situacao',
      rotulo: 'Situação',
      tipo: 'opcoes',
      opcoes: SITUACOES.map((s) => ({ valor: s, rotulo: s })),
    },
  ];
  const visiveis = ordenarLocal(
    filtrarLocal(lista, busca, {
      nome: (m) => m.nome,
      cpf: (m) => m.cpf,
      telefone: (m) => m.telefone ?? '',
      regiao: (m) => String(m.regiaoId),
      situacao: situacoes,
    }),
    ordem,
    {
      nome: (m) => m.nome,
      cpf: (m) => m.cpf,
      telefone: (m) => m.telefone ?? null,
      regiao: (m) => m.regiao,
      situacao: (m) => situacoes(m).join(' '),
    },
  );

  async function confirmar() {
    if (!pendente) return;
    const { tipo, m } = pendente;
    setEnviando(true);
    setAviso(null);
    // a recarga da lista limpa o erro; a recusa da exclusão é mostrada depois dela
    // `as`: a atribuição acontece dentro do callback, que o TypeScript não acompanha
    let recusa = null as string | null;
    const ok = await tentar(async () => {
      if (tipo === 'excluir') {
        const r = await excluirMotorista(m.id);
        if (r.ok) setAviso(`${m.nome} foi excluído.`);
        else recusa = Object.values(r.erros)[0] ?? 'Não foi possível excluir.';
      }
      if (tipo === 'desativar') await alterarAtivoMotorista(m.id, false);
      if (tipo === 'redefinir') {
        const r = await redefinirSenhaMotorista(m.id);
        setSenha({ para: m.nome, senha: r.senhaTemporaria });
      }
      if (tipo === 'liberar') {
        await liberarGeracaoDeSenha(m.id);
        setAviso(`${m.nome} pode gerar uma senha sem GPS. Vale para uma única entrada na fila.`);
      }
      return true;
    });
    setEnviando(false);
    setPendente(null);
    if (!ok) return setErro(FALHA_AO_ENVIAR);
    await recarregar();
    if (recusa) setErro(recusa);
  }

  async function reativar(m: MotoristaListado) {
    const ok = await tentar(() => alterarAtivoMotorista(m.id, true));
    if (ok === null) return setErro(FALHA_AO_ENVIAR);
    await recarregar();
  }

  return (
    <main>
      <CabecalhoDaTela
        titulo="Motoristas"
        subtitulo={
          visiveis.length === lista.length
            ? `${lista.length} ${lista.length === 1 ? 'motorista' : 'motoristas'}`
            : `${visiveis.length} de ${lista.length} motoristas`
        }
        acao={
          <Button bloco={false} className="w-full sm:w-[228px]" onClick={() => setEditando('novo')}>
            + Novo motorista
          </Button>
        }
      />

      <BarraDeBusca campos={campos} estado={busca} aoMudar={setBusca} />

      {aviso ? (
        <p role="status" className="t-body-s mt-base text-success">
          {aviso}
        </p>
      ) : null}
      <ModalDeErro mensagem={erro} aoFechar={() => setErro(null)} />

      <Tabela
        carregando={false}
        vazia="Nenhum motorista encontrado"
        ordem={ordem}
        aoOrdenar={(c) => setOrdem(proximaOrdem(ordem, c))}
        colunas={[
          { titulo: 'Nome', ordenar: 'nome' },
          { titulo: 'CPF', ordenar: 'cpf' },
          { titulo: 'Telefone', ordenar: 'telefone' },
          { titulo: 'Região', ordenar: 'regiao' },
          { titulo: 'Situação', ordenar: 'situacao' },
          { titulo: '', classe: 'w-[64px]' },
        ]}
      >
        {visiveis.map((m) => (
          <tr key={m.id} className="t-body-m">
            <td className="t-body-m-strong whitespace-nowrap px-base py-md">{m.nome}</td>
            <td className="t-body-s whitespace-nowrap px-base py-md tabular-nums text-text-secondary">
              {formatarCpf(m.cpf)}
            </td>
            <td className="t-body-s whitespace-nowrap px-base py-md tabular-nums text-text-secondary">
              {m.telefone ? formatarTelefone(m.telefone) : '—'}
            </td>
            <td className="t-body-s px-base py-md text-text-secondary">{m.regiao}</td>
            <td className="px-base py-md">
              <div className="flex flex-wrap gap-xs">
                {m.ativo ? <Chip tom="success">Ativo</Chip> : <Chip tom="neutral">Inativo</Chip>}
                {m.ativo && m.deveTrocarSenha ? <Chip tom="warning">Troca pendente</Chip> : null}
                {m.liberado ? <Chip tom="primary">Liberado</Chip> : null}
              </div>
            </td>
            <td className="px-base py-md text-right">
              {/* RF24-CA8: ações no menu "⋮" */}
              <Menu
                rotulo={`Ações de ${m.nome}`}
                classeDoBotao="t-title-s inline-flex h-[36px] w-[36px] items-center justify-center rounded-md text-text-secondary hover:bg-elevated hover:text-text-primary aria-expanded:bg-elevated"
                conteudoDoBotao={<span aria-hidden>⋮</span>}
              >
                {(fechar) => (
                  <>
                    <ItemDoMenu
                      aoEscolher={() => {
                        fechar();
                        setEditando(m);
                      }}
                    >
                      Editar
                    </ItemDoMenu>
                    <ItemDoMenu
                      aoEscolher={() => {
                        fechar();
                        router.push(`/admin/historico?motorista=${m.id}`);
                      }}
                    >
                      Ver histórico
                    </ItemDoMenu>
                    {m.ativo ? (
                      <>
                        <ItemDoMenu
                          aoEscolher={() => {
                            fechar();
                            setPendente({ tipo: 'redefinir', m });
                          }}
                        >
                          Redefinir senha
                        </ItemDoMenu>
                        <ItemDoMenu
                          desabilitado={m.liberado}
                          aoEscolher={() => {
                            fechar();
                            setPendente({ tipo: 'liberar', m });
                          }}
                        >
                          {m.liberado ? 'Geração de senha liberada' : 'Liberar geração de senha'}
                        </ItemDoMenu>
                        <SeparadorDoMenu />
                        <ItemDoMenu
                          perigo
                          aoEscolher={() => {
                            fechar();
                            setPendente({ tipo: 'desativar', m });
                          }}
                        >
                          Desativar
                        </ItemDoMenu>
                      </>
                    ) : (
                      <>
                        <SeparadorDoMenu />
                        <ItemDoMenu
                          aoEscolher={() => {
                            fechar();
                            void reativar(m);
                          }}
                        >
                          Reativar
                        </ItemDoMenu>
                      </>
                    )}
                    {podeExcluir ? (
                      <ItemDoMenu
                        perigo
                        aoEscolher={() => {
                          fechar();
                          setPendente({ tipo: 'excluir', m });
                        }}
                      >
                        Excluir
                      </ItemDoMenu>
                    ) : null}
                  </>
                )}
              </Menu>
            </td>
          </tr>
        ))}
      </Tabela>

      <Dialogo
        aberto={editando !== null}
        titulo={editando === 'novo' ? 'Novo motorista' : 'Editar motorista'}
        aoFechar={() => setEditando(null)}
      >
        {editando !== null ? (
          <FormMotorista
            motorista={editando === 'novo' ? null : editando}
            regioes={regioes}
            aoSalvar={async (senhaTemporaria, nome) => {
              setEditando(null);
              if (senhaTemporaria) setSenha({ para: nome, senha: senhaTemporaria });
              await recarregar();
            }}
            aoCancelar={() => setEditando(null)}
          />
        ) : null}
      </Dialogo>

      <Dialogo aberto={senha !== null} titulo="Senha temporária" aoFechar={() => setSenha(null)}>
        {senha ? (
          <>
            <SenhaTemporaria senha={senha.senha} para={senha.para} />
            <Button className="mt-xl" onClick={() => setSenha(null)}>
              Anotei a senha
            </Button>
          </>
        ) : null}
      </Dialogo>

      <Confirmacao
        aberta={pendente !== null}
        titulo={pendente ? TITULO[pendente.tipo] : ''}
        texto={pendente ? textoDaConfirmacao(pendente) : ''}
        confirmar={
          pendente?.tipo === 'desativar'
            ? 'Desativar'
            : pendente?.tipo === 'excluir'
              ? 'Excluir'
              : 'Confirmar'
        }
        voltar="Cancelar"
        perigo={pendente?.tipo === 'desativar' || pendente?.tipo === 'excluir'}
        pendente={enviando}
        aoFechar={() => setPendente(null)}
        aoConfirmar={() => void confirmar()}
      />
    </main>
  );
}

function FormMotorista({
  motorista,
  regioes,
  aoSalvar,
  aoCancelar,
}: {
  motorista: MotoristaListado | null;
  regioes: Regiao[];
  aoSalvar: (senhaTemporaria: string | null, nome: string) => void;
  aoCancelar: () => void;
}) {
  const [nome, setNome] = useState(motorista?.nome ?? '');
  const [cpf, setCpf] = useState(motorista ? formatarCpf(motorista.cpf) : '');
  const [telefone, setTelefone] = useState(formatarTelefone(motorista?.telefone ?? ''));
  const [regiaoId, setRegiaoId] = useState(motorista?.regiaoId ?? regioes[0]?.id ?? 0);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setSalvando(true);
    const r = await tentar(() =>
      salvarMotorista(motorista?.id ?? null, { nome, cpf, telefone, regiaoId }),
    );
    setSalvando(false);
    if (!r) return setErros({ geral: FALHA_AO_ENVIAR });
    if (!r.ok) return setErros(r.erros);
    aoSalvar('senhaTemporaria' in r ? (r.senhaTemporaria as string) : null, nome);
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-md" noValidate>
      <Field
        label="Nome completo"
        name="nome"
        value={nome}
        onChange={(e) => setNome(e.target.value)}
        erro={erros.nome}
      />
      <Field
        label="CPF"
        name="cpf"
        inputMode="numeric"
        value={cpf}
        disabled={motorista !== null}
        onChange={(e) => setCpf(formatarCpf(e.target.value))}
        erro={erros.cpf}
      />
      <Field
        label="Telefone"
        name="telefone"
        inputMode="tel"
        placeholder="(11) 98765-4321"
        value={telefone}
        onChange={(e) => setTelefone(formatarTelefone(e.target.value))}
        erro={erros.telefone}
      />
      <label className="flex flex-col gap-xs">
        <span className="t-caption uppercase text-text-muted">Região</span>
        <select
          className="t-body-l h-[56px] rounded-md border border-border bg-surface px-base"
          value={regiaoId}
          onChange={(e) => setRegiaoId(Number(e.target.value))}
        >
          {regioes.map((r) => (
            <option key={r.id} value={r.id}>
              {r.codigo} · {r.nome}
            </option>
          ))}
        </select>
        {erros.regiaoId ? <span className="t-body-s text-danger">{erros.regiaoId}</span> : null}
      </label>
      <ModalDeErro mensagem={erros.geral} aoFechar={() => setErros({ ...erros, geral: '' })} />
      <div className="mt-sm flex flex-col gap-md">
        <Button type="submit" disabled={salvando}>
          {salvando ? 'Salvando…' : motorista ? 'Salvar' : 'Cadastrar'}
        </Button>
        <Button type="button" kind="secondary" onClick={aoCancelar}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
