# PROJECT_CORE.md — Visão, Stack e Regras Inquebráveis

> Documento de entrada. Lê isto primeiro em qualquer sessão nova. Para o modelo de dados ver [PROJECT_DATA.md](PROJECT_DATA.md); para a lógica do motor de escalonamento ver [PROJECT_ENGINE.md](PROJECT_ENGINE.md); para o estado atual do projeto e decisões que não devem ser revertidas ver [CONTEXT_SUMMARY.md](CONTEXT_SUMMARY.md).

---

## 1. Visão Geral

O **Stitch Bakery Workforce Scheduler** é uma ferramenta de gestão de recursos humanos e escalonamento automatizado de horários para uma rede de pastelarias multi-loja.

O núcleo do sistema é um **motor de satisfação de restrições (CSP)** que gera horários semanais, por loja, cruzando:
- Disponibilidade e limitações individuais dos funcionários (baixas, férias, consultas, restrições contratuais, limite de horas diárias);
- Necessidades operacionais da loja (horário de abertura/fecho, picos de afluência de clientes derivados de dados históricos).

O sistema **prioriza a flexibilidade operativa**: nunca bloqueia a geração de um horário. Preenche o que é possível e assinala visualmente as lacunas (turnos por atribuir) para resolução manual do gestor via *drag-and-drop*.

A interface foi prototipada no Google Stitch (design system "Artisanal Operations" — ver [DESIGN.md](DESIGN.md)) e implementada em React/Next.js.

---

## 2. Stack Tecnológica

| Camada | Tecnologia | Estado |
|---|---|---|
| Frontend Web (Gestores/Admin) | Next.js 16.2.10 (App Router) + React 19.2.4 + Tailwind CSS 4 | ✅ Implementado |
| Frontend Mobile (Funcionários) | React Native / Expo | ⚠️ **Pendente/Future Flag** — a PRD prevê uma app mobile nativa; atualmente os funcionários usam a mesma Web App em layout responsivo (`MobileBottomNavBar`/`MobileTopNavBar`), sem app Expo separada |
| Backend & Motor de Lógica | Node.js + TypeScript, Server Actions do Next.js (`'use server'`) | ✅ Implementado — sem API REST separada |
| Base de Dados | PostgreSQL via Prisma ORM (v7.8, `@prisma/adapter-pg`) | ✅ Implementado. Dev local usa Prisma Dev (PGlite); **sem migrações versionadas ainda** (`prisma db push` apenas) |
| Validação | Zod 4 | ✅ Em todos os inputs do motor e Server Actions |
| Autenticação/BaaS | Clerk (`@clerk/nextjs`) | ✅ Implementado (modo *keyless* em dev) |
| Notificações | Resend, via `fetch` direto (sem SDK) | ✅ Implementado, **modo mock por omissão** sem `RESEND_API_KEY` |
| Toasts/Feedback UI | `sonner` | ✅ Implementado |
| Internacionalização | Dicionários TS próprios (`lib/i18n/`), sem biblioteca externa | ✅ Implementado — inglês + português de Portugal (ver §6 abaixo) |
| Testes | Vitest | ✅ 85 testes, 6 ficheiros (incl. 24 cenários do motor + formatação pt-PT) |
| Infraestrutura/Deploy | Vercel (frontend) previsto; BD gerida (Neon/Supabase) prevista | ⚠️ **Pendente/Future Flag** — deploy de produção ainda não feito |

Todo o código da aplicação vive em `web/`; a raiz do repositório contém apenas documentação e ativos de design.

---

## 3. Regras de Negócio Inquebráveis (PRD §6)

Estas regras não devem ser reinterpretadas nem "otimizadas" sem confirmação explícita do utilizador — são a razão de existir do motor.

