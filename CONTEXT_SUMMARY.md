# CONTEXT_SUMMARY.md — Resumo Executivo

> Assume que já leste [PROJECT_CORE.md](PROJECT_CORE.md), [PROJECT_DATA.md](PROJECT_DATA.md) e [PROJECT_ENGINE.md](PROJECT_ENGINE.md). Este documento é o ponto de entrada para "onde estamos" — estado atual, mapa de pastas e decisões que não devem ser revertidas sem confirmação explícita do utilizador.

---

## 1. Estado Atual do Projeto

> ⚠️ **Nota de exatidão**: `HANDOVER_FASE4.md` (o handover de contexto detalhado, com armadilhas técnicas) foi escrito por fases e a sua última atualização documentada é a **Fase 6.1** (2026-07-11). Ao inspecionar o código-fonte atual (2026-07-14), existem funcionalidades adicionais **já implementadas mas não documentadas nesse handover**: os ecrãs de Employees e Stores (admin) e a funcionalidade de **Banco de Horas**. Este documento reflete o estado real do código, não apenas o que o handover descreve.

### 1.1. Fases concluídas (verificado no código)
- **Fase 1–3**: base Next.js, modelo de dados, motor de escalonamento (CSP) — intacto e coberto por 18 cenários de teste.
- **Fase 4** (4.1 drag-and-drop, 4.2 empréstimo multi-loja, 4.3 configuração paramétrica de loja): completa.
- **Fase 5** (5.1 autenticação Clerk + sync lazy por email, 5.2 proteção de rotas via `proxy.ts`, 5.3 RBAC + isolamento por loja + self-service de disponibilidade do funcionário): completa.
- **Fase 6.1** (notificações por email — Resend via `fetch`, modo mock por omissão — e feedback visual unificado em toasts `sonner`): completa.
- **Funcionalidades adicionais presentes no código, além do que o handover documenta**:
  - **Ecrã Employees** (`/employees`, `EmployeeRoster.tsx` + `EmployeeEditorDialog.tsx`, loader `employees-data.ts`, action `updateEmployee`) — roster por loja, agrupado por Rank, RBAC via `authz.ts::canManageEmployee`/`canViewRoster`.
  - **Ecrã Stores** (`/stores`, `StoresOverview.tsx` + `StoreEditorDialog.tsx`, loader `stores-data.ts`, actions `createStore`/`updateStore`) — **admin-only** (`canManageStores`), cria/edita lojas incl. `openTime`/`closeTime`. Isto satisfaz o item do roadmap "horário da loja configurável".
  - **Banco de Horas** (`/hours`, `HoursBankOverview.tsx` + `HoursBankDetail.tsx`, `lib/hours-view.ts` + `lib/hours-data.ts`) — ledger semanal (trabalhado vs. contratado) por funcionário, **não persistido**, calculado só a partir de horários **PUBLISHED** (ver [PROJECT_DATA.md](PROJECT_DATA.md) §4). RBAC via `authz.ts::canViewHoursBankOf`.
  - **Feriados** (painel "Holidays" em `/settings`, `HolidaysPanel.tsx`, loader `lib/holidays-data.ts`, actions `createHoliday`/`deleteHoliday`) — user decision 2026-07-14: um feriado deve exigir staffing "como um dia de fim de semana". Novo modelo `Holiday` (`storeId` nullable = global/nacional; não-nulo = extra por loja, ex. feriado municipal; `recurring` = repete todos os anos por dia/mês, para feriados móveis como a Páscoa reintroduz-se a data manualmente todos os anos). Lógica pura em `lib/holidays.ts` (`isHoliday`, `holidayDayIndexes`, `applyHolidayTraffic`) — **não mexe em `lib/engine/`**: o motor já deriva o staffing inteiramente dos dados de tráfego por dia (não há regra de "fim de semana" codificada), por isso `generateSchedule` troca, antes de chamar o motor, a linha de tráfego do dia feriado pela linha de Sábado da própria loja. RBAC via `authz.ts::canManageHolidays` (ADMIN gere feriados globais; MANAGER só os da sua loja). Verificado com scripts `tsx` contra a BD real (ver histórico da sessão): a capacidade exigida no dia feriado passa a bater certo com a de Sábado.
  - **Sinal de banco de horas no motor** (user request 2026-07-14, semântica agora definida — era item em aberto neste documento): `EngineEmployee.hoursBankBalance` + peso `HOURS_BANK_BALANCE` (15, desempate suave) em `lib/engine/score.ts`/`config.ts`, aplicado tanto na pontuação normal (Pass A) como na ordem de "fill-to-contract" (Pass B, `assign.ts::fillPriority`) — ver [PROJECT_ENGINE.md](PROJECT_ENGINE.md) §4. O saldo confirmado (`lib/hours-view.ts::totalHoursBank`) é calculado por `lib/hours-data.ts::getHoursBankBalances` e injetado pelo chamador (`app/actions.ts::generateSchedule`) — o motor continua puro/sem I/O. **Alterou `lib/engine/`** (com confirmação explícita do utilizador): `types.ts`, `input-schema.ts`, `config.ts`, `score.ts`, `assign.ts`; 2 novos cenários em `engine.test.ts`. Só entre candidatos já legais — nunca troca rank/continuidade/défice de contrato.
  - **HR role + Onboarding screen** (user request 2026-07-16 — first step of a new user type with "várias responsabilidades", starting with onboarding only): new `UserRole.HR` value, **global scope** (no `homeStoreId`, like `ADMIN`) — user decision, since HR operates across the whole network, not one store. New `/onboarding` route (`app/(app)/onboarding/page.tsx` + `components/onboarding/OnboardingForm.tsx`), visible in `SideNavBar` to `ADMIN`/`HR` only (`lib/mock-data.ts::sideNavItems`), backed by a new `createEmployee` Server Action (`app/actions.ts`) — the **create** counterpart to the existing `updateEmployee` **edit** action. RBAC lives in one new function, `lib/authz.ts::rolesAssignableBy(user)`: `ADMIN` → all 4 roles; `HR` → `EMPLOYEE`/`MANAGER` only (never `ADMIN`/`HR` — no self-service privilege escalation); anyone else → `[]` (`canOnboardEmployees` = that list being non-empty). Both the form's role `<select>` and the action's server-side re-check read from this single function — the client's role list is never trusted on its own. User decision 2026-07-16: onboarding **only** creates the pre-provisioned `User` row (no Clerk invite call) — the new hire links to their Clerk identity lazily by email on first sign-in, identical to every other seeded employee (`lib/auth.ts`); this was an explicit choice against also sending a welcome email in this first iteration. The home-store field is required only when the chosen role is `EMPLOYEE`/`MANAGER` (schedulable staff); for `ADMIN`/`HR` the action forces `homeStoreId: null` server-side regardless of what the client sends (defense in depth, mirrors how `updateEmployee` already forces role/store fields for non-admins). Widened as a consequence: `Role`/`NavKey` (`lib/types.ts`), `UserRole` enum (`schema.prisma`), `updateEmployee`'s role enum + `EmployeeEditorDialog`'s `ROLE_VALUES` (so an `ADMIN` can also promote/demote an existing roster row to/from `HR` via the pre-existing edit dialog, not just via onboarding) — no other RBAC function (`canManageEmployee`, `canViewRoster`, `canEditSchedule`, etc.) special-cases `HR`; it simply falls through to `false` there today, so HR has **no** access to schedules/roster-editing/stores/holidays/settings unless explicitly extended later. Seeded a demo `HR` account (`hr@artisanbakeworks.test`, id `user-hr-central`) alongside the existing ADMIN/MANAGER test accounts. **Not yet browser-verified**: Clerk's sign-up flow is gated by a Cloudflare Turnstile challenge that blocks headless-browser automation (tried via a temporary `+clerk_test` test account, cleaned up afterward) — `tsc`/`lint`/`vitest` (85 tests) are clean, but a real click-through (sign in as ADMIN or the seeded HR account, visit `/onboarding`, submit the form) is still outstanding.
  - **Pedidos de férias com aprovação** (user request 2026-07-16 — ecrã do gestor de loja para aprovar dias de férias pendentes, o funcionário consultar os seus pedidos submetidos e o respetivo estado, HR/Admin configurarem a quota anual de cada funcionário, e um aviso quando o funcionário não tem loja atribuída): novo ecrã `/vacation` (`app/(app)/vacation/page.tsx`), um único route cujo conteúdo se adapta ao papel do utilizador (mesmo padrão do `/hours`) — visível a todos no nav (`lib/mock-data.ts`, sem restrição de `roles`, ícone `beach_access`). Novo modelo `VacationRequest` **deliberadamente separado** de `AvailabilityConstraint` (decisão explícita do utilizador entre as opções apresentadas): `PENDING → APPROVED/REJECTED`, `storeId` denormalizado do `homeStoreId` do requerente no momento da submissão (mesmo padrão do `Shift.storeId`) — ver [PROJECT_DATA.md](PROJECT_DATA.md) para o modelo completo. Novo `User.vacationDaysPerYear` (default `22`, quota anual configurável só por HR/Admin — decisão explícita do utilizador: "quota anual", não gestão manual de períodos). RBAC nova em `lib/authz.ts`: `canApproveVacation` (ADMIN qualquer loja; MANAGER só a sua) e `canManageVacationAllowances` (ADMIN/HR, global). Loader `lib/vacation-data.ts` (Prisma boundary, como os outros `*-data.ts`) inclui `getApprovedVacationConstraints`, reutilizado tanto por `app/actions.ts::generateSchedule` (input do motor) como por `lib/schedule-data.ts` (validador de leitura) — só um pedido `APPROVED` bloqueia o escalonamento, `lib/engine/` continua intocado (mesmo padrão do banco de horas/feriados/meteorologia: o motor recebe o sinal já calculado pelo chamador). Terceira decisão explícita do utilizador: um funcionário sem `homeStoreId` vê um aviso com seletor de loja inline (`components/vacation/NoStoreNotice.tsx` + nova ação `setMyHomeStoreForVacation`, propositadamente restrita a só funcionar enquanto a loja de origem ainda é `null` — reatribuir alguém já colocado continua reservado ao ADMIN/MANAGER via `updateEmployee`, para não abrir uma porta lateral a essa RBAC). Componentes novos em `components/vacation/`: `VacationRequestForm` (self-service + saldo usados/restantes do ano corrente), `NoStoreNotice`, `PendingApprovals` (fila do gestor/admin), `AllowancesPanel` (quota HR/Admin). Seed idempotente com 2 pedidos de demonstração (`vacation-carlos-pending`, `vacation-mike-approved`), datados fora da semana corrente para não perturbar o cenário de conflito já existente da Anna Lee. Verificado: `tsc --noEmit`, `npm run lint` e os 85 testes existentes continuam limpos; `npm run build` (produção, motor Turbopack) compila `/vacation` com sucesso, confirmando não haver violação de fronteira Server→Client Component nem erro de bundling. **Não verificado por browser real**: o mesmo bloqueio de Turnstile/Clerk já documentado acima (Employees/Stores/Hours) impediu um clique-a-clique autenticado nesta sessão também.
  - **Auto-Generate "preserve manual edits"** (user request 2026-07-14 — fechou o item de backlog "geração parcial/assistida" antes listado em §1.3): `generateSchedule` (`app/actions.ts`) ganhou `mode: "replace" | "preserve"`. Em `"preserve"`, os turnos já atribuídos na semana são convertidos em `EngineInput.existingAssignments` e o motor constrói à volta deles em vez de apagar tudo — ver [PROJECT_ENGINE.md](PROJECT_ENGINE.md) §6.1 para o mecanismo completo (semear o solver, deteção de "não é possível" via reutilização do validador partilhado, o caso de turnos emprestados de outra loja). **Alterou `lib/engine/`** (com confirmação explícita do utilizador, mesmo padrão do item acima): `types.ts` (`ExistingAssignment`), `input-schema.ts`, `assign.ts` (seeding), `index.ts` (`runValidator` passou a incluir turnos emprestados como evidência). `AutoGenerateButton.tsx` ganhou um popover de 3 vias ("Keep my edits" / "Start fresh" / "Cancel") e um segundo popover quando `manualConflict: true` ("Start fresh" / "Keep editing manually") — nada é escrito na BD nesse caso. 4 novos cenários em `engine.test.ts`. Verificado com um script `tsx` **só de leitura** contra a BD real (sem tocar no `next dev` do utilizador): confirmou que turnos previamente atribuídos sobrevivem em `mode="preserve"`, e — sem ser preciso construir um caso sintético — encontrou um conflito genuíno já existente nos dados de demonstração (turno da Anna colocado manualmente a 2026-07-17, dentro das suas férias) que o novo caminho de deteção sinalizou corretamente.

