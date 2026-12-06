import { expect, test } from '@playwright/test';
import {
  CPF,
  chamarNoPainel,
  contextoAdmin,
  contextoMotorista,
  entrarAdmin,
  entrarMotorista,
  fecharContextos,
  gerarSenhaPelaTela,
  prepararBase,
  servidor,
  sql,
} from './apoio';

test.afterEach(fecharContextos);
test.beforeEach(async ({ request }) => {
  await prepararBase();
  await servidor(request, { zerar: true });
});

test('RF17-CA9: sem senhas ativas, a Fila ao Vivo mostra o estado vazio', async ({ browser }) => {
  const admin = await (await contextoAdmin(browser)).newPage();
  await entrarAdmin(admin);
  await expect(admin.getByText('Nenhum motorista na fila agora')).toBeVisible();
});

test('RF20-CA5 / RF20-CA6: Histórico vazio e subtítulo com período e contagens', async ({
  browser,
}) => {
  const admin = await (await contextoAdmin(browser)).newPage();
  await entrarAdmin(admin);
  await admin.goto('/admin/historico');
  await expect(admin.getByText('Nenhuma senha no período')).toBeVisible();
  await expect(
    admin.getByText(
      /^\d{2}\/\d{2}\/\d{4} – \d{2}\/\d{2}\/\d{4} · 0 senhas · 0 concluídas · 0 canceladas$/,
    ),
  ).toBeVisible();
  // as rotas antigas levam ao Histórico unificado
  await admin.goto('/admin/senhas');
  await expect(admin).toHaveURL(/\/admin\/historico$/);
  await admin.goto('/admin/atendimentos');
  await expect(admin).toHaveURL(/\/admin\/historico$/);
});

test('RF22-CA1: "Exportar" abre o modal; "Cancelar" fecha e "Sim, exportar" baixa o CSV', async ({
  browser,
}) => {
  const admin = await (await contextoAdmin(browser)).newPage();
  await entrarAdmin(admin);
  await admin.goto('/admin/historico');
  await admin.getByRole('button', { name: '↓ Exportar' }).click();
  const modal = admin.getByRole('dialog');
  await expect(modal.getByRole('heading', { name: 'Exportar?' })).toBeVisible();
  await expect(
    modal.getByText('Isso vai baixar os dados desta tabela para o seu computador.'),
  ).toBeVisible();
  await modal.getByRole('button', { name: 'Cancelar' }).click();
  await expect(modal).toBeHidden();

  await admin.getByRole('button', { name: '↓ Exportar' }).click();
  const download = admin.waitForEvent('download');
  await modal.getByRole('button', { name: 'Sim, exportar' }).click();
  expect((await download).suggestedFilename()).toMatch(/^historico_\d{4}-\d{2}-\d{2}_\d{4}\.csv$/);
});

test('RNF04-CA2: telas do admin sem rolagem horizontal da página a 1280 px', async ({
  browser,
}) => {
  const admin = await (await contextoAdmin(browser, 1280)).newPage();
  await entrarAdmin(admin);
  for (const rota of [
    '/admin',
    '/admin/historico',
    '/admin/motoristas',
    '/admin/bancadas',
    '/admin/regioes',
    '/admin/confirmacoes',
    '/admin/administradores',
  ]) {
    await admin.goto(rota);
    await admin.waitForLoadState('networkidle');
    const largo = await admin.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(largo, `rolagem horizontal em ${rota}`).toBe(false);
  }
});

