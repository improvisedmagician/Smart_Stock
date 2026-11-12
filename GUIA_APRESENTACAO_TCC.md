# SMART STOCK WMS — GUIA DEFINITIVO PARA APRESENTACAO E DEFESA TECNICA

Este documento contem todas as informacoes tecnicas, arquiteturais, de regras de negocio e o roteiro pratico para conduzir uma apresentacao impecavel ao professor e a banca examinadora.

---

## 1. VISAO GERAL DO PROJETO

### O que e o Smart Stock WMS?
O **Smart Stock** e um sistema de gerenciamento de armazem (**Warehouse Management System - WMS**) corporativo focado em eficiencia operacional, controle de perecibilidade de produtos, rastreabilidade ponta a ponta e prevencao de perdas financeiras.

### Qual problema o sistema resolve?
1. **Perdas por Vencimento de Produtos**: Armazens tradicionais que usam FIFO (First-In, First-Out) frequentemente expedem lotes novos antes de lotes mais antigos ou proximos da validade, gerando perdas por descarte. O Smart Stock resolve isso com a aplicacao estrita do algoritmo **FEFO (First Expired, First Out)**.
2. **Falta de Rastreabilidade (Kardex)**: Dificuldade de saber quem movimentou o que, quando e para onde. O sistema possui trilha de auditoria e registro imutavel de movimentacoes.
3. **Ruptura de Estoque**: Falta de previsibilidade sobre quando comprar. O sistema monitora o estoque de seguranca e gera ordens de compra de ressuprimento.
4. **Erros de Concorrencia**: Dois operadores expedindo o mesmo saldo de produto simultaneamente. O sistema implementa travas pessimistas e transacoes ACID.

---

## 2. ARQUITETURA DE SOFTWARE E PADROES DE ENGENHARIA

### Arquitetura Hexagonal (Ports & Adapters)
O backend foi inteiramente concebido sob a **Arquitetura Hexagonal**, dividida em 3 camadas estritas:
1. **Dominio (Domain)**:
   - Entidades puras (`Product`, `Batch`, `PurchaseOrder`, `Supplier`, `User`).
   - Servicos de dominio contendo as regras de negocio centrais, como o `FEFOService`.
   - Nao possui qualquer dependencia de bibliotecas externas, frameworks ou bancos de dados.
2. **Aplicacao (Application / Use Cases)**:
   - Casos de uso desacoplados (ex: `ExpeditionUseCase`, `RegisterBatchUseCase`, `CreatePurchaseOrderUseCase`, `OAuthLoginUseCase`).
   - Define portas de entrada e saida (`Ports` / Interfaces) como `ProductRepositoryPort` e `UserRepositoryPort`.
3. **Infraestrutura (Infrastructure / Adapters)**:
   - Adaptadores de persistencia com PostgreSQL (`PostgresProductRepository`, `PostgresBatchRepository`).
   - Controladores HTTP Express (`AuthController`, `ProductController`, `BatchController`).
   - Resiliencia com `CircuitBreaker` e integracao com mensageria.

### Vantagens da Arquitetura Hexagonal para o Projeto:
- **Testabilidade**: Os casos de uso e regras de negocio sao testados com dubles de teste (mocks) sem necessidade de banco de dados ativo.
- **Independencia de Framework**: Se for necessario trocar o Express por Fastify ou NestJS, o dominio e os casos de uso permanecem 100% intactos.
- **Flexibilidade de Persistencia**: O banco de dados pode ser trocado sem afetar a logica de negocio.

---

## 3. STACK TECNOLOGICA

| Camada | Tecnologia | Justificativa Tecnica |
| :--- | :--- | :--- |
| **Backend** | Node.js (v20+) + TypeScript | Tipagem estatica estrita, alta performance em I/O assincrono e facil manutenibilidade. |
| **API & Servidor** | Express + Helmet + CORS | Roteamento leve e seguro com cabecalhos HTTP protegidos contra ataques conhecidos. |
| **Frontend** | React 18 + TypeScript + Vite | Interface SPA ultra-rapida, componentizacao modular e Hot Module Replacement (HMR). |
| **Estilizacao** | Tailwind CSS + Lucide Icons | Design system corporativo, responsivo, consistente e livre de dependencias pesadas. |
| **Graficos** | Recharts | Renderizacao vetorial de KPIs, curvas de expedicao e indicadores de perdas. |
| **Banco de Dados** | PostgreSQL 16 (Supabase Cloud) | Banco relacional robusto com integridade referencial, constraints e transacoes ACID. |
| **Conexao** | Supavisor Pooler (Porta 6543) | Conexao de alta disponibilidade com suporte nativo a redes IPv4 e modo transacional em Sao Paulo. |
| **Seguranca** | JWT + Bcrypt | Senhas criptografadas com salt de 10 rounds e tokens assinados com chave simetrica. |
| **Exposicao** | Cloudflare Tunnel (cloudflared) | Tunel HTTPS seguro e criptografado que expoe a aplicacao sem abrir portas no roteador. |

