# PROJECT_DATA.md — Modelo de Dados

> Assume que já leste [PROJECT_CORE.md](PROJECT_CORE.md) (visão, stack, regras inquebráveis, convenção UTC-como-hora-de-parede). Para a lógica que consome estes dados (motor de escalonamento) ver [PROJECT_ENGINE.md](PROJECT_ENGINE.md).

Fonte de verdade: `web/prisma/schema.prisma`. Este documento resume a intenção de cada entidade — para os campos exatos, ler o schema diretamente.

---

## 1. Entidades Principais

### Store (Loja)
Configuração da loja, horário de funcionamento e **parâmetros do motor por loja** (decisão do utilizador 2026-07-09: estes valores dependem do nº de pessoas disponíveis e do nível de clientes de cada loja, por isso são configuráveis por loja e não constantes globais):

| Campo | Default | Significado |
|---|---|---|
| `openTime` / `closeTime` | — | `"HH:mm"`, hora local da loja, 24h |
| `minStaffCapacity` | `1.0` | Capacidade mínima (soma de pesos de Rank) exigida por bloco de 30 min fora de pico |
| `peakStaffCapacity` | `2.0` | Capacidade mínima exigida em blocos de pico (§6.3) |
| `peakTrafficRatio` | `1.5` | Um bloco é pico quando `tráfego ≥ ratio × média do tráfego DAQUELE DIA` (normalização por dia, não por semana — ver [PROJECT_ENGINE.md](PROJECT_ENGINE.md) §2) |
| `minShiftMinutes` | `240` (4h) | Duração mínima de um turno **gerado pelo motor** |
| `weatherAdjustmentEnabled` | `false` | Opt-in: liga o ajuste de staffing por previsão meteorológica ("Coastal Heuristics", `lib/weather/`) na próxima geração. Só faz sentido para lojas sensíveis ao tempo (ex. costeiras/turísticas) — não é um comportamento global |

Validação Zod (Server Action `updateStoreSettings`): `minStaffCapacity >= 0`; `peakStaffCapacity >= minStaffCapacity`; `peakTrafficRatio > 1` (um rácio ≤ 1 marcaria metade do dia como pico); `minShiftMinutes` múltiplo de 30 e ≥ 30.

Uma loja tem `employees` (1:N via `homeStoreId`), `schedules`, `shifts` e `trafficPatterns`. O trabalho cross-store ("importação" de funcionários, §6.5) **não** é uma relação direta User↔Store — acontece através de `Shift.storeId`, que efetivamente dá uma relação N:M via turnos.

### User (Utilizador/Funcionário)

| Campo | Significado |
|---|---|
| `role` | `ADMIN` \| `MANAGER` \| `EMPLOYEE` (PRD §3) \| `HR` (user decision 2026-07-16 — global role like `ADMIN`, no `homeStoreId`; first/only responsibility so far is onboarding, see [CONTEXT_SUMMARY.md](CONTEXT_SUMMARY.md)) |
| `rank` | `RANK_1` (sénior, autónomo) \| `RANK_2` (júnior, nunca sozinho — §6.1) |
| `contractType` | `FULL_TIME` \| `PART_TIME` |
| `weeklyContractHours` | Alvo de horas semanais que o motor tenta cumprir |
| `maxDailyHours` | Teto rígido de horas num único dia (default `8`) |
| `homeStoreId` | Loja de origem (nullable — um ADMIN global não precisa de loja) |
| `clerkId` | Id do Clerk (`user_...`), nullable até ao 1.º login (ligação lazy por email — ver [CONTEXT_SUMMARY.md](CONTEXT_SUMMARY.md)) |
| `locale` | Preferência de idioma (`"en"` \| `"pt-PT"`, default `"pt-PT"`) — user request 2026-07-15. Persiste a escolha entre dispositivos; um cookie (`NEXT_LOCALE`) é a fonte de verdade por dispositivo/pré-autenticação. Ver [PROJECT_CORE.md](PROJECT_CORE.md) §6 |
| `vacationDaysPerYear` | Quota anual de dias de férias remunerados, default `22` (mínimo legal em Portugal) — user decision 2026-07-16. Configurável por HR/Admin (`lib/authz.ts::canManageVacationAllowances`), ecrã `/vacation`. Só alimenta o cálculo de saldo (usados/restantes); não é um gate à submissão de um pedido |

