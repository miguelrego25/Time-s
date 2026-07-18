# Handover — Fase 3 concluída → Fase 4 (Interatividade UI)

> Documento de transferência de contexto. Escrito no fim da Fase 3 (motor de horários) para o agente que vai executar a Fase 4 (drag-and-drop, empréstimo multi-loja, configuração paramétrica).
>
> **Lê o `prd_agentic_architect_pastelaria_2.md` primeiro** — é a fonte das regras de negócio. Este documento cobre só o que o PRD não diz: o que já existe, como está construído, e as armadilhas concretas que vais encontrar.

---

> ## 🟢 ATUALIZAÇÃO 2026-07-11 — Fases 4 e 5 CONCLUÍDAS
>
> Este handover foi escrito no fim da **Fase 3**. Desde então: a **Fase 4** (4.1 drag-and-drop, 4.2 empréstimo multi-loja, 4.3 configuração paramétrica) e a **Fase 5** (5.1 autenticação Clerk + sync, 5.2 proteção de rotas, 5.3 RBAC + isolamento por loja + self-service do funcionário) foram implementadas, testadas e validadas (`tsc`/`lint` limpos, **47 testes verdes**, motor intacto).
>
> As secções 1–10 abaixo descrevem o estado **pré-4.1** e são mantidas por contexto. Onde ficaram desatualizadas estão marcadas com **[⚠️ ver Parte II]**. **A fonte da verdade do estado atual são as [Parte II](#parte-ii--fases-41-e-42-concluídas-2026-07-11) (4.1/4.2), [Parte III](#parte-iii--passo-43-concluído-2026-07-11) (4.3) e [Parte IV](#parte-iv--fase-5-autenticação-e-segurança-concluída-2026-07-11) (Fase 5 — auth/RBAC), no fim do documento** — decisões, ficheiros novos/alterados, armadilhas.

---

## 1. Estado atual num parágrafo

O projeto Next.js vive em `web/`. A base de dados (Prisma 7 + PostgreSQL) está provisionada e populada; a UI lê dados reais e renderiza-os no *Schedule Canvas*; o botão **Publish** e o botão **Auto-Generate** são Server Actions funcionais. O motor de horários (`web/src/lib/engine/`) gera semanas completas respeitando todas as regras inquebráveis do PRD e persiste as lacunas como turnos não atribuídos. **47 testes verdes**, `npm run build` limpo, ESLint limpo, `tsc --noEmit` limpo.

O que **não** existia (à data da Fase 3): qualquer interatividade de edição. **[⚠️ ver Parte II — 4.1/4.2 feitas: já há drag-and-drop, cartões arrastáveis, lacunas resolvíveis por popover, e empréstimo multi-loja.]** Continua a não existir ecrã de Settings nem rota além de `/` (é o **Passo 4.3**), nem autenticação (Fase 5, fora do teu âmbito).

---

## 2. Ambiente — lê isto antes de correr o primeiro comando

Estas quatro coisas vão fazer-te perder tempo se não souberes:

1. **O Node não está no PATH dos shells do agente.** Node v24.18.0 está em `C:\Program Files\nodejs`. Prefixa em cada sessão:
   - Bash: `export PATH="/c/Program Files/nodejs:$PATH"`
   - PowerShell: `$env:PATH = "C:\Program Files\nodejs;$env:PATH"`

2. **A base de dados é o Prisma Dev local** (PostgreSQL 17.5 sobre PGlite). Arranca com `npm run db:dev` (processo longo, em background). Serve em `localhost:51214` (principal) e `51215` (shadow), credenciais `postgres/postgres`, base `template1`. Os URLs já estão em `web/.env`. Se o servidor não estiver a correr, todas as queries falham.

3. **`prisma migrate dev` NÃO funciona** contra este servidor (falha com `P1017` no fluxo de shadow database do CLI 7.8). O workflow local é **`npm run db:push`** seguido de `npx prisma generate`. Não existem migrações versionadas — a baseline fica para quando o projeto apontar para um Postgres standard (Neon/Supabase/nativo). Isto não afeta o runtime da app.

4. **O utilizador mantém um `next dev` a correr em `:3000`.** Não arranques outro — o Next 16 deteta e aborta. Ele faz hot-reload de código e de `.env`. Os `console.log` do servidor vão para `web/.next/dev/logs/next-development.log`.

Comandos úteis: `npm test` (vitest), `npm run lint`, `npx tsc --noEmit`, `npm run build`, `npm run db:seed` (repõe dados de demonstração), `npm run db:studio`.

**Aviso do `web/AGENTS.md`:** esta versão do Next.js (16.2.10) tem breaking changes face ao conhecimento de treino da maioria dos modelos. A documentação está embarcada em `web/node_modules/next/dist/docs/`. Consulta-a antes de escrever código de Server Actions ou caching. Factos já verificados por mim: `searchParams` e `params` são **Promises**; `cacheComponents` está **desligado**, portanto uma página que lê `searchParams` é dinâmica e as leituras Prisma nunca são cacheadas; `revalidatePath` continua a existir e é o que usamos.

---

## 3. Mapa da arquitetura

### Fronteira servidor/cliente
_(À data da Fase 3)_ Só dois componentes eram `'use client'`: `StoreSelect.tsx` e `AutoGenerateButton.tsx`. **[⚠️ ver Parte II — 4.1: `ScheduleGrid` passou a client, mais `DraggableShiftCard`, `DroppableCell` e `GapPopover`.]** Tudo o resto é Server Component. **O cliente Prisma gerado usa builtins `node:*`** — se for importado (mesmo transitivamente) por um componente cliente, o build parte. Os únicos módulos que tocam no Prisma são `lib/db.ts`, `lib/schedule-data.ts` e `app/actions.ts`.

### Ficheiros que interessam

- `web/src/app/page.tsx` — Única rota (`/`). Server Component `async`; faz `await props.searchParams`; resolve loja/semana; chama o loader; renderiza `TopToolbar` + `EmployeeSidebar` + `ScheduleGrid`. Estado vive no URL: `/?store=<id>&week=<YYYY-MM-DD segunda-feira>`.
- `web/src/app/actions.ts` — `'use server'`. `publishSchedule(formData)` e `generateSchedule(prevState, formData)`. Padrão: validar com Zod → Prisma → `revalidatePath("/")`.
- `web/src/lib/db.ts` — Singleton PrismaClient (adapter `PrismaPg`, cache em `globalThis` para o HMR).
- `web/src/lib/dates.ts` — **A única fábrica de datas do projeto.** Ver §4.
- `web/src/lib/schedule-data.ts` — Loader server-only: `getStores()`, `getScheduleData(storeId, weekStart, stores)`. Faz as queries e delega a modelação. **Nunca escreve na leitura.**
- `web/src/lib/schedule-view.ts` — Mapper puro: linhas Prisma → view models de `types.ts`. Aqui é que se derivam `dayIndex`, `timeRange`, `tone`, `conflict`, `assignedHours`, e os grupos por Rank. Exporta `UNASSIGNED_ROW_ID = "unassigned"`.
- `web/src/lib/types.ts` — View types (`Shift`, `Employee`, `EmployeeGroup`, `ScheduleViewModel`, `ConflictType`, …).
- `web/src/lib/engine/validation.ts` — **Validador puro partilhado.** Recalcula conflitos a cada leitura (nada é persistido). Usado pelo caminho de leitura *e* pelo motor. Vais precisar dele na tarefa 4.2 — ver §5.6.
- `web/src/lib/engine/` (restante) — O motor. **Território proibido** — ver §5.1.
- `web/src/components/schedule/ScheduleGrid.tsx` — O canvas. Agrupa turnos em `Map<"employeeId:dayIndex", Shift[]>`; até 2 cartões empilhados por célula (turnos repartidos); linha "Unassigned" no fim, com chave `unassigned:${dayIndex}`.
- `web/src/components/schedule/EmployeeSidebar.tsx` / `EmployeeRow.tsx` — Coluna esquerda. Barras de horas atribuídas vs contratadas; fica vermelha em overtime. Tem um bloco "UNASSIGNED" alinhado com a linha da grelha.
- `web/src/components/schedule/ShiftCard.tsx` — O cartão. Prop `compact` para células com 2 turnos. Tons: `primary`, `tertiary`, `error` (conflito), `warning` (lacuna).
- `web/src/components/schedule/ConflictIndicator.tsx` — Badge vermelho com ícone por tipo de conflito e `title` com a mensagem.
- `web/src/components/schedule/EmptySlotButton.tsx` — O `+` tracejado em hover. **Inerte** — é o teu drop target natural.
- `web/prisma/schema.prisma` — Modelo de dados.
- `web/prisma/seed.ts` — Dados de demonstração.

### Geometria da grelha (importante para o DnD)
Colunas de dia: `w-48` (192px), header `h-12` sticky. Linhas de funcionário: `h-20` (80px). Antes de cada grupo há um espaçador `h-9` que alinha com o cabeçalho de categoria da sidebar (`Seniors — Rank 1`, `Juniors — Rank 2`). A sidebar e a grelha **não partilham container de scroll** — mantêm-se alinhadas por altura fixa. Se mexeres em alturas, mexe nas duas.

---

## 4. Convenções invioláveis

**Datas: "UTC como hora de parede".** Todas as `DateTime` guardam a hora local da loja como se fosse UTC. As 06:00 na loja são `2026-07-06T06:00:00.000Z`. Constrói datas **só** com `Date.UTC` e lê-as **só** com `getUTC*`. Todos os helpers estão em `lib/dates.ts` (`dateAtBlock`, `dateAtMinutes`, `dayIndexOf`, `minutesIntoDay`, `formatShiftRange`, `mondayOfUTC`, …). Isto elimina bugs de fuso/DST no Node em Windows e alinha com `Schedule.weekStart @db.Date`. **Nunca uses `new Date(y, m, d)` nem `getHours()`.** A única exceção documentada é `todayLocalIsoDate()`, que usa a data local de propósito para marcar a coluna "(Today)".

Há testes (`src/lib/dates.test.ts`) que comparam contra valores `Date.UTC` explícitos — falham alto se alguma API local se infiltrar. Não os enfraqueças.

**Blocos de 30 minutos.** O domínio inteiro é discretizado em blocos de 30 min: 48 por dia, `dayIndex` 0 = segunda-feira. `blockIndex = minutos / 30`.

**Prisma.** Importa de `@/generated/prisma/client` e enums de `@/generated/prisma/enums`. **Nunca** de `@prisma/client`. O diretório gerado está em `.gitignore`; corre `npx prisma generate` depois de clonar ou de mexer no schema.

**Conflitos nunca são persistidos.** São recalculados a cada leitura pelo validador partilhado. Se adicionares um tipo de conflito, ele aparece automaticamente na UI — mas vê §5.6 antes de tocar no ficheiro.

---

## 5. Armadilhas que vão mudar o teu desenho

Estas são as coisas que eu descobri e que não são visíveis no código à primeira leitura. Lê todas antes de planear.

### 5.1 O motor é território proibido — mas o validador vive lá dentro
A instrução do utilizador é clara: não alterar `web/src/lib/engine/`. Só que `engine/validation.ts` é **partilhado** entre o motor e o caminho de leitura, e é exatamente aquilo de que a tarefa 4.2 precisa. **Ler e importar é seguro; alterar não é.** Se precisares de lógica nova (por exemplo, "este funcionário está livre neste intervalo?"), cria um módulo puro novo em `web/src/lib/` (ex.: `lib/eligibility.ts`) que reutilize os tipos e as funções de `validation.ts` por composição. Se genuinamente precisares de mexer em `validation.ts`, **pára e pergunta ao utilizador** — os testes do motor (`engine.test.ts`, 18 cenários) são a rede de segurança que garante que o motor não regride, e correm contra esse ficheiro.

### 5.2 O view model `Shift` não tem horas — só uma string
Este é o bloqueio número um do drag-and-drop. Vê `web/src/lib/types.ts`:

```ts
export interface Shift {
  id: string;
  employeeId: string;
  dayIndex: number;      // 0 = segunda
  timeRange: string;     // "6:00 AM - 2:00 PM"  ← string formatada, não dados
  label: string;
  tone: ShiftTone;
  conflict?: ShiftConflict;
}
```

Para mover um turno para outro dia tens de reconstruir `startsAt`/`endsAt`, e `timeRange` é inútil para isso. **Estende o view model** (em `lib/types.ts` e `lib/schedule-view.ts`) com `startBlock` e `endBlock` (inteiros 0–48) — é a representação canónica do domínio e converte-se com `dateAtBlock(weekStart, dayIndex, block)`. Alternativa: `startsAtIso`/`endsAtIso`. Não inventes uma terceira representação temporal.

Nota relacionada: o view `Shift` também não carrega `storeId` nem distingue turnos importados de outra loja. Se a tarefa 4.2 precisar de mostrar isso, acrescenta o campo no mapper.

### 5.3 A grelha não tem eixo temporal
O enunciado da tua tarefa fala em mover cartões entre "dias, blocos de horas e funcionários". **A grelha atual é funcionários × dias.** Não há eixo de horas: cada célula é um dia inteiro de um funcionário, e o cartão mostra o intervalo como texto. Um drag-and-drop só consegue, nativamente, mudar o **funcionário** (linha) e o **dia** (coluna) — a hora não é representável espacialmente.

Isto é uma ambiguidade real entre o PRD e a UI existente. **Pergunta ao utilizador antes de implementar**, com estas opções:
- (a) DnD só muda funcionário/dia; a hora edita-se num popover ou por resize do cartão;
- (b) redesenhar o canvas com eixo temporal (colunas = blocos de 30 min dentro de um dia, seletor de dia) — muito mais trabalho, e afasta-se do protótipo Stitch;
- (c) manter a grelha e usar zonas de drop sub-celulares (ex.: manhã / tarde) como aproximação grosseira.

Não assumas. Esta decisão define todo o resto do Passo 4.1.

### 5.4 `@dnd-kit` e o React 19
Não está instalado. Antes de o adotares, **verifica os peer deps contra React 19.2.4** (`npm view @dnd-kit/core peerDependencies`). Se houver conflito, reporta ao utilizador em vez de forçares `--legacy-peer-deps` em silêncio. Nota também que `@dnd-kit/sortable` foi feito para listas ordenáveis; uma grelha 2D de drop targets normalmente só precisa de `@dnd-kit/core` (`useDraggable` + `useDroppable`). Instala o `sortable` só se o usares mesmo.

Para o DnD, o canvas terá de passar a componente cliente. Mantém o data fetching em `page.tsx` (servidor) e passa props serializáveis para baixo. Não puxes o `ScheduleGrid` inteiro para o cliente sem necessidade — considera um wrapper cliente que recebe os dados já modelados.

### 5.5 A base de dados vai morder-te em dois sítios
- **`Shift @@unique([userId, startsAt, endsAt])`.** Ao atribuir um funcionário a uma lacuna (ou ao mover um turno), podes colidir com um turno idêntico que ele já tenha noutra loja. O Prisma lança `P2002`. **Trata o erro e devolve uma mensagem útil** — não deixes rebentar a action.
- **Em PostgreSQL, `NULL` não colide em índices únicos.** Ou seja, as lacunas (`userId = null`) podem duplicar-se à vontade. É por isso que tanto o seed como o motor fazem sempre `deleteMany` + `createMany` dentro de uma transação, em vez de `upsert`. Se criares lacunas noutro sítio, respeita o mesmo padrão.

### 5.6 O validador não conhece o limite de 2 deslocações/dia
`validateWeek()` deteta `overlap`, `overtime` (semanal e teto diário), `unavailable` e `rank2_alone`. **Não** deteta a violação de "máximo 2 turnos por dia" (§6.2) — essa regra é imposta estruturalmente dentro do motor, que nunca gera um terceiro turno. Uma edição manual por drag-and-drop **pode** criar um terceiro turno num dia, e nada o vai assinalar.

Isto é intencional? O PRD (§6.4) diz que o gestor resolve manualmente e o sistema assinala. Eu diria que falta o aviso. Se concordares, a solução limpa é um verificador puro novo em `lib/` cujo resultado se funde com o do validador em `schedule-view.ts` — sem tocar em `engine/`. Confirma com o utilizador (implica um `ConflictType` novo, que vive em `lib/types.ts`, esse sim livre).

### 5.7 Optimistic UI e `revalidatePath`
O React 19 tem `useOptimistic`; as Server Actions chamam-se do cliente dentro de `startTransition`. Atenção: `revalidatePath("/")` no fim da action faz a página re-renderizar no servidor e substituir o estado otimista pelo real. Se o estado otimista e o real divergirem (por exemplo, porque a action rejeitou a alteração), o utilizador vê o cartão "saltar para trás". Devolve sempre um resultado tipado da action (`{ ok, message }`) e mostra o erro — segue o padrão de `generateSchedule` e do `AutoGenerateButton`, que já faz isto com `useActionState`.

### 5.8 Regenerar apaga as edições manuais
`generateSchedule` faz `deleteMany` de todos os turnos da semana e recria-os. Uma semana **PUBLISHED** é recusada com mensagem (proteção já implementada), mas uma semana DRAFT editada à mão é substituída sem aviso. Depois de existir edição manual, isto passa a ser um risco real de perda de trabalho. Vale a pena propor ao utilizador um diálogo de confirmação — mas é decisão dele, não tua.

### 5.9 Restos da Fase 1
`web/src/lib/mock-data.ts` ainda existe. A página já não o usa, mas `SideNavBar.tsx` e `MobileBottomNavBar.tsx` continuam a importar dele os itens de navegação e o separador ativo *hardcoded* (`activeSideNavLabel = "Schedules"`). Todos os links de navegação são `href="#"`.

Isto é diretamente relevante para o **Passo 4.3**: se criares a rota `/settings`, tens de tornar a navegação real e derivar o separador ativo do `usePathname()` (ou passá-lo por prop a partir do servidor), em vez da constante. O botão "New Shift" na sidebar também é inerte.

---

## 6. Notas específicas por passo

### Passo 4.1 — Drag-and-drop e resolução de lacunas
- Resolve primeiro a ambiguidade do §5.3 e o view model do §5.2. Sem isso, escreves código que vais deitar fora.
- As lacunas são linhas `Shift` reais com `userId = null` e `roleLabel = "Unassigned"`. Resolver uma lacuna é um simples `update` a definir `userId` — **não** criar um turno novo (senão perdes o `scheduleId` e duplicas). Atenção ao `P2002` (§5.5).
- Quem são os "funcionários elegíveis" para uma lacuna? No mínimo: sem sobreposição no intervalo, sem `AvailabilityConstraint` ativa, e — se for Rank 2 — com um Rank 1 presente em **todos** os blocos do turno. Esta última é a regra §6.1 e é a que distingue uma implementação correta de uma ingénua. Calcula a elegibilidade **no servidor** (tens lá os dados todos) e envia a lista já filtrada, com o motivo da inelegibilidade para os que ficam desativados. É melhor UX e evita puxar lógica de domínio para o cliente.
- A `assignedHours` na sidebar é derivada dos turnos. Se fizeres optimistic UI no cartão, a barra de horas fica dessincronizada até à revalidação. Decide se a atualizas otimisticamente também.

### Passo 4.2 — Empréstimo multi-loja
- O modelo já suporta: `Shift.storeId` é denormalizado precisamente para que a verificação de sobreposição cross-store (§6.5) seja uma query indexada única em `(userId, startsAt)`. O índice `@@index([storeId, startsAt])` existe.
- `getScheduleData()` já carrega os turnos cross-store da semana e já conta as horas de outras lojas nas `assignedHours`. Vê como faz — a query dos "utilizadores importados" (`shifts: { some: { storeId } }`) também já lá está.
- A verificação de sobreposição deve ser feita ao **instante**, não ao bloco: dois turnos sobrepõem-se se `aStart < bEnd && bStart < aEnd`. O `validateWeek` já faz isto; reutiliza a função ou a sua lógica (§5.1).

### Passo 4.3 — Configuração paramétrica
Os quatro parâmetros estão em `Store` (`web/prisma/schema.prisma`), com defaults e comentários:

```prisma
minStaffCapacity  Float @default(1.0)  // capacidade mínima (soma de pesos Rank) fora de pico
peakStaffCapacity Float @default(2.0)  // capacidade mínima em blocos de pico
peakTrafficRatio  Float @default(1.5)  // pico se fluxo >= ratio × média DO DIA
minShiftMinutes   Int   @default(240)  // duração mínima de turno gerado
```

Contexto que não está no PRD e que vais querer para os textos de ajuda do formulário: o utilizador **exigiu explicitamente** que estes valores fossem configuráveis por loja ("dependerá do número de pessoas disponíveis bem como do nível de clientes"). E a normalização do pico é **por dia**, não por semana, porque ele avisou que "ao fim de semana o fluxo é muito maior que nos restantes dias" — uma média semanal marcaria o fim de semana inteiro como pico e mascararia os picos dos dias úteis. Não mudes esta semântica.

Validação Zod: `minStaffCapacity >= 0`, `peakStaffCapacity >= minStaffCapacity`, `peakTrafficRatio > 1` (um rácio ≤ 1 marcaria metade do dia como pico), `minShiftMinutes` múltiplo de 30 e ≥ 30. Depois de gravar, `revalidatePath("/")`.

---

## 7. Como verificar o que fizeste

- `npm test` — 47 testes. **Têm de continuar todos verdes**; os 18 cenários do motor são a prova de que não o partiste.
- `npx tsc --noEmit` e `npm run lint` — ambos limpos hoje. O `tsc` já apanhou pelo menos um ramo morto meu; presta-lhe atenção.
- `npm run build` — apanha erros de fronteira servidor/cliente que o `dev` não apanha. Corre-o antes de dizeres que acabaste.
- **Testar Server Actions sem browser:** o `curl` normal não chega, porque os formulários usam `multipart/form-data` e o React embute IDs de ação em inputs escondidos. O truque é buscar o HTML, extrair todos os `<input>` do formulário certo e reenviá-los como `FormData`. Deixei o script que usei em `HANDOVER_trigger.mjs` (ao lado deste ficheiro). Uso: `node HANDOVER_trigger.mjs "http://localhost:3000/?store=store-downtown&week=2026-07-06" magic_button`.
- **Inspecionar a BD diretamente:** o pacote `pg` está instalado; um `node -e` com `new Client({ connectionString: 'postgres://postgres:postgres@localhost:51214/template1?sslmode=disable' })` chega para confirmar a persistência.
- **Repor dados de demonstração:** `npm run db:seed`. Cuidado: o seed só repõe a semana corrente da loja Downtown (2 lojas, 6 funcionários, férias da Anna quinta–sexta, consulta do Mike na quarta, padrão de tráfego só na Downtown). A Westside fica **de propósito sem padrão de tráfego**, para exercitar o fallback do motor.

Estado da BD neste momento: ambas as lojas em DRAFT com horários gerados pelo motor (Downtown 28 turnos incl. 4 lacunas; Westside 14).

---

## 8. Dados de teste e comportamentos esperados

Seis funcionários, todos com `maxDailyHours = 8`:

| Loja | Nome | Rank | Contrato |
|---|---|---|---|
| Downtown (06:00–20:00) | Sarah Jenkins | RANK_1 | 40h |
| Downtown | Mike Chen | RANK_1 | 40h |
| Downtown | Anna Lee | RANK_2 | 30h (férias qui–sex) |
| Downtown | Carlos Pinto | RANK_2 | 20h |
| Westside (07:00–19:00) | Beatriz Costa | RANK_1 | 40h |
| Westside | Diego Alves | RANK_2 | 25h |

Dois comportamentos que **parecem bugs e não são** — não os "corrijas":

1. **Na Westside, o Diego fica com zero horas.** A Beatriz sozinha satisfaz a capacidade base, e as lacunas ocorrem precisamente quando ela não está — momentos em que um Rank 2 nunca poderia estar sozinho (§6.1). É a regra a funcionar.
2. **O motor prefere sempre horas extra a deixar uma lacuna.** Na Downtown a Sarah chega a 52h contra 40h contratadas. A loja precisa de ~98h de capacidade e os dois Rank 1 somam 80h de contrato: é matematicamente infeasível. O scoring compara candidatos entre si, e uma lacuna não tem custo — logo, havendo alguém legalmente disponível, ele escala mesmo em overtime, e assinala com o badge. Está conforme o PRD (overtime = flag visual; lacuna = falha de serviço). Se o utilizador quiser o oposto, é preciso um **custo explícito de lacuna** no scoring — mexer no `OVERTIME_PENALTY` não chega. Isso seria trabalho no motor, ou seja, fora do teu âmbito.

---

## 9. Perguntas a colocar ao utilizador antes de escrever código

> **[✅ RESPONDIDAS em 2026-07-11 — detalhe na Parte II.]** 1) DnD muda **só funcionário/dia** (hora preservada; edição de horas fica para popover à parte); 2) **sim**, assinalar o 3.º turno diário (conflito `too_many_shifts`); 3) **sim**, Auto-Generate pede confirmação antes de substituir uma semana DRAFT com turnos.