| # | Regra | Peso/Limite | Onde é aplicada |
|---|---|---|---|
| §6.1 | **Rank 2 nunca sozinho.** Um funcionário Rank 2 nunca pode estar num bloco de 30 min sem um Rank 1 presente no mesmo turno/loja. | Rank 1 = peso **1.0**; Rank 2 = peso **0.5** | Estruturalmente no motor (`assign.ts`): um Rank 2 nunca é sequer candidato a abrir cobertura sem âncora. Reforçada no validador partilhado (`validation.ts`, conflito `rank2_alone`) e na elegibilidade de lacunas (`eligibility.ts`) |
| §6.2 | **Máximo 2 deslocações (turnos) por dia** por funcionário. O algoritmo prioriza turnos contínuos a turnos partidos. | `MAX_VISITS_PER_DAY = 2` | Estruturalmente no motor (nunca gera um 3.º turno). Uma edição manual (drag-and-drop) que crie um 3.º turno **não é bloqueada** mas é assinalada (conflito de UI `too_many_shifts`, calculado em `shift-limits.ts`, fora do motor) |
| §6.3 | **Picos de afluência** exigem escalar a capacidade mínima de staff. Um bloco é "pico" quando o tráfego ≥ `peakTrafficRatio × média do dia` (normalização **por dia**, não por semana). | Parametrizável por loja (`minStaffCapacity`, `peakStaffCapacity`, `peakTrafficRatio`) | `engine/demand.ts` |
| §6.4 | **Falha resiliente.** Se as restrições impedem cobertura total, o sistema **não bloqueia**: aloca o possível, deixa lacunas em branco (`Shift.userId = null`) e assinala visualmente (Conflict Indicator) para resolução manual do gestor. | — | `engine/assign.ts` (nunca lança exceção; `MAX_MOVES_PER_BLOCK`/`MAX_FILL_ITERATIONS` são apenas *safety valves*) |
| §6.5 | **Multi-loja sem aprovação.** O gestor importa pessoal de outra loja diretamente. Só se bloqueia fisicamente a sobreposição horária exata do funcionário importado (ao instante, não ao bloco). | — | Constraint única `Shift @@unique([userId, startsAt, endsAt])` + verificação de sobreposição em `validation.ts` e `eligibility.ts` |

**O motor de horários corre localmente** (Node.js/TypeScript, dentro da própria app Next.js via Server Action) — não há chamada a um serviço de IA/ML externo nem a uma API de terceiros para gerar horários. `generateWeekSchedule()` é **pura e determinística**: o mesmo input produz sempre o mesmo output.

---

## 4. Convenção de Datas — "UTC como Hora de Parede"

**Todas as `DateTime` persistidas guardam a hora local da loja como se fosse UTC.** As 06:00 na loja são gravadas como `T06:00:00.000Z`. Não existe conversão de fuso horário — é uma escolha deliberada para uma rede de pastelarias de fuso único.

Regras invioláveis:
- Construir datas **só** com `Date.UTC(...)`.
- Ler datas **só** com os acessores `getUTC*` (`getUTCHours()`, `getUTCDay()`, etc.).
- **Nunca** usar `new Date(y, m, d)` nem `getHours()`/`getMinutes()` locais — isso introduz bugs de fuso/DST, especialmente relevante porque o Node em Windows corre em hora local.
- Todos os construtores/formatadores de data vivem **exclusivamente** em `web/src/lib/dates.ts` — nenhum outro módulo deve montar ou formatar uma `Date` diretamente.
- **Única exceção documentada:** `todayLocalIsoDate()`, que usa a data local do utilizador de propósito, para marcar a coluna "(Today)" na grelha.

Consequências desta convenção:
- Alinha-se com `Schedule.weekStart @db.Date` (o Prisma devolve meia-noite UTC).
- O domínio inteiro é discretizado em **blocos de 30 minutos** (`BLOCK_MINUTES = 30`, `BLOCKS_PER_DAY = 48`), `dayIndex` 0 = segunda-feira, `DAYS_PER_WEEK = 7`.
- Há testes (`web/src/lib/dates.test.ts`) que comparam contra valores `Date.UTC` explícitos — servem de rede de segurança contra regressões de fuso horário.

---

## 5. Outras Convenções Técnicas Invioláveis