---

## 4. REGRAS DE NEGOCIO E DIFERENCIAIS TECNICOS

### A. Algoritmo FEFO (First Expired, First Out)
- **Como funciona**: Diferente do FIFO tradicional (primeiro a entrar e o primeiro a sair), o FEFO seleciona prioritariamente os lotes cuja **data de validade seja a mais proxima da data atual**.
- **Regra de Descarte**: Lotes com data de validade vencida sao automaticamente ignorados e sinalizados como `VENCIDO`.
- **Ordenacao**: `ORDER BY data_validade ASC`.
- **Fracionamento**: Se a quantidade solicitada for maior que o saldo do primeiro lote, o algoritmo consome o primeiro lote por completo e retira o saldo remanescente do proximo lote disponivel.

### B. Transacoes Atomicas (ACID) e Lock Pessimista (`FOR UPDATE`)
- **Problema de Concorrencia**: Em um centro de distribuicao, se dois operadores tentarem expedir 50 unidades de um lote que so tem 60 unidades ao mesmo tempo, sem controle de concorrencia ambos leriam saldo suficiente e o estoque ficaria negativo (-40).
- **Solucao no Smart Stock**: Durante a expedicao, a consulta aos lotes e executada com bloqueio pessimista:
  ```sql
  SELECT * FROM Lote WHERE sku = $1 AND status_fefo = 'DISPONIVEL' FOR UPDATE;
  ```
- A operacao ocorre dentro de um bloco transacional explicito (`BEGIN ... COMMIT / ROLLBACK`), garantindo integridade absoluta do saldo em memoria e no disco.

### C. Regra de Quarentena Automatizada
- Quando um novo lote e registrado com data de validade inferior a 30 dias a partir da data atual, ele recebe automaticamente o status `QUARENTENA`.
- O lote fica retido e bloqueado para expedicao ate que o setor de Controle de Qualidade realize a inspecao formal na aba de **Operacoes / Inspecoes** e emita o laudo de aprovacao ou reprovacao.

### D. Conversor de Unidades Logisticas
- Na tela de Saida/Expedicao, o operador conta com uma calculadora integrada que converte caixas em unidades fracionadas, permitindo a separacao rapida de caixas fechadas (`CX`) e unidades soltas (`UN`).

### E. Monitor de Estoque e Compras Automaticas
- O sistema calcula continuamente o saldo total disponivel de cada produto somando todos os lotes validos.
- Quando `saldo_total <= estoque_seguranca`, o sistema emite alerta visual no Dashboard e permite disparar ordens de compra automatizadas com base no Lead Time do fornecedor homologado.

### F. Importacao e Exportacao em Lote via CSV
- **Importacao**: Permite carregar centenas de produtos de uma so vez a partir de um arquivo CSV, com validacao previa de linhas com erro antes da gravacao.
- **Exportacao**: Gera planilha `.csv` codificada em UTF-8 com BOM (Byte Order Mark), compativel diretamente com Microsoft Excel, contendo status, saldos atuais e estoque de seguranca.

---

## 5. SEGURANCA E CONTROLE DE ACESSO (IAM)

### Papeis de Acesso (RBAC)
1. **GERENTE**:
   - Acesso irrestrito a todas as paginas: Dashboard executivo, Gestao de Usuarios, Painel de Compras, Fornecedores, Importacao/Exportacao e Auditoria.
   - Capacidade de aprovar contas federadas e excluir registros criticos.
2. **OPERADOR**:
   - Acesso restrito a rotas de execucao de armazem: Lotes, Entrada de Mercadorias (Inbound), Expedicao FEFO (Outbound) e Apoio Operacional.
   - Rotas protegidas tanto no Frontend (`ProtectedRoute`) quanto no Backend via middleware (`requireRole('GERENTE')`).