1. **Eixo temporal do canvas** (§5.3) — o drag-and-drop deve mudar só funcionário/dia, ou também a hora? Se também a hora, como? Esta é bloqueante para o Passo 4.1.
2. **Aviso de terceiro turno diário** (§5.6) — quer que uma edição manual que crie um 3.º turno num dia seja assinalada? Implica um `ConflictType` novo e um verificador fora do motor.
3. **Regeneração destrutiva** (§5.8) — depois de existir edição manual, o Auto-Generate deve pedir confirmação antes de substituir uma semana DRAFT?

O utilizador respondeu bem a perguntas fechadas com recomendação e trade-offs explícitos. Ele valoriza que se pare e pergunte perante ambiguidade em vez de assumir — está escrito no PRD (§8) e repetiu-o nas instruções.

---

## 10. Restrições do teu âmbito

- ⛔ **GATE obrigatório**: pára e pede feedback assim que o **Passo 4.1** estiver funcional. O utilizador quer testar a fluidez do DnD e a persistência antes de avançar para o multi-loja.
- ⛔ **Não alterar `web/src/lib/engine/`** (ver §5.1 para a nuance do `validation.ts`).
- ⛔ **Não implementar autenticação/BaaS** — Fase 5.
- Trabalhar de forma incremental, um passo de cada vez, validando antes de avançar.

