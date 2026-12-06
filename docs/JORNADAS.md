# Jornadas do usuário — CSM Fila Digital

Este documento diz, passo a passo, **qual caminho cada pessoa faz** no sistema: o motorista, o
administrador e o super-administrador, do primeiro acesso ao dia a dia. Serve para treinar a equipe,
para conferir o sistema antes de ir para produção e para saber a quem recorrer quando algo trava.

As regras completas estão no `docs/PRD.md` (v0.12). Aqui estão só os caminhos, com os nomes
exatos de telas e botões. Os endereços (`/fila`, `/admin/motoristas`…) ajudam a localizar a tela.

**Como ler:** `A → B → C` é uma sequência de telas ou toques. **Negrito** é o nome do botão ou do
menu na tela. "Admin" vale para administrador e super-administrador; o que é só do super-admin está dito.

---

## 1. Quem usa o quê

| Perfil | Onde entra | Entra com | O que faz |
|---|---|---|---|
| **Motorista** | `/login` (app no celular, instalável) | CPF + senha | Gera a senha da fila, acompanha, é chamado, conclui; responde a disponibilidade do dia seguinte |
| **Administrador** | `/admin/login` (painel, computador ou celular) | CPF + senha | Opera a fila, cadastra motoristas, bancadas e regiões, acompanha históricos e confirmações |
| **Super-administrador** | `/admin/login` | CPF + senha | Tudo do administrador + gerencia os administradores. Existe um só |

- A senha de quem acabou de ser cadastrado (ou teve a senha redefinida) é **temporária**: vale 72 horas
  e **precisa ser trocada no primeiro login**. A senha inicial do super-admin também exige troca, mas não expira.
- O motorista fica logado por 30 dias; o admin, por 12 horas.
- Errou a senha 5 vezes seguidas: o CPF fica bloqueado por 15 minutos. A mensagem é sempre a mesma
  ("CPF ou senha inválidos…"), para não revelar se o CPF existe.

---

## 2. Antes de abrir para os motoristas (preparação do admin)

Faça **nesta ordem**. Cada passo depende do anterior: um motorista só pode ser cadastrado em uma região
que já exista, e uma região só atende um galpão quando está ligada a uma bancada dele.

| # | Quem | Caminho | Resultado |
|---|---|---|---|
| 1 | Super-admin | `/admin/login` → **Entrar** → tela de troca de senha → nova senha (mín. 8 caracteres) → **Fila ao Vivo** | Acesso ao painel com senha própria |
| 2 | Admin | **Fila ao Vivo** → rolar até **Configurações da fila** (seção recolhida) → conferir tolerância (padrão 5 min), carência (30 s), raio de cada pátio (padrão 150 m) e horário do lembrete (18:00) → **Salvar configurações** | Regras de tempo e de localização ajustadas |
| 3 | Admin | Menu **Bancadas e Regiões → Regiões** → campos **Código** e **Bairro** → **Adicionar** (repita; o mesmo código com outro bairro acrescenta o bairro) | Regiões cadastradas |
| 4 | Admin | Menu **Bancadas e Regiões → Bancadas** → em cada galpão, **Nova bancada** (ex.: `09`) → **Adicionar** | Bancadas por galpão |
| 5 | Admin | **Regiões** → quadro **Mapeamento região → bancada** → para cada região e galpão, escolher a bancada | Cada região sabe em qual bancada cada galpão a atende |
| 6 | Super-admin (opcional) | Menu **Administradores** → **+ Novo administrador** → nome + CPF → anotar a senha temporária → **Anotei a senha** | Outros administradores com acesso |
| 7 | Admin | Menu **Motoristas** → **+ Novo motorista** → nome, CPF, telefone, região → **Cadastrar** → **anotar a senha temporária** (aparece **uma única vez**) → **Anotei a senha** | Motorista cadastrado |
| 8 | Admin | Entregar ao motorista o **CPF** e a **senha temporária** (e o endereço do app) | Motorista pronto para o primeiro acesso |

Se o passo 5 ficar incompleto, o motorista vê o galpão desabilitado ("Sua região não é atendida aqui");
se nenhum galpão estiver ligado, vê "Sua região não está configurada — fale com o administrador".

---

## 3. Jornada do motorista

### 3.1 Primeiro acesso

