# Handover — Fase 3 concluída → Fase 4 (Interatividade UI)

> Documento de transferência de contexto. Escrito no fim da Fase 3 (motor de horários) para o agente que vai executar a Fase 4 (drag-and-drop, empréstimo multi-loja, configuração paramétrica).
>
> **Lê o `prd_agentic_architect_pastelaria_2.md` primeiro** — é a fonte das regras de negócio. Este documento cobre só o que o PRD não diz: o que já existe, como está construído, e as armadilhas concretas que vais encontrar.

---

## 1. Estado atual num parágrafo

O projeto Next.js vive em `web/`. A base de dados (Prisma 7 + PostgreSQL) está provisionada e populada; a UI lê dados reais e renderiza-os no *Schedule Canvas*; o botão **Publish** e o botão **Auto-Generate** são Server Actions funcionais. O motor de horários (`web/src/lib/engine/`) gera semanas completas respeitando todas as regras inquebráveis do PRD e persiste as lacunas como turnos não atribuídos. **47 testes verdes**, `npm run build` limpo, ESLint limpo, `tsc --noEmit` limpo.

O que **não** existe: qualquer interatividade de edição. Não há drag-and-drop, os `ShiftCard` não são arrastáveis, o `EmptySlotButton` (o `+` que aparece em hover) é inerte, e a linha âmbar "Unassigned" é apenas visual. Não há ecrã de Settings nem qualquer rota além de `/`. Não há autenticação (Fase 5, fora do teu âmbito).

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
Só dois componentes são `'use client'`: `StoreSelect.tsx` e `AutoGenerateButton.tsx`. Tudo o resto é Server Component. **O cliente Prisma gerado usa builtins `node:*`** — se for importado (mesmo transitivamente) por um componente cliente, o build parte. Os únicos módulos que tocam no Prisma são `lib/db.ts`, `lib/schedule-data.ts` e `app/actions.ts`.

### Ficheiros que interessam

| Ficheiro | O que faz |
|---|---|
| `web/src/app/page.tsx` | Única rota (`/`). Server Component `async`; faz `await props.searchParams`; resolve loja/semana; chama o loader; renderiza `TopToolbar` + `EmployeeSidebar` + `ScheduleGrid`. Estado vive no URL: `/?store=<id>&week=<YYYY-MM-DD segunda-feira>`. |
| `web/src/app/actions.ts` | `'use server'`. `publishSchedule(formData)` e `generateSchedule(prevState, formData)`. Padrão: validar com Zod → Prisma → `revalidatePath("/")`. |
| `web/src/lib/db.ts` | Singleton PrismaClient (adapter `PrismaPg`, cache em `globalThis` para o HMR). |
| `web/src/lib/dates.ts` | **A única fábrica de datas do projeto.** Ver §4. |
| `web/src/lib/schedule-data.ts` | Loader server-only: `getStores()`, `getScheduleData(storeId, weekStart, stores)`. Faz as queries e delega a modelação. **Nunca escreve na leitura.** |
| `web/src/lib/schedule-view.ts` | Mapper puro: linhas Prisma → view models de `types.ts`. Aqui é que se derivam `dayIndex`, `timeRange`, `tone`, `conflict`, `assignedHours`, e os grupos por Rank. Exporta `UNASSIGNED_ROW_ID = "unassigned"`. |
| `web/src/lib/types.ts` | View types (`Shift`, `Employee`, `EmployeeGroup`, `ScheduleViewModel`, `ConflictType`, …). |
| `web/src/lib/engine/validation.ts` | **Validador puro partilhado.** Recalcula conflitos a cada leitura (nada é persistido). Usado pelo caminho de leitura *e* pelo motor. Vais precisar dele na tarefa 4.2 — ver §5.6. |
| `web/src/lib/engine/` (restante) | O motor. **Território proibido** — ver §5.1. |
| `web/src/components/schedule/ScheduleGrid.tsx` | O canvas. Agrupa turnos em `Map<"employeeId:dayIndex", Shift[]>`; até 2 cartões empilhados por célula (turnos repartidos); linha "Unassigned" no fim, com chave `unassigned:${dayIndex}`. |
| `web/src/components/schedule/EmployeeSidebar.tsx` / `EmployeeRow.tsx` | Coluna esquerda. Barras de horas atribuídas vs contratadas; fica vermelha em overtime. Tem um bloco "UNASSIGNED" alinhado com a linha da grelha. |
| `web/src/components/schedule/ShiftCard.tsx` | O cartão. Prop `compact` para células com 2 turnos. Tons: `primary`, `tertiary`, `error` (conflito), `warning` (lacuna). |
| `web/src/components/schedule/ConflictIndicator.tsx` | Badge vermelho com ícone por tipo de conflito e `title` com a mensagem. |
| `web/src/components/schedule/EmptySlotButton.tsx` | O `+` tracejado em hover. **Inerte** — é o teu drop target natural. |
| `web/prisma/schema.prisma` | Modelo de dados. |
| `web/prisma/seed.ts` | Dados de demonstração. |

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