Boa sorte. O terreno está sólido; o que falta é a camada que o gestor toca.

---
---

# Parte II — Fases 4.1 e 4.2 concluídas (2026-07-11)

> Escrito no fim de 4.1 + 4.2. O motor (`web/src/lib/engine/`) continua **intacto**. `npx tsc --noEmit`, `npm run lint`, `npm run build` limpos; **47 testes verdes**. Falta o **Passo 4.3**. Tudo o que segue reflete o estado atual do código.

## II.1 Decisões do utilizador (as 3 perguntas do §9, agora respondidas)

1. **Eixo do DnD** — mover **funcionário (linha) / dia (coluna)**, preservando a hora de parede e a duração. A edição das horas de um turno fica para um popover à parte (não por arrasto). Mantém a grelha do protótipo Stitch (sem eixo temporal). É por isto que o view `Shift` ganhou `startBlock`/`endBlock` mas a grelha continua funcionários×dias.
2. **3.º turno diário** — uma edição manual que ponha um 3.º turno no dia de um funcionário **é assinalada** (novo conflito `too_many_shifts`). Detetado por um checker puro em `lib/shift-limits.ts`, fundido no mapper — **sem tocar no motor** (§6.2 é imposta estruturalmente pelo motor, que nunca gera um 3.º turno).
3. **Regeneração destrutiva** — o **Auto-Generate pede confirmação** quando a semana DRAFT já tem turnos (protege as edições manuais de serem apagadas, §5.8).

## II.2 Ambiente — resolve isto antes de correr comandos

- **O registry npm está bloqueado** neste ambiente (TLS reset / `ECONNRESET`). A rede geral funciona; só `registry.npmjs.org` é que não. **Instala via mirror do Yarn**: `npm install <pkg> --registry https://registry.yarnpkg.com` (serve tarballs idênticos). Foi assim que o `@dnd-kit` entrou.
- **O sandbox do Bash bloqueia rede e binding de portas.** Corre installs, `prisma dev`, `next dev` e `curl` a localhost/registries com o **sandbox desligado**.
- Node está no PATH em `C:\Program Files\nodejs` (v25.3.0 hoje — o §2 diz v24, ficou desatualizado).
- **BD fresca**: `prisma dev` arranca sem tabelas. Corre **`npm run db:push`** (não `migrate`) **antes** do `npm run db:seed`, senão o seed falha com `P2021 TableDoesNotExist`.
- `@dnd-kit/core@6.3.1`, `@dnd-kit/utilities@3.2.2`, `@dnd-kit/sortable@10.0.0` instalados; peer deps limpos com React 19.2.4 (só pedem `react >=16.8`), **sem `--legacy-peer-deps`**.

## II.3 Passo 4.1 — Drag-and-drop + resolução de lacunas

- **`ScheduleGrid` passou a client component** (`'use client'`, `DndContext` + `useOptimistic`). O data fetching continua no servidor (`page.tsx` → `getScheduleData`); a grelha recebe props já modeladas (a fronteira Prisma/cliente do §3 mantém-se respeitada — o `build` confirma).
- **DnD** com `@dnd-kit/core`: `useDraggable` (cartões), `useDroppable` (célula funcionário×dia, id `cell:<userId>:<dayIndex>`), `DragOverlay` num **portal** (evita clipping do scroll), colisão `pointerWithin`, `PointerSensor` (distância 8px) + `KeyboardSensor`.
- **Mover** preserva a hora de parede e a duração; só muda o `userId` e o dia. A action `moveShift` recalcula `startsAt`/`endsAt` (`dateAtMinutes` + duração original), trata `P2002` (slot duplicado), e faz `revalidatePath("/")`.
- **Optimistic UI**: `useOptimistic` sobre `{ shifts, unassigned }`; a action devolve `{ ok, message }` e os erros aparecem num toast. Recusa edições em semanas **PUBLISHED** (cliente desativa o DnD; servidor rejeita — defesa em profundidade).
- **Lacunas**: `GapSlot`/`GapPopover` (portal, `position: fixed`, fecha com Escape / clique fora). A elegibilidade é calculada **no servidor** (`lib/eligibility.ts`) e enviada como `ScheduleViewModel.gapCandidates` — nenhuma regra de domínio corre no cliente. Regras duras: sem overlap (§6.5), sem `AvailabilityConstraint`, e Rank 2 exige Rank 1 presente **em todos os blocos** da lacuna (§6.1). Resolver = **`update` do `userId`** (não `create` — senão perde-se o `scheduleId` e duplica), com tratamento de `P2002`.

## II.4 Passo 4.2 — Empréstimo multi-loja

- O popover de lacunas ganhou **abas "This store" / "Other stores"**. Os candidatos externos mostram a loja de origem (ex.: *Westside Cafe*).
- `buildGapEvaluator` agora devolve `{ local, crossStore }`. Um candidato externo é **inibido** por: overlap com o seu horário de origem (§6.5, ao instante e específico do dia), `AvailabilityConstraint`, ou Rank 2 sozinho na loja de destino (§6.1). Os inelegíveis aparecem desativados com o motivo.
- `schedule-data.ts` carrega o roster de outras lojas + os seus turnos da semana + constraints **só quando há lacunas** (query guardada; barato).
- **Emprestar** é um `shift.update({ userId })`; o funcionário passa a linha "importada" na loja de destino (mecanismo já existente via `shifts: { some: { storeId } }`). `assignGap` revalida no servidor contra `gapCandidates` **e** `gapCrossStoreCandidates`.

## II.5 Ficheiros

**Novos**
- `web/src/components/schedule/DraggableShiftCard.tsx` — cartão arrastável (`useDraggable`).
- `web/src/components/schedule/DroppableCell.tsx` — célula alvo de drop (`useDroppable`).
- `web/src/components/schedule/GapPopover.tsx` — `GapSlot` + popover com abas (portal).
- `web/src/lib/eligibility.ts` — regras puras de elegibilidade (local + cross-store).
- `web/src/lib/shift-limits.ts` — checker puro do 3.º turno diário (`too_many_shifts`).

**Alterados**
- `components/schedule/`: `ScheduleGrid.tsx` (client, DnD, optimistic), `ConflictIndicator.tsx` (novo ícone `filter_3`), `AutoGenerateButton.tsx` (confirmação), `TopToolbar.tsx` (prop `hasShifts`).
- `app/`: `page.tsx` (passa props novas), `actions.ts` (`moveShift`, `assignGap`).
- `lib/`: `types.ts` (view types + `GapCandidate` + `too_many_shifts`), `dates.ts` (`startBlockOf`, `endBlockOf`), `schedule-view.ts` (blocos, conflitos, elegibilidade), `schedule-data.ts` (roster externo), `mock-data.ts` (removido o array `shifts` morto).