**Android:** `/instalar` (opcional) → `/login` → **Trocar senha** → **Ativar notificações** → **Gerar senha**.
**iPhone:** instalar o app **antes** (Safari → **Compartilhar** → **Adicionar à Tela de Início**; o
passo a passo está em `/instalar`, link **Como instalar o app** na tela de login), abrir o app instalado e seguir o mesmo caminho.
Notificações no iPhone só funcionam com o app instalado.

| # | Tela | O que o motorista faz | O que acontece |
|---|---|---|---|
| 1 | Login (`/login`) | Digita **CPF** e a **senha temporária** → **Entrar** | CPF com dígito inválido mostra erro no campo, sem enviar |
| 2 | Troca de senha (`/trocar-senha`) | Senha atual, **nova senha** (mín. 8, diferente da atual) e confirmação → **Salvar nova senha** | A senha temporária deixa de valer |
| 3 | Notificações (`/notificacoes`) | **Ativar notificações** e permitir no aparelho. Ou **Agora não** | Com a permissão, o celular recebe o aviso de chamada. Com **Agora não**, a pergunta volta no próximo login e ele precisa manter o app aberto para ver a chamada |
| 4 | Gerar senha (`/fila`) | — | Chega à tela inicial do dia a dia |

### 3.2 Dia de carregamento — caminho feliz

`Gerar senha → Aguardando → Chamado → Em atendimento → Concluído`

| # | Tela | O que o motorista vê e faz | O que acontece depois |
|---|---|---|---|
| 1 | **Gerar senha** | Chip verde **"Dentro do pátio - gerar senha disponível"**. Confere a **placa** (vem preenchida com a última), escolhe o **galpão** → **Gerar senha** | Nasce a senha (ex.: `A-042`) na bancada da região dele |
| 2 | **Aguardando** | Vê a **posição** na fila da bancada e o **tempo estimado**. Pode sair de perto. Se desistir: **Cancelar senha** → **Sim, cancelar senha** | A tela atualiza sozinha em até 5 s. Cancelar faz perder a posição |
| 3 | **Chamado** | Chega a notificação **"Você foi chamado — Dirija-se à bancada X"** (ou a tela muda sozinha). Vê a **bancada** e a **contagem regressiva** → toca **Estou a caminho** | Tem a tolerância (padrão 5 min + 30 s de carência). Zerada a contagem o botão vira **Confirme agora** até o fim da carência |
| 4 | **Em atendimento** | Vai à bancada. Vê o cronômetro e o card com senha, placa, galpão, endereço, rota e conferente. No fim: **Concluir atendimento** → confirmar **Concluir** | O admin também pode concluir; nesse caso a tela muda sozinha |
| 5 | **Concluído** | Vê o resumo (espera, carregamento e total) → **Voltar ao início** | Volta a **Gerar senha**; o histórico fica em `/historico` |

### 3.3 Quando não consegue gerar a senha

O botão **Gerar senha** só habilita com placa válida **e** localização aceita.

| O que a tela mostra | Por quê | O que fazer |
|---|---|---|
| Placa em vermelho: "Placa inválida. Use o formato ABC-1234 ou ABC-1D23." | Placa incompleta | Completar a placa |
| Chip **"Fora do pátio - gerar senha bloqueado"** | O GPS o colocou além do raio | Aproximar-se do pátio do galpão escolhido e tocar **Tentar novamente**; ou pedir liberação ao admin (3.3.1) |
| Chip **"Localização imprecisa"** | O GPS não tem precisão suficiente | Ir para céu aberto e **Tentar novamente** |
| Chip **"Localização indisponível"** | Permissão negada, GPS desligado ou tempo esgotado (15 s) | Ativar a localização do aparelho e **Tentar novamente**; ou pedir liberação |
| Chip **"Liberado pelo administrador"** | O admin liberou | **Gerar senha** (vale para uma única entrada na fila) |
| Galpão apagado: "Sua região não é atendida aqui" | Região sem bancada ativa nesse galpão | Escolher outro galpão; se nenhum servir, falar com o admin |
| "Sua região não está configurada — fale com o administrador" | Nenhum galpão atende a região | Falar com o admin (preparação, passo 5) |

**3.3.1 Liberação manual (motorista + admin):** o motorista avisa o admin → o admin abre **Motoristas** →
menu **⋮** do motorista → **Liberar geração de senha** → **Confirmar** → o motorista toca **Tentar novamente**
(ou reabre a tela) e vê "Liberado pelo administrador". A liberação vale **uma vez**; se não for usada, expira no fim do dia.