### AvailabilityConstraint (Restrição de Disponibilidade)
Baixas médicas, férias, consultas, restrições contratuais (`ConstraintType`: `SICK_LEAVE` \| `VACATION` \| `APPOINTMENT` \| `CONTRACTUAL` \| `OTHER`). Janela `startsAt`/`endsAt`; ausências de dia inteiro cobrem `[00:00, 24:00)` na convenção UTC-como-hora-de-parede. O motor e o validador partilhado tratam qualquer sobreposição turno↔restrição como bloqueio/conflito. Continua a ser o caminho **imediato/sem aprovação** para os outros tipos de ausência — só férias passaram a ter um fluxo de aprovação (ver `VacationRequest` abaixo, user decision 2026-07-16: modelo deliberadamente separado, não uma extensão deste).

### VacationRequest (Pedido de Férias)
User decision 2026-07-16: fluxo de aprovação para férias, **separado** de `AvailabilityConstraint` (que fica reservado aos outros tipos de ausência, sempre imediatos). Estados (`VacationRequestStatus`): `PENDING` → `APPROVED` \| `REJECTED`, decidido pelo gestor da loja de origem do requerente (ou por um ADMIN, em qualquer loja) — `lib/authz.ts::canApproveVacation`. `storeId` é **denormalizado** a partir do `homeStoreId` do requerente no momento da submissão (mesmo padrão do `Shift.storeId`), para a aprovação ficar imune a uma mudança posterior de loja. Só um pedido `APPROVED` tem efeito operacional: é lido como restrição bloqueante (mesma forma `ValidatorConstraint` que a `AvailabilityConstraint` alimenta) por `lib/vacation-data.ts::getApprovedVacationConstraints`, injetado tanto no motor (`app/actions.ts::generateSchedule`) como no validador de leitura (`lib/schedule-data.ts`) — `PENDING`/`REJECTED` nunca bloqueiam. Um utilizador sem `homeStoreId` não consegue submeter (o ecrã `/vacation` mostra um aviso com um seletor de loja — `setMyHomeStoreForVacation`, que só funciona enquanto a loja de origem ainda está a `null`; mudar a loja de alguém já atribuído continua a ser exclusivo do ADMIN/MANAGER via `updateEmployee`).

### TrafficPattern (Padrão de Afluência)
Ingestão de fluxo histórico de clientes em JSON — ver §3 abaixo para o formato exato. Só um padrão `isActive = true` por loja alimenta a geração; padrões antigos ficam como histórico (`effectiveFrom`).

Dois transformadores puros produzem uma variante deste padrão **só em memória**, dentro de `generateSchedule` (`app/actions.ts`), antes de chamar o motor — nunca escrevem de volta na tabela: a troca de curva num feriado (`lib/holidays.ts::applyHolidayTraffic`, reusa a curva de Sábado da própria loja) e o ajuste por previsão meteorológica (`lib/weather/modifiers.ts::applyWeatherModifiers`, opt-in via `Store.weatherAdjustmentEnabled` acima). O `TrafficPattern.data` histórico mantém-se sempre imaculado.

### Schedule (Horário Semanal)
Agregador por loja + semana (`weekStart`, segunda-feira, `@db.Date`). Estado `DRAFT` \| `PUBLISHED` (`publishedAt` quando publicado). **Uma loja só pode ter um `Schedule` por semana** (`@@unique([storeId, weekStart])`).

### Shift (Turno)
Entidade de tempo que liga `User` e `Store` dentro de um `Schedule`.

| Campo | Significado |
|---|---|
| `userId` | **Nullable.** Um turno com `userId = null` é uma **lacuna** (§6.4) — demanda por preencher, não uma pessoa |
| `storeId` | **Denormalizado** a partir de `Schedule.store`, precisamente para que a verificação de sobreposição cross-store (§6.5) seja uma única query indexada em `(userId, startsAt)` sem precisar de atravessar `Schedule` |
| `@@unique([userId, startsAt, endsAt])` | Bloqueia fisicamente o mesmo funcionário ter o mesmo slot exato duas vezes. **Nota Postgres**: `NULL` não colide num índice único — logo lacunas podem duplicar-se à vontade; por isso tanto o `seed` como o motor fazem sempre `deleteMany` + `createMany` numa transação, nunca `upsert` |

