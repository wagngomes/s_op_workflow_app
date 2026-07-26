O que é: plataforma corporativa de S&OP (demand-only no MVP) que embarca o ciclo mensal completo — ingestão de histórico item×CD, forecast estatístico, aprovação interna, consenso comercial com reason codes, reunião de exceções com pauta automática, versão final validada, publicação downstream e apuração (MAPE/WMAPE/bias/FVA) realimentando o próximo ciclo. Itens novos entram por ramo paralelo (análogo, curva, phase-in/out). Granularidade: armazena em item×CD, agrega sob demanda pra item×Cia.
Perfeito — registrando a sua decisão: o nível de verdade da previsão é item×Cia, e todos os demais níveis (BU, divisão, CD) são desagregações por proporção. Isso simplifica o desenho (um nível só pro motor, séries mais densas e estáveis, menos jobs) — e só deixo anotado que a apuração/FVA vai poder validar essa escolha ciclo a ciclo; se alguma família mostrar que bottom-up bate o rateio, a arquitetura permite mudar o nível por família depois sem retrabalho.
Aqui está a listagem de etapas atualizada, com os pontos novos integrados onde pertencem (marco com → novo o que entrou desde a versão anterior):
Etapa 0 — Fundação do monorepo. Inalterada: estrutura de pastas, Compose (Postgres + RabbitMQ + Garage), pipeline contratos (JSON Schema → Zod + pydantic), teste de concordância, CI com path filters.
Etapa 1 — Modelo de dados. Fato item×CD×período×snapshot×ciclo, particionada por ciclo, rollups e índices.
→ novo: tabela de eventos/regressores — eventos estruturados (tipo: licitação/campanha/calendário; escopo: global, BU ou família; período de vigência; magnitude), que gera a matriz período×variável do future_regressor e alimenta a simulação de cenários.
→ novo: metadados de previsão no snapshot — campos registrando o nível em que cada item foi previsto (Cia, por decisão) e o método/vetor de desagregação usado, pra auditoria e pro FVA.
→ novo: tabela de proporções de rateio — participação de cada CD/BU por item, calculada em janela móvel (6–12 meses), com tratamento de mudança estrutural (CD novo/transferência reseta a proporção).
Etapa 2 — Walking skeleton assíncrono. Inalterada: presigned URL, import_job idempotente, 202, worker consome e muda status, DLQ, polling no front.
Etapa 3 — Import real (especificação fechada do worker).
Já previsto: stream parse, validação contra cadastro, COPY atômico em partição, relatório de erros.
→ a estrutura comercial ja virá separada em colunas ("ESP;Delivery;1029" → colunas BU, divisão, CD)
→ novo: montagem da data a partir de mês/ano e regra de duplicata (mesmo item×estrutura×mês → soma).
→ novo: filtros de série — descontinuados saem; itens com histórico curto são roteados pro ramo de lançamentos, não pro motor.
→ novo: política de negativos definida (líquido vs. bruto de devoluções).
Etapa 4 — Forecast (especificação fechada do worker).
Já previsto: AutoTS enxuto, lotes, subprocesso por lote, template export, prefetch=1, mem_limit.
→ novo: preparo de série antes do fit — preencher a grade completa de períodos com 0 (gap = demanda zero), exceto meses de ruptura (cruzamento com dado operacional → NaN/estimativa, demanda censurada não é demanda zero); no_negatives=True.
→ novo: agregação pra o nível de verdade — o worker agrega item×CD → item×Cia antes do fit; o motor roda só em item×Cia.
→ novo: desagregação pós-forecast — aplica a tabela de proporções pra derivar CD/BU/divisão; o snapshot baseline grava no grão item×CD (rateado), garantindo coerência hierárquica: todo nível de tela deriva do mesmo grão, tudo bate.
→ novo: montagem do future_regressor a partir da tabela de eventos (histórico no fit, futuro no predict), com matriz por lote/família quando o evento for de escopo restrito.
→ novo: model_list híbrida — naives/estatísticos baratos pra cauda, mais os regressor-capable leves (GLM, ARDL, DatepartRegression, FBProphet opcional), senão o regressor não tem quem o consuma.
Etapa 5 — Ciclo de S&OP. Já previsto: state machine, RBAC, aprovação, consenso, pauta automática, versão final.
→ novo: a coleta de consenso captura eventos estruturados (licitação/campanha com data, escopo e magnitude), alimentando a tabela de regressores do ciclo seguinte — o input do comercial vira insumo do motor, não só override.
→ novo: overrides de SKU único ficam no consenso (não viram regressor), respeitando o limite do AutoTS de uma matriz por lote.
Etapa 6 — Apuração e dashboards. Já previsto: realizado, MAPE/WMAPE/bias/FVA, dashboards sobre rollups via SQL cru.
→ novo: FVA estendido pra validar o nível de previsão — comparar acurácia do rateio Cia→CD contra o realizado por CD, dando base pra rever a escolha do nível por família.
→ novo: simulation forecasting — cenários rodando o mesmo modelo com matrizes de regressor futuras diferentes (com/sem licitação, com/sem campanha).
Etapa 7 — Contexto de Compras. Inalterada: outbox, evento versionado, banco próprio, consumer idempotente, DRP.
Duas observações de amarração: primeiro, repare como a Etapa 1 engordou — fato, eventos, proporções e metadados de nível nascem juntos, e é por isso que ela precisa vir antes de qualquer worker gravar dado. Segundo, a sua decisão de prever em Cia muda o custo computacional a seu favor: o motor roda milhares de séries a menos (uma por item, não uma por item×CD), o que alivia exatamente a RAM do KVM 2 — decisão de acurácia e de performance apontando pro mesmo lado.
A Etapa 1 agora está completamente especificada e é o único bloqueio de tudo que vem depois. Desenhamos ela?Fable 5 é o modelo mais capaz e consome o uso muito mais rápido que o Opus 4.8