### 3.4 Outros caminhos do dia

| Situação | O que o motorista vê | O que fazer |
|---|---|---|
| Foi chamado e **não confirmou a tempo** | **"Você perdeu a vez"** | **Gerar nova senha**: volta ao fim da fila |
| Virou o dia com a senha aguardando | **"Sua senha expirou"** | **Gerar nova senha** |
| Ficou em atendimento até a virada | **"Atendimento encerrado"** (concluído pelo sistema) | **Voltar ao início** |
| **Sem sinal** depois de chamado | — | Avisar o admin: ele toca **Confirmar chegada** na Fila ao Vivo, dentro do prazo |
| Notificações negadas | Aviso "Notificações desativadas — mantenha o app aberto" | Manter o app aberto, ou liberar as notificações nas configurações do navegador |
| Desativado pelo admin enquanto aguardava | A senha é cancelada e o acesso cai | Falar com o admin |

### 3.5 Disponibilidade para o dia seguinte

`Aba Disponibilidade → Enviar Situação de Disponibilidade → escolher → Enviar`

1. Às **18:00** (horário configurável) quem ainda não respondeu recebe a notificação
   **"Disponibilidade de amanhã — Você vai trabalhar <dia>?"**. Tocar nela abre `/disponibilidade`. Também dá para abrir a aba **Disponibilidade** da barra inferior.
2. **Enviar Situação de Disponibilidade** → **Estarei Disponível** (escolhe o **galpão**) ou **Não estarei Disponível** → confere o **telefone** (único campo editável) → **Enviar** → "Disponibilidade enviada" → **Voltar ao início**.
3. Pode mudar a resposta quantas vezes quiser **até 23:59**: **Alterar resposta**.
4. Depois da meia-noite e até **03:59**, o dia ainda aceita resposta, marcada como fora do prazo: aparece **"Fora do prazo"** → **Enviar mesmo assim**. A partir das **04:00** o dia trava e a tela passa para o dia seguinte.
5. Em **Últimas respostas** ele vê as 7 respostas anteriores.

A disponibilidade é só informativa: **não muda a fila**.

### 3.6 Histórico, sair e senha esquecida

- **Histórico:** em **Gerar senha**, botão **Histórico** (canto superior). Lista os atendimentos dos últimos 90 dias.
- **Sair:** botão **Sair**, em Gerar senha (sem senha ativa) ou no fim do **Histórico**. Apaga a inscrição de notificações daquele aparelho.
- **Esqueci a senha:** não há "recuperar senha" no app. O motorista pede ao admin, que faz **Motoristas → ⋮ → Redefinir senha** (seção 4.3), anota a nova senha temporária e a entrega. O motorista repete o caminho 3.1 a partir do passo 1.

---

## 4. Jornada do administrador (dia a dia)

### 4.1 Entrar

`/admin/login → Entrar → Fila ao Vivo`. No celular, o menu fica no botão **☰** no topo; no computador,
o menu é recolhido à esquerda e abre ao passar o mouse. O botão **Sair** fica no rodapé do menu.

### 4.2 Operar a fila (Fila ao Vivo)

A tela mostra todas as senhas ativas, atualiza sozinha (em até 5 s) e traz Senha, Motorista, Galpão,
Status, Posição, Bancada, Tempo e a coluna de ação.

| Situação na linha | O que fazer | Resultado |
|---|---|---|
| **Aguardando**, é o 1º da bancada e a bancada está livre | **Chamar** | O motorista recebe a notificação e começa a contagem |
| **Aguardando**, mas há motoristas antes na mesma bancada | **Chamar** → confirmar **"Há N motoristas antes nesta bancada. Chamar mesmo assim?"** | Chamada fora de ordem, registrada |
| Botão **Bancada ocupada** (desabilitado) | Esperar | A bancada só libera quando a senha dela é concluída, expira ou é cancelada |
| **Chamado**, motorista sem sinal | **Confirmar chegada** (dentro do prazo + carência) | Passa para Em atendimento |
| **Em atendimento**, carregamento terminou | **Concluir** → confirmar | Concluída; a bancada fica livre |