### 1.2. Verificação de qualidade
`npx tsc --noEmit`, `npm run lint` e `npm test` (**81 testes, 6 ficheiros** — `dates.test.ts` (19), `engine.test.ts` (24), `validation.test.ts` (14), `hours-view.test.ts` (8), `holidays.test.ts` (9), `weather/modifiers.test.ts` (7)) confirmados limpos em 2026-07-14. `npm run build` **não** foi corrido (cautela documentada: contenção do `.next` no Windows com o `next dev` do utilizador ativo — ver §4). Employees, Stores e Hours Bank passam nesta verificação estática mas **não têm nenhuma verificação funcional (browser/script) documentada** — ver `HANDOVER_FASE4.md` Parte VI.8. Tratar como "provavelmente funcional, por confirmar" até haver esse teste manual.

### 1.3. Pendente / Não iniciado
- **Fase 6.2** (otimização/limpeza): rever re-renders da grelha, auditar `console.log`, remover código morto.
- **Fase 6.3** (deploy Vercel + BD gerida de produção): scripts de build com `prisma generate`, baseline de migrações versionadas (hoje só `db push`), chaves de produção Clerk, `RESEND_API_KEY` real + domínio verificado.
- **App mobile React Native/Expo** (PRD §2): não construída — funcionários usam a Web App responsiva.
- Itens do backlog informal (`future_implementations`, texto do utilizador, não formalizados em PRD):
  - Alerta/limite configurável sobre o saldo do banco de horas (o ledger existe; o "manter abaixo de um certo nível" ainda não).
  - Relatório mensal por email (detalhado por loja + por funcionário, com coluna por loja).
  - Folga semanal garantida por funcionário (o motor não impõe isto hoje).
  - Pedido de folga num dia específico por parte do funcionário.
  - Outras responsabilidades do role HR além do onboarding (user request 2026-07-16 mencionou "várias responsabilidades" — só a criação de utilizadores foi pedida/implementada até agora; o resto fica por definir).

