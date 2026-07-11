"""# Documento de Especificação de Requisitos (PRD)
## Sistema de Gestão e Escalonamento de Horários Inteligente - "Agentic Architect"

---

## 1. Visão Geral do Projeto
Este projeto consiste no desenvolvimento de uma ferramenta multiplataforma (Web e Mobile) para a gestão de recursos humanos e escalonamento automatizado de horários, desenhada especificamente para atender às necessidades operacionais de uma rede de pastelarias. 

O núcleo do sistema baseia-se num motor de satisfação de restrições (Constraint Satisfaction Problem), encarregue de gerar horários locais por loja. O motor cruza dinamicamente as disponibilidades e limitações individuais dos funcionários (baixas médicas, férias, consultas agendadas, restrições contratuais, limites de horas diárias) com as necessidades operacionais da pastelaria (horários de abertura/fecho e picos de afluência).

Adicionalmente, o sistema incorpora inteligência de dados ao permitir a ingestão de dados históricos de fluxo de clientes em intervalos de 30 minutos, automatizando a identificação de picos de afluência. O sistema prioriza a flexibilidade operativa: preenche as vagas possíveis e sinaliza lacunas em branco para ajuste manual interativo do gestor.

O Frontend foi idealizado através do Google Stitch (ferramenta de AI Design), resultando numa base de UI moderna, minimalista e focada na utilidade, pronta a ser integrada com o framework React/Next.js.

---

## 2. Stack Tecnológica Aprovada
O ecossistema técnico foi selecionado para garantir máxima reusabilidade de lógica, alto desempenho na manipulação da interface e tipagem estrita para o motor algorítmico:

* **Frontend Web (Gestores e Administrador Geral):** React.js (via framework **Next.js**) com **Tailwind CSS**. A estrutura visual base e os componentes UI foram gerados via **Google Stitch** (focado em estética "Modern Minimalist", paleta "Warm Amber" e sombras subtis).
* **Frontend Mobile (Funcionários):** **React Native** utilizando o ecossistema **Expo**. Partilha a lógica de estado e as regras de negócio com a plataforma Web.
* **Backend & Motor de Lógica:** **Node.js** com **TypeScript**. A utilização de TypeScript é obrigatória para mitigar erros no motor de horários.
* **Base de Dados & Persistência:** **PostgreSQL** gerida através do ORM **Prisma**.
* **Infraestrutura e Alojamento:** **Vercel** (Frontend) e **Render / AWS** (Backend e BD).

---

## 3. Tipos de Utilizador e Permissões (Roles)

### 3.1. Administrador Geral (Dono do Negócio)
* Visão macro de todas as lojas e métricas.
* Criação/Edição de Lojas e Gestores.
* Configuração global de parametrizações algorítmicas.

### 3.2. Gestor de Loja
* **Interface de Trabalho (Baseada no protótipo Stitch):** Utiliza um "Admin Console" (dashboard desktop) composto por uma navegação lateral (SideNavBar), um cabeçalho de ações (TopToolbar) e um ecrã principal de calendário (Schedule Canvas).
* Gestão do cadastro de funcionários da sua loja (contratos, Ranks).
* Adição/remoção de condicionantes e indisponibilidades (férias, consultas).
* Acionar o motor algorítmico de horários e manipular manualmente via *drag-and-drop* no "Schedule Canvas".
* Importação direta de funcionários de outras lojas (sem fluxos burocráticos).
* Publicação do horário.

### 3.3. Funcionário
* **Interface de Trabalho (Baseada no protótipo Stitch):** Utiliza maioritariamente a visão mobile, navegando através de uma "BottomNavBar".
* Consulta do próprio horário e submissão proativa de restrições pontuais.

---

## 4. Estrutura de Ecrãs e Interface Base (Gerada via Google Stitch)

O design de interface foi prototipado utilizando o Google Stitch, definindo uma linguagem visual de "ferramenta de performance" (Design System *"Artisanal Operations"*). A IA executante deve adaptar o código fonte gerado (em React/Tailwind) para integrar a lógica dinâmica.

### 4.1. Design System & Linguagem Visual (Regras Estritas)
* **Paleta de Cores:** Focada em *Warm Amber* (ex: `#8d4b00`, `#b15f00`) para ações primárias, conjugada com tons neutros profundos (Slate/Charcoal) para tipografia.
* **Tipografia:** Família *Inter* (Google Fonts), utilizando pesos de texto estruturados (`headline-md`, `label-sm`, `body-md`).
* **Estados Visuais Semânticos:**
    * *Emerald (Sucesso):* Turnos cumpridos ou publicados.
    * *Amber (Aviso):* Estado de Rascunho (Draft) ou turnos por preencher.
    * *Rose (Erro):* Alertas de conflito de horário ou excesso de horas.
* **Containers:** O layout utiliza cantos arredondados suaves (`borderRadius.lg` / `0.5rem` a `12px`) e um sistema de elevação/sombras leve para distinguir cartões de turnos (*Shift Cards*) do fundo (*Schedule Canvas*).

### 4.2. Ecrãs Principais e Componentes (Dashboard de Gestão - Web)
A interface de desktop do Gestor estrutura-se nas seguintes grandes áreas (conforme HTML fornecido):
* **SideNavBar (Menu Lateral):** Navegação persistente (`w-64`, oculta em mobile). Destaca o separador ativo ("Schedules"). Inclui um botão "New Shift" persistente e o perfil do utilizador.
* **TopToolbar (Ações de Topo):** Barra superior horizontal para filtragem de contexto. Contém o seletor de Semana (Date Selector), seletor de Loja e os botões críticos: `Auto-Generate` (para o motor) e `Publish Schedule`. Exibe também a *badge* "Unpublished Draft" se o horário não for definitivo.
* **Schedule Canvas (Área Central de Trabalho):** O núcleo da aplicação. Dividido em:
    * **Left Employee Sidebar:** Lista vertical de funcionários agrupados por categoria (ex: "Bakers", "Front of House"). Mostra avatar, nome, cargo (Rank implícito) e uma barra de progresso visual de horas atribuídas vs contratadas (ex: 38/40h).
    * **Right Timeline Area:** A matriz de calendário. O eixo X (topo) contém os dias da semana. A matriz cruzada com os funcionários (linhas) acomoda os *Shift Cards* (blocos de turno visuais com hora de início/fim e papel).
    * **Interatividade Visual:** Existem ícones e botões temporários (ex: símbolo `+` em hover para adicionar turno) e *Conflict Indicators* (um ícone de aviso vermelho para sobreposições).
* **Mobile Shell (Adaptação Mobile):** Utiliza uma `TopNavBar` simplificada (cabeçalho) e uma `BottomNavBar` de cinco ícones (Home, Schedule, Requests, Alerts, Profile) para navegação rápida de funcionários ou consultas móveis do gestor.

---

## 5. Entidades de Dados Principais (Alto Nível)

* **Store (Loja):** Configurações, tempos operacionais e referência para afluência.
* **User (Utilizador/Funcionário):** Rank (1 ou 2), Role, Part-time/Full-time, limites de horas.
* **AvailabilityConstraint (Restrição de Disponibilidade):** Baixas, férias, etc.
* **TrafficPattern (Padrão de Afluência via JSON):** Mapeamento de blocos de 30 minutos e picos.
* **Schedule (Horário Semanal):** Agregador com estados (`Rascunho`, `Publicado`).
* **Shift (Turno):** Entidade de tempo que liga *User* e *Store*.

---

## 6. Regras de Negócio Críticas e Inquebráveis

### 6.1. Matriz de Experiência (Ranks) e Regra do Rank 2
* **Rank 1 (Sénior):** Peso 1.0. Autónomo.
* **Rank 2 (Júnior):** Peso 0.5. **Proibição absoluta:** Nunca pode estar sozinho num turno, exigindo sempre a sobreposição de um Rank 1.

### 6.2. Otimização de Deslocações Diárias
* **Limite Estrito:** Máximo de 2 deslocações (turnos) à loja por dia. O algoritmo prioriza turnos contínuos.

### 6.3. Módulo JSON e Picos de Afluência
* Ingestão de dados de fluxo (JSON) em blocos de 30min (7 dias/24h).
* Dedução algorítmica de "Alta Afluência" para escalar obrigatoriamente a soma do staff mínimo (Ranks).

### 6.4. Falhas e Resolução Manual
* Se restrições impossibilitarem a geração de um horário completo, o sistema NÃO bloqueia. Aloca o possível, emite um *Aviso Visual (Conflict Indicator)* e deixa espaços em branco no *Schedule Canvas* para *drag-and-drop* manual do Gestor.

### 6.5. Dinâmica Multi-Loja
* Sem fluxo de aprovação complexo: Gestor importa pessoal de outra loja de forma direta. O sistema apenas bloqueia fisicamente sobreposições horárias exatas do funcionário "importado".

---

## 7. Serviços Externos e Integrações
* **BaaS (Supabase ou Clerk):** Para autenticação e gestão de acessos.
* **APIs Internas:** Endpoint de ingestão do JSON volumétrico.

---

## 8. Diretrizes de Execução para a IA (Agentic Instructions)
* **Fusão Stitch-Lógica:** A IA deve utilizar o HTML/Tailwind fornecido do Google Stitch (ver contexto partilhado) como "esqueleto" para a UI, adaptando essas marcações estáticas em componentes React (`.jsx` / `.tsx`) componentizados (ex: extrair `TopToolbar`, `ShiftCard`, `EmployeeRow`).
* **Respeitar o Design System:** Manter a paleta de cores (ex: `bg-primary-container`), a tipografia (classes como `font-headline-sm`) e os ícones Material Symbols exatamente como gerados no código protótipo.
* **Boas Práticas Embutidas:** Implementar tratamento de erros, tipagem estrita TypeScript, Zod validations para o input de motor.
* **Passo-a-Passo:** Não construir tudo de uma vez. Módulo a módulo.
* **Gestão de Ambiguidades:** Se incerto, parar e perguntar ao utilizador.
"""