## II.6 Armadilhas novas (lê antes de mexer)

- **Trap do `ConflictType`** — `engine/validation.ts` (proibido mexer) tem `Record<ConflictType, number>` e indexa por `ShiftConflict['type']`. Logo **`ConflictType` e `ShiftConflict` têm de continuar exatamente os 4 membros do motor** (`overlap|overtime|rank2_alone|unavailable`). Conflitos só de UI (ex.: `too_many_shifts`) vivem num **`ViewConflictType = ConflictType | ...` + `ViewShiftConflict` separados** e fundem-se em `schedule-view.ts` com um mapa de severidade **local**. Alargar os tipos partilhados parte o `tsc` no motor.
- **Overlap é específico do dia** — um candidato externo elegível num dia pode ser inibido noutro (ex.: a Beatriz da Westside é elegível ao Sábado, inibida à Seg/Ter/Sex, conforme o horário dela). Não é bug.
- **Optimistic vs sidebar** — as barras de horas na `EmployeeSidebar` (server component) **não** atualizam otimisticamente ao mover/emprestar; reconciliam no `revalidatePath`. Emprestar um externo mostra a nova linha só após a revalidação (a lacuna desaparece logo). Aceitável; se quiseres instantâneo, é preciso otimismo também na sidebar.
- **`mock-data.ts`** — o array `shifts` (morto, resto da Fase 1) foi removido porque quebrava com os novos campos de `Shift`. A navegação *hardcoded* do §5.9 (`SideNavBar`/`MobileBottomNavBar`) **continua por resolver** — relevante para o 4.3 se criares `/settings`.

## II.7 Como verificar sem browser

- **`tsx` resolve o alias `@/`** — dá para correr scripts (`npx tsx <ficheiro>.ts` a partir de `web/`) que importam o loader real (`getScheduleData`) e o cliente Prisma contra a BD. Usei scripts temporários (já apagados) para provar: persistência do move (hora/duração preservadas, `P2002` disparado), e a inibição de overlap cross-store nos **dois sentidos** (com overlap → inibido; removido o overlap → elegível; e o empréstimo persiste + aparece como linha importada).
- **Props de client components são serializados no HTML** (RSC flight): um `curl` à página + `grep` confirma que `gapCandidates`/`gapCrossStoreCandidates` chegam ao cliente.
- ⚠️ **Cuidado ao correr o `next build` com o `next dev` ligado** (contenção do `.next` no Windows). Pára o dev, faz build, e volta a arrancar o dev.

## II.8 Passo 4.3 (configuração paramétrica) — **[✅ CONCLUÍDO, ver Parte III]**

Ecrã para gerir os 4 parâmetros do `Store` (`minStaffCapacity`, `peakStaffCapacity`, `peakTrafficRatio`, `minShiftMinutes`) + Server Action `updateStoreSettings` validada por Zod. **Os limites Zod e a semântica (normalização de pico por dia) estão no §6 "Passo 4.3" acima — não os mudes.** Se criares a rota `/settings`, torna a navegação real (§5.9: derivar o separador ativo de `usePathname()` em vez da constante `activeSideNavLabel`). Sem autenticação (Fase 5).

---
---

# Parte III — Passo 4.3 concluído (2026-07-11)

> Escrito no fim do Passo 4.3, a seguir à Parte II. O motor (`web/src/lib/engine/`) continua **intacto**. `npx tsc --noEmit`, `npm run lint` e os **47 testes** continuam verdes. Com isto, a **Fase 4 está completa**; falta só a Fase 5 (autenticação), fora de âmbito.

## III.1 O que foi construído

- **Rota `/settings`** (`web/src/app/settings/page.tsx`) — Server Component, mesmo padrão do `page.tsx`: URL como fonte da verdade (`/settings?store=<id>`), fallback para a primeira loja se o param faltar ou for inválido, mesmo estado vazio pré-seed.
- **Server Action `updateStoreSettings`** (`app/actions.ts`) — validação Zod exatamente conforme o §6 "Passo 4.3": `minStaffCapacity >= 0`, `peakStaffCapacity >= minStaffCapacity` (via `.refine`, erro associado ao campo `peakStaffCapacity`), `peakTrafficRatio > 1`, `minShiftMinutes` múltiplo de 30 e `>= 30`. Faz `prisma.store.update` e `revalidatePath("/settings")` + `revalidatePath("/")` (o motor só lê estes campos no próximo Auto-Generate, nunca em tempo real).
- **Loader `lib/settings-data.ts`** (`getStoreSettings`) — novo módulo server-only que toca Prisma. A lista de "módulos que tocam Prisma" do §3 cresce para quatro: `lib/db.ts`, `lib/schedule-data.ts`, `lib/settings-data.ts`, `app/actions.ts`.
- **`components/settings/StoreSettingsForm.tsx`** (client, `useActionState`) — 4 campos numéricos com texto de ajuda explicando a semântica (pico normalizado por dia, etc.), banner de resultado no mesmo estilo do `AutoGenerateButton`. A página passa `key={store.id}` para forçar remount ao trocar de loja — sem isto, os `defaultValue` dos inputs (não controlados) e o estado do `useActionState` ficavam presos aos valores da loja anterior.
- **Navegação tornada real (§5.9)** — `SideNavBar` e `MobileBottomNavBar` passaram a client components com `usePathname()`; o separador ativo deixou de ser a constante `activeSideNavLabel`/`activeBottomNavLabel` (removida de `mock-data.ts`). `NavItem` ganhou o campo `href`. Só "Schedules" (`/`) e "Settings" (`/settings`) têm rota real — os restantes itens (Dashboard, Stores, Employees, Analytics, e quase tudo da bottom nav mobile) continuam inertes (`href="#"`), por não terem página construída. Acrescentei também um atalho de Settings no `MobileTopNavBar`, porque a bottom nav mobile não tinha item equivalente e o ecrã ficaria inacessível em mobile.
- **`StoreSelect` generalizado** — deixou de ser específico do Schedule Builder (`weekParam` fixo); passa a receber `basePath` + `extraParams` e serve tanto `/` como `/settings`.

## III.2 Armadilha nova: função através da fronteira RSC

A primeira versão do `StoreSelect` generalizado recebia uma prop `buildHref: (id) => string`. Isto compila e passa no `tsc`/`lint`, mas **rebenta em runtime**: `TopToolbar` é Server Component e passava essa função para `StoreSelect` (Client Component) — funções não são serializáveis através da fronteira RSC, a menos que marcadas `"use server"`. O erro só apareceu nos logs do `next dev` já a correr (`web/.next/dev/logs/next-development.log`), não em nenhuma verificação estática. Corrigido substituindo por `basePath: string` + `extraParams?: Record<string, string>` (strings simples); o `StoreSelect` monta o href internamente com `URLSearchParams`.

**Lição para o resto do projeto:** ao passar props de um Server Component para um Client Component, nunca passar uma função — só dados serializáveis (string/number/boolean/objeto simples) ou uma Server Action explícita. `tsc`/`build` não apanham isto de forma fiável; só o `next dev` a correr (ou um teste real contra ele) o revela.

## III.3 Como foi verificado

- `npx tsc --noEmit`, `npm run lint`, `npm test` (47 testes) — limpos.
- Testado contra o `next dev` real do utilizador, sem o reiniciar: `curl` a `/` e `/settings` devolveram 200 depois da correção da armadilha acima (antes disso, 500).
- Server Action testada sem browser com a técnica do `HANDOVER_trigger.mjs` (script adaptado num ficheiro de scratchpad, que permite sobrepor valores de campo antes de submeter):
  - Gravação válida (`minShiftMinutes` 240→270 na Downtown) persistiu na BD — confirmado com `pg` diretamente contra o Postgres local.
  - Três rejeições de validação testadas e confirmadas: `peakStaffCapacity < minStaffCapacity`, `minShiftMinutes` não múltiplo de 30, `peakTrafficRatio <= 1` — todas devolveram `ok:false` com a mensagem certa, sem escrever na BD.
  - Valor da Downtown reposto em 240 no fim, para não deixar os dados de demonstração alterados.
- Confirmado por HTML (`curl` + grep) que o link "Settings" só tem a classe de destaque em `/settings`, e "Schedules" só em `/` — a navegação é mesmo derivada da rota, não de estado fixo.
- **Não corri `npm run build`** — o `next dev` do utilizador estava a correr e o §II.7 avisa sobre contenção do `.next` no Windows. Se quiseres a garantia extra que o `build` dá sobre fronteiras servidor/cliente, pára o dev primeiro.

## III.4 Ficheiros

**Novos**
- `web/src/app/settings/page.tsx`
- `web/src/components/settings/StoreSettingsForm.tsx`
- `web/src/lib/settings-data.ts`

**Alterados**
- `app/actions.ts` — `updateStoreSettings` + `storeSettingsSchema`.
- `lib/types.ts` — `StoreSettings`, `NavItem.href`.
- `lib/mock-data.ts` — `href` em `sideNavItems`/`bottomNavItems`; removidos `activeSideNavLabel`/`activeBottomNavLabel`.
- `components/layout/SideNavBar.tsx`, `MobileBottomNavBar.tsx` — client components, `usePathname()`.
- `components/layout/MobileTopNavBar.tsx` — link de Settings.
- `components/schedule/StoreSelect.tsx` — prop `buildHref` (função) trocada por `basePath`/`extraParams` (serializáveis).
- `components/schedule/TopToolbar.tsx` — novas props do `StoreSelect`.

## III.5 Estado da Fase 4

Fase 4 (4.1 + 4.2 + 4.3) está completa. Falta apenas a Fase 5 (autenticação/BaaS), explicitamente fora de âmbito deste handover.

---
---

# Parte IV — Fase 5 (Autenticação e Segurança) CONCLUÍDA (2026-07-11)

> Escrita no fim da Fase 5 (5.1 + 5.2 + 5.3). O motor (`web/src/lib/engine/`) continua **intacto**. `npx tsc --noEmit`, `npm run lint` e os **47 testes** continuam verdes. Esta é a fonte da verdade do estado atual da autenticação/autorização.

## IV.1 Decisões do utilizador

1. **BaaS = Clerk** (`@clerk/nextjs`). Instalado pelo mirror do Yarn (§II.2 continua válido: registry npm bloqueado). Peer deps limpos com Next 16.2.10 / React 19.2.4. **Funciona em "keyless mode" com as chaves vazias** — não é preciso configurar nada para testar em dev; o Clerk gera credenciais de dev automaticamente e loga um URL de "claim your keys" para as tornar persistentes (opcional).
2. **Gestor de Loja pode editar as Settings da sua PRÓPRIA loja** (não é admin-only). Racional: os parâmetros alimentam o motor que o gestor opera → é uma modificação na sua jurisdição.
3. **Submissão de condicionantes pelo Funcionário construída já** (rota `/availability`), no fim do 5.3.

