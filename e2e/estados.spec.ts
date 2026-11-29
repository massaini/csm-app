import { expect, test, type Page } from '@playwright/test';
import {
  CPF,
  contextoAdmin,
  contextoMotorista,
  entrarAdmin,
  entrarMotorista,
  fecharContextos,
  permitirNoConsole,
  prepararBase,
  servidor,
} from './apoio';

const FALHA = 'Verifique sua internet e tente novamente.';

/** RF36 — o modal de erro, com o título e a mensagem; "Entendi" fecha. */
async function fecharErro(page: Page, mensagem: string) {
  const modal = page.getByRole('alertdialog', { name: 'Não foi possível concluir' });
  await expect(modal).toContainText(mensagem);
  await modal.getByRole('button', { name: 'Entendi' }).click();
  await expect(modal).toBeHidden();
}

/** Derruba as server actions (POST na própria página) para simular rede ou servidor fora. */
async function derrubarAcoes(page: Page) {
  await page.route('**/*', (rota) =>
    rota.request().method() === 'POST' && rota.request().headers()['next-action']
      ? rota.abort('failed')
      : rota.continue(),
  );
}

test.afterEach(fecharContextos);
test.beforeEach(async ({ request }) => {
  await prepararBase();
  await servidor(request, { zerar: true });
  permitirNoConsole(/net::ERR_FAILED/);
});

test('FE-04 / RF36-CA1: falha ao salvar motorista abre o modal sobre o formulário, sem perder os dados', async ({
  browser,
}) => {
  const admin = await (await contextoAdmin(browser)).newPage();
  await entrarAdmin(admin);
  await admin.goto('/admin/motoristas');
  await expect(admin.getByRole('cell', { name: 'João da Silva', exact: true })).toBeVisible();
  await derrubarAcoes(admin);

  await admin.getByRole('button', { name: '+ Novo motorista' }).click();
  const dialogo = admin.getByRole('dialog', { name: 'Novo motorista' });
  await dialogo.getByLabel('Nome completo').fill('Pedro Teste');
  await dialogo.getByLabel('CPF').fill(CPF.novato);
  await dialogo.getByRole('button', { name: 'Cadastrar' }).click();
  const modal = admin.getByRole('alertdialog', { name: 'Não foi possível concluir' });
  await expect(modal).toContainText(FALHA);
  await expect(modal.getByRole('button', { name: 'Entendi' })).toBeFocused();
  // Esc fecha só o erro: o formulário continua aberto e preenchido
  await admin.keyboard.press('Escape');
  await expect(modal).toBeHidden();
  await expect(dialogo).toBeVisible();
  await expect(dialogo.getByLabel('Nome completo')).toHaveValue('Pedro Teste');
  await expect(dialogo.getByRole('button', { name: 'Cadastrar' })).toBeEnabled();
  await dialogo.getByRole('button', { name: 'Cadastrar' }).click();
  await fecharErro(admin, FALHA);
  await expect(dialogo.getByLabel('Nome completo')).toHaveValue('Pedro Teste');
});

test('FE-04: falha numa confirmação do painel fecha o diálogo e avisa', async ({ browser }) => {
  const admin = await (await contextoAdmin(browser)).newPage();
  await entrarAdmin(admin);
  await admin.goto('/admin/motoristas');
  const linha = admin.getByRole('row').filter({ hasText: 'João da Silva' });
  await expect(linha).toBeVisible();
  await derrubarAcoes(admin);

  await linha.getByRole('button', { name: 'Ações de João da Silva' }).click();
  await admin.getByRole('menuitem', { name: 'Desativar' }).click();
  await admin.getByRole('dialog').getByRole('button', { name: 'Desativar' }).click();
  await expect(admin.getByRole('dialog')).toBeHidden();
  await fecharErro(admin, FALHA);
  await expect(linha.getByText('Ativo', { exact: true })).toBeVisible();
});

test('FE-04 / RF26-CA3: configurações ficam na Fila ao Vivo; falha ao salvar mostra o erro e libera o botão', async ({
  browser,
}) => {
  const admin = await (await contextoAdmin(browser)).newPage();
  await entrarAdmin(admin);
  // a seção começa fechada e não tem item próprio no menu
  await expect(admin.getByRole('link', { name: 'Configurações' })).toHaveCount(0);
  await expect(admin.getByRole('button', { name: 'Salvar configurações' })).toBeHidden();
  // o endereço antigo leva para a Fila ao Vivo com a seção aberta
  await admin.goto('/admin/configuracoes');
  await expect(admin).toHaveURL(/\/admin#configuracoes$/);
  await expect(admin.getByRole('heading', { name: 'Fila ao Vivo' })).toBeVisible();
  await expect(admin.getByRole('button', { name: 'Salvar configurações' })).toBeVisible();
  await derrubarAcoes(admin);
  await admin.getByRole('button', { name: 'Salvar configurações' }).click();
  await fecharErro(admin, FALHA);
  await expect(admin.getByRole('button', { name: 'Salvar configurações' })).toBeEnabled();
});

test('FE-04: "Sair" sem rede avisa o motorista e não fica preso em "Saindo…"', async ({
  browser,
}) => {
  const page = await (await contextoMotorista(browser)).newPage();
  await entrarMotorista(page, CPF.joao);
  await expect(page).toHaveURL(/\/fila$/);
  await page.goto('/historico');
  await expect(page.getByText('Você ainda não tem atendimentos')).toBeVisible();
  await derrubarAcoes(page);
  await page.getByRole('button', { name: 'Sair' }).click();
  await fecharErro(page, 'Não foi possível sair');
  await expect(page.getByRole('button', { name: 'Sair' })).toBeEnabled();
  await expect(page).toHaveURL(/\/historico$/);
});

test('FE-04: sem resposta do servidor, a Fila ao Vivo avisa em vez de ficar "Carregando…"', async ({
  browser,
}) => {
  const admin = await (await contextoAdmin(browser)).newPage();
  await entrarAdmin(admin);
  await admin.route('**/api/admin/consulta', (rota) => rota.abort('failed'));
  await admin.reload();
  await expect(admin.getByText('Sem conexão com o servidor. Tentando novamente…')).toBeVisible();
  await expect(admin.getByText('Não foi possível carregar.')).toBeVisible();
  await expect(admin.getByText('Carregando…')).toHaveCount(0);
  // RF36-CA2: a faixa de sem conexão não vira modal
  await expect(admin.getByRole('alertdialog')).toHaveCount(0);
});

test('RF36-CA1: a recusa do login abre o modal, que só o usuário fecha e reabre a cada envio', async ({
  browser,
}) => {
  const page = await (await contextoMotorista(browser)).newPage();
  await page.goto('/login', { waitUntil: 'networkidle' });
  const modal = page.getByRole('alertdialog', { name: 'Não foi possível concluir' });
  for (let envio = 0; envio < 2; envio++) {
    await page.getByLabel('CPF').fill(CPF.joao);
    await page.getByLabel('Senha').fill('Senha-errada-1');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(modal).toBeVisible({ timeout: 30_000 });
    // não some sozinho
    await page.waitForTimeout(envio === 0 ? 6_000 : 0);
    await expect(modal).toBeVisible();
    await modal.getByRole('button', { name: 'Entendi' }).click();
    await expect(modal).toBeHidden();
  }
});

test('RF36-CA2: erro de preenchimento fica no campo, sem modal', async ({ browser }) => {
  const page = await (await contextoMotorista(browser)).newPage();
  await page.goto('/login', { waitUntil: 'networkidle' });
  await page.getByLabel('CPF').fill('11111111111');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'CPF inválido' })).toBeVisible();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
});