test('RF27-CA4: o super-admin edita o próprio nome e o motorista o vê como Conferente', async ({
  browser,
}) => {
  const admin = await (await contextoAdmin(browser)).newPage();
  await entrarAdmin(admin);
  await admin.goto('/admin/administradores');
  // cada linha tem as 5 colunas do cabeçalho
  const linhaSuper = admin.getByRole('row').filter({ hasText: 'Super Admin' });
  await expect(linhaSuper.getByRole('cell')).toHaveCount(5);
  await expect(linhaSuper.getByRole('cell').nth(2)).toHaveText('Super-administrador');
  await expect(linhaSuper.getByRole('cell').nth(3)).toHaveText('Ativo');
  await admin
    .getByRole('row')
    .filter({ hasText: 'Super Admin' })
    .getByRole('button', { name: 'Editar nome' })
    .click();
  const dialogo = admin.getByRole('dialog', { name: 'Editar nome' });
  await dialogo.getByLabel('Nome completo').fill('Marcos Tavares');
  await dialogo.getByRole('button', { name: 'Salvar' }).click();
  await expect(dialogo).toBeHidden();
  await expect(admin.getByRole('cell', { name: /^Marcos Tavares/ })).toBeVisible();
  // o nome aparece com o menu expandido (RNF04-CA5)
  await admin.getByRole('complementary').hover();
  await expect(admin.getByRole('complementary').getByText('Marcos Tavares')).toBeVisible();
  await admin.mouse.move(900, 400);

  const motorista = await (await contextoMotorista(browser)).newPage();
  await entrarMotorista(motorista, CPF.joao);
  await expect(motorista).toHaveURL(/\/fila$/);
  await gerarSenhaPelaTela(motorista);
  await admin.goto('/admin');
  await chamarNoPainel(admin, 'A-001');
  await motorista.getByRole('button', { name: 'Estou a caminho' }).click();
  await expect(motorista.getByText('Marcos Tavares')).toBeVisible();
});

test('RF24-CA8 / RF24-CA9 / RF20-CA7: o menu "⋮" do motorista abre pelo teclado e "Ver histórico" filtra por ele', async ({
  browser,
}) => {
  const joao = await (await contextoMotorista(browser)).newPage();
  await entrarMotorista(joao, CPF.joao);
  await expect(joao).toHaveURL(/\/fila$/);
  await gerarSenhaPelaTela(joao);
  const maria = await (await contextoMotorista(browser)).newPage();
  await entrarMotorista(maria, CPF.maria);
  await expect(maria).toHaveURL(/\/fila$/);
  await gerarSenhaPelaTela(maria);

  const admin = await (await contextoAdmin(browser)).newPage();
  await entrarAdmin(admin);
  await admin.goto('/admin/motoristas');
  const botao = admin.getByRole('button', { name: 'Ações de João da Silva' });
  await botao.focus();
  await admin.keyboard.press('Enter');
  const menu = admin.getByRole('menu', { name: 'Ações de João da Silva' });
  await expect(menu.getByRole('menuitem')).toHaveText([
    'Editar',
    'Ver histórico',
    'Redefinir senha',
    'Liberar geração de senha',
    'Desativar',
    'Excluir', // o admin dos testes é o super-admin (RF24-CA9)
  ]);
  await expect(menu.getByRole('menuitem', { name: 'Editar' })).toBeFocused();
  await admin.keyboard.press('ArrowDown');
  await expect(menu.getByRole('menuitem', { name: 'Ver histórico' })).toBeFocused();
  await admin.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(botao).toBeFocused();

  await botao.click();
  await menu.getByRole('menuitem', { name: 'Ver histórico' }).click();
  await expect(admin).toHaveURL(/\/admin\/historico\?motorista=\d+$/);
  await expect(admin.getByText('Motorista: João da Silva')).toBeVisible();
  await expect(admin.getByRole('cell', { name: 'João da Silva', exact: true })).toBeVisible();
  await expect(admin.getByRole('cell', { name: 'Maria Souza', exact: true })).toHaveCount(0);
  await admin.getByRole('button', { name: 'Remover filtro Motorista: João da Silva' }).click();
  await expect(admin).toHaveURL(/\/admin\/historico$/);
  await expect(admin.getByRole('cell', { name: 'Maria Souza', exact: true })).toBeVisible();
});

