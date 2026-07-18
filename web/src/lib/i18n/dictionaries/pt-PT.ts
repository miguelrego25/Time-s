/**
 * Português de Portugal. Typed against `Dictionary` (from en.ts) so a
 * missing/extra key or a mismatched function signature is a compile error —
 * see en.ts's header for why.
 */
import type { Dictionary } from "./en";

const ptPT: Dictionary = {
  common: {
    save: "Guardar",
    saving: "A guardar…",
    saveChanges: "Guardar alterações",
    cancel: "Cancelar",
    delete: "Eliminar",
    removeAria: "Remover",
    closeAria: "Fechar",
    loading: "A carregar…",
    optionalHint: "(opcional)",
    notAvailable: "Não disponível",
    accountFallback: "Conta",
    otherStoreFallback: "Outra loja",
    emptyDatabase: {
      heading: "Ainda não há lojas",
      body: "Popule a base de dados para começar: ",
    },
  },

  nav: {
    dashboard: "Painel",
    stores: "Lojas",
    employees: "Funcionários",
    onboarding: "Onboarding",
    schedules: "Horários",
    hoursBank: "Banco de Horas",
    availability: "A Minha Disponibilidade",
    vacation: "Férias",
    analytics: "Análises",
    settings: "Definições",
    home: "Início",
    alerts: "Alertas",
  },

  appShell: {
    sideBrand: "Artisan Bakeworks",
    sideSubtitle: "Consola de Administração",
    newShift: "Novo Turno",
    topBrand: "Artisan Workforce",
    settingsAria: "Definições",
  },

  languageSwitcher: {
    label: "Idioma",
    en: "English",
    ptPT: "Português",
  },

  schedule: {
    toolbarTitle: "Criação de Horários",
    published: "Publicado",
    unpublishedDraft: "Rascunho por Publicar",
    prevWeekAria: "Semana anterior",
    nextWeekAria: "Semana seguinte",
    addShiftAria: "Adicionar turno",
    savingPill: "A guardar…",
    todaySuffix: " (Hoje)",
    draftWatermark: "RASCUNHO",
    teamMembers: "MEMBROS DA EQUIPA",
    hoursSummary: (assigned: number, contracted: number) => `${assigned}/${contracted}h`,
    seniorsGroup: "Séniores — Rank 1",
    juniorsGroup: "Júniores — Rank 2",
    unassignedLabel: "Por atribuir",
    genericShiftLabel: "Turno",
    noStoreState: {
      heading: "Nenhuma loja atribuída",
      body: "A sua conta ainda não está associada a uma loja. Peça a um admin para definir a sua loja de origem.",
    },
    notPublishedState: {
      heading: "Horário ainda não publicado",
      body: (storeName: string, weekLabel: string) =>
        `O horário de ${storeName} · ${weekLabel} ainda não foi publicado. Volte a verificar assim que o seu gestor o publicar.`,
    },
  },

  roles: {
    opening: "Abertura",
    midday: "Meio-dia",
    closing: "Fecho",
  },

  shiftEditor: {
    newShift: "Novo turno",
    editShift: "Editar turno",
    startTime: "Hora de início",
    endTime: "Hora de fim",
    role: "Função",
    invalidTimes: "Introduza horas válidas.",
    endAfterStart: "A hora de fim tem de ser posterior à hora de início.",
    deleteShift: "Eliminar Turno",
    addShift: "Adicionar turno",
  },

  generate: {
    generating: "A gerar…",
    autoGenerate: "Gerar Automaticamente",
    chooseDialog: {
      ariaLabel: "Regenerar o horário desta semana",
      body: "Esta semana já tem turnos. Manter o que já lá está e preencher o resto, ou recomeçar do zero com uma semana em branco?",
      keepEdits: "Manter as minhas edições",
      startFresh: "Recomeçar do zero",
    },
    manualConflictDialog: {
      ariaLabel: "Não foi possível gerar em torno das edições manuais",
      body: "Não foi possível gerar um horário em torno das suas edições manuais — um conflito torna-o impossível (por exemplo, turnos sobrepostos, um Rank 2 sem um Rank 1, ou alguém escalado enquanto indisponível).",
      startFresh: "Recomeçar do zero",
      keepEditingManually: "Continuar a editar manualmente",
    },
    summary: {
      stats: (shifts: number, hours: string, coveragePercent: number) =>
        `${shifts} turnos · ${hours} · ${coveragePercent}% de cobertura`,
      gapsLine: (gaps: number, gapHours: string) =>
        `${gaps} vaga${gaps === 1 ? "" : "s"} por preencher (${gapHours}) para atribuição manual`,
      conflictsLine: (conflicts: number) =>
        `${conflicts} conflito${conflicts === 1 ? "" : "s"} assinalado${conflicts === 1 ? "" : "s"} na grelha`,
    },
  },

  publish: {
    published: "Publicado",
    publishing: "A publicar…",
    publishSchedule: "Publicar Horário",
  },

  conflicts: {
    overlap: (range: string, elsewhere: boolean) =>
      elsewhere
        ? `Sobrepõe-se a um turno noutra loja (${range})`
        : `Sobrepõe-se a um turno (${range})`,
    unavailable: (reason: string) => `Funcionário indisponível: ${reason}`,
    rank2Alone: (time: string) =>
      `Rank 2 sozinho a partir das ${time} — é necessário um Rank 1 presente (§6.1)`,
    overtimeWeekly: (worked: string, contract: number) =>
      `Acima do contrato: ${worked} de ${contract}h esta semana`,
    overtimeDaily: (worked: string, max: number) =>
      `Excede o máximo diário: ${worked} de ${max}h`,
    tooManyShifts: (count: number, max: number) =>
      `${count} turnos neste dia — o máximo é ${max} (§6.2)`,
  },

  employees: {
    heading: "Funcionários",
    personCount: (n: number) => `${n} ${n === 1 ? "pessoa" : "pessoas"}`,
    introPrefix: "A equipa de ",
    introSuffix:
      ', agrupada por rank. Os ranks determinam a regra "nunca deixar um Rank 2 sozinho" (§6.1) durante o escalonamento.',
    introEditHint: " Selecione um colega para editar os seus dados.",
    emptyRoster: {
      heading: "Ainda não há funcionários",
      body: (storeName: string) =>
        `Ninguém está atribuído a ${storeName}. Os funcionários são inseridos no registo antes de iniciarem sessão.`,
    },
    forbidden: {
      heading: "Funcionários é uma área restrita",
      body: "Não tem permissão para ver o registo desta loja. Contacte um admin ou o seu gestor de loja.",
    },
    roleBadge: {
      ADMIN: "Admin",
      MANAGER: "Gestor",
    },
    contractLabels: {
      FULL_TIME: "Tempo inteiro",
      PART_TIME: "Tempo parcial",
    },
    contractBadge: (kind: string, weeklyHours: number) => `${kind} · ${weeklyHours}h/sem`,
    maxPerDay: (hours: number) => `máx. ${hours}h/dia`,
    editor: {
      editTitle: (name: string) => `Editar ${name}`,
      closeAria: "Fechar",
      fields: {
        name: "Nome",
        email: "Email",
        rank: "Rank",
        contract: "Contrato",
        weeklyHours: "Horas semanais",
        maxHoursPerDay: "Máx. horas / dia",
        role: "Função",
        homeStore: "Loja de origem",
      },
      cantChangeOwnRole: "Não pode alterar a sua própria função.",
      roleOptions: {
        EMPLOYEE: "Funcionário",
        MANAGER: "Gestor",
        ADMIN: "Admin",
        HR: "RH",
      },
      rankOptions: {
        RANK_1: "Rank 1 — Sénior",
        RANK_2: "Rank 2 — Júnior",
      },
      contractOptions: {
        FULL_TIME: "Tempo inteiro",
        PART_TIME: "Tempo parcial",
      },
      cancel: "Cancelar",
      saving: "A guardar…",
      saveChanges: "Guardar alterações",
    },
  },

  onboarding: {
    heading: "Onboarding",
    intro:
      "Adicione uma nova pessoa ao registo. Ela fica automaticamente ligada à sua conta assim que iniciar sessão pela primeira vez com este email — não é preciso enviar convite nenhum.",
    hrRoleHint: "Como RH, pode integrar Funcionários e Gestores. Peça a um admin para outras funções.",
    forbidden: {
      heading: "Onboarding é uma área restrita",
      body: "Não tem permissão para integrar novas pessoas. Contacte um admin ou o RH.",
    },
    submit: "Adicionar ao registo",
    submitting: "A adicionar…",
  },

  availability: {
    heading: "A Minha Disponibilidade",
    intro:
      "Informe o seu gestor sempre que estiver indisponível. O escalonador respeita estas indicações ao gerar um novo horário, e assinala qualquer turno publicado que entre em conflito com uma ausência.",
    requestTitle: "Pedir férias/ausência",
    fields: {
      type: "Tipo",
      from: "De",
      to: "Até",
      reason: "Motivo",
      reasonPlaceholder: "ex. Viagem em família",
    },
    submitting: "A submeter…",
    submitRequest: "Submeter pedido",
    submittedTitle: "As suas ausências submetidas",
    emptyList: "Ainda não submeteu nenhuma ausência.",
    removeAria: "Remover",
    typeLabels: {
      VACATION: "Férias",
      SICK_LEAVE: "Baixa médica",
      APPOINTMENT: "Consulta",
      CONTRACTUAL: "Restrição contratual",
      OTHER: "Outro",
    },
  },

  vacation: {
    heading: "Férias",
    intro:
      "Peça dias de férias e acompanhe o estado de aprovação. Assim que o seu gestor de loja aprovar, o período passa a bloquear o escalonamento como qualquer outra ausência.",
    balance: {
      usedOf: (used: number, allowance: number) => `${used} de ${allowance} dias usados este ano`,
      remaining: (n: number) => `${n} dia${n === 1 ? "" : "s"} restante${n === 1 ? "" : "s"}`,
    },
    requestTitle: "Pedir férias",
    fields: {
      from: "De",
      to: "Até",
      reason: "Motivo",
      reasonPlaceholder: "ex. Viagem em família",
    },
    submitting: "A submeter…",
    submitRequest: "Submeter pedido",
    submittedTitle: "Os seus pedidos de férias",
    emptyList: "Ainda não pediu férias.",
    withdrawAria: "Retirar",
    statusLabels: {
      PENDING: "Pendente",
      APPROVED: "Aprovado",
      REJECTED: "Rejeitado",
    },
    noStore: {
      heading: "Nenhuma loja atribuída",
      body: "Precisa de uma loja antes de poder pedir férias — é ela que determina qual o gestor que aprova o seu pedido. Escolha uma abaixo.",
      pickLabel: "Loja",
      confirm: "Confirmar loja",
      confirming: "A guardar…",
    },
    approvals: {
      heading: "Aprovações pendentes",
      empty: "Não há pedidos de férias à espera da sua decisão.",
      reviewNotePlaceholder: "Nota (opcional)",
      approve: "Aprovar",
      reject: "Rejeitar",
      reviewing: "A guardar…",
    },
    allowances: {
      heading: "Quotas de férias",
      intro:
        "Quota anual de dias de férias remunerados por funcionário. Ajuste aqui — os pedidos continuam a ser submetidos pelo funcionário e aprovados pelo respetivo gestor de loja, em separado.",
      noStore: "Sem loja de origem",
      daysColumn: "Dias/ano",
      usedColumn: "Usados este ano",
      remainingColumn: "Restantes",
      save: "Guardar",
      saving: "A guardar…",
    },
  },

  hours: {
    heading: "Banco de Horas",
    personCount: (n: number) => `${n} ${n === 1 ? "pessoa" : "pessoas"}`,
    intro:
      "Horas trabalhadas em horários publicados face às horas contratadas, por pessoa. Selecione alguém para ver o extrato semana a semana.",
    forbidden: {
      heading: "O banco de horas é uma área restrita",
      body: "Só pode ver o seu próprio banco de horas, ou o dos funcionários sob a sua gestão.",
    },
    allEmployees: "Todos os funcionários",
    noHomeStore: "Sem loja de origem",
    contractSuffix: (weeklyHours: number) => `contrato de ${weeklyHours}h/sem`,
    balance: "Saldo",
    worked: "Trabalhadas",
    contracted: "Contratadas",
    overWeeks: (n: number) =>
      n === 1 ? "ao longo de 1 semana concluída" : `ao longo de ${n} semanas concluídas`,
    inPublishedWeeks: "em semanas publicadas, todas as lojas",
    owedAcrossWeeks: "em falta nessas semanas",
    weekColumn: "Semana",
    inProgress: "Em curso",
    footnote:
      "Só contam os horários publicados. A semana corrente entra no saldo quando terminar, e as horas trabalhadas noutras lojas também creditam este banco.",
    emptyLedger: {
      heading: "Ainda não há registos",
      body: "O banco começa a contar quando um horário com os turnos desta pessoa é publicado.",
    },
    emptyOverview: "Ainda não há funcionários atribuídos a esta loja.",
    weeksCounted: (n: number) => (n === 1 ? "1 semana contabilizada" : `${n} semanas contabilizadas`),
    allEmployeesLink: "Todos os funcionários",
  },

  settings: {
    heading: "Definições da Loja",
    intro: (storeName: string) =>
      `Estes parâmetros orientam a Geração Automática para ${storeName}. Os mínimos de pessoal dependem de quantas pessoas estão tipicamente disponíveis e do nível de clientes da loja, por isso são configurados por loja em vez de fixos globalmente.`,
    forbidden: {
      heading: "As definições são uma área restrita",
      body: "Não tem permissão para configurar as definições da loja. Contacte um admin ou o seu gestor de loja.",
    },
    fields: {
      minStaffCapacity: {
        label: "Capacidade mínima de pessoal",
        help: "Capacidade mínima exigida (soma dos pesos de Rank — Rank 1 = 1,0, Rank 2 = 0,5) fora dos blocos de pico. Depende de quantas pessoas estão tipicamente disponíveis e do nível base de clientes.",
      },
      peakStaffCapacity: {
        label: "Capacidade de pessoal em pico",
        help: "Capacidade mínima exigida durante os blocos de maior afluência. Tem de ser, no mínimo, igual à capacidade mínima acima.",
      },
      peakTrafficRatio: {
        label: "Rácio de pico de afluência",
        help: "Um bloco de 30 minutos conta como pico quando a sua afluência é, no mínimo, este número de vezes a média da loja nesse dia. Comparado por dia, não por semana, para que um fim de semana muito mais movimentado não mascare os picos dos dias úteis. Tem de ser superior a 1.",
      },
      minShiftMinutes: {
        label: "Duração mínima do turno (minutos)",
        help: "O turno mais curto que o motor irá gerar. Tem de ser um múltiplo de 30 minutos.",
      },
      weatherAdjustment: {
        label: "Heurísticas Costeiras — pessoal ajustado à meteorologia",
        help: "Ajusta a curva de afluência da próxima semana para cima ou para baixo com base na previsão (chuva, ondas de calor, dias de sol) antes de a Geração Automática correr. O ajuste intensifica-se à medida que a data-alvo se aproxima e a previsão se torna mais fiável. Só ative para lojas sensíveis ao tempo.",
      },
    },
    saving: "A guardar…",
    saveChanges: "Guardar alterações",
  },

  holidays: {
    heading: "Feriados",
    description:
      "A Geração Automática trata um feriado como um dia de fim de semana: reutiliza o padrão de afluência de sábado da loja para essa data, em vez do padrão do dia da semana real.",
    fields: {
      name: "Nome",
      namePlaceholder: "ex. Dia de Natal",
      date: "Data",
      repeatsYearly: "Repete todos os anos",
      appliesTo: "Aplica-se a",
      storeOnly: "Apenas esta loja",
      allStores: "Todas as lojas (feriado nacional)",
    },
    adding: "A adicionar…",
    addHoliday: "Adicionar feriado",
    syncing: "A sincronizar…",
    syncButton: "Sincronizar feriados nacionais",
    syncSuccess: (n: number) =>
      n === 0
        ? "Os feriados nacionais já estão atualizados."
        : n === 1
          ? "1 feriado nacional importado."
          : `${n} feriados nacionais importados.`,
    emptyState: "Ainda não há feriados configurados.",
    yearlyConnector: " · anual",
    allStoresConnector: " · todas as lojas",
    removeAria: "Remover",
  },

  stores: {
    heading: "Lojas",
    countBadge: (n: number) => `${n} ${n === 1 ? "loja" : "lojas"}`,
    description:
      "Todas as lojas da rede. Selecione uma para editar o nome ou o horário de funcionamento, ou aceder ao registo e às definições de escalonamento.",
    emptyState: {
      heading: "Ainda não há lojas",
      body: "Crie a primeira loja para começar a construir registos e horários.",
    },
    forbidden: {
      heading: "Lojas é uma área restrita",
      body: "Só um admin pode gerir registos de lojas. Contacte um admin se precisar de adicionar ou renomear uma loja.",
    },
    newStore: "Nova loja",
    viewRosterTitle: "Ver registo",
    schedulingSettingsTitle: "Definições de escalonamento",
    employeeCount: (n: number) => `${n} ${n === 1 ? "funcionário" : "funcionários"}`,
    managerCount: (n: number) => `${n} ${n === 1 ? "gestor" : "gestores"}`,
    editor: {
      newStoreTitle: "Nova loja",
      editTitle: (name: string) => `Editar ${name}`,
      closeAria: "Fechar",
      fields: {
        name: "Nome da loja",
        namePlaceholder: "ex. Pastelaria Baixa",
        opens: "Abre",
        closes: "Fecha",
      },
      createHelp:
        "Os parâmetros de escalonamento (capacidade mínima/pico, rácio de pico, duração mínima do turno) começam com os valores por omissão — ajuste-os no ecrã de Definições depois de criar a loja.",
      cancel: "Cancelar",
      saving: "A guardar…",
      createStore: "Criar loja",
      saveChanges: "Guardar alterações",
    },
  },

  auth: {
    notProvisioned: {
      heading: "Conta ainda não configurada",
      body: "Iniciou sessão, mas nenhum registo de funcionário corresponde ao email desta conta. Peça a um admin para o adicionar ao registo com o mesmo endereço de email.",
    },
  },

  actions: {
    invalidStoreOrWeek: "Loja ou semana inválida.",
    notAuthenticated: "Não autenticado.",
    noPermissionPublish: "Não tem permissão para publicar o horário desta loja.",
    storeNotFound: "Loja não encontrada.",
    noPermissionGenerate: "Não tem permissão para gerar o horário desta loja.",
    weekPublishedUnpublishFirst: "Esta semana está publicada. Anule a publicação antes de regenerar.",
    noEmployeesToSchedule: "Esta loja não tem funcionários para escalonar.",
    endAfterStart: "A hora de fim tem de ser posterior à hora de início.",
    invalidShiftDetails: "Detalhes do turno inválidos.",
    noPermissionEditSchedule: "Não tem permissão para editar o horário desta loja.",
    invalidWeek: "Semana inválida.",
    employeeNotFound: "Funcionário não encontrado.",
    weekPublishedEditFirst: "Esta semana está publicada. Anule a publicação antes de editar.",
    shiftTimeConflict: "Esse funcionário já tem um turno exatamente a esta hora.",
    shiftAdded: "Turno adicionado.",
    shiftUpdated: "Turno atualizado.",
    invalidDeleteRequest: "Pedido de eliminação inválido.",
    shiftNotFound: "Turno não encontrado.",
    shiftNotInVisibleWeek: "O turno não está na semana visível.",
    slotNotAssigned: "Esta vaga não é um turno atribuído.",
    shiftRemoved: "Turno removido.",
    peakMustBeAtLeastMin: "A capacidade de pico tem de ser, no mínimo, igual à capacidade mínima.",
    noPermissionChangeSettings: "Não tem permissão para alterar as definições desta loja.",
    settingsSaved: "Definições guardadas.",
    noPermissionAddHoliday: "Não tem permissão para adicionar este feriado.",
    holidayDateExists: "Esta data já está marcada como feriado.",
    holidayAdded: "Feriado adicionado.",
    holidaySyncFailed: "Não foi possível obter os feriados nacionais. Tente novamente mais tarde.",
    invalidRequest: "Pedido inválido.",
    noPermissionRemoveHoliday: "Não tem permissão para remover este feriado.",
    holidayRemoved: "Feriado removido.",
    closingAfterOpening: "A hora de fecho tem de ser posterior à hora de abertura.",
    noPermissionCreateStores: "Não tem permissão para criar lojas.",
    storeCreated: "Loja criada.",
    noPermissionEditStores: "Não tem permissão para editar lojas.",
    storeUpdated: "Loja atualizada.",
    noPermissionEditEmployee: "Não tem permissão para editar este funcionário.",
    onlyAdminChangeRoleOrStore: "Só um admin pode alterar a função ou a loja de origem de um funcionário.",
    onlyManageOwnStore: "Só pode gerir funcionários da sua própria loja.",
    cantChangeOwnRole: "Não pode alterar a sua própria função.",
    homeStoreNotFound: "Loja de origem não encontrada.",
    emailAlreadyUsed: "Esse email já está a ser usado por outro funcionário.",
    employeeUpdated: "Funcionário atualizado.",
    noPermissionOnboardEmployees: "Não tem permissão para integrar novas pessoas.",
    roleNotAllowed: "Não tem permissão para atribuir essa função.",
    employeeCreated: (name: string) => `${name} foi adicionado(a) ao registo.`,
    endDateBeforeStart: "A data de fim não pode ser anterior à data de início.",
    availabilitySubmitted: "Disponibilidade submetida.",
    entryNotFound: "Esse registo já não existe.",
    entryRemoved: "Registo removido.",

    schedulePublished: "Horário publicado.",
    schedulePublishedLogged: (n: number) =>
      `Horário publicado. ${n} notificação(ões) registada(s) (email não configurado).`,
    notifiedFailedSuffix: (n: number) => ` (${n} falhada(s))`,
    schedulePublishedNotified: (n: number, failedSuffix: string) =>
      `Horário publicado. ${n} funcionário(s) notificado(s)${failedSuffix}.`,
    schedulePublishedNoEmployees: "Horário publicado. Sem funcionários atribuídos para notificar.",
    schedulePublishedNotificationsFailed: "Horário publicado, mas não foi possível enviar as notificações.",

    generatedPreserveGaps:
      "As suas edições manuais foram mantidas — as vagas restantes foram preenchidas quando possível, algumas ainda precisam de atribuição manual.",
    generatedPreserveFull:
      "As suas edições manuais foram mantidas e o resto da semana foi preenchido — cobertura total.",
    generatedGaps: "Horário gerado com vagas que precisam de atribuição manual.",
    generatedFull: "Horário gerado — cobertura total.",
    weatherSkippedNoTraffic: "Ajuste meteorológico ignorado — sem padrão de tráfego ativo para esta loja.",

    minCapacityNegative: "A capacidade mínima não pode ser negativa.",
    peakCapacityNegative: "A capacidade de pico não pode ser negativa.",
    peakRatioGreaterThanOne:
      "O rácio de pico tem de ser superior a 1 (um rácio de 1 ou menos marcaria metade do dia como pico).",
    minShiftAtLeast30: "A duração mínima do turno tem de ser, no mínimo, 30 minutos.",
    minShiftMultipleOf30: "A duração mínima do turno tem de ser um múltiplo de 30 minutos.",
    invalidSettings: "Definições inválidas.",
    nameRequired: "O nome é obrigatório.",
    nameTooLong: "O nome é demasiado longo.",
    enterValidDate: "Introduza uma data válida.",
    invalidHoliday: "Feriado inválido.",
    enterValidOpenTime: "Introduza uma hora de abertura válida.",
    enterValidCloseTime: "Introduza uma hora de fecho válida.",
    invalidStoreDetails: "Detalhes da loja inválidos.",
    enterValidEmail: "Introduza um endereço de email válido.",
    weeklyHoursWholeNumber: "As horas semanais têm de ser um número inteiro.",
    weeklyHoursAtLeast1: "As horas semanais têm de ser, no mínimo, 1.",
    weeklyHoursMax80: "As horas semanais não podem exceder 80.",
    maxDailyWholeNumber: "O máximo de horas diárias tem de ser um número inteiro.",
    maxDailyAtLeast1: "O máximo de horas diárias tem de ser, no mínimo, 1.",
    maxDailyMax24: "O máximo de horas diárias não pode exceder 24.",
    pickHomeStore: "Escolha uma loja de origem.",
    invalidEmployeeDetails: "Detalhes do funcionário inválidos.",
    pickStartDate: "Escolha uma data de início.",
    pickEndDate: "Escolha uma data de fim.",
    reasonTooLong: "Mantenha o motivo até 200 caracteres.",

    noHomeStoreForVacation: "Precisa de uma loja antes de pedir férias. Escolha uma primeiro.",
    vacationRequestSubmitted: "Pedido de férias submetido.",
    noPermissionReviewVacation: "Não tem permissão para rever este pedido de férias.",
    vacationAlreadyReviewed: "Este pedido já foi revisto.",
    vacationApproved: "Pedido de férias aprovado.",
    vacationRejected: "Pedido de férias rejeitado.",
    invalidVacationAllowance: "Quota de férias inválida.",
    vacationAllowanceWholeNumber: "Os dias de férias têm de ser um número inteiro.",
    vacationAllowanceNotNegative: "Os dias de férias não podem ser negativos.",
    vacationAllowanceMax60: "Os dias de férias não podem exceder 60.",
    noPermissionManageAllowances: "Não tem permissão para configurar quotas de férias.",
    vacationAllowanceUpdated: "Quota de férias atualizada.",
    homeStoreAlreadySet: "A sua loja de origem já está definida.",
    homeStoreChosen: (storeName: string) => `Loja de origem definida para ${storeName}.`,
  },

  notifications: {
    subject: (weekLabel: string, store: string) =>
      `O seu horário de ${weekLabel} está pronto — ${store}`,
    greeting: (name: string) => `Olá ${name},`,
    publishedLine: (store: string, weekLabel: string) =>
      `O seu gestor publicou o horário de ${store} — semana de ${weekLabel}.`,
    yourShifts: (totalHours: number) => `Os seus turnos (${totalHours}h no total):`,
    noShifts: "Não tem turnos atribuídos esta semana.",
    signInHint: "Inicie sessão no escalonador para ver a semana completa.",
    heading: "Horário publicado",
    subheading: (store: string, weekLabel: string) => `${store} — semana de ${weekLabel}`,
  },
};

export default ptPT;