Dois admins chamando a mesma senha ao mesmo tempo: só um vale; o outro vê "Senha já chamada".
Busca por **Nome** ou **Nº da senha** e filtros de **Galpão**, **Bancada** e **Status** ficam acima da tabela; **↓ Exportar** baixa o CSV.

### 4.3 Atender pedidos dos motoristas (menu ⋮ em Motoristas)

`Motoristas → ⋮ do motorista → ação`

| Pedido | Ação | O que o admin repassa |
|---|---|---|
| "Não consigo gerar a senha, o GPS não pega" | **Liberar geração de senha** → **Confirmar** | Avisar para tocar **Tentar novamente** |
| "Esqueci a senha" ou conta bloqueada | **Redefinir senha** → **Confirmar** | A nova senha temporária (aparece uma vez), que zera também o bloqueio |
| "Trocou de região" | **Editar** → mudar a **Região** → **Salvar** | Vale para as próximas senhas |
| "Quero ver os atendimentos dele" | **Ver histórico** | Abre o Histórico já filtrado |
| Motorista que saiu da operação | **Desativar** (ou **Reativar** depois) | Perde o acesso na hora; a senha ativa é cancelada |
| Cadastro duplicado/errado, sem uso | **Excluir** (só super-admin; só sem histórico) | Sai do cadastro |

### 4.4 Acompanhar e conferir

- **Histórico** (`/admin/historico`): senhas de todos os status. Período padrão: 7 dias; **Filtrar por** Período, Galpão, Bancada, Rota e Status; **↓ Exportar**.
- **Confirmações** (`/admin/confirmacoes`): quem vai e quem não vai no dia. O padrão é o **dia que os motoristas estão respondendo agora**, com o prazo no subtítulo. Atalhos: Amanhã, Hoje, Ontem, Últimos 7 dias. Cada motorista aparece como **Confirmado** (com o galpão), **Não confirmado** ou **Sem resposta**; o **"i" amarelo** marca quem respondeu fora do prazo. A tela atualiza sozinha a cada 15 s.

### 4.5 Manter os cadastros

| Onde | Para quê | Caminho |
|---|---|---|
| **Bancadas e Regiões → Bancadas** | Nova bancada, renomear, inativar, deletar | **Nova bancada** em cada galpão; clicar no nome para **renomear**; cada card mostra 5 e **Ver mais (N)** abre todas |
| **Bancadas e Regiões → Regiões** | Novas regiões e bairros, mapeamento | **Código + Bairro → Adicionar**; quadro **Mapeamento região → bancada** |
| **Administradores** (só super-admin) | Criar, editar nome, redefinir senha, inativar, deletar | **+ Novo administrador**; linha: **Editar nome**, **Redefinir senha**, ícones |

**Inativar × Deletar** (os dois são ícones; passe o mouse para ver o nome):
- **Inativar** (círculo com X): tira o item de uso, mantém o histórico e pode ser desfeito com **Reativar**. É o caminho de quem já tem histórico.
- **Deletar** (lixeira): apaga de vez e **não dá para desfazer**. Só funciona para quem nunca foi usado; se já tem histórico, o sistema recusa e pede para **Inativar**.
- Inativar é bloqueado enquanto houver senhas ativas na bancada ou motoristas ativos na região (a mensagem diz quantos).

### 4.6 Configurações

**Fila ao Vivo → Configurações da fila → Salvar configurações.** Tolerância, carência, tempo padrão,
duração máxima, raio de cada pátio e horário do lembrete. Mudar a tolerância vale só para as próximas
chamadas. Toda alteração fica na auditoria.

---

## 5. Super-administrador