test('RF31-CA1 / RF31-CA2 / RF31-CA3: busca por campo, subfiltro com etiqueta e colunas ordenáveis', async ({
  browser,
}) => {
  const admin = await (await contextoAdmin(browser)).newPage();
  await entrarAdmin(admin);
  await admin.goto('/admin/motoristas');
  const nomes = () => admin.locator('tbody tr td:first-child').allTextContents();
  await expect(admin.getByPlaceholder('Buscar por nome')).toBeVisible();

  // ordenação: Nome ascendente por padrão; o clique inverte
  expect(await nomes()).toEqual(['João da Silva', 'Maria Souza', 'Novato Teste']);
  await admin.getByRole('button', { name: 'Nome' }).click();
  expect(await nomes()).toEqual(['Novato Teste', 'Maria Souza', 'João da Silva']);
  await expect(admin.getByRole('columnheader', { name: 'Nome' })).toHaveAttribute(
    'aria-sort',
    'descending',
  );

  // campo de texto: a barra passa a buscar por CPF
  await admin.getByRole('button', { name: 'Filtrar por' }).click();
  await admin.getByRole('menuitem', { name: 'CPF' }).click();
  await admin.getByPlaceholder('Buscar por cpf').fill(CPF.maria.slice(-4));
  expect(await nomes()).toEqual(['Maria Souza']);
  await admin.getByPlaceholder('Buscar por cpf').fill('');

  // campo de opções: subfiltro e etiqueta removível
  await admin.getByRole('button', { name: 'Filtrar por' }).click();
  await admin.getByRole('menuitem', { name: 'Situação' }).click();
  await admin.getByRole('menuitemcheckbox', { name: 'Troca pendente' }).click();
  await admin.keyboard.press('Escape');
  await expect(admin.getByText('Situação: Troca pendente')).toBeVisible();
  expect(await nomes()).toEqual(['Novato Teste']);
  await admin.getByRole('button', { name: 'Remover filtro Situação: Troca pendente' }).click();
  await expect(admin.locator('tbody tr')).toHaveCount(3);
  await expect(admin).toHaveURL(/\/admin\/motoristas$/); // nada vai para a URL (RF31-CA4)
});

test('RF25-CA7: o card mostra 5 bancadas; "Ver mais" abre todas, com Inativar em cada uma', async ({
  browser,
}) => {
  const [galpao] = await sql<{ id: number }>('SELECT id FROM "Galpao" LIMIT 1');
  for (const b of ['09', '10', '11', '12']) {
    await sql('INSERT INTO "Bancada" ("galpaoId", identificacao) VALUES ($1, $2)', [galpao.id, b]);
  }
  const admin = await (await contextoAdmin(browser)).newPage();
  await entrarAdmin(admin);
  await admin.goto('/admin/bancadas');

  // 6 bancadas no galpão: o card mostra só as 5 primeiras
  const card = admin
    .locator('section')
    .filter({ has: admin.getByRole('heading', { name: 'F SDR' }) });
  await expect(card.getByRole('button', { name: /^Renomear Bancada/ })).toHaveCount(5);
  await expect(
    card.getByRole('button', { name: 'Ver mais bancadas do galpão F SDR' }),
  ).toContainText('1');

  // o modal lista todas e mantém o Inativar de cada uma
  await card.getByRole('button', { name: 'Ver mais bancadas do galpão F SDR' }).click();
  const modal = admin.getByRole('dialog', { name: 'Bancadas · F SDR' });
  await expect(modal.getByRole('button', { name: /^Renomear Bancada/ })).toHaveCount(6);
  await expect(modal.getByRole('button', { name: /^Inativar bancada/ })).toHaveCount(6);
  await modal.getByRole('button', { name: 'Inativar bancada 12 do galpão F SDR' }).click();
  await expect(modal.getByText('Inativa')).toBeVisible();
  await expect(
    modal.getByRole('button', { name: 'Reativar bancada 12 do galpão F SDR' }),
  ).toBeVisible();
  await modal.getByRole('button', { name: 'Fechar' }).click();
  await expect(modal).toBeHidden();
});