---

## 2. Estrutura de Pastas Chave

```
/ (raiz do repo)                    — documentação e ativos de design apenas
├── PROJECT_CORE.md / PROJECT_DATA.md / PROJECT_ENGINE.md / CONTEXT_SUMMARY.md
├── HANDOVER_FASE4.md               — histórico detalhado por fase, armadilhas técnicas (ver §5 aqui para as mais relevantes)
├── SETUP.md                        — checklist "clone → dev a correr"
├── DESIGN.md                       — design system "Artisanal Operations" (cores, tipografia, componentes)
├── prd_agentic_architect_pastelaria_2.md  — PRD original, fonte das regras de negócio
└── web/                            — TODO o código vive aqui
    ├── prisma/schema.prisma        — modelo de dados (ver PROJECT_DATA.md)
    ├── prisma/seed.ts              — dados de demonstração idempotentes
    └── src/
        ├── app/
        │   ├── (app)/              — rotas autenticadas com chrome de navegação (page, settings, employees, onboarding, stores, hours, availability, vacation)
        │   ├── sign-in/ sign-up/   — páginas Clerk, SEM chrome de navegação
        │   ├── actions.ts          — TODAS as Server Actions ('use server')
        │   └── layout.tsx          — ClerkProvider + <Toaster>
        ├── components/
        │   ├── schedule/           — Schedule Canvas: ScheduleGrid (client, DnD), ShiftCard, GapPopover, ConflictIndicator, PublishButton, AutoGenerateButton
        │   ├── employees/ onboarding/ stores/ settings/ availability/ hours/ vacation/  — um módulo de componentes por ecrã (settings/HolidaysPanel.tsx)
        │   └── layout/             — AppShell, SideNavBar, MobileTopNavBar, MobileBottomNavBar
        └── lib/
            ├── engine/             — ⛔ motor CSP, território proibido (ver PROJECT_ENGINE.md)
            ├── dates.ts            — ÚNICA fábrica de datas do projeto (UTC-como-hora-de-parede)
            ├── db.ts               — singleton PrismaClient
            ├── auth.ts / authz.ts  — sync Clerk↔User + política RBAC/isolamento por loja
            ├── schedule-data.ts / schedule-view.ts   — loader + mapper do Schedule Canvas
            ├── employees-data.ts / stores-data.ts / hours-data.ts / availability-data.ts / settings-data.ts / holidays-data.ts / vacation-data.ts  — loaders server-only por ecrã
            ├── hours-view.ts       — matemática pura do banco de horas
            ├── holidays.ts         — matemática pura de feriados (matching + troca de curva de tráfego), fora do motor
            ├── eligibility.ts      — elegibilidade de lacunas (local + cross-store)
            ├── shift-limits.ts     — deteção do 3.º turno diário (fora do motor)
            └── notifications.ts    — envio de email (Resend via fetch), best-effort
```

