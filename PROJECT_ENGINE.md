# PROJECT_ENGINE.md — Motor de Satisfação de Restrições

> Assume que já leste [PROJECT_CORE.md](PROJECT_CORE.md) (regras inquebráveis) e [PROJECT_DATA.md](PROJECT_DATA.md) (schema, pesos de Rank, formato do JSON de tráfego). Este documento cobre exclusivamente `web/src/lib/engine/`.

> ⛔ **`web/src/lib/engine/` é território proibido para alterações não solicitadas.** Os 24 cenários de teste do motor (`engine.test.ts` — 18 originais + 2 do sinal de banco de horas + 4 novos de `existingAssignments`) são a rede de segurança de que o motor não regride. Qualquer alteração aqui exige confirmação explícita do utilizador. `engine/validation.ts` é a única exceção parcial: é **partilhado** com o caminho de leitura da UI — pode ser lido/importado livremente, mas alterá-lo também exige confirmação (ver [CONTEXT_SUMMARY.md](CONTEXT_SUMMARY.md)).

---

## 1. Natureza do Motor

`generateWeekSchedule()` (`engine/index.ts`) é **pura e determinística**: mesmo input → mesmo output, sem I/O, sem chamadas externas. Não é um solver ILP — é uma **construção gulosa (greedy) determinística seguida de passes de reparação**. A cobertura é construída cronologicamente, bloco a bloco, escolhendo sempre o candidato legal com a maior pontuação.

As **restrições rígidas nunca são "pontuadas baixo"** — são impostas estruturalmente ao nunca gerar sequer o movimento ilegal (ver `assign.ts`). A pontuação (`score.ts`) só decide entre candidatos que já são todos legais.

### Fluxo de `generateWeekSchedule(input, weights)`
1. Valida o `input` com Zod (`engineInputSchema`).
2. `buildDemand()` — constrói a curva de procura por bloco a partir do `TrafficPattern` ativo (ou staffing base, se não houver).
3. `buildAvailability()` — máscara de disponibilidade por funcionário/bloco (restrições + compromissos noutras lojas).
4. `solve()` — o solver (3 passes, ver §3).
5. Recalcula as lacunas finais a partir da cobertura resultante (não das visitas feitas durante o scan — o passe de "fill-to-contract" pode fechar blocos que estavam curtos quando visitados pela 1.ª vez).
6. Corre o **mesmo validador partilhado** que o caminho de leitura usa (`runValidator`, defesa em profundidade) — qualquer conflito que a UI assinalaria é reportado já aqui.
7. Devolve `{ assignments, gaps, conflicts, trace, stats }`.

---

## 2. Curva de Procura (`demand.ts`)

Capacidade necessária por bloco de 30 min, derivada do `TrafficPattern` da loja (PRD §6.3):

- **Sem padrão de tráfego ativo** → todo bloco aberto usa `store.minStaffCapacity` (staffing base) + aviso no trace.
- **Com padrão**: para cada dia, calcula a **média do tráfego desse dia** (só blocos dentro do horário de abertura). Um bloco é **pico** quando `tráfego[bloco] ≥ peakTrafficRatio × média_do_dia`. Pico → exige `peakStaffCapacity`; caso contrário → `minStaffCapacity`.
- **Normalização por dia, não por semana** — decisão deliberada do utilizador ("ao fim de semana o fluxo é muito maior que nos restantes dias"). Uma média semanal marcaria o fim de semana inteiro como pico e mascararia os picos dos dias úteis. **Não mudar esta semântica.**
- Dia sem dados de tráfego (`mean <= 0`) → staffing base nesse dia, sem divisão por zero.

**Implicação para transformadores de tráfego fora do motor** (`lib/holidays.ts`, `lib/weather/`): como a deteção de pico é um rácio face à média do **próprio dia**, multiplicar todos os blocos de um dia pelo mesmo fator é um no-op — a média escala na mesma proporção, o rácio bloco/média não muda, e `required[][]` sai idêntico. `lib/holidays.ts` evita o problema trocando a linha inteira por outra (a de Sábado); `lib/weather/modifiers.ts` evita-o escalando o **desvio** de cada bloco à média do dia (`novoValor = média + fator × (valor − média)`), o que preserva a média mas muda a forma da curva — só assim um ajuste externo consegue mesmo deslocar um bloco entre pico/fora-de-pico. Qualquer transformador novo de tráfego tem de ter isto em conta (descoberto e corrigido em 2026-07-14, ver `lib/weather/modifiers.ts` para os testes que provam o efeito via `buildDemand`).