## IV.2 Passo 5.1 — Provider de autenticação e sincronização com o `User`

- **`middleware.ts` chama-se `proxy.ts` no Next 16** (breaking change confirmada em `node_modules/next/dist/docs/.../proxy.md` — o `AGENTS.md` avisa exatamente para isto). Vive em `web/src/proxy.ts`. Se procurares "middleware" e não encontrares, é por isto.
- **`ClerkProvider`** envolve `{children}` **dentro do `<body>`** no `app/layout.tsx` (com `afterSignOutUrl="/sign-in"`).
- **Sincronização Clerk ↔ Prisma é lazy, por email.** Os funcionários são pré-provisionados na tabela `User` (rank, contrato, role, loja) **antes** de fazerem login — não há signup self-serve que crie um funcionário escalonável. Nova coluna **`User.clerkId String? @unique`** (nullable — em Postgres múltiplos NULL não colidem). No 1.º login, `lib/auth.ts::getCurrentUser()` liga o `clerkId` à linha cujo `email` corresponde; depois disso o `clerkId` é a chave de lookup. Um Clerk account cujo email não bate em nenhuma linha fica **autenticado mas não provisionado** → ecrã "Account not set up yet" (não entra na app).
- `getCurrentUser()` está embrulhado em **`cache` do React** (dedupe por request: o layout e a page partilham um lookup).
- **Páginas de auth**: `/sign-in/[[...sign-in]]` e `/sign-up/[[...sign-up]]` (componentes `<SignIn>`/`<SignUp>` do Clerk).
- **Route group `(app)`**: as páginas da app (`/`, `/settings`, `/availability`) foram movidas para `src/app/(app)/` com um `layout.tsx` próprio que renderiza o `AppShell` (nav) **e** exige `getCurrentUser()` (mostra "not provisioned" se faltar). Isto mantém `/sign-in`+`/sign-up` **sem** a chrome de navegação. `git mv` da `page.tsx`; a `settings/` era untracked e foi movida com `mv`.
- **Chrome de utilizador real**: o avatar "Manager" hardcoded na `SideNavBar` e `MobileTopNavBar` foi substituído por `<UserButton>` + nome real (`useUser()`).

## IV.3 Passo 5.2 — Proteção de rotas (`proxy.ts`)

```ts
export default clerkMiddleware(async (auth, req) => {
  if (!isPublicRoute(req)) await auth.protect();   // isPublicRoute = /sign-in, /sign-up
});
```
Redireciona qualquer request não autenticado (307 → `/sign-in?redirect_url=…`). O `config.matcher` é o recomendado pelo Clerk (exclui estáticos, inclui `/api`). ⚠️ O Clerk loga um **DEPRECATION** de `createRouteMatcher` (recomenda checks por-recurso em vez de matching por path) — ainda funciona, e como já fazemos check de sessão+role **dentro** de cada Server Action, temos defesa em profundidade.

## IV.4 Passo 5.3 — RBAC e isolamento por loja (multitenancy local)

**A política vive num único módulo: `web/src/lib/authz.ts`** — usada tanto na renderização da UI como na camada de dados. Funções: `accessibleStores`, `resolveViewStoreId`, `canEditSchedule`, `canConfigureStore`, `canSeeDrafts`, `isAdmin/isManager/isEmployee`.

Matriz:

| Capacidade | ADMIN | MANAGER | EMPLOYEE |
|---|---|---|---|
| Lojas visíveis (selector) | todas | só a sua | só a sua |
| Ver horário | qualquer | a sua | a sua, **só PUBLISHED** |
| Editar (publish/generate/move/assignGap) | qualquer | só a sua | ✗ |
| Settings da loja | qualquer | **só a sua** | ✗ |
| Submeter as suas condicionantes | ✓ | ✓ | ✓ |

Pontos-chave da implementação:
- **Isolamento vs. URL tampering**: `resolveViewStoreId()` **força** o `homeStoreId` para não-admins, ignorando o `?store=`. Um gestor não consegue ver outra loja mudando o URL.
- **Sem fuga de DRAFT ao funcionário**: `getScheduleData(..., { includeDrafts })` — com `includeDrafts:false` (funcionário), as linhas de turnos de uma semana não publicada **não são carregadas nem serializadas**. Não é só esconder na UI; nunca chega ao cliente. A `page.tsx` mostra o estado "Schedule not published yet" ao funcionário.
- **Server Actions (privilégio mínimo)**: `publishSchedule`, `generateSchedule`, `moveShift`, `assignGap` verificam `canEditSchedule`; `updateStoreSettings` verifica `canConfigureStore`. Todas fazem `getCurrentUser()` + check **antes** de tocar no Prisma.
- **UI role-aware**: `TopToolbar` recebe `canEdit` e esconde Auto-Generate/Publish; `settings/page.tsx` devolve `ForbiddenState` a quem não pode configurar; a nav é filtrada por `role` (`NavItem.roles?`), escondendo Settings e os placeholders de admin (Dashboard/Stores/Employees/Analytics) ao funcionário. O `role` desce do `(app)/layout.tsx` → `AppShell` → componentes de nav.

**Submissão de condicionantes (funcionário)** — rota `/availability`:
- `lib/availability-data.ts::getMyConstraints(userId)` (loader server-only) + `components/availability/AvailabilityManager.tsx` (client).
- Actions `submitAvailabilityConstraint` / `deleteAvailabilityConstraint`: **o dono é sempre o utilizador da sessão, nunca um input**. O delete valida posse na própria query (`where: { id, userId }` → um id de outro não bate em nada).
- Absências gravadas como dia inteiro: `[startDate 00:00, endDate+1 00:00)` na convenção "UTC como hora de parede" (`isoDateToUTC` + `addDaysUTC`). O `revalidatePath("/")` faz o validador do caminho de leitura re-assinalar `unavailable` em turnos já existentes que colidam.

## IV.5 Ficheiros

**Novos**
- `web/src/proxy.ts` — proteção de rotas (Clerk).
- `web/src/app/sign-in/[[...sign-in]]/page.tsx`, `web/src/app/sign-up/[[...sign-up]]/page.tsx`.
- `web/src/app/(app)/layout.tsx` — shell + gate de provisionamento.
- `web/src/app/(app)/availability/page.tsx` — self-service do funcionário.
- `web/src/lib/auth.ts` — `getCurrentUser()` (sync lazy Clerk↔Prisma, `cache`).
- `web/src/lib/authz.ts` — política de RBAC/isolamento.
- `web/src/lib/availability-data.ts` — loader das condicionantes próprias.
- `web/src/components/availability/AvailabilityManager.tsx`.

**Alterados**
- `web/prisma/schema.prisma` — `User.clerkId String? @unique`.
- `web/prisma/seed.ts` — utilizadores de teste ADMIN (`miguel.m.rego@gmail.com`, sem loja) e MANAGER (`manager.downtown@artisanbakeworks.test`, Downtown); os 6 do staff são EMPLOYEE.
- `web/.env` — placeholders do Clerk (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, URLs de sign-in/up). `.gitignore` ganhou `/.clerk/`.
- `app/layout.tsx` (ClerkProvider), `app/(app)/page.tsx` e `app/(app)/settings/page.tsx` (gates de role/isolamento), `app/actions.ts` (auth + RBAC em todas as actions + 2 actions novas).
- `lib/schedule-data.ts` (`includeDrafts`), `lib/types.ts` (`Role`, `NavItem.roles`), `lib/mock-data.ts` (roles nos itens de nav + "My Availability").
- `components/schedule/TopToolbar.tsx` (`canEdit`), `components/layout/{AppShell,SideNavBar,MobileTopNavBar,MobileBottomNavBar}.tsx` (prop `role`).

## IV.6 Armadilhas novas (lê antes de mexer)

- **`proxy.ts` ≠ `middleware.ts`** (Next 16). Não recries o `middleware.ts`.
- **BD com coluna nova**: quem clonar precisa de `npm run db:push` (a coluna `clerkId`) + `npx prisma generate`. **Se o `next dev` já estava a correr antes do `prisma generate`, tem de ser reiniciado** — o servidor guarda o cliente Prisma antigo em memória (módulo Turbopack + singleton em `globalThis` no `lib/db.ts`); um HMR não chega. Sintoma: `PrismaClientValidationError: Unknown argument 'clerkId'`.
- **`ClerkProvider` dentro do `<body>`**, não a envolver o `<html>`.
- **Nunca confiar num `userId`/`storeId` vindo do input** para autorização — usar sempre `getCurrentUser()` e `authz.ts`. O `proxy.ts` só garante *autenticação*; a *autorização* (role + loja) é responsabilidade de cada page/action (o próprio Clerk recomenda isto no aviso de deprecation).
- **Chaves reais do Clerk**: quando quiseres sair do keyless mode, põe `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` e `CLERK_SECRET_KEY` no `.env` (o `.env` está no `.gitignore`; o segredo **nunca** vai ao cliente nem ao git).

## IV.7 Como testar (browser)

O `getCurrentUser` liga o teu Clerk id à linha por email. Com um só login, para exercitar os 3 roles muda a **tua própria** linha no `npm run db:studio`:
- **MANAGER**: `role=MANAGER`, `homeStoreId=store-downtown` (selector colapsa para Downtown; URL de Westside é recusado; Settings só Downtown).
- **EMPLOYEE**: `role=EMPLOYEE`, mantém um `homeStoreId` (read-only, só publicado; sem controlos de edição nem Settings; `/availability` funciona).
- Repõe `ADMIN` / `homeStoreId=null` no fim.

Verificação headless feita (script `tsx` temporário, já apagado): 16 asserções de `authz.ts` + isolamento de DRAFT contra a BD real — todas PASS (funcionário recebe **0** turnos numa semana DRAFT; gestor recebe os 6). `curl` confirma 307→`/sign-in` em `/`, `/settings`, `/availability` quando deslogado.

## IV.8 Estado

Fase 5 (5.1 + 5.2 + 5.3) está completa. Autenticação (Clerk/`proxy.ts`), RBAC e isolamento por loja aplicados em UI **e** camada de dados; funcionário com vista read-only publicada + submissão das suas condicionantes. Motor intacto. Fica em aberto (não pedido): chaves de produção do Clerk, e — se quiseres — otimismo na sidebar e páginas para os placeholders de nav ainda inertes.

---
---

# Parte V — Passo 6.1 (Notificações e Feedback Visual) CONCLUÍDO (2026-07-11)

> Escrita no fim do **Passo 6.1** da Fase 6 (Polimento, Notificações e Deploy). O motor (`web/src/lib/engine/`) continua **intacto**. `npx tsc --noEmit`, `npm run lint` e os **47 testes** continuam verdes. **GATE atingido**: o Passo 6.2 (otimização/limpeza) e o 6.3 (deploy) ficam a aguardar feedback do utilizador sobre o disparo de notificações e a fluidez dos toasts/loading.

## V.1 Decisões (tomadas com defaults sensatos; confirmar no gate)