test('RF25-CA10: Inativar e Deletar são ícones; a dica aparece com o mouse e com o teclado', async ({
  browser,
}) => {
  const admin = await (await contextoAdmin(browser)).newPage();
  await entrarAdmin(admin);
  await admin.goto('/admin/bancadas');
  const inativar = admin.getByRole('button', { name: 'Inativar bancada 07 do galpão F SDR' });
  const deletar = admin.getByRole('button', { name: 'Deletar bancada 07 do galpão F SDR' });
  // só ícone: nenhum texto visível nos botões
  await expect(inativar).toHaveText('');
  await expect(deletar).toHaveText('');
  await expect(inativar.locator('svg')).toBeVisible();
  await expect(deletar.locator('svg')).toBeVisible();

  const dica = (texto: string) => admin.getByText(texto, { exact: true });
  await expect(dica('Inativar')).toHaveCount(0);
  await inativar.hover();
  await expect(dica('Inativar')).toBeVisible();
  await deletar.hover();
  await expect(dica('Deletar')).toBeVisible();
  await expect(dica('Inativar')).toHaveCount(0);
  await admin.mouse.move(900, 700);
  await expect(dica('Deletar')).toHaveCount(0);

  // teclado: Tab até o botão mostra a dica; Esc a esconde
  await inativar.focus();
  await admin.keyboard.press('Tab');
  await expect(deletar).toBeFocused();
  await expect(dica('Deletar')).toBeVisible();
  await admin.keyboard.press('Escape');
  await expect(dica('Deletar')).toHaveCount(0);

  // inativar troca o ícone por "Reativar", em texto, e a dica não fica presa
  await inativar.click();
  await expect(
    admin.getByRole('button', { name: 'Reativar bancada 07 do galpão F SDR' }),
  ).toHaveText('Reativar');
  await expect(dica('Inativar')).toHaveCount(0);

  // o mesmo vale na tabela de Administradores
  await admin.goto('/admin/administradores');
  const ana = admin.getByRole('row').filter({ hasText: 'Ana Admin' });
  await expect(ana.getByRole('button', { name: 'Inativar Ana Admin' })).toHaveText('');
  await expect(ana.getByRole('button', { name: 'Deletar Ana Admin' })).toHaveText('');
  await expect(ana.getByRole('button', { name: 'Redefinir senha' })).toBeVisible(); // as demais seguem em texto
});

