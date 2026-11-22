# Checklist manual (PRD §9.6)

Critérios que só se provam em aparelho real ou em ferramenta externa. Rodar antes de cada
ida para produção e registrar data, aparelho e resultado. Enquanto um item estiver `[ ]`, ele
**não foi verificado** — a presença do ID aqui só satisfaz o `test:ca-coverage`.

| ID | Como verificar | Situação |
|---|---|---|
| RF05-CA4 | iPhone (iOS 16.4+), Safari **sem** instalar: abrir `/notificacoes` logo após o login → aparecem as instruções de instalação, não o botão. | [ ] pendente |
| RF23-CA1 | Chrome DevTools → Application → Manifest sem erros de instalabilidade; instalar em 1 Android (Chrome) e 1 iPhone (Safari → Adicionar à Tela de Início). | [ ] pendente |
| RNF01-CA3 | `npm run test:load` contra o staging (URL_BASE, COOKIE_MOTORISTA, COOKIE_ADMIN): p95 ≤ 500 ms e 0 erros. | [ ] pendente |
| RNF01-CA4 | Lighthouse mobile (4G simulado) em `/login` e `/fila`: LCP ≤ 2,5 s. | [ ] pendente |
| RNF02-CA5 | No domínio do Railway: `http://` redireciona para `https://` e o cookie de sessão sai com `Secure`. | [ ] pendente |
| RF01-CA4 | O Railway documenta `X-Real-IP` como o IP do cliente. No staging, confirmar que `ipDoCliente()` (`src/server/http-sessao.ts`) devolve o IP real do aparelho, não o do proxy (ex.: errar a senha 5 vezes de um celular e ver o `TentativaLogin.ip` gravado). | [ ] pendente |
| Deploy | As respostas não trazem `X-Powered-By` e o `/api/e2e` devolve 404 (só existe com `E2E=1`, que nunca vai para o ambiente). | [ ] pendente |
| RNF04-CA3 | Screenshots do Playwright (390×844 e 1440×900) lado a lado com o Figma, tela a tela (10:2, 233:440, 12:2, 13:2, 144:447, 18:2, 19:2, 19:35, 19:64, 170:26, 171:95, 172:170, 216:470). | [ ] pendente |

## Push em aparelho real (complementa RF18-CA4)

| Passo | Situação |
|---|---|
| Android: instalar, ativar notificações, bloquear a tela, admin chama → a notificação chega e abre `/fila` no toque. | [ ] pendente |
| iPhone instalado: o mesmo roteiro. | [ ] pendente |
| Negar a permissão → a tela Aguardando mostra o aviso "Notificações desativadas". | [ ] pendente |
| Lembrete de disponibilidade (complementa RF35-CA1): com um motorista sem resposta para amanhã, ajustar o horário em "Configurações da fila" para 1 min à frente → a notificação "Disponibilidade de amanhã" chega e abre `/disponibilidade` no toque; não chega de novo no mesmo dia. | [ ] pendente |