---

## 3. O Solver (`assign.ts`) — 3 Passes

### Pass A — Construção de cobertura (cronológica, bloco a bloco)
Para cada dia, para cada bloco aberto, enquanto a cobertura efetiva < procura exigida:
1. **Gate estrutural §6.1**: se o bloco não tem âncora (nenhum Rank 1 presente), candidatos Rank 2 são **descartados completamente** — nem chegam a ser pontuados.
2. Para cada funcionário elegível (livre no bloco, sem já cobrir o bloco), tenta um movimento:
   - `findExtension` — estender um turno adjacente já existente (prioridade sobre abrir um novo).
   - `findOpenWindow` — abrir uma nova janela de turno, com duração ≥ `minShiftMinutes` da loja, só se o funcionário tem < `MAX_VISITS_PER_DAY` (2) turnos nesse dia e cabe no teto diário. Um Rank 2 só pode abrir um turno cujos **todos** os blocos já estejam ancorados por um Rank 1 presente.
3. Pontua cada candidato legal (`score.ts`, ver §4) e escolhe o de maior pontuação; empates resolvem-se por: défice de contrato > sénioridade (Rank 1 antes de Rank 2) > id do funcionário (determinismo).
4. **Sem candidatos legais** → o bloco fica curto, regista uma entrada `gap` no trace com a razão ("sem Rank 1 para ancorar" vs. "sem funcionário elegível") e o scan **continua** — nunca lança exceção (§6.4, falha resiliente).
5. `MAX_MOVES_PER_BLOCK` (12) é uma *safety valve*, não uma regra de negócio.

### Pass B — Preencher até ao contrato ("fill-to-contract")
Depois da cobertura mínima estar construída, este passe **estende turnos já existentes** para aproximar cada funcionário do seu `weeklyContractHours`, começando pelo mais "esfomeado" (maior défice). Duas restrições deliberadas:
- **Nunca abre uma nova visita** — só estende turnos que já existem (abrir uma nova ida à loja violaria o espírito de §6.2).
- **Só estende para blocos que a loja realmente precisa** (`isNeeded`) — preencher o contrato nunca deve inventar cobertura em horas sem procura.

`MAX_FILL_ITERATIONS` (5000) é uma *safety valve*.

### Pass C — Fundir intervalos contíguos (continuidade, §6.2)
Turnos do mesmo funcionário/dia que se tocam (`endBlock` de um == `startBlock` do seguinte) são fundidos num único turno — o resultado final nunca mostra dois `Shift` artificialmente separados que na prática são um turno contínuo.

---

## 4. Sistema de Pontuação (`score.ts` + `config.ts`)

Cada fator é registado **separadamente** no `breakdown` — a pontuação nunca é uma caixa preta, é sempre explicável candidato a candidato.

```ts
DEFAULT_WEIGHTS = {
  RANK1_ANCHOR:       100,  // um Rank 1 a abrir cobertura num bloco sem âncora
  CONTRACT_DEFICIT:    50,  // quem está mais abaixo do seu contrato tem prioridade
  CONTINUITY:          30,  // estender > abrir novo (favorece turnos contínuos)
  SPLIT_PENALTY:       40,  // penaliza uma 2.ª visita no mesmo dia (turno partido)
  OVERTIME_PENALTY:    60,  // penaliza ultrapassar o contrato semanal
  CAPACITY_OVERSHOOT:  20,  // penaliza comprar mais capacidade do que o bloco precisa
  HOURS_BANK_BALANCE:  15,  // desempate suave a favor de quem tem menos horas no banco
}
```

| Componente | Fórmula (resumo) | Efeito |
|---|---|---|
| `contractDeficit` | `min(1, max(0, (contratoMin − minutosSemana) / contratoMin)) × CONTRACT_DEFICIT` | Quem está mais longe do contrato ganha prioridade |
| `continuity` | `+CONTINUITY` se `kind === "extend"`, senão `0` | Prefere crescer um turno existente |
| `splitPenalty` | `−SPLIT_PENALTY` se abre um turno novo e já tem ≥1 turno nesse dia | Desincentiva turnos partidos (mas não os proíbe — só nunca um 3.º) |
| `rank1Anchor` | `+RANK1_ANCHOR` se é Rank 1 a cobrir um bloco sem âncora | Torna a escolha estruturalmente forçada também a escolha óbvia do scorer |
| `capacityOvershoot` | `−max(0, pesoRank − necessidadeRestante) × CAPACITY_OVERSHOOT` | Não "compra" 1.0 de capacidade quando 0.5 já fecha a lacuna |
| `overtime` | `−(minutosExcesso / 60) × OVERTIME_PENALTY` | Overtime é desincentivado, **não proibido** — o gestor vê-o como flag visual |
| `hoursBankBalance` | `−clamp(saldoBanco / contratoSemanalHoras, −1, 1) × HOURS_BANK_BALANCE` | Desempate suave (user request 2026-07-14): entre candidatos legais, favorece quem tem menos horas acumuladas no banco — nunca ao ponto de trocar rank/continuidade/défice |

