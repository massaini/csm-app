import { expect, test, type Page } from '@playwright/test';
import {
  CPF,
  auditar,
  chamarNoPainel,
  contextoAdmin,
  contextoMotorista,
  entrarAdmin,
  entrarMotorista,
  fecharContextos,
  gerarSenhaPelaTela,
  permitirNoConsole,
  prepararBase,
  servidor,
} from './apoio';

const ROTAS = [
  '/admin',
  '/admin/historico',
  '/admin/motoristas',
  '/admin/bancadas',
  '/admin/regioes',
  '/admin/confirmacoes',
  '/admin/administradores',
];

test.afterEach(fecharContextos);
test.beforeEach(async ({ request }) => {
  await prepararBase();
  await servidor(request, { zerar: true });
});

/** Controles do conteúdo que passam da largura da tela (cortados ou fora dela). */
async function cortados(page: Page) {
  return page.evaluate(() => {
    const largura = document.documentElement.clientWidth;
    return [...document.querySelectorAll('main button, main a, main input, main select')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.width > 1 && (r.right > largura + 1 || r.left < -1))
      .map(({ el }) => el.getAttribute('aria-label') || el.textContent?.trim() || el.tagName);
  });
}

test('RNF04-CA2 / RNF04-CA7: de 360 a 1280 px nenhuma tela do admin rola de lado; abaixo de 1024 px as listas viram cartões', async ({
  browser,
}) => {
  test.setTimeout(240_000);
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

  for (const largura of [360, 768, 1024, 1280]) {
    await admin.setViewportSize({ width: largura, height: 900 });
    for (const rota of ROTAS) {
      await admin.goto(rota);
      await admin.waitForLoadState('networkidle');
      await expect(admin.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(admin.getByText('Carregando…')).toHaveCount(0);
      if (rota === '/admin') {
        await admin.getByText('Configurações da fila').click();
        await expect(admin.getByRole('button', { name: 'Salvar configurações' })).toBeVisible();
      }
      const sobra = await admin.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(sobra, `rolagem horizontal em ${rota} a ${largura} px`).toBeLessThanOrEqual(0);
      if (largura < 1024 || largura >= 1280) {
        expect(await cortados(admin), `controles cortados em ${rota} a ${largura} px`).toEqual([]);
      }
    }
  }

  for (const largura of [360, 768]) {
    await admin.setViewportSize({ width: largura, height: 900 });
    await admin.goto('/admin');
    const linha = admin.getByRole('row').filter({ hasText: 'A-002' });
    await expect(linha).toBeVisible();
    // cartão: sem cabeçalho, cada célula com o rótulo da coluna
    await expect(admin.getByRole('columnheader')).toHaveCount(0);
    const posicao = linha.getByRole('cell').nth(4);
    expect(await posicao.evaluate((c) => getComputedStyle(c, '::before').content)).toBe(
      '"Posição"',
    );
    await expect(linha.getByRole('button', { name: 'Bancada ocupada' })).toBeVisible();

    await admin.goto('/admin/motoristas');
    const nomes = () => admin.locator('tbody tr td:first-child').allTextContents();
    await expect(admin.getByRole('cell').filter({ hasText: /^João da Silva$/ })).toBeVisible();
    expect(await nomes()).toEqual(['João da Silva', 'Maria Souza', 'Novato Teste']);
    await admin.getByRole('button', { name: /^Ordenar por: Nome/ }).click();
    await admin.getByRole('menuitem', { name: 'Nome' }).click();
    await expect.poll(nomes).toEqual(['Novato Teste', 'Maria Souza', 'João da Silva']);
    await expect(admin.getByRole('button', { name: /decrescente$/ })).toBeVisible();
  }
});

test('RNF04-CA5: o menu fica recolhido e expande no hover e pelo teclado, sem mover o conteúdo', async ({
  browser,
}) => {
  const admin = await (await contextoAdmin(browser)).newPage();
  await entrarAdmin(admin);
  await admin.goto('/admin/motoristas');
  await admin.waitForLoadState('networkidle');
  await admin.mouse.move(900, 400);
  const menu = admin.getByRole('complementary');
  const titulo = admin.getByRole('heading', { level: 1 });
  const largura = async () => (await menu.boundingBox())!.width;
  await expect.poll(largura).toBe(72);
  await expect(admin.getByRole('button', { name: 'Abrir menu' })).toHaveCount(0);
  const x = (await titulo.boundingBox())!.x;
  await auditar(admin, '/admin/motoristas (menu recolhido)');

  await menu.hover();
  await expect.poll(largura).toBe(260);
  expect((await titulo.boundingBox())!.x).toBe(x);
  await auditar(admin, '/admin/motoristas (menu expandido)');
  await admin.mouse.move(900, 400);
  await expect.poll(largura).toBe(72);

  // teclado: o primeiro Tab da página entra no menu
  await admin.reload({ waitUntil: 'networkidle' });
  await admin.keyboard.press('Tab');
  await expect.poll(largura).toBe(260);
  await expect(menu.getByRole('link', { name: 'Fila ao Vivo' })).toBeFocused();

  // clicar não deixa o menu preso aberto depois que o mouse sai
  await menu.getByRole('link', { name: 'Histórico' }).click();
  await expect(admin).toHaveURL(/\/admin\/historico$/);
  await admin.mouse.move(900, 400);
  await expect.poll(largura).toBe(72);
});

test('RNF04-CA6: no celular o menu abre pelo botão, navega e fecha', async ({ browser }) => {
  permitirNoConsole(/net::ERR_FAILED/);
  const admin = await (await contextoMotorista(browser)).newPage();
  await entrarAdmin(admin);
  const abrir = admin.getByRole('button', { name: 'Abrir menu' });
  const menu = admin.getByRole('dialog', { name: 'Menu' });
  await expect(abrir).toBeVisible();
  await expect(admin.getByRole('complementary')).toHaveCount(0);
  await expect(menu).toBeHidden();

  await abrir.click();
  await expect(menu).toBeVisible();
  await auditar(admin, '/admin (menu do celular aberto)');
  await menu.getByRole('link', { name: 'Motoristas' }).click();
  await expect(admin).toHaveURL(/\/admin\/motoristas$/);
  await expect(menu).toBeHidden();

  await abrir.click();
  await admin.keyboard.press('Escape');
  await expect(menu).toBeHidden();

  await abrir.click();
  await admin.mouse.click(375, 400); // fora do menu
  await expect(menu).toBeHidden();

  await expect(admin.getByRole('cell').filter({ hasText: /^João da Silva$/ })).toBeVisible();
  await auditar(admin, '/admin/motoristas (cartões)');

  await admin.route('**/*', (rota) =>
    rota.request().method() === 'POST' && rota.request().headers()['next-action']
      ? rota.abort('failed')
      : rota.continue(),
  );
  await admin.getByRole('button', { name: '+ Novo motorista' }).click();
  const formulario = admin.getByRole('dialog', { name: 'Novo motorista' });
  await formulario.getByLabel('Nome completo').fill('Pedro Teste');
  await formulario.getByLabel('CPF').fill(CPF.novato);
  await formulario.getByRole('button', { name: 'Cadastrar' }).click();
  await expect(admin.getByRole('alertdialog')).toBeVisible();
  await auditar(admin, '/admin/motoristas (modal de erro)');
});