## JORNADA DO USUÁRIO 

- deve se cadastrar na plataforma 
- deve poder fazer login com email e senha ou login social com gmail
- deve poder criar um cenário de previsão (tudo esta englobado dentro do cenário)
- Ao criar o cenário ele pode cadastrar a equipe e os roles de cada um :
    - Criador
    - Analista
    - Aprovador
    - Colaborador
- Com o cenário criado o usuário deve poder fazer upload do arquivo de histórico.
- O usuário deve poder importar o arquivo de regressores( variáveis exógenas)
- em um cenário com os arquivos importados, o usuário pode visualizar metricas em um dashboard sobre o histórico importado, como :
    - Total de itens diferentes mês
    - Total de itens BU
    - total de itens por CD
    - evolução de vendas de um unico produto
    - evolução de vendas totais
- em um cenário com os arquivos importados, o usuário pode enviar os dados para a API python processar e gerar as previsões.
- Com as previsões geradas os usuários poderão ter acesso a estatistica dos calculos, como modelo de previsão mais usado , itens calculados por cada modelo de previsão , metricas de desempenho como mape , bias , mae , tempo total de processamento do cenário, total de erros , itens que não foi possive calcular o forecast.
- Com as previsões geradas o usuário aprovador , poderá aprovar o cenário.
- no momento que o cenário é aprovado, ele é enviado por email para os colaboradores,
- Os colaboradores podem tanto acessar o cenário e alterar na ferramenta quanto fazer upload de um arquivo com as alterações.
- Assim que a fase de colaboração for finalizada , o usuário poderá escolher o range das maiores diferenças , para que seja gerado o arquivo base para a reunião de concenso, ali serão discutidas as diferenças entre o numero gerado pelo auto TS e o numero colaborado pelo colaborador.
- Essa reunãoo de concenso pode ser feita alterando os valores direto no soft\tware ou fazendo upload dos arquivo de concesnso com os valores finais.
- com o concenso finalizado o usuário aprovador aprova o cenário e publica como cenário final.
- ao final do ciclo o usuario deve subir as vendas reais e obter os resultados de desempenho, pontos de ajuste , itens críticos , melhores performances .
- Tudo sobre cada cenário deve ser visivel para os usuários em um calenário, no inicio quando o usuário cria o cenário ele pode definir no calendario os periodos em dias para cada fase.
- Cada evento será comunicado por email para todos do grupo cadastrado no cenário.

## ARQUITETURA 
- monorepo com front + api's
- Buld independente
- front em nextjs
- api em nodejs
- usar fastify
- api de calculo (autoTS)em python
- na api node usaremos as seguintes camadas:
    - routes
    - controlles
    - services
- pasta lib
- Usar typescript
- A parte do ORM , usar prisma
- Tipar todas as entradas e saidas ( não usar any)
- validação de dados com ZOD (todos os dados trafegados devem ser validados com zod)
- No front usar componentes shadcn
- fila rabbitmq
- worker com rabbitmq
- Usar o garage ou serviçosimilar (object storge) paraos arqivos grandes.
- criar as imagens e opção de subir todos os serviços com um docker compose na raiz 
- banco de dados postgres ( subir via docker )
- Observabilidade com grafana e opentelemetry
- estrutura de pastas da raiz:
    - front
    - api_node
    - api_python
    - contracts
    - docker compose ( arquivo)
- better auth para gestão de usuários 

## RESILIÊNCIA E IDEMPOTÊNCIA

### Princípios gerais
- Todo job assíncrono tem `idempotency_key` — processar duas vezes deve ter o mesmo efeito que processar uma
- Ack manual em todos os consumers RabbitMQ — nunca auto-ack
- Nenhum dataset inteiro na RAM — streaming em todo o pipeline (upload, parse, COPY, cursor no banco)