### Autenticacao Hibrida
- **Credenciais Locais**: Autenticacao via email e senha com hash unidirecional seguro (`bcrypt`).
- **Single Sign-On (SSO) Google Cloud**: Suporte ao protocolo OAuth 2.0 / OpenID Connect com fluxo de Authorization Code.
- **Gatekeeper**: Qualquer conta Google que autentique pela primeira vez entra com status `PENDENTE` e inativa, exigindo que o Gerente aprove o perfil de acesso no menu de Usuarios antes de liberar o acesso ao sistema.

### Tokens e Revogacao de Sessao
- **Access Token (1h)**: Utilizado em todas as requisicoes HTTP no cabecalho `Authorization: Bearer <token>`.
- **Refresh Token (7d)**: Permite renovar a sessao de forma transparente sem forcar o usuario a relogar.
- **Logout Seguro**: Lista de revogacao no banco de dados que invalida o token no momento do logout.

---

## 6. ROTEIRO PASSO A PASSO PARA A DEMONSTRACAO AO PROFESSOR

Siga este roteiro na apresentacao para demonstrar o sistema de forma fluida e profissional:

### Passo 1: Apresentacao do Login e Seguranca
1. Abra o link da aplicacao no navegador:
   `https://examining-headquarters-rogers-promotions.trycloudflare.com`
2. Mostre os botoes de **Acesso Rapido**:
   - Clique em **Gerente** (preenche `admin@smartstock.com` / `admin123`).
3. Clique em **Entrar no Sistema**.
4. Destaque para o professor que o login gerou um token JWT com controle de perfil (RBAC).

### Passo 2: Dashboard Executivo
1. Mostre os cards de topo com KPIs em tempo real:
   - Total de Produtos Cadastrados.
   - Total de Fornecedores Homologados.
   - Indicador de Estoque Baixo (alerta visual).
   - Indicador de Lotes Proximos ao Vencimento.
2. Mostre os graficos interativos de **Tendencia de Expedicao** e **Historico de Perdas**.
3. Demonstre o botao **"Rodar Job de Vencimento"**, explicando que ele executa um processo em background que varre os lotes e marca automaticamente os vencidos.

### Passo 3: Catalogo de Produtos e Exportacao CSV
1. Acesse o menu **Produtos**.
2. Mostre a listagem completa com barras de progresso visual de estoque.
3. Demonstre os filtros rapidos: **Todos**, **Disponivel**, **Vencendo** e **Esgotado**.
4. Clique no botao verde **"Exportar CSV"** e mostre que o arquivo baixa instantaneamente com todos os dados e saldos atuais.
5. Mostre o modal **"Importar CSV"** e o download do modelo padrao.

### Passo 4: Registro de Entrada (Inbound)
1. Acesse o menu **Entrada**.
2. Selecione um produto no dropdown (ex: `SKU-TEST-001`).
3. Preencha uma nova entrada:
   - Numero do Lote: `LOTE-DEMO-2026`
   - Quantidade: `100`
   - Data de Fabricacao: data de hoje.
   - Data de Validade: data com mais de 6 meses no futuro.
4. Clique em **Registrar Entrada** e aponte o feedback imediato via toast verde de sucesso.

### Passo 5: Gestao de Lotes e Algoritmo FEFO (Outbound)
1. Acesse o menu **Lotes** e mostre que o lote recem-criado esta la, com ordenacao por validade e badges coloridos de prazo.
2. Acesse o menu **Expedicao (Saida)**.
3. Selecione o produto movimentado e digite uma quantidade para expedir (ex: `30`).
4. Mostre que o sistema exibe a **sugestao automatica de separacao (Picking)** escolhendo o lote com validade mais antiga.
5. Clique em **Confirmar Expedicao** e explique ao professor que essa baixa executou uma transacao ACID com `SELECT ... FOR UPDATE` no banco.

### Passo 6: Painel de Compras (Ressuprimento)
1. Acesse o menu **Ordens de Compra**.
2. Clique em **Nova Ordem Manual**.
3. Selecione o produto desejado na lista, informe a quantidade e crie a ordem.
4. Mostre o fluxo de status: a ordem pode ser confirmada e, quando chegar ao armazem, o botao **Receber no Estoque** cria o lote correspondente de forma automatica.