**Sinal do banco de horas (`hoursBankBalance` no `EngineEmployee`, `hoursBankAdjustment` em `score.ts`)**: o motor continua puro/sem I/O — quem calcula o saldo confirmado (`lib/hours-view.ts::totalHoursBank`, só semanas `PUBLISHED` já terminadas) é o chamador (`app/actions.ts::generateSchedule`, via `lib/hours-data.ts::getHoursBankBalances`), que o injeta no `EngineInput` antes de chamar `generateWeekSchedule`. O peso é deliberadamente pequeno (§ tabela acima) e partilhado por **duas** passagens do solver: a pontuação normal (Pass A, `score.ts`) e a ordem de "fill-to-contract" (Pass B, `assign.ts::fillPriority`) — ver §3 acima. Não altera nenhuma regra rígida (§6.1/§6.2/§6.4): só decide entre candidatos já todos legais.

**Nota de comportamento conhecido (não é bug):** o motor prefere sempre horas extra a deixar uma lacuna — uma lacuna não tem custo no scoring; havendo alguém legalmente disponível, o motor escala-o mesmo em overtime e assinala com badge. Isto está conforme PRD §6.4 (overtime = flag visual; lacuna = falha de serviço). Se se quiser o oposto, é preciso um **custo explícito de lacuna** no scoring (mexer só em `OVERTIME_PENALTY` não chega) — mudança de motor, exige aprovação e reteste dos 24 cenários.

---

## 5. Falha Resiliente e Lacunas (§6.4)

- O motor **nunca lança exceção e nunca bloqueia** a geração por impossibilidade de cobertura total.
- Blocos sem candidato legal ficam registados como *gap* no trace e contribuem para `EngineGap[]` no resultado final (`collectGaps`, agrupando corridas contíguas de blocos com a mesma capacidade em falta).
- Persistidas como `Shift` reais com `userId = null` — **não** é um tipo de dado separado (ver [PROJECT_DATA.md](PROJECT_DATA.md) §1). Resolver uma lacuna manualmente é um `update` de `userId`, nunca um `create` (senão perde-se o `scheduleId` e duplica-se a linha).
- Na UI, a lacuna aparece como espaço em branco/com aviso na *Schedule Canvas*, resolúvel por *drag-and-drop* ou pelo popover de elegibilidade (`GapPopover` → `lib/eligibility.ts`, fora do motor mas reutilizando os mesmos conceitos de domínio — ver §6 abaixo).

---

## 6. Fluxo de "Auto-Generate"

1. Gestor/Admin clica **Auto-Generate** (`AutoGenerateButton.tsx`) → Server Action `generateSchedule(prevState, formData)` em `app/actions.ts`.
2. A action verifica `canEditSchedule` (RBAC) antes de tocar em qualquer dado.
3. **Recusa** se a semana já está `PUBLISHED` (proteção implementada).
4. Se a semana `DRAFT` já tem turnos (edição manual prévia), a UI oferece **duas** vias em vez de avançar direto (decisão do utilizador 2026-07-11, estendida 2026-07-14 — ver §6.1 abaixo): `mode="replace"` (a original — apaga tudo e regenera do zero) ou `mode="preserve"` (tenta construir em torno do que já lá está).
5. **`mode="replace"`**: apaga (`deleteMany`) todos os turnos da semana/loja e recria-os a partir do resultado do motor, numa transação — nunca `upsert` (ver a nota de `NULL` não colidir em `PROJECT_DATA.md` §1). Comportamento inalterado desde a Fase 4.
6. `revalidatePath` refresca a UI; o resumo (turnos atribuídos, lacunas, % de cobertura, conflitos) é devolvido à UI e mostrado num toast.

### 6.1 `mode="preserve"` — geração parcial/assistida (user request 2026-07-14)