### 1. Jobs de fila (import e forecast) — SELECT FOR UPDATE SKIP LOCKED
Ao consumir mensagem da fila, o worker faz SELECT FOR UPDATE SKIP LOCKED na tabela de jobs antes de processar:
- Se job já existe com status `running` ou `done` → ack a mensagem, não reprocessa
- Se não existe ou está `failed` → atualiza para `running` e processa
- Tabelas: `import_jobs` e `forecast_jobs`, ambas com unique constraint em `(scenario_id, idempotency_key)`

### 2. Escrita distribuída Garage + Postgres — write-ahead com chave determinística
Chave do objeto no Garage sempre derivada de IDs do domínio (nunca timestamp):
`scenarios/{scenario_id}/snapshots/{snapshot_id}.parquet`

Ordem obrigatória:
1. INSERT snapshot com status `pending` no Postgres (dentro de transação)
2. PUT do objeto no Garage (se falhar → DLQ → retry seguro, Postgres ainda mostra `pending`)
3. UPDATE snapshot para status `done` no Postgres

PUT no Garage é idempotente porque a chave é determinística — retry sobrescreve sem efeito colateral.

### 3. Transições de estado + snapshot — transação única Postgres
Mudança de status do cenário e criação do snapshot sempre em um único BEGIN/COMMIT.
Se qualquer operação falhar, ambas fazem rollback — nunca estado inconsistente.

### 4. Notificações por email — Transactional Outbox + LISTEN/NOTIFY
Na mesma transação da mudança de estado, inserir na tabela `outbox`:
```
BEGIN;
  UPDATE scenarios SET status = ... ;
  INSERT INTO snapshots (...);
  INSERT INTO outbox (event_type, payload, status) VALUES (..., 'pending');
COMMIT;
```
Worker de outbox usa LISTEN/NOTIFY do Postgres para acordar só quando há nova mensagem (sem polling cego).
Usa `outbox.id` como `idempotency-key` no header do Resend — retry nunca envia email duplicado.
Após envio bem-sucedido: UPDATE outbox SET status='sent', sent_at=NOW().

### 5. Uploads (histórico, regressores, consenso) — hash do conteúdo
SHA-256 do arquivo calculado no worker Node antes de processar.
INSERT com ON CONFLICT DO NOTHING na tabela de uploads usando unique constraint em `(scenario_id, phase, content_hash)`.
Se conflito → mesmo arquivo já processado → retorna resultado anterior sem reprocessar.

### 6. Política de retry — Dead Letter Exchange escalonado
Configurado no RabbitMQ via `x-dead-letter-exchange` + `x-message-ttl`, sem lógica de retry no código:
- Tentativa 1: imediata
- Tentativa 2: 30 segundos
- Tentativa 3: 5 minutos
- Tentativa 4: 30 minutos
- Tentativa 5: DLQ definitiva + alerta OTel

### Tabelas de suporte (nascem na Etapa 1)
- `import_jobs` — idempotency_key, scenario_id, status, created_at
- `forecast_jobs` — idempotency_key, scenario_id, status, started_at, finished_at
- `outbox` — event_type, payload, status, sent_at
- `uploads` — scenario_id, phase, content_hash, status, created_at


### Status dos cenários
-Todo cenário deverá ter um status : criado | importado | enviado para fila | processando | processado com sucesso ou processado com erro.

- esse status deverá ser persistido no banco e os serviços devem se cominicar e atulizar o status para o front end assim que acontecer, um emaul deve ser enviado para os colaboradores do cenário a cada atualização


### Função de calendario do cenário task-05
- Para cada cenário deve ser associado um calendario, onde ele poderá colocar datas limites para cada etapa, criar o backend esaa tabela e no front um modal com um datekeper onde o usuário seleciona um dia e relaciona a uma etapa do fluxo e escolhe quantos dias antes o email de atenção será enviado para os participantes do cenário.
- na tela do cenário devemos ter um botão "consultar calendario" onde será exibido esse calendario com todos os eventos cadastrados.

### Tela da previsao calculada task-06

- Na tela de detalhe do cenário quando ele ja estiver calculado, 
vamos colocar um Icone habilitado que manda para essa nova tela.

- Agora que conseguimos rodar um cenário, vamos criar a tela de validação da previsão, nessa tela coloque um gráfico de linha on teremos os meses no eixo x e os totais vendidos no eixo y, nesse gráfico juntamos o histórico e a previsão, e devemos poder filtar um produto ou uma bU, ou um CD , mas ele a principio vem com a visão ttal brasil.

- devemos ter uma tabela com as colunas, essa tabela mostra os itesn visãoi CIa , ou seja não tem abertura de CDs ou Bus:
    - codigo produto
    - Descrição
    - m-4 ( essa coluna é o quarto mes do histórico em relação ao mês referencia)
    - m-3
    - m-2
    - m-1

    exemplo: se estamos calculando a previsão para julho, agosto e setembro:
    m-1 = junho
    m-2 = maio
    m-3 = abril
    m-4 = março

- vamos ter um botão "Aprovar cenário" que estará habiitado apenas para o aprovador de cenário.

- Grafico do modelos estatisticos utilizados e a quantidade de itesn que focar calculados opr cada modelo