test('RF25-CA9: "Bancadas e Regiões" abre no menu lateral com Bancadas e Regiões', async ({
  browser,
}) => {
  const admin = await (await contextoAdmin(browser)).newPage();
  await entrarAdmin(admin);
  const menu = admin.getByRole('navigation', { name: 'Painel' });
  const grupo = menu.getByRole('button', { name: 'Bancadas e Regiões' });
  await expect(grupo).toHaveAttribute('aria-expanded', 'false');
  await expect(menu.getByRole('link', { name: 'Bancadas', exact: true })).toHaveCount(0);

  await grupo.click();
  await expect(grupo).toHaveAttribute('aria-expanded', 'true');
  await menu.getByRole('link', { name: 'Regiões', exact: true }).click();
  await expect(admin).toHaveURL(/\/admin\/regioes$/);
  await expect(admin.getByRole('heading', { level: 1, name: 'Regiões' })).toBeVisible();
  // na tela de um dos subitens o grupo já vem aberto, com o subitem marcado
  await expect(menu.getByRole('link', { name: 'Regiões', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  // cada subitem tem o seu ícone ao lado do nome
  await expect(
    menu.getByRole('link', { name: 'Regiões', exact: true }).locator('svg'),
  ).toBeVisible();
  await expect(
    menu.getByRole('link', { name: 'Bancadas', exact: true }).locator('svg'),
  ).toBeVisible();
  await menu.getByRole('link', { name: 'Bancadas', exact: true }).click();
  await expect(admin.getByRole('heading', { level: 1, name: 'Bancadas' })).toBeVisible();

  // o endereço antigo leva para Bancadas
  await admin.goto('/admin/bancadas-regioes');
  await expect(admin).toHaveURL(/\/admin\/bancadas$/);
});

test('RF25-CA2: o mesmo código de região ganha outro bairro pela tela', async ({ browser }) => {
  const admin = await (await contextoAdmin(browser)).newPage();
  await entrarAdmin(admin);
  await admin.goto('/admin/regioes');
  await admin.getByLabel('Código da região').fill('545');
  await admin.getByLabel('Bairro da região').fill('Paranapiacaba');
  await admin.getByRole('button', { name: 'Adicionar', exact: true }).click();
  await expect(admin.getByRole('status')).toHaveText('Região 545 criada.');

  await admin.getByLabel('Código da região').fill('545');
  await admin.getByLabel('Bairro da região').fill('Represa Billings');
  await admin.getByRole('button', { name: 'Adicionar', exact: true }).click();
  await expect(admin.getByRole('status')).toHaveText(
    'Bairro Represa Billings adicionado à região 545.',
  );
  await expect(admin.getByRole('button', { name: 'Renomear Paranapiacaba' })).toBeVisible();
  await expect(admin.getByRole('button', { name: 'Renomear Represa Billings' })).toBeVisible();
  // no mapeamento, uma linha só para o código, com os dois bairros
  await expect(
    admin.getByRole('cell', { name: '545 · Paranapiacaba, Represa Billings' }),
  ).toBeVisible();
});

test('RF34-CA6: "Confirmações" abre o painel com a resposta do motorista do dia seguinte', async ({
  browser,
}) => {
  const motorista = await (await contextoMotorista(browser)).newPage();
  await entrarMotorista(motorista, CPF.joao);
  await expect(motorista).toHaveURL(/\/fila$/);
  await motorista.goto('/disponibilidade');
  await motorista.getByRole('button', { name: 'Enviar Situação de Disponibilidade' }).click();
  await motorista.getByRole('radio', { name: 'Estarei Disponível', exact: true }).click();
  await motorista.getByLabel('Número de telefone').fill('11987654321');
  await motorista.getByRole('button', { name: 'Enviar', exact: true }).click();
  await expect(motorista.getByRole('heading', { name: 'Disponibilidade enviada' })).toBeVisible();

  const admin = await (await contextoAdmin(browser)).newPage();
  await entrarAdmin(admin);
  await admin.getByRole('link', { name: 'Confirmações' }).click();
  await expect(admin).toHaveURL(/\/admin\/confirmacoes$/);
  await expect(
    admin.getByRole('heading', { level: 1, name: 'Confirmações de Disponibilidade' }),
  ).toBeVisible();
  await expect(admin.getByText(/Prazo: hoje às \d{2}:\d{2}/)).toBeVisible();
  const joao = admin.getByRole('row').filter({ hasText: 'João da Silva' });
  await expect(joao.getByText('Confirmado', { exact: true })).toBeVisible();
  await expect(joao.getByRole('cell', { name: 'F SDR' })).toBeVisible();
  const maria = admin.getByRole('row').filter({ hasText: 'Maria Souza' });
  await expect(maria.getByText('Sem resposta')).toBeVisible();
});

/** Quanto adiantar o relógio do servidor para cair às 01:00 (São Paulo) do dia que está sendo respondido. */
function ateUmaDaManha(): number {
  const agora = Date.now();
  const sp = new Date(agora - 3 * 3_600_000); // São Paulo é UTC-3, sem horário de verão
  if (sp.getUTCHours() < 4) return 0; // já está na madrugada: o dia de hoje já é fora do prazo
  return Date.UTC(sp.getUTCFullYear(), sp.getUTCMonth(), sp.getUTCDate() + 1, 4, 0) - agora;
}

test('RF32-CA6 / RF34-CA7: depois do prazo, "Enviar mesmo assim" grava e o painel mostra o "i"', async ({
  browser,
  request,
}) => {
  const motorista = await (await contextoMotorista(browser)).newPage();
  await entrarMotorista(motorista, CPF.joao);
  await expect(motorista).toHaveURL(/\/fila$/);
  await motorista.goto('/disponibilidade');
  await motorista.getByRole('button', { name: 'Enviar Situação de Disponibilidade' }).click();
  await motorista.getByRole('radio', { name: 'Estarei Disponível', exact: true }).click();
  await motorista.getByLabel('Número de telefone').fill('11987654321');

  // o formulário ficou aberto e já passou da meia-noite
  await servidor(request, { adiantarMs: ateUmaDaManha() });
  await motorista.getByRole('button', { name: 'Enviar', exact: true }).click();
  const aviso = motorista.getByRole('dialog', { name: 'Fora do prazo' });
  await expect(aviso).toContainText('terminou às 23:59');
  await expect(aviso).not.toContainText('04:00'); // a tolerância não é anunciada
  await aviso.getByRole('button', { name: 'Enviar mesmo assim' }).click();
  await expect(motorista.getByRole('heading', { name: 'Disponibilidade enviada' })).toBeVisible();
  await motorista.getByRole('button', { name: 'Voltar ao início' }).click();
  await expect(motorista.getByText('O prazo para responder terminou às 23:59.')).toBeVisible();
  await expect(motorista.getByText('Enviada fora do prazo.')).toBeVisible();

  const admin = await (await contextoAdmin(browser)).newPage();
  await entrarAdmin(admin);
  await admin.goto('/admin/confirmacoes');
  await expect(admin.getByText(/Prazo encerrado às 23:59/)).toBeVisible();
  const joao = admin.getByRole('row').filter({ hasText: 'João da Silva' });
  await expect(joao.getByRole('img', { name: 'Respondeu fora do prazo' })).toBeVisible();
  const maria = admin.getByRole('row').filter({ hasText: 'Maria Souza' });
  await expect(maria.getByRole('img', { name: 'Respondeu fora do prazo' })).toHaveCount(0);
});

test('RF17-CA2 / RF17-CA3: a Fila ao Vivo mostra Posição e Bancada em colunas separadas', async ({
  browser,
}) => {
  const entrar = async (documento: string) => {
    const page = await (await contextoMotorista(browser)).newPage();
    await entrarMotorista(page, documento);
    await expect(page).toHaveURL(/\/fila$/);
    await gerarSenhaPelaTela(page);
  };
  await entrar(CPF.joao);
  await entrar(CPF.maria);

  const admin = await (await contextoAdmin(browser)).newPage();
  await entrarAdmin(admin);
  await chamarNoPainel(admin, 'A-001');
  await expect(admin.getByRole('columnheader')).toHaveText([
    'Senha',
    'Motorista',
    'Galpão',
    'Status',
    'Posição',
    'Bancada',
    'Tempo',
    'Status de chamado',
  ]);
  const celulas = (codigo: string) =>
    admin.getByRole('row').filter({ hasText: codigo }).getByRole('cell');
  // chamada: sem posição; aguardando: 1º da bancada
  await expect(celulas('A-001').nth(4)).toHaveText('—');
  await expect(celulas('A-001').nth(5)).toHaveText('07');
  await expect(celulas('A-002').nth(4)).toHaveText('1º');
  await expect(celulas('A-002').nth(5)).toHaveText('07');
});

test('RF24-CA6: os textos da liberação dizem que ela vale uma única entrada na fila', async ({
  browser,
}) => {
  const admin = await (await contextoAdmin(browser)).newPage();
  await entrarAdmin(admin);
  await admin.goto('/admin/motoristas');
  await admin.getByRole('button', { name: 'Ações de João da Silva' }).click();
  await admin.getByRole('menuitem', { name: 'Liberar geração de senha' }).click();
  const dialogo = admin.getByRole('dialog', { name: 'Liberar geração de senha?' });
  await expect(dialogo).toContainText(
    'João da Silva poderá gerar uma senha sem estar no raio do pátio. A liberação vale para uma única entrada na fila; para entrar de novo, será preciso liberar outra vez.',
  );
  await expect(dialogo).not.toContainText('fim do dia');
  await dialogo.getByRole('button', { name: 'Confirmar' }).click();
  await expect(
    admin.getByText(
      'João da Silva pode gerar uma senha sem GPS. Vale para uma única entrada na fila.',
    ),
  ).toBeVisible();
  await expect(admin.getByText('fim do dia')).toHaveCount(0);
});

test('RNF04-CA2 / RF17-CA2: a 1280 px a tabela da Fila ao Vivo cabe inteira, com os botões visíveis', async ({
  browser,
}) => {
  for (const documento of [CPF.joao, CPF.maria]) {
    const page = await (await contextoMotorista(browser)).newPage();
    await entrarMotorista(page, documento);
    await expect(page).toHaveURL(/\/fila$/);
    await gerarSenhaPelaTela(page);
  }
  const admin = await (await contextoAdmin(browser, 1280)).newPage();
  await entrarAdmin(admin);
  await chamarNoPainel(admin, 'A-001');
  await expect(admin.getByRole('button', { name: 'Confirmar chegada' })).toBeVisible();
  const sobra = await admin
    .locator('table')
    .first()
    .evaluate((t) => t.scrollWidth - t.parentElement!.clientWidth);
  expect(sobra, 'a tabela passou da largura disponível').toBeLessThanOrEqual(0);
  const botao = await admin.getByRole('button', { name: 'Confirmar chegada' }).boundingBox();
  expect(botao!.height, 'o texto do botão quebrou em duas linhas').toBeLessThanOrEqual(36);
});