O DB **não** representa: pesos de Rank, a regra "Rank 2 nunca sozinho", o limite de 2 deslocações/dia, nem os mínimos de staffing derivados do `TrafficPattern` — essa lógica de negócio vive inteiramente na camada de aplicação (motor + validador), não como constraint de base de dados. Isto está documentado explicitamente no cabeçalho do `schema.prisma`.

---

## 2. Lógica de Pesos (Ranks)

Definida em `web/src/lib/engine/config.ts`:

```ts
RANK_WEIGHTS = { RANK_1: 1.0, RANK_2: 0.5 }
```

- A **capacidade coberta** de um bloco de 30 min é a soma ponderada de quem lá está: `nº Rank1 × 1.0 + nº Rank2 × 0.5`.
- **Exceção estrutural**: se não houver **nenhum** Rank 1 presente no bloco, a capacidade efetiva desse bloco é **zero**, mesmo que haja Rank 2 presentes — um Rank 2 sozinho não conta como cobertura (§6.1). Isto está implementado como invariante mantido pelo motor (nunca cria esse estado), não como um `if` de correção a posteriori.
- Estes pesos definem quanto de `minStaffCapacity`/`peakStaffCapacity` (definidos por loja) é necessário: p.ex. `minStaffCapacity = 1.0` é satisfeito por 1 Rank 1, ou por 2 Rank 2 **desde que** um deles seja também Rank 1 (o que é impossível — logo, na prática, qualquer cobertura mínima exige pelo menos 1 Rank 1 presente).

---

## 3. Formato de Ingestão do JSON de Fluxo de Clientes

Schema Zod canónico (`web/src/lib/validation/traffic-pattern.ts`), validado tanto na fronteira de API como recomputado defensivamente ao ler da BD:

```ts
{
  version: 1,                          // literal — mantém o endpoint de ingestão futuro (PRD §7) compatível
  unit: "customers_per_half_hour",     // literal
  days: number[7][48]                  // days[0] = segunda-feira; days[d][b] = clientes no bloco b (30 min) do dia d
}
```

- **7 dias × 48 blocos de 30 min**, cobrindo as 24h do dia (blocos fora do horário de abertura são simplesmente ignorados pelo motor — o payload não precisa de normalização por loja).
- Guardado no campo `Json` de `TrafficPattern.data`.
- **Parse resiliente na leitura**: `parseTrafficPattern(data)` faz `safeParse`; um payload inválido é registado em log (`console.warn`) e tratado como "sem padrão de tráfego" — o motor recorre ao *fallback* de staffing base (`minStaffCapacity` em todos os blocos abertos) em vez de rebentar a geração.
- **Deteção de pico é relativa, por dia** (ver [PROJECT_ENGINE.md](PROJECT_ENGINE.md) §2) — o JSON ingerido não precisa de marcar picos explicitamente; é o motor que os deduz.

---

## 4. Dados Derivados (Não Persistidos)

Dois conjuntos de informação importantes **não existem como tabelas** — são sempre recomputados na leitura, a partir dos dados brutos acima:

1. **Conflitos de turno** (`overlap`, `overtime`, `rank2_alone`, `unavailable`, mais o conflito só-de-UI `too_many_shifts`) — ver [PROJECT_ENGINE.md](PROJECT_ENGINE.md) §4.
2. **Banco de horas** (`lib/hours-view.ts` + `lib/hours-data.ts`) — ledger semanal de horas trabalhadas vs. contratadas por funcionário, calculado só a partir de `Schedule.status = PUBLISHED`:
   - Uma semana só "deve" horas (`expectedHours = weeklyContractHours`) se a loja de origem (`homeStoreId`) do funcionário **publicou** um `Schedule` para essa semana.
   - As horas trabalhadas somam turnos publicados em **todas** as lojas (trabalho emprestado cross-store credita quem o fez, não a loja de origem).
   - A semana corrente aparece como "em curso" e fica fora do saldo confirmado até terminar.
   - Nenhum destes números tem uma tabela própria — recalcular sempre, nunca assumir que existe um "ledger" gravado na BD.