1. **Serviço de email = Resend, mas via REST (`fetch`), sem SDK.** Mantém o bundle serverless leve (pedido explícito: "não faças over-engineering... mantém o sistema leve") e **evita o registry npm bloqueado** (§II.2) — não é preciso instalar `resend`. Endpoint `POST https://api.resend.com/emails` com `Authorization: Bearer ${RESEND_API_KEY}`.
2. **Modo mock por omissão.** Sem `RESEND_API_KEY`, `lib/notifications.ts` **não envia** — regista no *server console* o que enviaria (`[notifications] MOCK — …`). É o caminho local/sandbox para testar o disparo do Publish sem serviço externo. Com a chave definida, envia a sério. **Este `console.info` é intencional e essencial** (análogo aos logs do motor) — não o remover no Passo 6.2.
3. **Quem é notificado**: os funcionários **com turnos na semana publicada** dessa loja (inclui staff emprestado de outra loja, §6.5 — a query é por `scheduleId`). Quem não tem turnos nessa semana não recebe email. O email lista os turnos do próprio (dia, hora, role) e o total de horas.
4. **Notificação é *best-effort*.** Falha de rede/chave/timeout é apanhada e **nunca** parte o Publish (que já foi commitado na BD). O resultado (`sent`/`failed`/`mocked`) é resumido na mensagem de retorno e mostrado ao gestor num toast.
5. **Biblioteca de toasts = `sonner`** (instalada pelo mirror do Yarn, §II.2; peer deps limpos com React 19.2.4). `<Toaster theme="light" richColors closeButton position="top-center" />` montado **uma vez** no `app/layout.tsx`. `top-center` de propósito: não colide com a *pill* "Saving…" (bottom-right da grelha) nem com a bottom-nav mobile.
6. **Feedback unificado em toasts.** Onde havia feedback *inline* de resultado, passou a toast (mais consistente e remove código posicionado à mão): Auto-Generate (o `ResultBanner` ancorado deu lugar a um toast success/warning/error com o **resumo como `description`**), Settings, Availability (submit **e** delete), e a barra de erro fixa da grelha (move/assign). **Os *loading states* mantêm-se inline** (spinners nos botões, pill "Saving…").

## V.2 Passo 6.1 — o que foi construído

- **`lib/notifications.ts`** (novo, server-only) — `notifySchedulePublished({ storeName, weekLabel, recipients })`. Constrói HTML+texto por destinatário, envia via `fetch` com `Promise.allSettled`, devolve `{ attempted, sent, failed, mocked }`. Nunca lança. Só é importado por `app/actions.ts` (nunca por cliente) — mantém a fronteira Prisma/servidor.
- **`publishSchedule` (reescrito)** — assinatura passou de `(formData) => Promise<void>` para **`(prevState, formData) => Promise<PublishState>`** (para `useActionState`). Depois do upsert PUBLISHED + `revalidatePath("/")`, agrupa os turnos da semana por funcionário (`notifyPublishedSchedule`) e chama o notificador. A mensagem de retorno reporta quantos foram notificados/logados.
- **`components/schedule/PublishButton.tsx`** (novo, client) — `useActionState(publishSchedule)`, mostra o resultado num toast (`useEffect` + `useRef` para disparar **uma vez por submissão**). O `<form>` continua a funcionar sem JS (perde só o toast). Substituiu o `<form>` *inline* que estava no `TopToolbar`.
- **Toasts nas mutações** — `ScheduleGrid` (move/assign): removida a barra de erro fixa + o estado `error`/`useEffect`; agora `toast.success`/`toast.error` no fim da action. A pill "Saving…" (loading localizado) mantém-se. `AutoGenerateButton`, `StoreSettingsForm`, `AvailabilityManager` (submit + delete row): idem.
- **Loading state global** — **`app/(app)/loading.tsx`** (novo): skeleton de rota (toolbar + sidebar + grelha em `animate-pulse`) que o Next faz *stream* enquanto o Server Component resolve (as leituras da grelha correm o validador do motor). Renderiza dentro do `AppShell` (nav persiste), por isso só preenche a área de conteúdo. Cobre `/`, `/settings`, `/availability` (grupo `(app)`).
- **`.env`** — placeholders `RESEND_API_KEY=""` (→ mock) e `EMAIL_FROM="Artisan Bakeworks <onboarding@resend.dev>"`, com comentário a explicar mock vs. real. `onboarding@resend.dev` é o sender partilhado da Resend (só entrega ao teu próprio email, mas dá para testar sem verificar domínio).
- **`lib/dates.ts`** — novo helper `formatDayDate(date)` → "Mon, Jul 6" (para o corpo do email; mantém a regra de que só o `dates.ts` formata datas).

## V.3 Ficheiros

**Novos**: `web/src/lib/notifications.ts`, `web/src/components/schedule/PublishButton.tsx`, `web/src/app/(app)/loading.tsx`.

**Alterados**: `app/layout.tsx` (`<Toaster>`), `app/actions.ts` (`publishSchedule` reescrito + `PublishState` + `notifyPublishedSchedule`; novos imports de `dates`/`notifications`), `lib/dates.ts` (`formatDayDate`), `components/schedule/{TopToolbar,ScheduleGrid,AutoGenerateButton}.tsx`, `components/settings/StoreSettingsForm.tsx`, `components/availability/AvailabilityManager.tsx`, `.env`, `package.json`/lock (`sonner`).

## V.4 Como testar (o que o gate pede)

1. **Toasts + loading no browser** (o gestor está logado): arrastar um turno → pill "Saving…" (bottom-right) + toast "Shift moved" (top-center); mover para um slot inválido → toast de erro. Auto-Generate → spinner "Generating…" no botão + toast com resumo (coverage/gaps/conflitos). Settings/Availability → toast em vez do texto inline. Navegação entre `/`, `/settings`, `/availability` → skeleton `animate-pulse` no primeiro paint.
2. **Disparo de notificações (mock)**: com `RESEND_API_KEY` vazio, clicar **Publish Schedule** numa semana DRAFT com turnos. No log do dev (`web/.next/dev/logs/next-development.log`) aparece `[notifications] MOCK — … Would email N recipient(s) …` com um `→ Nome <email> · X shift(s), Yh` por funcionário. O toast do gestor diz "Schedule published. N notification(s) logged (email not configured)."
3. **Envio real (sandbox Resend)**: põe `RESEND_API_KEY=re_...` no `.env` (o dev faz reload do `.env`; se as vars não forem lidas, reinicia o `next dev`). Com o sender `onboarding@resend.dev`, a Resend só entrega ao email da tua própria conta — bom para um teste de ponta a ponta. O toast passa a "Schedule published. N employee(s) notified".