Módulos que tocam Prisma diretamente (a única fronteira que pode importar `@/generated/prisma`): `lib/db.ts`, `lib/schedule-data.ts`, `lib/settings-data.ts`, `lib/employees-data.ts`, `lib/stores-data.ts`, `lib/hours-data.ts`, `lib/availability-data.ts`, `lib/holidays-data.ts`, `lib/vacation-data.ts`, `app/actions.ts`. Nenhum outro módulo — e nenhum Client Component — deve importar o cliente Prisma gerado.

---

## 3. Decisões Arquiteturais que NÃO devem ser revertidas

| Decisão | Porquê | Onde está |
|---|---|---|
| **Motor de horários é local, puro e determinístico** — sem chamada a IA/ML externa | Testabilidade determinística (18 cenários), sem dependência de rede/latência/custo de terceiros na geração | `lib/engine/` |
| **UTC como hora de parede** para todas as `DateTime` | Elimina bugs de fuso/DST no Node em Windows; alinha com `@db.Date` do Prisma | `lib/dates.ts` |
| **Conflitos e banco de horas nunca são persistidos** — sempre recalculados na leitura | Garante que a UI nunca mostra estado desatualizado; edições manuais e republicações nunca desincronizam um "ledger" gravado | `engine/validation.ts`, `lib/hours-view.ts` |
| **`engine/` é território proibido**; `engine/validation.ts` pode ser lido/importado mas não alterado sem aprovação | Os testes do motor são a rede de segurança; regressões aqui são caras | Instrução explícita do utilizador, repetida em `HANDOVER_FASE4.md` §5.1 |
| **DnD muda só funcionário (linha) / dia (coluna)** — a hora de um turno edita-se por popover, não por arrasto; a grelha não tem eixo temporal | Decisão explícita do utilizador (2026-07-11) para manter a grelha do protótipo Stitch (funcionários × dias) em vez de redesenhar para um eixo de blocos de 30 min | `HANDOVER_FASE4.md` Parte II.1 |
| **3.º turno diário é assinalado, não bloqueado** (`too_many_shifts`, fora do `ConflictType` do motor) | O motor nunca gera um 3.º turno; uma edição manual pode — decisão do utilizador é avisar, não impedir (§6.4: o gestor resolve manualmente) | `lib/shift-limits.ts` |
| **Auto-Generate pede confirmação** antes de substituir uma semana DRAFT que já tem turnos; recusa semanas PUBLISHED | Protege edições manuais de serem apagadas silenciosamente | `app/actions.ts::generateSchedule` |
| **Auto-Generate oferece "preserve" além de "replace"** — `mode="preserve"` semeia o motor com os turnos já atribuídos (`EngineInput.existingAssignments`) em vez de apagar tudo; "não é possível" é detetado reutilizando o validador partilhado (nunca uma checagem nova) e não escreve nada na BD | Fechou o backlog "geração parcial/assistida" (2026-07-14); reaproveita o validador em vez de duplicar lógica de deteção de conflitos | `lib/engine/assign.ts` (seeding), `lib/engine/index.ts` (`runValidator` inclui turnos emprestados como evidência), `app/actions.ts::generateSchedule`, `components/schedule/AutoGenerateButton.tsx` — ver [PROJECT_ENGINE.md](PROJECT_ENGINE.md) §6.1 |
| **Resolver uma lacuna é sempre `update`, nunca `create`** | Um `create` perderia o `scheduleId` correto e duplicaria a linha; `NULL` não colide no índice único do Postgres | `HANDOVER_FASE4.md` §5.5 |
| **Nunca passar uma função como prop de Server Component → Client Component** | Funções não são serializáveis através da fronteira RSC; só falha em runtime (`next dev`), nunca no `tsc`/`build` | `HANDOVER_FASE4.md` Parte III.2 (armadilha real já encontrada) |
| **Notificações são best-effort** — falha de rede/chave nunca reverte um Publish já commitado na BD | O Publish já persistiu; falhar a notificação depois não deve simular uma falha de negócio que não aconteceu | `lib/notifications.ts` |
| **Modo mock de notificações por omissão** (sem `RESEND_API_KEY`) — regista no `console.info` do servidor em vez de enviar | Permite testar o disparo do Publish sem serviço externo configurado; log intencional, não remover em limpeza | `lib/notifications.ts` |
| **Autorização nunca confia num `userId`/`storeId` vindo do input** — usa sempre `getCurrentUser()` + `authz.ts` | `proxy.ts` só garante autenticação; a autorização (role + loja) é responsabilidade de cada page/action | `lib/authz.ts`, repetido em todas as Server Actions |
| **`proxy.ts` é o nome correto de `middleware.ts`** nesta versão do Next.js (16.2.10) | Breaking change da framework — não recriar `middleware.ts` | `web/src/proxy.ts` |
| **Feriado = tratado como fim de semana via troca da curva de tráfego** (reusa o Sábado da própria loja), não via um novo parâmetro/constante de loja | O motor não tem regra de "fim de semana" — o staffing mais alto ao fim de semana vem inteiramente dos dados de `TrafficPattern`; um feriado replica esse mecanismo em vez de inventar um caminho paralelo. `lib/engine/` fica intacto — a troca acontece em `generateSchedule` antes de chamar o motor | `lib/holidays.ts`, `app/actions.ts::generateSchedule` |

---

## 4. Armadilhas de Ambiente Mais Relevantes

(Lista completa em `HANDOVER_FASE4.md` e `SETUP.md` — aqui só as que mais custam tempo.)

- **Node pode não estar no PATH** em shells de agente no Windows — prefixar cada sessão.
- **`prisma migrate dev` não funciona** contra o servidor local (Prisma Dev/PGlite) — usar sempre `npm run db:push` + `npx prisma generate`. Sem migrações versionadas ainda.
- **Registry npm por vezes bloqueado** (TLS reset) — instalar via `--registry https://registry.yarnpkg.com` quando necessário; nunca usar `--legacy-peer-deps` silenciosamente se houver conflito real.
- **Um único `next dev` do utilizador corre em `:3000`** — não arrancar um segundo (o Next 16 deteta e aborta). Não correr `npm run build` com o `dev` ativo (contenção do `.next` no Windows).
- **`.next` copiado de outra máquina/caminho** faz o Turbopack rebentar em runtime — apagar e reiniciar se o repo foi copiado em vez de clonado.
- **Reiniciar o `next dev`** depois de `prisma generate` (schema novo) ou de mudar `RESEND_API_KEY` — singletons em `globalThis` não são invalidados por HMR.