Item que estava no backlog informal ("Fluxo 'começar um horário e pedir para terminar' — geração parcial/assistida", ver [CONTEXT_SUMMARY.md](CONTEXT_SUMMARY.md) §1.3) foi implementado. **Isto alterou `web/src/lib/engine/`** (`types.ts`, `input-schema.ts`, `assign.ts`, `index.ts`) — com o pedido explícito do utilizador a servir de confirmação, seguindo o mesmo padrão já usado para o sinal de banco de horas (§4 acima).

**Conceito**: `EngineInput.existingAssignments?: ExistingAssignment[]` (vazio por omissão — geração normal inalterada) é uma lista de turnos já colocados (manualmente ou por uma geração anterior) que o motor deve **construir à volta de**, nunca reatribuir ou remover. Cada entrada tem `{ dayIndex, startBlock, endBlock, userId, rank }` — o `rank` viaja explícito (em vez de ser procurado em `employees`) para que um turno **emprestado de outra loja** (§6.5, funcionário fora do roster desta loja) também consiga ancorar/ocupar capacidade sem estar em `input.employees`.

**Como o solver usa isto** (`assign.ts`, imediatamente antes do Pass A): cada `existingAssignment` é "semeado" no estado do solver exatamente como se já tivesse sido decidido — ocupa capacidade (`rank1Count`/`rank2Count`), conta para o défice de contrato/tetos diários e para o limite de 2 visitas/dia (§6.2) de quem está no roster desta loja; para alguém fora do roster (emprestado), só a capacidade/âncora é contabilizada (não há `state` para mover/estender). A partir daí, o Pass A só tenta cobrir o que **ainda falta** — nunca reconsidera um bloco já semeado. Um efeito colateral desejável: se o turno semeado é um Rank 2 sem âncora (violação de §6.1 já presente nos dados manuais), o solver **tenta corrigir automaticamente**, adicionando um Rank 1 disponível no mesmo bloco, se houver algum livre.

**"Não é possível gerar automaticamente" — a deteção reutiliza o validador partilhado, não inventa uma nova.** No fim do `generateWeekSchedule`, o `runValidator` (defesa em profundidade, §8) já corre sobre o resultado final. Por construção, o motor **nunca** produz `overlap`/`rank2_alone`/`unavailable` a partir do zero (guardas estruturais) — logo, se algum desses tipos sobrevive no resultado quando `existingAssignments` não está vazio, só pode ter vindo dos dados semeados que o solver não conseguiu reparar (ex.: não havia nenhum Rank 1 livre para ancorar; um turno manual cai dentro de uma `AvailabilityConstraint`; duas atribuições manuais sobrepostas). `app/actions.ts::generateSchedule` filtra `result.conflicts` por esses três tipos (excluindo `overtime`, que nunca bloqueia — §4, nota de comportamento conhecido) e, se algum sobrevive, **não escreve nada na BD** e devolve `manualConflict: true`. A UI (`AutoGenerateButton.tsx`) mostra então um segundo popover: "Start fresh" (repete o submit com `mode="replace"`) ou "Keep editing manually" (fecha, sem pedido nenhum).

**Nota importante para `runValidator`**: um turno emprestado (fora de `input.employees`) nunca aparece em `result.assignments` (o motor só rastreia o seu próprio roster), por isso `index.ts::runValidator` teve de re-adicionar esses turnos como "evidência" local (mesmo `storeId`, com um `ValidatorUser` sintético de `weeklyContractHours`/`maxDailyHours = Infinity` para nunca gerar um falso `overtime`) — senão um Rank 2 corretamente ancorado por alguém emprestado seria reportado como `rank2_alone` por engano. Os `shiftKey` dessa evidência (`e<i>`) são filtrados do resultado final; só `a<i>` (atribuições reais) é devolvido.

**Persistência** (`app/actions.ts`): em `mode="preserve"` sem conflitos bloqueantes, o `deleteMany` só apaga lacunas (`userId: null`) e turnos do roster **desta loja** (`userId in userIds`) — um turno emprestado de outra loja fica intocado (nunca é gerido pelo motor, nem antes nem depois). Em `mode="replace"` o `deleteMany` continua a apagar tudo da semana, sem exceção (comportamento original, inclui possíveis turnos emprestados — limitação pré-existente, não nova).

4 cenários novos em `engine.test.ts` (24 cenários do motor; 81 testes no total do projeto — 6 ficheiros, `npx vitest run` confirmado limpo): mantém uma atribuição semeada intocada; ancora automaticamente um Rank 2 semeado quando há Rank 1 livre; reporta `rank2_alone` quando não há nenhum Rank 1 na loja (o sinal de "não é possível"); e um turno emprestado ancora sem estar em `employees`.

---

