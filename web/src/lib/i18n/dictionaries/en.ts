/**
 * English dictionary — the source of truth for the app's translatable shape.
 * `pt-PT.ts` is typed against `Dictionary` (= `typeof en`), so TypeScript
 * fails to compile if a key is missing, extra, or a parameterized string's
 * function signature drifts between the two locales.
 *
 * Static text is a plain string; parameterized/pluralized text is a function
 * — this avoids a runtime `{token}` interpolation engine entirely (see
 * PROJECT_CORE.md's minimal-dependency stance and the i18n overhaul plan).
 */

const en = {
  common: {
    save: "Save",
    saving: "Saving…",
    saveChanges: "Save changes",
    cancel: "Cancel",
    delete: "Delete",
    removeAria: "Remove",
    closeAria: "Close",
    loading: "Loading…",
    optionalHint: "(optional)",
    notAvailable: "Not available",
    accountFallback: "Account",
    otherStoreFallback: "Other store",
    emptyDatabase: {
      heading: "No stores yet",
      body: "Seed the database to get started: ",
    },
  },

  nav: {
    dashboard: "Dashboard",
    stores: "Stores",
    employees: "Employees",
    onboarding: "Onboarding",
    schedules: "Schedules",
    hoursBank: "Hours Bank",
    availability: "My Availability",
    vacation: "Vacation",
    analytics: "Analytics",
    settings: "Settings",
    home: "Home",
    alerts: "Alerts",
  },

  appShell: {
    sideBrand: "Artisan Bakeworks",
    sideSubtitle: "Admin Console",
    newShift: "New Shift",
    topBrand: "Artisan Workforce",
    settingsAria: "Settings",
  },

  languageSwitcher: {
    label: "Language",
    en: "English",
    ptPT: "Português",
  },

  schedule: {
    toolbarTitle: "Schedule Builder",
    published: "Published",
    unpublishedDraft: "Unpublished Draft",
    prevWeekAria: "Previous week",
    nextWeekAria: "Next week",
    addShiftAria: "Add shift",
    savingPill: "Saving…",
    todaySuffix: " (Today)",
    draftWatermark: "DRAFT",
    teamMembers: "TEAM MEMBERS",
    hoursSummary: (assigned: number, contracted: number) => `${assigned}/${contracted}h`,
    seniorsGroup: "Seniors — Rank 1",
    juniorsGroup: "Juniors — Rank 2",
    unassignedLabel: "Unassigned",
    genericShiftLabel: "Shift",
    noStoreState: {
      heading: "No store assigned",
      body: "Your account isn't linked to a store yet. Ask an admin to set your home store.",
    },
    notPublishedState: {
      heading: "Schedule not published yet",
      body: (storeName: string, weekLabel: string) =>
        `The schedule for ${storeName} · ${weekLabel} hasn't been published. Check back once your manager publishes it.`,
    },
  },

  roles: {
    opening: "Opening",
    midday: "Midday",
    closing: "Closing",
  },

  shiftEditor: {
    newShift: "New shift",
    editShift: "Edit shift",
    startTime: "Start time",
    endTime: "End time",
    role: "Role",
    invalidTimes: "Enter valid times.",
    endAfterStart: "End time must be after the start time.",
    deleteShift: "Delete Shift",
    addShift: "Add shift",
  },

  generate: {
    generating: "Generating…",
    autoGenerate: "Auto-Generate",
    chooseDialog: {
      ariaLabel: "Regenerate this week's schedule",
      body: "This week already has shifts. Keep what's there and fill in the rest, or start over from a blank week?",
      keepEdits: "Keep my edits",
      startFresh: "Start fresh",
    },
    manualConflictDialog: {
      ariaLabel: "Couldn't build around manual edits",
      body: "Couldn't generate a schedule around your manual edits — a conflict makes it impossible (e.g. overlapping shifts, a Rank 2 without a Rank 1, or someone scheduled while unavailable).",
      startFresh: "Start fresh",
      keepEditingManually: "Keep editing manually",
    },
    summary: {
      /** `hours` arrives pre-formatted (lib/hours-view.ts::formatHours, already incl. "h"). */
      stats: (shifts: number, hours: string, coveragePercent: number) =>
        `${shifts} shifts · ${hours} · ${coveragePercent}% coverage`,
      gapsLine: (gaps: number, gapHours: string) =>
        `${gaps} open slot${gaps === 1 ? "" : "s"} (${gapHours}) left for manual assignment`,
      conflictsLine: (conflicts: number) =>
        `${conflicts} conflict${conflicts === 1 ? "" : "s"} flagged on the canvas`,
    },
  },

  publish: {
    published: "Published",
    publishing: "Publishing…",
    publishSchedule: "Publish Schedule",
  },

  conflicts: {
    overlap: (range: string, elsewhere: boolean) =>
      elsewhere ? `Overlaps a shift at another store (${range})` : `Overlaps a shift (${range})`,
    unavailable: (reason: string) => `Employee is unavailable: ${reason}`,
    rank2Alone: (time: string) => `Rank 2 alone from ${time} — a Rank 1 must be present (§6.1)`,
    overtimeWeekly: (worked: string, contract: number) =>
      `Over contract: ${worked} of ${contract}h this week`,
    overtimeDaily: (worked: string, max: number) =>
      `Exceeds max daily hours: ${worked} of ${max}h`,
    tooManyShifts: (count: number, max: number) =>
      `${count} shifts on this day — max is ${max} (§6.2)`,
  },

  employees: {
    heading: "Employees",
    personCount: (n: number) => `${n} ${n === 1 ? "person" : "people"}`,
    introPrefix: "The team homed at ",
    introSuffix:
      ', grouped by rank. Ranks drive the "never leave a Rank 2 alone" rule (§6.1) during scheduling.',
    introEditHint: " Select a teammate to edit their details.",
    emptyRoster: {
      heading: "No employees yet",
      body: (storeName: string) =>
        `No one is homed at ${storeName}. Employees are provisioned into the roster before they sign in.`,
    },
    forbidden: {
      heading: "Employees are restricted",
      body: "You don't have permission to view this store's roster. Contact an admin or your store manager.",
    },
    roleBadge: {
      ADMIN: "Admin",
      MANAGER: "Manager",
    },
    contractLabels: {
      FULL_TIME: "Full-time",
      PART_TIME: "Part-time",
    },
    contractBadge: (kind: string, weeklyHours: number) => `${kind} · ${weeklyHours}h/wk`,
    maxPerDay: (hours: number) => `max ${hours}h/day`,
    editor: {
      editTitle: (name: string) => `Edit ${name}`,
      closeAria: "Close",
      fields: {
        name: "Name",
        email: "Email",
        rank: "Rank",
        contract: "Contract",
        weeklyHours: "Weekly hours",
        maxHoursPerDay: "Max hours / day",
        role: "Role",
        homeStore: "Home store",
      },
      cantChangeOwnRole: "You can't change your own role.",
      roleOptions: {
        EMPLOYEE: "Employee",
        MANAGER: "Manager",
        ADMIN: "Admin",
        HR: "HR",
      },
      rankOptions: {
        RANK_1: "Rank 1 — Senior",
        RANK_2: "Rank 2 — Junior",
      },
      contractOptions: {
        FULL_TIME: "Full-time",
        PART_TIME: "Part-time",
      },
      cancel: "Cancel",
      saving: "Saving…",
      saveChanges: "Save changes",
    },
  },

  onboarding: {
    heading: "Onboarding",
    intro:
      "Add a new person to the roster. They'll be linked to their account automatically the first time they sign in with this email — no invite to send.",
    hrRoleHint: "As HR, you can onboard Employees and Managers. Ask an admin for other roles.",
    forbidden: {
      heading: "Onboarding is restricted",
      body: "You don't have permission to onboard new people. Contact an admin or HR.",
    },
    submit: "Add to roster",
    submitting: "Adding…",
  },

  availability: {
    heading: "My Availability",
    intro:
      "Let your manager know when you're unavailable. The scheduler respects these when it generates a new schedule, and flags any published shift that clashes with an absence.",
    requestTitle: "Request time off",
    fields: {
      type: "Type",
      from: "From",
      to: "To",
      reason: "Reason",
      reasonPlaceholder: "e.g. Family trip",
    },
    submitting: "Submitting…",
    submitRequest: "Submit request",
    submittedTitle: "Your submitted availability",
    emptyList: "You haven't submitted any time off yet.",
    removeAria: "Remove",
    typeLabels: {
      VACATION: "Vacation",
      SICK_LEAVE: "Sick leave",
      APPOINTMENT: "Appointment",
      CONTRACTUAL: "Contractual restriction",
      OTHER: "Other",
    },
  },

  vacation: {
    heading: "Vacation",
    intro:
      "Request time off and track its approval status. Once your store manager approves it, it blocks scheduling like any other absence.",
    balance: {
      usedOf: (used: number, allowance: number) => `${used} of ${allowance} days used this year`,
      remaining: (n: number) => `${n} day${n === 1 ? "" : "s"} remaining`,
    },
    requestTitle: "Request vacation",
    fields: {
      from: "From",
      to: "To",
      reason: "Reason",
      reasonPlaceholder: "e.g. Family trip",
    },
    submitting: "Submitting…",
    submitRequest: "Submit request",
    submittedTitle: "Your vacation requests",
    emptyList: "You haven't requested any vacation yet.",
    withdrawAria: "Withdraw",
    statusLabels: {
      PENDING: "Pending",
      APPROVED: "Approved",
      REJECTED: "Rejected",
    },
    noStore: {
      heading: "No store assigned",
      body: "You need a store before you can request vacation — it decides which manager approves your request. Choose one below.",
      pickLabel: "Store",
      confirm: "Confirm store",
      confirming: "Saving…",
    },
    approvals: {
      heading: "Pending approvals",
      empty: "No vacation requests waiting on you.",
      reviewNotePlaceholder: "Note (optional)",
      approve: "Approve",
      reject: "Reject",
      reviewing: "Saving…",
    },
    allowances: {
      heading: "Vacation allowances",
      intro:
        "Annual paid-vacation-day quota per employee. Adjust it here — requests are still submitted by the employee and approved by their store manager separately.",
      noStore: "No home store",
      daysColumn: "Days/year",
      usedColumn: "Used this year",
      remainingColumn: "Remaining",
      save: "Save",
      saving: "Saving…",
    },
  },

  hours: {
    heading: "Hours Bank",
    personCount: (n: number) => `${n} ${n === 1 ? "person" : "people"}`,
    intro:
      "Hours worked in published schedules versus contracted hours, per person. Select someone to see their week-by-week ledger.",
    forbidden: {
      heading: "Hours bank is restricted",
      body: "You can only see your own hours bank, or those of employees in your jurisdiction.",
    },
    allEmployees: "All employees",
    noHomeStore: "No home store",
    contractSuffix: (weeklyHours: number) => `${weeklyHours}h/wk contract`,
    balance: "Balance",
    worked: "Worked",
    contracted: "Contracted",
    overWeeks: (n: number) => (n === 1 ? "over 1 completed week" : `over ${n} completed weeks`),
    inPublishedWeeks: "in published weeks, all stores",
    owedAcrossWeeks: "owed across those weeks",
    weekColumn: "Week",
    inProgress: "In progress",
    footnote:
      "Only published schedules count. The current week joins the balance once it ends, and hours worked at other stores credit this bank too.",
    emptyLedger: {
      heading: "Nothing on the ledger yet",
      body: "The bank starts counting when a schedule with this person's shifts is published.",
    },
    emptyOverview: "No employees homed at this store yet.",
    weeksCounted: (n: number) => (n === 1 ? "1 week counted" : `${n} weeks counted`),
    allEmployeesLink: "All employees",
  },

  settings: {
    heading: "Store Settings",
    intro: (storeName: string) =>
      `These parameters drive Auto-Generate for ${storeName}. Staffing minimums depend on how many people are typically available and the store's customer level, so they're configured per store rather than fixed globally.`,
    forbidden: {
      heading: "Settings are restricted",
      body: "You don't have permission to configure store settings. Contact an admin or your store manager.",
    },
    fields: {
      minStaffCapacity: {
        label: "Minimum staff capacity",
        help: "Minimum required capacity (sum of Rank weights — Rank 1 = 1.0, Rank 2 = 0.5) outside of peak blocks. Depends on how many people are typically available and the baseline customer level.",
      },
      peakStaffCapacity: {
        label: "Peak staff capacity",
        help: "Minimum required capacity during high-traffic blocks. Must be at least the minimum capacity above.",
      },
      peakTrafficRatio: {
        label: "Peak traffic ratio",
        help: "A 30-minute block counts as peak when its traffic is at least this many times the store's average for that day. Compared per day, not per week, so a much busier weekend doesn't mask weekday rushes. Must be greater than 1.",
      },
      minShiftMinutes: {
        label: "Minimum shift length (minutes)",
        help: "Shortest shift the engine will generate. Must be a multiple of 30 minutes.",
      },
      weatherAdjustment: {
        label: "Coastal Heuristics — weather-adjusted staffing",
        help: "Nudges next week's traffic curve up or down from the forecast (rain, heatwaves, sunny days) before Auto-Generate runs. The adjustment strengthens as the target date gets closer and the forecast becomes more reliable. Only enable this for weather-sensitive stores.",
      },
    },
    saving: "Saving…",
    saveChanges: "Save changes",
  },

  holidays: {
    heading: "Holidays",
    description:
      "Auto-Generate treats a holiday like a weekend day: it reuses the store's Saturday traffic pattern for that date instead of the actual weekday's.",
    fields: {
      name: "Name",
      namePlaceholder: "e.g. Christmas Day",
      date: "Date",
      repeatsYearly: "Repeats every year",
      appliesTo: "Applies to",
      storeOnly: "This store only",
      allStores: "All stores (national holiday)",
    },
    adding: "Adding…",
    addHoliday: "Add holiday",
    syncing: "Syncing…",
    syncButton: "Sync National Holidays",
    syncSuccess: (n: number) =>
      n === 0
        ? "National holidays are already up to date."
        : `${n} national holiday${n === 1 ? "" : "s"} imported.`,
    emptyState: "No holidays configured yet.",
    yearlyConnector: " · yearly",
    allStoresConnector: " · all stores",
    removeAria: "Remove",
  },

  stores: {
    heading: "Stores",
    countBadge: (n: number) => `${n} ${n === 1 ? "store" : "stores"}`,
    description:
      "Every store in the chain. Select one to edit its name or operating hours, or jump to its roster and scheduling settings.",
    emptyState: {
      heading: "No stores yet",
      body: "Create the first store to start building rosters and schedules.",
    },
    forbidden: {
      heading: "Stores are restricted",
      body: "Only an admin can manage store records. Contact an admin if you need a store added or renamed.",
    },
    newStore: "New store",
    viewRosterTitle: "View roster",
    schedulingSettingsTitle: "Scheduling settings",
    employeeCount: (n: number) => `${n} ${n === 1 ? "employee" : "employees"}`,
    managerCount: (n: number) => `${n} ${n === 1 ? "manager" : "managers"}`,
    editor: {
      newStoreTitle: "New store",
      editTitle: (name: string) => `Edit ${name}`,
      closeAria: "Close",
      fields: {
        name: "Store name",
        namePlaceholder: "e.g. Downtown Bakery",
        opens: "Opens",
        closes: "Closes",
      },
      createHelp:
        "Staffing parameters (minimum/peak capacity, peak ratio, minimum shift length) start at their defaults — adjust them on the Settings screen after creating the store.",
      cancel: "Cancel",
      saving: "Saving…",
      createStore: "Create store",
      saveChanges: "Save changes",
    },
  },

  auth: {
    notProvisioned: {
      heading: "Account not set up yet",
      body: "You're signed in, but no employee record matches this account's email. Ask an admin to add you to the roster with the same email address.",
    },
  },

  actions: {
    invalidStoreOrWeek: "Invalid store or week.",
    notAuthenticated: "Not authenticated.",
    noPermissionPublish: "You don't have permission to publish this store's schedule.",
    storeNotFound: "Store not found.",
    noPermissionGenerate: "You don't have permission to generate this store's schedule.",
    weekPublishedUnpublishFirst: "This week is published. Unpublish it before regenerating.",
    noEmployeesToSchedule: "This store has no employees to schedule.",
    endAfterStart: "End time must be after the start time.",
    invalidShiftDetails: "Invalid shift details.",
    noPermissionEditSchedule: "You don't have permission to edit this store's schedule.",
    invalidWeek: "Invalid week.",
    employeeNotFound: "Employee not found.",
    weekPublishedEditFirst: "This week is published. Unpublish it before editing.",
    shiftTimeConflict: "That employee already has a shift at this exact time.",
    shiftAdded: "Shift added.",
    shiftUpdated: "Shift updated.",
    invalidDeleteRequest: "Invalid delete request.",
    shiftNotFound: "Shift not found.",
    shiftNotInVisibleWeek: "Shift is not in the visible week.",
    slotNotAssigned: "This slot isn't an assigned shift.",
    shiftRemoved: "Shift removed.",
    peakMustBeAtLeastMin: "Peak capacity must be at least the minimum capacity.",
    noPermissionChangeSettings: "You don't have permission to change this store's settings.",
    settingsSaved: "Settings saved.",
    noPermissionAddHoliday: "You don't have permission to add this holiday.",
    holidayDateExists: "This date is already marked as a holiday.",
    holidayAdded: "Holiday added.",
    holidaySyncFailed: "Failed to fetch national holidays. Try again later.",
    invalidRequest: "Invalid request.",
    noPermissionRemoveHoliday: "You don't have permission to remove this holiday.",
    holidayRemoved: "Holiday removed.",
    closingAfterOpening: "Closing time must be after opening time.",
    noPermissionCreateStores: "You don't have permission to create stores.",
    storeCreated: "Store created.",
    noPermissionEditStores: "You don't have permission to edit stores.",
    storeUpdated: "Store updated.",
    noPermissionEditEmployee: "You don't have permission to edit this employee.",
    onlyAdminChangeRoleOrStore: "Only an admin can change an employee's role or home store.",
    onlyManageOwnStore: "You can only manage employees in your own store.",
    cantChangeOwnRole: "You can't change your own role.",
    homeStoreNotFound: "Home store not found.",
    emailAlreadyUsed: "That email is already used by another employee.",
    employeeUpdated: "Employee updated.",
    noPermissionOnboardEmployees: "You don't have permission to onboard new people.",
    roleNotAllowed: "You're not allowed to assign that role.",
    employeeCreated: (name: string) => `${name} was added to the roster.`,
    endDateBeforeStart: "The end date can't be before the start date.",
    availabilitySubmitted: "Availability submitted.",
    entryNotFound: "That entry no longer exists.",
    entryRemoved: "Entry removed.",

    schedulePublished: "Schedule published.",
    schedulePublishedLogged: (n: number) =>
      `Schedule published. ${n} notification(s) logged (email not configured).`,
    notifiedFailedSuffix: (n: number) => ` (${n} failed)`,
    schedulePublishedNotified: (n: number, failedSuffix: string) =>
      `Schedule published. ${n} employee(s) notified${failedSuffix}.`,
    schedulePublishedNoEmployees: "Schedule published. No assigned employees to notify.",
    schedulePublishedNotificationsFailed: "Schedule published, but notifications could not be sent.",

    generatedPreserveGaps:
      "Your manual edits were kept — remaining slots were filled where possible, some still need manual assignment.",
    generatedPreserveFull:
      "Your manual edits were kept and the rest of the week was filled in — full coverage.",
    generatedGaps: "Schedule generated with gaps that need manual assignment.",
    generatedFull: "Schedule generated — full coverage.",
    weatherSkippedNoTraffic: "Weather adjustment skipped — no active traffic pattern for this store.",

    minCapacityNegative: "Minimum capacity can't be negative.",
    peakCapacityNegative: "Peak capacity can't be negative.",
    peakRatioGreaterThanOne:
      "Peak ratio must be greater than 1 (a ratio of 1 or less would flag half the day as peak).",
    minShiftAtLeast30: "Minimum shift length must be at least 30 minutes.",
    minShiftMultipleOf30: "Minimum shift length must be a multiple of 30 minutes.",
    invalidSettings: "Invalid settings.",
    nameRequired: "Name is required.",
    nameTooLong: "Name is too long.",
    enterValidDate: "Enter a valid date.",
    invalidHoliday: "Invalid holiday.",
    enterValidOpenTime: "Enter a valid opening time.",
    enterValidCloseTime: "Enter a valid closing time.",
    invalidStoreDetails: "Invalid store details.",
    enterValidEmail: "Enter a valid email address.",
    weeklyHoursWholeNumber: "Weekly hours must be a whole number.",
    weeklyHoursAtLeast1: "Weekly hours must be at least 1.",
    weeklyHoursMax80: "Weekly hours can't exceed 80.",
    maxDailyWholeNumber: "Max daily hours must be a whole number.",
    maxDailyAtLeast1: "Max daily hours must be at least 1.",
    maxDailyMax24: "Max daily hours can't exceed 24.",
    pickHomeStore: "Pick a home store.",
    invalidEmployeeDetails: "Invalid employee details.",
    pickStartDate: "Pick a start date.",
    pickEndDate: "Pick an end date.",
    reasonTooLong: "Keep the reason under 200 characters.",

    noHomeStoreForVacation: "You need a store before requesting vacation. Choose one first.",
    vacationRequestSubmitted: "Vacation request submitted.",
    noPermissionReviewVacation: "You don't have permission to review this vacation request.",
    vacationAlreadyReviewed: "This request has already been reviewed.",
    vacationApproved: "Vacation request approved.",
    vacationRejected: "Vacation request rejected.",
    invalidVacationAllowance: "Invalid vacation allowance.",
    vacationAllowanceWholeNumber: "Vacation days must be a whole number.",
    vacationAllowanceNotNegative: "Vacation days can't be negative.",
    vacationAllowanceMax60: "Vacation days can't exceed 60.",
    noPermissionManageAllowances: "You don't have permission to configure vacation allowances.",
    vacationAllowanceUpdated: "Vacation allowance updated.",
    homeStoreAlreadySet: "Your home store is already set.",
    homeStoreChosen: (storeName: string) => `Home store set to ${storeName}.`,
  },

  notifications: {
    subject: (weekLabel: string, store: string) =>
      `Your schedule for ${weekLabel} is ready — ${store}`,
    greeting: (name: string) => `Hi ${name},`,
    publishedLine: (store: string, weekLabel: string) =>
      `Your manager published the schedule for ${store} — week of ${weekLabel}.`,
    yourShifts: (totalHours: number) => `Your shifts (${totalHours}h total):`,
    noShifts: "No shifts assigned to you this week.",
    signInHint: "Sign in to the scheduler to see the full week.",
    heading: "Schedule published",
    subheading: (store: string, weekLabel: string) => `${store} — week of ${weekLabel}`,
  },
};

export default en;
export type Dictionary = typeof en;