- **Administradores:** `Administradores → + Novo administrador` (nome + CPF → senha temporária, uma vez),
  **Editar nome** (o nome é o que o motorista vê como **Conferente**), **Redefinir senha**, **Inativar**/**Reativar**, **Deletar**.
  O super-admin não pode ser inativado nem deletado, e ninguém deleta a própria conta.
- **Só pelo computador do desenvolvedor (linha de comando):** transferir o papel de super-admin
  (`npm run admin:transferir-super -- --cpf=<cpf>`) e redefinir a senha do super-admin quando ele a esquece
  (`npm run admin:redefinir-senha -- --cpf=<cpf>`).

---

## 6. Mapa de telas

| Endereço | Tela | Perfil |
|---|---|---|
| `/login` · `/trocar-senha` · `/notificacoes` | Entrar, trocar a senha, ativar notificações | Motorista |
| `/instalar` · `/termos` | Como instalar o app; termos de uso (públicas) | Todos |
| `/fila` | Gerar senha → Aguardando → Chamado → Em atendimento → Concluído / resultado | Motorista |
| `/historico` | Histórico do motorista | Motorista |
| `/disponibilidade` | Disponibilidade do dia seguinte | Motorista |
| `/em-breve` | Aba **Demonstrativo** (fase futura) | Motorista |
| `/admin/login` · `/admin/trocar-senha` | Entrar e trocar a senha | Admin |
| `/admin` | **Fila ao Vivo** (com **Configurações da fila**) | Admin |
| `/admin/historico` | **Histórico** | Admin |
| `/admin/motoristas` | **Motoristas** | Admin |
| `/admin/bancadas` · `/admin/regioes` | **Bancadas** · **Regiões** (e mapeamento) | Admin |
| `/admin/confirmacoes` | **Confirmações** de disponibilidade | Admin |
| `/admin/administradores` | **Administradores** | Só super-admin |

---

## 7. Regras de tempo que explicam o comportamento

- **Dia operacional:** vira à **00:00** (horário de São Paulo). Senhas ainda aguardando na virada são
  canceladas ("Sua senha expirou"); atendimentos abertos são concluídos pelo sistema.
- **Chamada:** o motorista tem a **tolerância** (padrão 5 min) mais a **carência** (30 s) para tocar **Estou a caminho**. Depois, perde a vez.
- **Uma bancada atende um motorista por vez.**
- **Disponibilidade:** responde-se até **23:59**; de 00:00 a 03:59 ainda entra como "fora do prazo"; às 04:00 trava.
- **Lembrete de disponibilidade:** uma vez por dia, a partir das 18:00 (configurável), só para quem não respondeu.

---

## 8. Roteiro de validação antes da produção

Percorra no **staging**, com um celular de verdade para o motorista e o computador para o admin. Cada linha
usa os caminhos acima; marque o resultado e a data. Os itens que dependem de aparelho (notificação,
instalação, GPS) estão detalhados em `docs/checklist-manual.md`.

| # | Percurso | Deve acontecer |
|---|---|---|
| 1 | Preparação do admin (seção 2, passos 1 a 8) | Região, bancadas, mapeamento e um motorista cadastrados; senha temporária exibida uma vez |
| 2 | Primeiro acesso do motorista (3.1) em **Android** e em **iPhone instalado** | Login → troca de senha → notificações ativadas |
| 3 | Gerar senha **dentro** do pátio (3.2, passo 1) | Senha criada; chip verde |
| 4 | Gerar senha **fora** do pátio e liberação (3.3, 3.3.1) | Bloqueio → admin libera → motorista gera |
| 5 | Chamar (4.2) com o app **fechado** | Notificação "Você foi chamado" chega e abre `/fila` |
| 6 | **Estou a caminho** → **Concluir atendimento** (3.2, passos 3 a 5) | Resumo; bancada liberada na Fila ao Vivo |
| 7 | Chamar e **deixar vencer** a tolerância | "Você perdeu a vez"; nova senha vai ao fim da fila |
| 8 | **Confirmar chegada** pelo admin (4.2) | Motorista passa a Em atendimento |
| 9 | Duas senhas na mesma bancada | A segunda mostra **Bancada ocupada** até a primeira concluir |
| 10 | Disponibilidade (3.5) e **Confirmações** (4.4) | A resposta aparece como Confirmado ou Não confirmado em até 15 s |
| 11 | **Inativar**, **Reativar** e **Deletar** (4.5) | Dica ao passar o mouse; Deletar com histórico é recusado |
| 12 | **Exportar** no Histórico e na Fila ao Vivo | CSV baixado, sem CPF |
| 13 | Admin pelo **celular** (menu ☰, listas em cartões) | Tudo acessível sem rolar para o lado |
| 14 | Esqueci a senha (3.6) | Admin redefine → nova senha temporária → troca obrigatória |

Antes de abrir para os motoristas reais, ainda dependem de outras pessoas: o texto dos **Termos de uso**
(hoje há um texto provisório em `/termos`) e as **chaves de notificação (VAPID) de produção**, diferentes
das do staging. Veja `docs/ANDAMENTO.md`, seção 7.