Verificação já feita por mim: `tsc`/`lint`/**47 testes** verdes; `/sign-in` e `/sign-up` compilam 200 com o `<Toaster>` novo; um script `tsx` provou o caminho mock de `notifySchedulePublished` (2 destinatários → `{attempted:2, sent:0, mocked:true}`, e recipients vazios → `attempted:0`). **Não corri `npm run build`** de propósito: o teu `next dev` estava a correr em `:3000` e o §II.7 avisa da contenção do `.next` no Windows — pára o dev e corre o build se quiseres essa garantia extra antes do deploy (Passo 6.3).

## V.5 Armadilhas novas

- **Toast uma vez por submissão**: com `useActionState`, o `state` é um objeto novo a cada action; disparo o toast com `useEffect([state])` + um `useRef` (`lastShown`) para não repetir em re-renders não relacionados. Não trocar por `[state.ok]` (não dispararia em resultados repetidos).
- **`notifications.ts` é servidor-only por convenção** (não há pacote `server-only` instalado). Só o importar de `app/actions.ts` (ou outro código servidor). Se algum cliente o importar, o `fetch`/`process.env` vaza e o build parte.
- **`publishSchedule` mudou de assinatura** — qualquer novo chamador tem de usar a forma `(prevState, formData)` do `useActionState`, não `action={publishSchedule}` direto num `<form>` (isso passaria `formData` como 1.º arg).
- **`.env` faz reload mas nem sempre re-lê server env** no dev — se puseres `RESEND_API_KEY` e continuar em mock, reinicia o `next dev` (mesma nota do §IV.6 para o Prisma).

## V.6 Estado / o que falta na Fase 6

- **6.1 concluído** (este documento). **GATE**: à espera do teu feedback sobre notificações + toasts/loading.
- **6.2** (otimização/limpeza) — por fazer: rever re-renders da grelha (memoização de células/cartões), auditar `console.log` (manter os do motor **e** o `[notifications]` do mock), remover libs/código morto, garantir mensagens de erro compreensíveis nos Server Actions em falhas de rede.
- **6.3** (deploy Vercel + BD) — por fazer: scripts de build com `prisma generate`, guia das variáveis de ambiente (Clerk + Resend + `DATABASE_URL` do provedor). O `.env` já tem os placeholders da Resend.

---
---

# Parte VI — Employees, Stores e Hours Bank (documentado 2026-07-14, código pré-existente)

> **Nota de proveniência**: ao contrário das Partes II–V, esta secção não foi escrita por quem implementou as funcionalidades. Foi escrita durante uma auditoria de documentação (2026-07-14) ao encontrar, no código-fonte atual, três superfícies inteiras — ecrã Employees, ecrã Stores e Hours Bank ("banco de horas") — que já estavam implementadas mas não tinham nenhum registo em nenhuma das Partes I–V. Não há relato de quem as construiu nem quando exatamente (o repositório só tem um commit, "Initial commit after project import"). O que se segue é uma descrição fiel do que o código faz hoje, reconstruída por leitura direta — **não** um relato de uma sessão de implementação/teste ao vivo. A verificação estática (§VI.8) foi corrida agora; não houve verificação em browser nesta auditoria.
>
> Um sinal indireto de recência: o comentário em `app/(app)/hours/page.tsx` refere-se a uma "user request 2026-07-14" — a mesma data desta auditoria — como a origem da política de RBAC do Hours Bank. É provável que estas três funcionalidades tenham sido construídas muito recentemente, na sessão imediatamente anterior a esta.

## VI.1 Ecrã Employees (`/employees`)

- **Rota**: `web/src/app/(app)/employees/page.tsx`, mesmo padrão das restantes páginas do grupo `(app)` — Server Component, `searchParams` como Promise, `getCurrentUser()` + `resolveViewStoreId()` para isolamento (não-admin fica preso à sua própria loja, ignorando `?store=`).
- **RBAC**: `canViewRoster(user, storeId)` — ADMIN em qualquer loja, MANAGER só na sua; EMPLOYEE nunca (a rota nem aparece na navegação para funcionários — `NavItem.roles: ["ADMIN", "MANAGER"]` em `mock-data.ts`). `canManageEmployee(user, employeeHomeStoreId)` decide, por empregado, se a edição é permitida.
- **Loader**: `lib/employees-data.ts::getStoreRoster(storeId)` — lista os `User` cujo `homeStoreId` é a loja, agrupados por `Rank` (mesma lógica de agrupamento "Seniors — Rank 1" / "Juniors — Rank 2" que a sidebar do Schedule Canvas usa). Só lista quem tem essa loja como casa — staff emprestado de outra loja (§6.5) não aparece aqui, aparece na roster da loja de origem.
- **UI**: `components/employees/EmployeeRoster.tsx` (lista/cartões) + `EmployeeEditorDialog.tsx` (modal client, `useTransition`, `toast` de resultado). O diálogo só mostra os campos `role`/`homeStoreId` a viewers ADMIN (`canEditRoleAndStore`); o campo `role` fica também bloqueado quando o viewer está a editar-se a si próprio. Isto é só espelho de UX — a política real está no servidor.
- **Server Action**: `updateEmployee` (`app/actions.ts:741`). Validação Zod completa (nome, email, role, rank, contractType, weeklyContractHours 1–80, maxDailyHours 1–24, homeStoreId obrigatório). Regras de autorização, por ordem:
  1. `canManageEmployee` — quem pode tocar na linha (ADMIN em qualquer loja; MANAGER só na sua).
  2. Se não é admin e tentou mudar `role` ou `homeStoreId` → rejeitado (são mudanças de privilégio/estrutura organizacional, reservadas ao ADMIN — o editor de um MANAGER nem renderiza esses campos, mas a action revalida na mesma, contra um pedido forjado).
  3. Defesa em profundidade: um MANAGER só pode manter staff dentro da sua própria loja (`canViewStore`).
  4. **Guarda anti-autolockout**: ninguém pode mudar o seu próprio `role`, nem um ADMIN.
  5. `email` é guardado com a capitalização exata submetida (não normalizado para minúsculas) — de propósito, porque `lib/auth.ts` liga a identidade Clerk a esta linha por correspondência exata de email no 1.º login; normalizar aqui podia partir essa ligação para um funcionário ainda não ligado.
  6. Email duplicado → `P2002` apanhado e traduzido (`isUniqueViolation`), nunca deixado rebentar a action.
- **Efeito no motor**: os campos editáveis aqui (rank, contractType, weeklyContractHours, maxDailyHours) só são lidos pelo motor no **próximo** Auto-Generate — não há recálculo em tempo real de um horário já gerado.

## VI.2 Ecrã Stores (`/stores`, ADMIN-only)

- **Rota**: `web/src/app/(app)/stores/page.tsx`. **Sem parâmetro de loja** — lista todas as lojas de uma vez (é o único ecrã "global"), porque é precisamente onde se cria uma loja nova. `canManageStores(user)` — **só ADMIN**; qualquer outro role vê `ForbiddenState` (defesa em profundidade — a navegação já esconde o link: `roles: ["ADMIN"]`).
- **Loader**: `lib/stores-data.ts::getStoresOverview()` — nome, horário, contagem de funcionários e de managers por loja. **Não** inclui os parâmetros de agendamento (`minStaffCapacity` etc. — esses ficam em Settings, ecrã à parte) nem o roster completo (fica em Employees) — este ecrã só é dono da **identidade** da loja (nome + horário), conforme PRD §3.1 "Criação/Edição de Lojas e Gestores".
- **UI**: `components/stores/StoresOverview.tsx` + `StoreEditorDialog.tsx` (modal client, campos `name`/`openTime`/`closeTime`, tempo em `<input type="time">`).
- **Server Actions**: `createStore` e `updateStore` (`app/actions.ts:649` e `:675`). Zod partilhado via `storeCoreFields` (nome 1–120 chars, `openTime`/`closeTime` regex `HH:mm`) + `.refine(closeAfterOpen)` — a hora de fecho tem de ser estritamente depois da hora de abertura. `createStore` arranca a loja com os defaults do schema para os parâmetros de agendamento (`minStaffCapacity` etc. — não pedidos neste formulário). `updateStore` faz `revalidatePath` em `/stores`, `/settings`, `/employees` **e** `/`, porque o nome/horário da loja aparece em todos esses ecrãs.
- Isto fecha, no código, o item do backlog informal **"o horário da loja deve ser configurável"** — já está implementado, não é mais uma ideia futura.

## VI.3 Hours Bank / Banco de Horas (`/hours`)

Ver [PROJECT_DATA.md](PROJECT_DATA.md) §4 e [PROJECT_ENGINE.md](PROJECT_ENGINE.md) para a semântica de cálculo; esta secção cobre só a integração na app.

- **Módulos puros**: `lib/hours-view.ts` (matemática, sem I/O — `buildHoursBankWeeks`, `totalHoursBank`, formatadores `formatHours`/`formatSignedHours`) + `lib/hours-data.ts` (loader server-only, só Prisma). Mesma separação já usada em `schedule-data.ts`/`schedule-view.ts`. Tem teste próprio: `lib/hours-view.test.ts`.
- **Semântica-chave** (comentário do módulo, datado "user request 2026-07-14"):
  - Só contam horários **PUBLISHED** — um DRAFT não é um compromisso e um funcionário nem o consegue ver.
  - As horas trabalhadas somam turnos publicados do utilizador em **todas** as lojas — trabalho emprestado cross-store (§6.5) credita quem o fez.
  - Uma semana só "deve" horas se a **loja de origem** (`homeStoreId`) do funcionário publicou horário nessa semana; uma semana nunca publicada pela loja de origem não gera défice nem crédito.
  - A semana corrente aparece "em curso" e fica fora do saldo confirmado até terminar; semanas futuras publicadas também não contam (nada foi trabalhado ainda).
  - **Nada disto é persistido** — recalculado a cada leitura, tal como os conflitos de turno.
- **Rota**: `web/src/app/(app)/hours/page.tsx`. Dois modos:
  - **Vista própria/drill-down** (`?user=<id>`): um EMPLOYEE fica sempre preso ao seu próprio id (`targetId = isEmployee(user) ? user.id : userParam`, ignora a URL — mesmo padrão *choke-point* de `resolveViewStoreId`). `canViewHoursBankOf(viewer, target)` é revalidado no servidor; um id inexistente e um id sem permissão devolvem o **mesmo** `ForbiddenState` — não dá para sondar ids válidos por diferença de resposta.
  - **Vista de visão geral** (sem `?user=`): MANAGER vê só a sua loja (`getHoursBankOverview([homeStoreId])`); ADMIN vê todas as lojas agrupadas (`getHoursBankOverview()`, sem filtro).
- **RBAC** (`authz.ts::canViewHoursBankOf`): todos veem o seu próprio banco; ADMIN vê qualquer um; MANAGER vê quem está homed na sua loja; EMPLOYEE nunca vê o banco de outra pessoa.
- **UI**: `components/hours/HoursBankOverview.tsx` (lojas → funcionários, saldo por pessoa) + `HoursBankDetail.tsx` (ledger semana-a-semana de uma pessoa) + `components/hours/balance-tone.ts` (mapeia saldo → cor semântica, seguindo o sistema Emerald/Amber/Rose do design system).
- Item do backlog informal parcialmente coberto: o **ledger** de banco de horas já existe; o **alerta/limite configurável** ("tentar manter o limite de horas no banco abaixo de um certo nível") ainda não — ver §1.3 de [CONTEXT_SUMMARY.md](CONTEXT_SUMMARY.md).

## VI.4 Navegação

`sideNavItems`/`bottomNavItems` (`lib/mock-data.ts`) já refletem os três ecrãs novos com `href` real e `roles` corretos:

```
Stores       → /stores    roles: ["ADMIN"]
Employees    → /employees roles: ["ADMIN", "MANAGER"]
Hours Bank   → /hours     (todos os roles)
```

**Continuam inertes** (`href="#"`), sem página construída: `Dashboard` e `Analytics` (ambos `roles: ["ADMIN", "MANAGER"]`) na side nav, e `Alerts` na bottom nav mobile. A armadilha original da §5.9 está, portanto, **parcialmente** resolvida — três dos placeholders ganharam rota real, dois continuam por fazer.

## VI.5 RBAC — extensão da matriz da Parte IV.4

`lib/authz.ts` ganhou quatro funções desde a Fase 5.3: `canManageStores`, `canViewRoster`, `canManageEmployee`, `canViewHoursBankOf`. Matriz atualizada:

| Capacidade | ADMIN | MANAGER | EMPLOYEE |
|---|---|---|---|
| Lojas visíveis (selector) | todas | só a sua | só a sua |
| Ver horário | qualquer | a sua | a sua, **só PUBLISHED** |
| Editar horário (publish/generate/move/assignGap) | qualquer | só a sua | ✗ |
| Settings da loja (parâmetros do motor) | qualquer | **só a sua** | ✗ |
| Criar/editar loja (nome, horário) — `/stores` | ✓ | ✗ | ✗ |
| Ver roster — `/employees` | qualquer loja | só a sua | ✗ |
| Editar funcionário | qualquer | só da sua loja, **sem** poder mudar `role`/`homeStoreId` | ✗ |
| Ver banco de horas de outrem | qualquer | só da sua loja | ✗ (só o próprio) |
| Submeter as suas condicionantes | ✓ | ✓ | ✓ |

## VI.6 Ficheiros (Employees + Stores + Hours Bank)

**Rotas**: `app/(app)/employees/page.tsx`, `app/(app)/stores/page.tsx`, `app/(app)/hours/page.tsx`.

**Componentes**: `components/employees/{EmployeeRoster,EmployeeEditorDialog}.tsx`, `components/stores/{StoresOverview,StoreEditorDialog}.tsx`, `components/hours/{HoursBankOverview,HoursBankDetail,balance-tone}.ts(x)`.

**Lib**: `lib/employees-data.ts`, `lib/stores-data.ts`, `lib/hours-view.ts` (+ `lib/hours-view.test.ts`), `lib/hours-data.ts`.

**`app/actions.ts`**: `createStore`, `updateStore`, `updateEmployee` (mais os helpers partilhados `storeCoreFields`/`closeAfterOpen`/`closeAfterOpenError`/`isUniqueViolation`, este último já reutilizado pelos actions de turnos).

**`lib/authz.ts`**: `canManageStores`, `canViewRoster`, `canManageEmployee`, `canViewHoursBankOf`.

**`lib/mock-data.ts`**: `href`/`roles` reais para Stores/Employees/Hours Bank nos itens de navegação.

## VI.7 Notas e armadilhas observadas

- **`email` não é normalizado para minúsculas em `updateEmployee`** — de propósito (ver §VI.1.5). Se algum dia se quiser normalizar emails à entrada, isto tem de ser coordenado com `lib/auth.ts` (ligação lazy Clerk↔User por email).
- **`Stores` é o único ecrã sem seletor de loja** — lista tudo de uma vez, porque ADMIN é o único role que lá chega e precisa de ver/criar todas. Não confundir com o padrão dos outros ecrãs (`StoreSelect` + `?store=`).
- **`updateStore` revalida quatro rotas** (`/stores`, `/settings`, `/employees`, `/`) — se se acrescentar mais um ecrã que mostre nome/horário da loja, adicionar o `revalidatePath` correspondente aqui também.
- **O banco de horas não tem tabela própria** — é 100% derivado de `Schedule.status = PUBLISHED` + `Shift`. Não criar uma tabela "ledger" sem primeiro confirmar com o utilizador que a semântica recomputada deixou de ser suficiente (ex.: por performance a grande escala).

## VI.8 Como foi verificado (nesta auditoria, 2026-07-14)

Só verificação estática — **sem teste em browser**:

```
npm test           → 4 ficheiros de teste, 55 testes, todos verdes
                      (dates.test.ts, engine.test.ts, validation.test.ts, hours-view.test.ts)
npx tsc --noEmit    → limpo
npm run lint        → limpo
```

Não foi corrido `npm run build` (seguindo a mesma cautela das Partes anteriores sobre contenção do `.next` no Windows com o `next dev` do utilizador ativo). **Recomenda-se correr `npm run build` e um teste manual em browser dos três ecrãs antes de os dar como prontos para produção** — nenhuma sessão anterior documentou tê-lo feito.

## VI.9 Estado

Employees, Stores e Hours Bank estão implementados, tipam e passam lint/testes, mas **não têm nenhuma verificação funcional documentada** (em browser ou via script `tsx`/`curl`, ao contrário de todas as outras funcionalidades neste handover). Tratar como "provavelmente funcional, por confirmar" até alguém correr esse teste manual. `Dashboard`, `Analytics` (side nav) e `Alerts` (bottom nav mobile) continuam por construir.

---
---

# Parte VII — Auto-Generate "preserve manual edits" (2026-07-14)

> Fecha o item de backlog informal "Fluxo 'começar um horário e pedir para terminar' (geração parcial/assistida)" que estava em [CONTEXT_SUMMARY.md](CONTEXT_SUMMARY.md) §1.3. **Alterou `web/src/lib/engine/`** — território proibido — mas o pedido explícito do utilizador serve de confirmação, seguindo o mesmo padrão já usado para o sinal de banco de horas (§VI e [PROJECT_ENGINE.md](PROJECT_ENGINE.md) §4). `npx tsc --noEmit`, `npm run lint` e **81 testes** (6 ficheiros, 4 novos cenários em `engine.test.ts`) confirmados limpos.

## VII.1 O pedido e a semântica escolhida

O utilizador queria: ao clicar Auto-Generate numa semana já parcialmente preenchida à mão, o sistema pergunta se quer gerar um horário novo **ou** tentar gerar um horário possível com base no que já está preenchido; se não for possível, um popup avisa e pergunta se quer gerar de novo ou continuar a editar manualmente.

A parte que exigiu uma decisão de desenho foi **o que "não é possível" significa** — o motor, por desenho (§6.4 do PRD), nunca "falha": aloca o que pode e deixa lacunas, sem nunca lançar exceção. "Deixar uma lacuna" não podia ser o gatilho (aconteceria constantemente e contradiria a filosofia documentada do motor). A solução adotada: reutilizar o **validador partilhado** já existente (`engine/validation.ts`) em vez de inventar uma checagem nova. Por construção, o motor nunca produz `overlap`/`rank2_alone`/`unavailable` a partir do zero (guardas estruturais) — logo, se um desses tipos sobrevive no resultado final quando há dados manuais semeados, só pode ter vindo desses dados e não ter sido reparável. Isso, e só isso, é "não é possível".

## VII.2 O que foi construído

- **`lib/engine/types.ts`** — novo `ExistingAssignment` (`BlockRange & { userId, rank }`) e `EngineInput.existingAssignments?: ExistingAssignment[]` (vazio por omissão — geração normal inalterada). O `rank` viaja explícito (não é procurado em `employees`) para que um turno emprestado de outra loja (§6.5) também consiga ancorar sem estar no roster desta loja.
- **`lib/engine/input-schema.ts`** — schema Zod para `existingAssignments`, com `.default([])`.
- **`lib/engine/assign.ts`** — antes do Pass A, cada `existingAssignment` é "semeado" no estado do solver: ocupa capacidade/âncora (`rank1Count`/`rank2Count`), conta para o défice de contrato, teto diário e limite de 2 visitas/dia de quem está no roster; para alguém fora do roster (emprestado), só a capacidade é contabilizada (sem `state` para mover/estender). A partir daí o Pass A só cobre o que falta. Efeito colateral desejável, não codificado explicitamente: um Rank 2 semeado sem âncora é **auto-reparado** se houver um Rank 1 livre no mesmo bloco (mesma lógica de gate estrutural §6.1 que já existia).
- **`lib/engine/index.ts`** — `runValidator` (defesa em profundidade) precisou de um ajuste: um turno emprestado nunca aparece em `result.assignments` (o motor só rastreia o seu próprio roster), por isso tinha de ser readicionado como "evidência" local (mesmo `storeId`, `ValidatorUser` sintético com `weeklyContractHours`/`maxDailyHours = Infinity` para nunca gerar um `overtime` falso) — senão um Rank 2 corretamente ancorado por alguém emprestado seria denunciado como `rank2_alone` por engano. Descoberto por um teste que falhava antes deste ajuste (ver VII.4).
- **`app/actions.ts::generateSchedule`** — ganhou `mode: "replace" | "preserve"` (form field, default `"replace"`, comportamento de `"replace"` **inalterado**). Em `"preserve"`: lê os turnos já atribuídos da semana (`userId != null`), resolve o `rank` de cada um (do roster desta loja, ou de `prisma.user` para os emprestados), monta `existingAssignments`, chama o motor. Se `result.conflicts` contém `overlap`/`rank2_alone`/`unavailable` (nunca `overtime`, que não bloqueia), devolve `{ ok:false, manualConflict:true, message }` **sem tocar na BD**. Caso contrário, persiste: o `deleteMany` só apaga lacunas + turnos do roster desta loja (`userId in userIds`) — um turno emprestado fica intocado, ao contrário de `"replace"`, que continua a apagar tudo (limitação pré-existente, não nova).
- **`components/schedule/AutoGenerateButton.tsx`** — o antigo popover de confirmação (Replace/Cancel) tornou-se um popover de 3 vias: "Keep my edits" (`mode=preserve`), "Start fresh" (`mode=replace`), "Cancel". Se o resultado tiver `manualConflict:true`, um **segundo** popover substitui o toast habitual: "Start fresh" / "Keep editing manually". `GenerateState` ganhou o campo `manualConflict?: boolean`.

## VII.3 Armadilha de React encontrada (lint, não runtime)

Abrir o segundo popover a partir do resultado da action parecia pedir um `setStep(...)` dentro do `useEffect` que já disparava o toast — mas isso viola a regra `react-hooks/set-state-in-effect` (cascading renders). A correção não é mover a chamada para dentro de um `useRef` lido durante o render (tentei — bate contra outra regra, `react-hooks/refs`, "Cannot access ref value during render"). A solução correta é o padrão oficial do React para "ajustar estado quando um valor muda", com **`useState`** (não `useRef`) a guardar o último resultado já tratado, comparado e atualizado **durante o render**, não dentro de um efeito:

```tsx
const [handledState, setHandledState] = useState<GenerateState | null>(null);
if (state && state !== handledState) {
  setHandledState(state);
  if (state.manualConflict) setStep("manualConflict");
}
```

O `useEffect` do toast continua a existir só para o efeito externo real (chamar `toast.*`), agora devolvendo cedo quando `state.manualConflict` (tratado sincronamente acima).

## VII.4 Como foi verificado

- `npx tsc --noEmit`, `npm run lint`, `npm test` — limpos (81 testes, 6 ficheiros).
- **4 cenários novos em `engine.test.ts`**: mantém uma atribuição semeada intocada e não a recobre; ancora automaticamente um Rank 2 semeado quando há Rank 1 livre; reporta `rank2_alone` quando não há nenhum Rank 1 na loja (o sinal de "não é possível"); um turno emprestado (fora de `employees`) ancora sem estar no roster — este último cenário **falhou na primeira tentativa** (validador reportava `rank2_alone` mesmo com a âncora emprestada presente) e foi o que revelou a necessidade do ajuste a `runValidator` descrito em VII.2.
- **Sem `chromium-cli`/Playwright disponível neste ambiente** (Windows, sem o binário; `npx chromium-cli` não resolve, registry sem o pacote) e com autenticação Clerk a bloquear o truque antigo de `curl` + FormData do §7 (o `next dev` do utilizador devolve `307` para `/sign-in` em pedidos não autenticados) — **não houve teste em browser real desta vez**. Em alternativa, correu-se um script `tsx` **só de leitura** (nunca escreve, não interfere com a sessão do utilizador no `next dev`) que replica exactamente a composição de `generateSchedule` (monta `EngineInput.existingAssignments` a partir de `Shift` reais, chama `generateWeekSchedule`, nunca a transação Prisma) contra os dados reais da Downtown:
  - Semana 2026-07-06 (totalmente gerada pelo motor, sem edição manual conhecida): `mode="preserve"` deu 0 conflitos duros, todas as 24 entradas semeadas sobreviveram, cobertura 100% — consistente com `mode="replace"`.
  - Semana 2026-07-13 (6 turnos, claramente editada à mão — só 5 atribuições + 1 lacuna): `mode="preserve"` **encontrou um conflito genuíno já existente nos dados**, não construído para o teste — um turno da Anna a 2026-07-17 (sexta-feira) cai dentro da sua janela de férias (quinta–sexta, dado de seed conhecido). O validador reportou `unavailable` no turno correspondente, exatamente o sinal que `app/actions.ts` usa para devolver `manualConflict:true`. Prova real (não sintética) de que a deteção funciona.
  - **Recomenda-se um teste em browser** antes de dar a funcionalidade como pronta para produção — o clique no botão, os dois popovers e o toast/errors nunca foram exercitados como o utilizador realmente os veria. Se o ambiente ganhar `chromium-cli` (ou equivalente) numa sessão futura, considerar `/run-skill-generator` para capturar o fluxo de login Clerk + o teste deste botão como skill do projeto.

## VII.5 Ficheiros

**Alterados**: `lib/engine/types.ts`, `lib/engine/input-schema.ts`, `lib/engine/assign.ts`, `lib/engine/index.ts`, `lib/engine/engine.test.ts` (+4 cenários), `app/actions.ts` (`generateSchedule`, `GenerateState`), `components/schedule/AutoGenerateButton.tsx`.

**Documentação**: [PROJECT_ENGINE.md](PROJECT_ENGINE.md) §6.1 (mecanismo completo), [CONTEXT_SUMMARY.md](CONTEXT_SUMMARY.md) §1.1/§1.3/§3 (decisão + contagens de teste corrigidas — havia uma inconsistência pré-existente entre §1.1 e §1.2, agora reconciliada em 81 testes/6 ficheiros).

## VII.6 Estado

Implementado, tipado, com 4 novos testes de motor e verificação de leitura contra dados reais (incl. um conflito genuíno encontrado, não sintético). **Falta verificação em browser** (sem ferramenta de automação disponível neste ambiente) — tratar como "logicamente verificado, por confirmar visualmente" até alguém clicar mesmo no botão.