### Passo 7: Trilha de Auditoria (Governança)
1. Acesse o menu **Auditoria**.
2. Mostre que todas as operacoes executadas nos passos anteriores (Login, Entrada, Expedicao e Pedidos) ficaram registradas com usuario, acao, timestamp e IP.

---

## 7. PERGUNTAS DIFICIES DA BANCA E RESPOSTAS NA PONTA DA LINGUA

### Pergunta 1: "Por que voces escolheram FEFO em vez de FIFO?"
**Resposta:**
> *"O FIFO (First-In, First-Out) expede primeiro o que chegou primeiro ao armazem. No entanto, em industrias alimenticias, quimicas e hospitalares, um lote que chegou mais tarde pode ter uma data de validade mais curta do que um lote que ja estava no armazem. O algoritmo FEFO (First Expired, First Out) olha exclusivamente para a data de vencimento do lote, garantindo que o item mais proximo de expirar saia primeiro. Isso reduz drasticamente o desperdicio e o custo com perdas materiais."*

### Pergunta 2: "Como o sistema se comporta se dois operadores tentarem expedir o mesmo lote simultaneamente?"
**Resposta:**
> *"O sistema implementa controle de concorrencia pessimista. Durante a etapa de expedicao, a consulta aos lotes e executada com a diretiva `SELECT ... FOR UPDATE` dentro de uma transacao atomica do PostgreSQL (`BEGIN ... COMMIT`). O primeiro operador a submeter a requisicao bloqueia as linhas dos lotes no nivel do banco; a segunda requisicao aguarda a conclusao e, ao ler o saldo ja decrementado, se nao houver quantidade suficiente, a transacao e abortada com `ROLLBACK` e o operador recebe um erro explicativo, impedindo que o saldo fique negativo."*

### Pergunta 3: "O que e Arquitetura Hexagonal e por que ela foi adotada aqui?"
**Resposta:**
> *"A Arquitetura Hexagonal, ou Ports and Adapters, desacopla completamente o nucleo de regras de negocio (casos de uso e entidades de dominio) das tecnologias de infraestrutura (bancos de dados, frameworks web e mensageria). Todas as comunicacoes para o mundo exterior ocorrem atraves de interfaces (Ports). Gracas a isso, nossa camada de aplicacao nao depende do Express ou do PostgreSQL, o que permitiu escrever suites de testes unitarios de alta velocidade e garante que possamos trocar componentes de infraestrutura sem tocar na logica de negocio."*

### Pergunta 4: "Como voces garantem a seguranca das senhas e o controle de acesso?"
**Resposta:**
> *"Nenhuma senha e gravada em texto plano. O backend utiliza o algoritmo de hashing criptografico `bcrypt` com fator de custo (salt) de 10 rounds, que e resistente a ataques de forca bruta e tabelas arco-iris. O controle de acesso e baseado em funcoes (RBAC), dividindo os usuarios entre GERENTE e OPERADOR. Cada requisicao e validada por tokens stateless JWT assinados, com segregacao de tempo de vida entre Access Token (1 hora) e Refresh Token (7 dias), alem de suporte a revogacao imediata no logout."*

### Pergunta 5: "Como a aplicacao esta rodando na internet sem um servidor dedicado pago?"
**Resposta:**
> *"Combinamos uma arquitetura hibrida altamente eficiente: o banco de dados PostgreSQL roda na nuvem gerenciada do Supabase com o connection pooler Supavisor em regiao local (Sao Paulo), garantindo latencias baixas de aproximadamente 280ms. A aplicacao local (Node.js e React) esta exposta para a internet atraves de um tunel seguro criptografado com o Cloudflare Tunnel (`cloudflared`). Isso fornece certificado SSL/TLS valido, protecao contra ataques DDoS e dispensa a abertura de portas arriscadas no roteador."*

---

## 8. DADOS DE ACESSO PARA A APRESENTACAO

- **URL da Demonstracao**: `https://examining-headquarters-rogers-promotions.trycloudflare.com`
- **Repositorio Oficial no GitHub**: `https://github.com/improvisedmagician/Smart_Stock`
- **Usuario Administrador**:
  - Email: `admin@smartstock.com`
  - Senha: `admin123`
  - Perfil: GERENTE
- **Usuario Operador**:
  - Email: `operador@smartstock.com`
  - Senha: `operador123`
  - Perfil: OPERADOR