## 7. Logs de Debug e Trace Estruturado (`logger.ts` + `types.ts`)

Cada decisão de atribuição regista a **lista completa de candidatos** com o *breakdown* de pesos de cada um — o horário do gestor é sempre explicável e os pesos são depuráveis a posteriori.

`TraceEntry` (união discriminada por `kind`):
- `warning` — avisos de construção da procura (ex.: "sem padrão de tráfego ativo").
- `decision` — bloco/dia, procura, cobertura, candidato escolhido + `breakdown`, até 10 candidatos rejeitados (`topCandidates`, `MAX_LOGGED_CANDIDATES = 10`).
- `gap` — bloco sem candidato legal, com a razão.
- `fill` — cada extensão do passe de preenchimento de contrato.
- `summary` — estatísticas finais (`EngineStats`).

`printTrace(trace, header)` escreve tudo para o `console.log` do servidor com o prefixo `[engine]` — visível em `web/.next/dev/logs/next-development.log` durante o `next dev`. **Este logging é intencional e não deve ser removido** em limpezas de código (mesma categoria do log `[notifications] MOCK — …`, também intencional).

---

## 8. Validador Partilhado (`validation.ts`) — Motor vs. Leitura

`validateWeek()` é **pura, sem I/O**, e corre em dois contextos com o mesmo código:
1. No final do motor (`runValidator` em `index.ts`), como defesa em profundidade.
2. No caminho de leitura da UI (`schedule-view.ts`), recalculado a cada `getScheduleData()` — conflitos **nunca são persistidos** (ver [PROJECT_CORE.md](PROJECT_CORE.md) §5).

Tipos de conflito detetados (`ConflictType`, ordem de severidade decrescente):

| Tipo | Severidade | Deteta |
|---|---|---|
| `overlap` | 4 | Duas shifts do mesmo funcionário sobrepostas no tempo, em qualquer loja (§6.5) |
| `rank2_alone` | 3 | Bloco com Rank 2 presente e nenhum Rank 1 (§6.1) |
| `unavailable` | 2 | Turno intersecta uma `AvailabilityConstraint` do funcionário |
| `overtime` | 1 | Total semanal (todas as lojas) acima do contrato, **ou** total diário acima de `maxDailyHours` |

**`ConflictType` é um contrato fechado com o motor** — `engine/validation.ts` indexa por ele; alargar esta união parte o `tsc` do motor. Um conflito **só de UI**, `too_many_shifts` (3.º turno diário — §6.2, criado por edição manual, nunca pelo motor), vive num tipo separado `ManualConflictType`, unificado só na camada de vista como `ViewConflictType = ConflictType | ManualConflictType`, calculado por `lib/shift-limits.ts` (fora do motor) e fundido em `schedule-view.ts`.

**i18n (user request 2026-07-15, alteração aditiva confirmada pelo utilizador):** cada `ShiftConflict` ganhou um campo `i18n: ConflictI18n` ao lado do `message` inglês histórico (inalterado, ainda calculado, só deixou de ser usado para exibição) — dados neutros de locale (`Date`/`number` brutos nos 5 pontos `add(...)` de `validation.ts`), traduzidos fora do motor por `lib/i18n/conflict-messages.ts::translateConflict` no locale de quem vê (`schedule-view.ts`). Nenhuma lógica de deteção mudou; os 24 cenários em `engine.test.ts` não verificam texto de `.message`, só `type`/estrutura — confirmado antes da alteração. Ver [PROJECT_CORE.md](PROJECT_CORE.md) §6.

---

## 9. Elegibilidade de Lacunas (`lib/eligibility.ts`) — Fora do Motor

Módulo puro que **reutiliza os conceitos** do motor (não o código) para decidir, na UI, quem pode preencher uma lacuna manualmente — local ou "emprestado" de outra loja (§6.5). Regras rígidas (idênticas em espírito às do motor):
1. Sem sobreposição com qualquer turno já atribuído ao candidato, em qualquer loja.
2. Sem interseção com uma `AvailabilityConstraint` do candidato.
3. Um candidato Rank 2 só é elegível se um Rank 1 já cobre **todos** os blocos da lacuna, na loja de destino (§6.1) — mesmo estando "emprestado", nunca fica sozinho.

**Deliberadamente não bloqueado aqui**: o limite de 2 turnos/dia (§6.2) — por decisão de negócio (§6.4, o gestor pode sobrepor-se manualmente), a resolução de uma lacuna pode criar um 3.º turno; isso é apenas assinalado depois (`shift-limits.ts`), nunca impedido no popover.