- **Prisma**: importar sempre de `@/generated/prisma/client` e enums de `@/generated/prisma/enums` — **nunca** de `@prisma/client` diretamente. O cliente gerado usa builtins `node:*`, logo nunca pode ser importado (nem transitivamente) por um Client Component.
- **Transformadores de tráfego em memória, nunca persistidos.** `generateSchedule` (`app/actions.ts`) aplica transformadores puros ao `TrafficPatternData` **só em memória**, antes de chamar o motor — o `TrafficPattern.data` histórico na BD nunca é reescrito. Dois exemplos existem: a troca de curva num feriado (`lib/holidays.ts`, reusa a curva de Sábado) e o ajuste por previsão meteorológica "Coastal Heuristics" (`lib/weather/`, opt-in por loja). `lib/engine/` nunca sabe que os dados foram alterados — ver PROJECT_ENGINE.md §2 para a implicação de desenho que qualquer transformador novo tem de respeitar.
- **Conflitos nunca são persistidos.** São recalculados a cada leitura pelo validador partilhado (`engine/validation.ts`), tanto no caminho de leitura como no motor. Isto garante que a UI nunca mostra estado de conflito desatualizado.
- **O "banco de horas" também não é persistido** — é recomputado em cada leitura a partir dos turnos de horários **PUBLISHED** (ver [PROJECT_DATA.md](PROJECT_DATA.md) §4).
- **`middleware.ts` chama-se `proxy.ts`** nesta versão do Next.js (16.2.10) — breaking change da framework, não confundir com ausência de proteção de rotas.

---

## 6. Internacionalização (i18n) — user request 2026-07-15

O utilizador pode escolher o idioma mostrado: **inglês** (`en`) e **português de Portugal** (`pt-PT`) por agora. Sem prefixo de URL — é uma preferência de visualização, não uma rota (`/en/...`/`/pt/...` não existe).

- **Sem biblioteca de i18n** (nada de `next-intl`/`react-intl`). Dois dicionários TS simples em `web/src/lib/i18n/dictionaries/{en,pt-PT}.ts`: `en.ts` é a fonte de verdade (`type Dictionary = typeof en`); `pt-PT.ts` é `const ptPT: Dictionary = {...}` — o TypeScript falha a compilar se uma chave faltar ou uma função tiver assinatura diferente entre os dois. Texto estático é uma `string`; texto parametrizado/pluralizado é uma função (`(n: number) => string`), evitando um motor de interpolação `{token}` em runtime.
- **Resolução do idioma** (`lib/i18n/get-locale.ts::getLocale()`): cookie `NEXT_LOCALE` (efeito imediato, funciona antes de autenticar) → senão `User.locale` do utilizador com sessão (ver [PROJECT_DATA.md](PROJECT_DATA.md)) → senão `DEFAULT_LOCALE = "pt-PT"`. `lib/i18n/server.ts::getT()` combina locale + dicionário, `cache()`-wrapped (mesmo padrão de `lib/auth.ts::getCurrentUser`, também `cache()`-wrapped — as duas chamadas partilham um único pedido).
- **Server Components/Server Actions**: `const { locale, dict } = await getT()`. **Client Components**: hooks `useTranslations()`/`useLocale()` (`lib/i18n/I18nProvider.tsx`), alimentados por um Context cujo Provider recebe só `locale` (string simples) do layout raiz — **nunca o dicionário inteiro**, porque as suas entradas-função não conseguem atravessar a fronteira Server→Client do React Server Components (só dados serializáveis passam nessa fronteira); o Provider (Client Component) resolve o seu próprio dicionário a partir de `locale` via `getDictionaryForLocale`.
- **`lib/dates.ts`** ganhou um parâmetro opcional `locale: Locale = "en"` em todos os formatadores (mantém o comportamento/testes antigos por omissão) — pt-PT usa relógio 24h e abreviaturas de dia/mês em português; continua a ser o único módulo autorizado a construir/formatar `Date` (§4 acima é inalterado).
- **`engine/validation.ts`** (território do motor, `lib/engine/`) ganhou um campo aditivo `i18n: ConflictI18n` em cada `ShiftConflict`, ao lado do `message` inglês histórico (inalterado) — dados neutros de locale (`Date`/`number` brutos, não strings já formatadas) para o chamador (`lib/schedule-view.ts`, via `lib/i18n/conflict-messages.ts::translateConflict`) construir a mensagem traduzida no locale de quem vê. Nenhuma regra de deteção de conflito mudou; os 24 cenários do motor continuam a não verificar o texto de `.message`.
- **Emails de notificação** (`lib/notifications.ts`) são enviados no idioma **do destinatário** (`User.locale` de cada funcionário), não no do gestor que publica — pode divergir por pessoa.
- **`@clerk/localizations`**: `<ClerkProvider>` recebe `localization={locale === "pt-PT" ? ptPT : undefined}` — traduz o UI do próprio Clerk (`<SignIn>`/`<SignUp>`/`<UserButton>`).
