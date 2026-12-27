import type { Category, Language, Severity, Source } from "@besafe/shared";

export type { Language };

/** A piece of a sentence: plain text, or a run in a fixed direction (so Hebrew and Latin symbols never scramble each other). */
export type Segment = string | { ltr: string } | { rtl: string };

/** UI strings. Hebrew and English are both required (product spec); wording follows the designs. */
export type Messages = {
  languageSwitcher: { label: string };
  brand: { name: string; footer: string };
  login: {
    headline: [string, string, string];
    intro: string;
    navRules: string;
    navReports: string;
    navStats: string;
    title: string;
    subtitle: string;
    passwordLabel: string;
    showPassword: string;
    hidePassword: string;
    submit: string;
    submitting: string;
    hint: string;
    errorWrong: string;
    errorEmpty: string;
    errorFailed: string;
  };
  nav: {
    main: string;
    admin: string;
    rules: string;
    reports: string;
    statistics: string;
    watchlist: string;
    team: string;
    localDashboard: string;
    renderDashboard: string;
    demoDashboard: string;
    signOut: string;
  };
  rules: {
    title: string;
    /** "8 rules · 7 on" */
    count: (total: number, active: number) => string;
    /** "Showing 1–10 of 44 rules" */
    showing: (from: number, to: number, total: number) => string;
    tableLabel: string;
    /** The "Show more (+2)" / "Show less" control under a long keyword list (one per language). */
    keywordsToggle: {
      showMore: (hidden: number) => string;
      showLess: string;
      /** Accessible names: they begin with the visible text and say which language they open. */
      showMoreLabel: (hidden: number, language: string) => string;
      showLessLabel: (language: string) => string;
      languageName: Record<"he" | "en", string>;
    };
    columns: { rule: string; category: string; severity: string; keywords: string; status: string; actions: string };
    /** The Edit button of a row, and its accessible name. */
    edit: string;
    editLabel: (ruleId: string) => string;
    /** Accessible name of the read-only status switch of one rule. */
    statusLabel: (ruleId: string) => string;
    on: string;
    off: string;
    /** The status switch could not be changed: the previous status was restored. */
    statusFailed: Record<"generic" | "network" | "notFound" | "rejected", string>;
    /** The notice on the list after the editor saved a rule. */
    saved: (ruleId: string) => string;
    refreshFailed: string;
    refresh: string;
    emptyTitle: string;
    emptyHint: string;
    /** The filter bar above the table. */
    filters: {
      label: string;
      search: string;
      searchPlaceholder: string;
      category: string;
      allCategories: string;
      severity: string;
      allSeverities: string;
      status: string;
      allStatuses: string;
      active: string;
      inactive: string;
      clear: string;
      /** "12 of 44 rules": the rules that match the filters out of all the rules. */
      count: (matching: number, total: number) => string;
      noMatchTitle: string;
      noMatchHint: string;
    };
  };
  severity: Record<Severity, string> & { support: string };
  categories: Record<Category, string>;
  reports: {
    title: string;
    subtitleUser: string;
    subtitleAll: string;
    viewLabel: string;
    viewUser: string;
    viewAll: string;
    filtersLabel: string;
    rule: string;
    allRules: string;
    severity: string;
    allLevels: string;
    source: string;
    allSources: string;
    from: string;
    to: string;
    clear: string;
    sources: Record<Source, string>;
    dateInvalid: string;
    dateRange: string;
    tableLabel: string;
    columns: { when: string; source: string; severity: string; rules: string; status: string; excerpt: string };
    reportedAt: (time: string) => string;
    automatic: string;
    metadataOnly: string;
    sourceHelp: { button: string; title: string; items: Record<Source, string> };
    showExcerpt: (when: string) => string;
    hideExcerpt: (when: string) => string;
    excerptCaption: Segment[];
    showing: (from: number, to: number, total: number) => string;
    emptyTitle: string;
    emptyHint: string;
  };
  stats: {
    title: string;
    subtitle: string;
    filtersLabel: string;
    from: string;
    to: string;
    refresh: string;
    dateInvalid: string;
    dateRange: string;
    totalFlags: string;
    totalReports: string;
    topRule: string;
    topRuleNone: string;
    matches: (count: number) => string;
    bySeverity: string;
    emptyTitle: string;
    emptyHint: string;
  };
  editor: {
    back: string;
    title: string;
    activeLabel: string;
    notFoundTitle: string;
    notFoundHint: (ruleId: string) => string;
    details: string;
    category: string;
    severity: string;
    keywords: string;
    keywordsHeading: Record<Language, string>;
    languageName: Record<Language, string>;
    addKeywordLabel: Record<Language, string>;
    add: string;
    removeKeyword: (keyword: string) => string;
    keywordNotes: { he: Segment[][]; en: Segment[][]; both: Segment[] };
    keywordProblem: Record<"empty" | "tooLong" | "duplicate" | "full", string>;
    readerReason: string;
    readerLabel: (language: Language) => string;
    reason: string;
    reasonLabel: (language: Language) => string;
    characters: (used: number, max: number) => string;
    rewrites: string;
    rewriteLabel: (language: Language, n: number) => string;
    addRewrite: string;
    removeRewrite: (language: Language, n: number) => string;
    rewritesLocked: string;
    testBox: {
      title: string;
      hint: string;
      sampleLabel: string;
      run: string;
      blank: string;
      invalid: string;
      stale: string;
      match: string;
      noMatch: string;
      noMatchDetail: (tested: number) => string;
      language: (name: string) => string;
      editedMatched: string;
      editedNotMatched: string;
      editedOff: string;
      others: string;
      words: string;
    };
    save: string;
    cancel: string;
    saving: string;
    noChanges: string;
    saveFailed: Record<"generic" | "network" | "notFound" | "rejected", string>;
    problemsTitle: (count: number) => string;
    issues: {
      keywordsMin: (language: string) => string;
      keywordsMax: (language: string, max: number) => string;
      keywordEmpty: (language: string, n: number) => string;
      keywordTooLong: (language: string, n: number, max: number) => string;
      reasonEmpty: (language: string) => string;
      reasonTooLong: (language: string, max: number) => string;
      rewritesMax: (language: string, max: number) => string;
      rewriteEmpty: (language: string, n: number) => string;
      rewriteTooLong: (language: string, n: number, max: number) => string;
      selfHarmRewrites: string;
      other: string;
    };
  };
  /** The page controls shared by the Rules and Reports screens. */
  watchlist: {
    title: string;
    subtitle: string;
    tabsLabel: string;
    overview: string;
    accounts: string;
    /** Footnote under both views: AI suspicion only, authorship unverified. */
    disclaimer: string;
    refresh: string;
    emptyTitle: string;
    emptyHint: string;
    /** Shown when the cursor pages could not all be loaded: totals are then partial. */
    partialNote: (loaded: number) => string;
    risk: { suspected: string; high_risk: string; critical: string };
    overviewView: {
      kpiFlagged: string;
      kpiIncidents: string;
      kpiRepeat: string;
      kpiRepeatHint: string;
      kpiCritical: string;
      kpiCriticalHint: string;
      riskChartTitle: string;
      riskChartHint: string;
      donutCenter: string;
      incidentsChartTitle: string;
      incidentsChartHint: string;
      buckets: { one: string; few: string; many: string };
      chartSummary: (title: string, parts: string) => string;
      accountsCount: (count: number) => string;
    };
    accountsView: {
      searchLabel: string;
      searchPlaceholder: string;
      sortLabel: string;
      sort: { incidents: string; risk: string; confidence: string; lastSeen: string };
      columns: { username: string; incidents: string; risk: string; confidence: string; lastSeen: string; attribution: string };
      unverified: string;
      tableLabel: string;
      /** Search and sorting only see the accounts that were loaded. */
      loadedNote: (loaded: number) => string;
      showing: (from: number, to: number, total: number) => string;
      noMatchesTitle: string;
      noMatchesHint: string;
      clearSearch: string;
      openDetails: (username: string) => string;
    };
    drawer: {
      title: string;
      close: string;
      incidents: string;
      risk: string;
      confidence: string;
      confidenceNote: string;
      firstSeen: string;
      lastSeen: string;
      excerpt: string;
      excerptNote: string;
      attribution: string;
      unverified: string;
      unverifiedNote: string;
      actions: string;
      dismiss: string;
      remove: string;
      dismissHint: string;
      removeHint: string;
      confirmDismissTitle: (username: string) => string;
      confirmDismissBody: string;
      confirmRemoveTitle: (username: string) => string;
      confirmRemoveBody: string;
      confirmDismiss: string;
      confirmRemove: string;
      cancel: string;
      working: string;
      errorGeneric: string;
      errorNetwork: string;
      errorNotFound: string;
      retry: string;
    };
  };
  pagination: {
    pagesLabel: string;
    previous: string;
    next: string;
    page: (number: number) => string;
  };
  states: {
    loading: string;
    emptyTitle: string;
    errorGeneric: string;
    errorNetwork: string;
    retry: string;
  };
};

export const messages: Record<Language, Messages> = {
  en: {
    languageSwitcher: { label: "Language" },
    brand: { name: "Warnly", footer: "Warnly · BeSafe 2026 · QueenB Hackathon" },
    login: {
      headline: ["Detect.", "Explain.", "Protect."],
      intro:
        "This is where the Warnly team updates detection rules, reviews anonymous reports and follows what teens run into on Instagram.",
      navRules: "Rules",
      navReports: "Reports",
      navStats: "Stats",
      title: "Team sign-in",
      subtitle: "Enter the shared Warnly team password.",
      passwordLabel: "Password",
      showPassword: "Show password",
      hidePassword: "Hide password",
      submit: "Sign in",
      submitting: "Signing in…",
      hint: "Don't have the password? Ask your team lead.",
      errorWrong: "Wrong password. Please try again.",
      // Not in the designs (proposed): blank submit and non-401 failures.
      errorEmpty: "Enter the password.",
      errorFailed: "Something went wrong. Please try again.",
    },
    nav: {
      main: "Main navigation",
      admin: "Admin",
      rules: "Rules",
      reports: "Reports",
      statistics: "Statistics",
      watchlist: "Watchlist",
      team: "Warnly team",
      localDashboard: "Dashboard · Local",
      renderDashboard: "Dashboard · Render",
      demoDashboard: "Dashboard · Demo",
      signOut: "Sign out",
    },
    rules: {
      title: "Rules",
      count: (total, active) => `${total} ${total === 1 ? "rule" : "rules"} · ${active} on`,
      showing: (from, to, total) => `Showing ${from}–${to} of ${total} ${total === 1 ? "rule" : "rules"}`,
      tableLabel: "Detection rules",
      keywordsToggle: {
        showMore: (hidden) => `Show more (+${hidden})`,
        showLess: "Show less",
        showMoreLabel: (hidden, language) => `Show more (+${hidden}), ${language} keywords`,
        showLessLabel: (language) => `Show less, ${language} keywords`,
        languageName: { he: "Hebrew", en: "English" },
      },
      columns: { rule: "Rule", category: "Category", severity: "Severity", keywords: "Keywords (HE / EN)", status: "Status", actions: "Actions" },
      edit: "Edit",
      editLabel: (ruleId) => `Edit ${ruleId}`,
      statusLabel: (ruleId) => `Status of ${ruleId}`,
      on: "On",
      off: "Off",
      statusFailed: {
        generic: "Could not change the status. It was restored. Try again.",
        network: "Can't reach the server. The status was restored. Try again.",
        notFound: "This rule no longer exists. Refresh the list.",
        rejected: "The server did not accept the change. The status was restored.",
      },
      saved: (ruleId) => `Rule ${ruleId} was saved.`,
      refreshFailed: "The change was saved, but the list could not be refreshed.",
      refresh: "Refresh",
      emptyTitle: "No rules yet.",
      emptyHint: "Rules will appear here once they are added.",
      filters: {
        label: "Filter rules",
        search: "Rule ID",
        searchPlaceholder: "Search by rule ID",
        category: "Category",
        allCategories: "All categories",
        severity: "Severity",
        allSeverities: "All severities",
        status: "Status",
        allStatuses: "All statuses",
        active: "Active",
        inactive: "Inactive",
        clear: "Clear filters",
        count: (matching, total) => `${matching} of ${total} ${total === 1 ? "rule" : "rules"}`,
        noMatchTitle: "No matching rules",
        noMatchHint: "Try a different search or clear the filters.",
      },
    },
    severity: { low: "Low", medium: "Medium", high: "High", support: "support" },
    categories: {
      harassment: "Harassment and bullying",
      hate_speech: "Hate speech",
      threats: "Threats and violence",
      personal_info: "Sharing personal info",
      grooming_signals: "Grooming warning signs",
      sexual_content: "Unwanted sexual content",
      self_harm: "Self-harm and distress",
      scam: "Scams and phishing",
    },
    reports: {
      title: "Reports",
      subtitleUser: "User reports · newest first",
      subtitleAll: "All flags · newest first",
      viewLabel: "View",
      viewUser: "User reports",
      viewAll: "All flags",
      filtersLabel: "Filters",
      rule: "Rule",
      allRules: "All rules",
      severity: "Severity",
      allLevels: "All levels",
      source: "Source",
      allSources: "All sources",
      from: "From",
      to: "To",
      clear: "Clear filters",
      sources: { post: "Post", comment: "Comment", dm_incoming: "Incoming DM", dm_draft: "DM draft" },
      dateInvalid: "Enter a valid date.",
      dateRange: "“From” must not be after “To”.",
      tableLabel: "Reported events",
      columns: { when: "Date and time", source: "Source", severity: "Severity", rules: "Matched rules", status: "Report status", excerpt: "Excerpt" },
      reportedAt: (time) => `Reported · ${time}`,
      automatic: "Automatic flag",
      metadataOnly: "Metadata only, no text",
      sourceHelp: {
        button: "What each source means",
        title: "Where the detection came from",
        items: {
          post: "The caption of a post the user saw",
          comment: "Someone else's comment the user saw among the comments on a post or reel",
          dm_incoming: "A DM the user received",
          dm_draft: "Text the user typed in a message, a comment or a post caption, before sending. Only the detection is saved, without the text",
        },
      },
      showExcerpt: (when) => `Show excerpt, ${when}`,
      hideExcerpt: (when) => `Hide excerpt, ${when}`,
      excerptCaption: ["Reported excerpt (identifying details replaced with ", { ltr: "[REDACTED]" }, ", up to 200 characters)"],
      showing: (from, to, total) => `Showing ${from}–${to} of ${total}`,
      emptyTitle: "No reports to show",
      emptyHint: "No events match the selected view and filters.",
    },
    stats: {
      title: "Statistics",
      subtitle: "Flags and reports summary for the selected date range",
      filtersLabel: "Date range",
      from: "From",
      to: "To",
      refresh: "Refresh",
      dateInvalid: "Enter a valid date.",
      dateRange: "“From” must not be after “To”.",
      totalFlags: "Total flags",
      totalReports: "Total user reports",
      topRule: "Top matched rule",
      topRuleNone: "No rule matched",
      matches: (count) => `${count} ${count === 1 ? "match" : "matches"}`,
      bySeverity: "Flags by severity",
      emptyTitle: "No data for this range",
      emptyHint: "No flags were found between the selected dates. Try a different range.",
    },
    editor: {
      back: "Back to rules",
      title: "Edit rule",
      activeLabel: "Rule status",
      notFoundTitle: "This rule does not exist.",
      notFoundHint: (ruleId) => `There is no rule with the ID "${ruleId}". It may have been removed.`,
      details: "Rule details",
      category: "Category",
      severity: "Severity",
      keywords: "Keywords",
      keywordsHeading: { he: "Hebrew · with prefixes and endings", en: "English" },
      languageName: { he: "Hebrew", en: "English" },
      addKeywordLabel: { he: "Add a Hebrew keyword", en: "Add an English keyword" },
      add: "Add",
      removeKeyword: (keyword) => `Remove ${keyword}`,
      keywordNotes: {
        he: [
          ["Also matches with up to two prefix letters before the word: ", { rtl: "ו, ה, ש, ב, ל, מ, כ" }, "."],
          ["Also matches with the endings ", { rtl: "ת, ים, ות" }, ". A ", { rtl: "ו" }, " inside the keyword is optional."],
          ["Niqqud and final-letter forms (", { rtl: "ם, ן, ך, ף, ץ" }, ") are ignored."],
        ],
        en: [["Matches whole words only."]],
        both: [
          "In both languages: capital letters are ignored, ",
          { ltr: "0" },
          ", ",
          { ltr: "1" },
          " and ",
          { ltr: "@" },
          " count as ",
          { ltr: "o" },
          ", ",
          { ltr: "i" },
          " and ",
          { ltr: "a" },
          ", and a letter repeated three or more times counts as one.",
        ],
      },
      keywordProblem: {
        empty: "Type a keyword first.",
        tooLong: "A keyword can have up to 100 characters.",
        duplicate: "This keyword is already in the list.",
        full: "A language can have up to 50 keywords.",
      },
      reason: "Writer explanation (message drafts)",
      readerReason: "Reader explanation (posts, comments and messages)",
      readerLabel: (language) => language === "he" ? "Hebrew reader explanation" : "English reader explanation",
      reasonLabel: (language) => (language === "he" ? "Hebrew" : "English"),
      characters: (used, max) => `${used} / ${max}`,
      rewrites: "Rewrites (outgoing DMs only, up to 5)",
      rewriteLabel: (language, n) => `${language === "he" ? "Hebrew" : "English"} rewrite ${n}`,
      addRewrite: "Add rewrite",
      removeRewrite: (language, n) => `Remove ${language === "he" ? "Hebrew" : "English"} rewrite ${n}`,
      rewritesLocked: "Self-harm rules have no rewrites: the support card is shown instead. You can remove existing ones, but not add new ones.",
      testBox: {
        title: "Test box",
        hint: "Type a sample sentence and test it before saving. The test runs in your browser on the active rules, using your unsaved changes. Nothing is sent or saved.",
        sampleLabel: "Sample sentence",
        run: "Test",
        blank: "Type a sample sentence first.",
        invalid: "Fix the problems listed below before testing: the test uses the rule exactly as it would be saved.",
        stale: "The sentence or the rule changed. Press Test again.",
        match: "Match",
        noMatch: "No match",
        noMatchDetail: (tested) => `None of the ${tested} active ${tested === 1 ? "rule" : "rules"} matched this sentence.`,
        language: (name) => `Detected language: ${name}`,
        editedMatched: "This rule matched",
        editedNotMatched: "This rule did not match",
        editedOff: "This rule is off in your draft, so it was not part of the test.",
        others: "Other active rules that matched:",
        words: "Keywords:",
      },
      save: "Save",
      cancel: "Cancel",
      saving: "Saving…",
      noChanges: "No changes to save.",
      saveFailed: {
        generic: "The rule could not be saved. Your changes are still here. Try again.",
        network: "Can't reach the server. Your changes are still here. Try again.",
        notFound: "This rule no longer exists, so the changes cannot be saved. Your changes are still here.",
        rejected: "The server did not accept these changes. Check them and try again. Your changes are still here.",
      },
      problemsTitle: (count) => (count === 1 ? "Fix 1 problem before saving" : `Fix ${count} problems before saving`),
      issues: {
        keywordsMin: (language) => `Required: add at least one ${language} keyword.`,
        keywordsMax: (language, max) => `${language} keywords: up to ${max}.`,
        keywordEmpty: (language, n) => `${language} keyword ${n} is empty.`,
        keywordTooLong: (language, n, max) => `${language} keyword ${n} is longer than ${max} characters.`,
        reasonEmpty: (language) => `Required: the ${language} reason is missing.`,
        reasonTooLong: (language, max) => `The ${language} reason is longer than ${max} characters.`,
        rewritesMax: (language, max) => `${language} rewrites: up to ${max}.`,
        rewriteEmpty: (language, n) => `${language} rewrite ${n} is empty. Fill it in or remove it.`,
        rewriteTooLong: (language, n, max) => `${language} rewrite ${n} is longer than ${max} characters.`,
        selfHarmRewrites: "Self-harm rules cannot have rewrites. Remove them or choose another category.",
        other: "The rule is not valid.",
      },
    },
    watchlist: {
      title: "Safety Watchlist",
      subtitle: "Accounts flagged for review after the AI detected grooming signals or unwanted sexual content. Being flagged for review is not a finding that the account committed a violation.",
      tabsLabel: "Watchlist views",
      overview: "Overview",
      accounts: "Accounts",
      disclaimer: "AI suspicion based on message content. The reported username is unverified: confidence describes the content, not who wrote it.",
      refresh: "Refresh",
      emptyTitle: "No flagged accounts",
      emptyHint: "Accounts appear here only after the server's AI confirms grooming signals or unwanted sexual content with high confidence.",
      partialNote: (loaded) => `Only the first ${loaded} accounts could be loaded, so these numbers are partial.`,
      risk: { suspected: "Suspected", high_risk: "High risk", critical: "Critical" },
      overviewView: {
        kpiFlagged: "Flagged accounts",
        kpiIncidents: "Retained incidents",
        kpiRepeat: "Accounts with 2+ incidents",
        kpiRepeatHint: "Two or more incidents",
        kpiCritical: "Critical-risk accounts",
        kpiCriticalHint: "AI risk level: critical",
        riskChartTitle: "Accounts by AI risk level",
        riskChartHint: "Content confidence bands",
        donutCenter: "accounts",
        incidentsChartTitle: "Accounts by incident count",
        incidentsChartHint: "Retained incidents per account",
        buckets: { one: "1 incident", few: "2–4 incidents", many: "5+ incidents" },
        chartSummary: (title, parts) => `${title}: ${parts}`,
        accountsCount: (count) => `${count} ${count === 1 ? "account" : "accounts"}`,
      },
      accountsView: {
        searchLabel: "Search by username",
        searchPlaceholder: "username",
        sortLabel: "Sort by",
        sort: { incidents: "Incident count", risk: "AI risk level", confidence: "Content confidence", lastSeen: "Last detected" },
        columns: { username: "Reported Instagram username", incidents: "Incidents", risk: "AI risk level", confidence: "Content confidence", lastSeen: "Last detected", attribution: "Attribution" },
        unverified: "Unverified",
        tableLabel: "Flagged accounts",
        loadedNote: (loaded) => `Search and sorting apply only to the ${loaded} loaded accounts.`,
        showing: (from, to, total) => `Showing ${from}–${to} of ${total} accounts`,
        noMatchesTitle: "No accounts match this search",
        noMatchesHint: "Check the spelling or clear the search.",
        clearSearch: "Clear search",
        openDetails: (username) => `Open details for ${username}`,
      },
      drawer: {
        title: "Account details",
        close: "Close",
        incidents: "Incidents",
        risk: "AI risk level",
        confidence: "Content confidence",
        confidenceNote: "Confidence describes the content only. It is not proof of who wrote it or of a violation.",
        firstSeen: "First detected",
        lastSeen: "Last detected",
        excerpt: "Latest masked excerpt",
        excerptNote: "Personal details are masked before storage.",
        attribution: "Attribution",
        unverified: "Unverified",
        unverifiedNote: "The username comes from the page of the reporting user and may be wrong or reassigned.",
        actions: "Review actions",
        dismiss: "Dismiss",
        remove: "Remove",
        dismissHint: "Hide this flag as a false positive. Only new evidence can flag it again.",
        removeHint: "Delete the entry and its evidence.",
        confirmDismissTitle: (username) => `Dismiss ${username}?`,
        confirmDismissBody: "The flag will be hidden as a false positive. Only new qualifying evidence can create a new flag.",
        confirmRemoveTitle: (username) => `Remove ${username}?`,
        confirmRemoveBody: "The entry and its stored evidence will be deleted. This cannot be undone.",
        confirmDismiss: "Dismiss flag",
        confirmRemove: "Remove entry",
        cancel: "Cancel",
        working: "Working…",
        errorGeneric: "The action could not be completed. Nothing was changed. You can try again.",
        errorNetwork: "Can't reach the server. Nothing was changed. You can try again.",
        errorNotFound: "This entry no longer exists. The list will refresh.",
        retry: "Try again",
      },
    },
    pagination: { pagesLabel: "Pages", previous: "Previous", next: "Next", page: (number) => `Page ${number}` },
    // Shared loading / empty / error copy (not in the designs: proposed wording).
    states: {
      loading: "Loading…",
      emptyTitle: "Nothing here yet.",
      errorGeneric: "Something went wrong while loading. Please try again.",
      errorNetwork: "Can't reach the server. Check your connection and try again.",
      retry: "Try again",
    },
  },
  he: {
    languageSwitcher: { label: "שפה" },
    brand: { name: "Warnly", footer: "Warnly · BeSafe 2026 · QueenB Hackathon" },
    login: {
      headline: ["מזהים.", "מסבירים.", "מגינים."],
      intro:
        "כאן צוות Warnly מעדכן את כללי הזיהוי, רואה דיווחים אנונימיים ועוקב אחרי מה שבני נוער פוגשים באינסטגרם.",
      navRules: "כללים",
      navReports: "דיווחים",
      navStats: "סטטיסטיקה",
      title: "כניסה לצוות",
      subtitle: "הזינו את הסיסמה המשותפת של צוות Warnly.",
      passwordLabel: "סיסמה",
      showPassword: "הצגת סיסמה",
      hidePassword: "הסתרת סיסמה",
      submit: "כניסה",
      submitting: "נכנסים…",
      hint: "אין לך סיסמה? אפשר לבקש מראש הצוות.",
      errorWrong: "הסיסמה לא נכונה. אפשר לנסות שוב.",
      errorEmpty: "יש להזין סיסמה.",
      errorFailed: "משהו השתבש. אפשר לנסות שוב.",
    },
    nav: {
      main: "ניווט ראשי",
      admin: "ניהול",
      rules: "כללים",
      reports: "דיווחים",
      statistics: "סטטיסטיקה",
      watchlist: "רשימת מעקב",
      team: "צוות Warnly",
      localDashboard: "דשבורד מקומי",
      renderDashboard: "דשבורד משותף · Render",
      demoDashboard: "דשבורד הדגמה",
      signOut: "יציאה",
    },
    rules: {
      title: "כללים",
      count: (total, active) =>
        `${total === 1 ? "כלל אחד" : `${total} כללים`} · ${active === 1 ? "פעיל אחד" : `${active} פעילים`}`,
      showing: (from, to, total) => `מציג ${from}–${to} מתוך ${total === 1 ? "כלל אחד" : `${total} כללים`}`,
      tableLabel: "כללי זיהוי",
      keywordsToggle: {
        showMore: (hidden) => `הצג עוד (+${hidden})`,
        showLess: "הצג פחות",
        showMoreLabel: (hidden, language) => `הצג עוד (+${hidden}), מילות מפתח ב${language}`,
        showLessLabel: (language) => `הצג פחות, מילות מפתח ב${language}`,
        languageName: { he: "עברית", en: "אנגלית" },
      },
      columns: { rule: "כלל", category: "קטגוריה", severity: "חומרה", keywords: "מילות מפתח (עב׳ / EN)", status: "מצב", actions: "פעולות" },
      edit: "עריכה",
      editLabel: (ruleId) => `עריכת ${ruleId}`,
      statusLabel: (ruleId) => `מצב של ${ruleId}`,
      on: "פעיל",
      off: "כבוי",
      statusFailed: {
        generic: "אי אפשר היה לשנות את המצב. המצב הקודם הוחזר. אפשר לנסות שוב.",
        network: "אין חיבור לשרת. המצב הקודם הוחזר. אפשר לנסות שוב.",
        notFound: "הכלל הזה כבר לא קיים. כדאי לרענן את הרשימה.",
        rejected: "השרת לא קיבל את השינוי. המצב הקודם הוחזר.",
      },
      saved: (ruleId) => `הכלל ${ruleId} נשמר.`,
      refreshFailed: "השינוי נשמר, אבל אי אפשר היה לרענן את הרשימה.",
      refresh: "רענון",
      emptyTitle: "אין כללים עדיין.",
      emptyHint: "הכללים יופיעו כאן אחרי שיתווספו.",
      filters: {
        label: "סינון כללים",
        search: "מזהה כלל",
        searchPlaceholder: "חיפוש לפי מזהה כלל",
        category: "קטגוריה",
        allCategories: "כל הקטגוריות",
        severity: "חומרה",
        allSeverities: "כל רמות החומרה",
        status: "מצב",
        allStatuses: "כל המצבים",
        active: "פעיל",
        inactive: "כבוי",
        clear: "ניקוי מסננים",
        count: (matching, total) => `${matching} מתוך ${total === 1 ? "כלל אחד" : `${total} כללים`}`,
        noMatchTitle: "לא נמצאו כללים מתאימים",
        noMatchHint: "אפשר לנסות חיפוש אחר או לנקות את המסננים.",
      },
    },
    severity: { low: "נמוכה", medium: "בינונית", high: "גבוהה", support: "תמיכה" },
    categories: {
      harassment: "הטרדה ובריונות",
      hate_speech: "שיח שנאה",
      threats: "איומים ואלימות",
      personal_info: "שיתוף מידע אישי",
      grooming_signals: "סימני אזהרה לפיתוי",
      sexual_content: "תוכן מיני לא רצוי",
      self_harm: "פגיעה עצמית ומצוקה",
      scam: "הונאות ופישינג",
    },
    reports: {
      title: "דיווחים",
      subtitleUser: "דיווחים של משתמשים · מהחדש לישן",
      subtitleAll: "כל הזיהויים · מהחדש לישן",
      viewLabel: "תצוגה",
      viewUser: "דיווחי משתמשים",
      viewAll: "כל הזיהויים",
      filtersLabel: "מסננים",
      rule: "כלל",
      allRules: "כל הכללים",
      severity: "חומרה",
      allLevels: "כל הרמות",
      source: "מקור",
      allSources: "כל המקורות",
      from: "מתאריך",
      to: "עד תאריך",
      clear: "ניקוי מסננים",
      sources: { post: "פוסט", comment: "תגובה", dm_incoming: "הודעה נכנסת", dm_draft: "טיוטת הודעה" },
      dateInvalid: "יש להזין תאריך תקין.",
      dateRange: "תאריך ההתחלה לא יכול להיות אחרי תאריך הסיום.",
      tableLabel: "אירועים שדווחו",
      columns: { when: "תאריך ושעה", source: "מקור", severity: "חומרה", rules: "כללים שזוהו", status: "סטטוס דיווח", excerpt: "קטע" },
      reportedAt: (time) => `דווח · ${time}`,
      automatic: "סימון אוטומטי",
      metadataOnly: "מטא־דאטה בלבד, ללא טקסט",
      sourceHelp: {
        button: "מה פירוש כל מקור",
        title: "מאיפה הגיע הזיהוי",
        items: {
          post: "כיתוב של פוסט שהמשתמשת ראתה",
          comment: "תגובה של מישהו אחר, שהמשתמשת ראתה כחלק מתגובות לפוסט או רילס",
          dm_incoming: "הודעת DM שהמשתמשת קיבלה",
          dm_draft: "טקסט שהמשתמשת הקלידה בהודעה, בתגובה או בכיתוב של פוסט, לפני ששלחה. נשמר רק שהיה זיהוי, בלי הטקסט",
        },
      },
      showExcerpt: (when) => `הצגת קטע, ${when}`,
      hideExcerpt: (when) => `הסתרת קטע, ${when}`,
      excerptCaption: ["קטע מדווח (פרטים מזהים הוחלפו ב־", { ltr: "[REDACTED]" }, ", עד 200 תווים)"],
      showing: (from, to, total) => `מציג ${from}–${to} מתוך ${total}`,
      emptyTitle: "אין דיווחים להצגה",
      emptyHint: "לא נמצאו אירועים שתואמים לתצוגה ולמסננים שנבחרו.",
    },
    stats: {
      title: "סטטיסטיקה",
      subtitle: "סיכום זיהויים ודיווחים בטווח התאריכים שנבחר",
      filtersLabel: "טווח תאריכים",
      from: "מתאריך",
      to: "עד תאריך",
      refresh: "רענון",
      dateInvalid: "יש להזין תאריך תקין.",
      dateRange: "תאריך ההתחלה לא יכול להיות אחרי תאריך הסיום.",
      totalFlags: "סה״כ זיהויים",
      totalReports: "סה״כ דיווחי משתמשים",
      topRule: "הכלל שזוהה הכי הרבה",
      topRuleNone: "לא זוהה אף כלל",
      matches: (count) => (count === 1 ? "זיהוי אחד" : `${count} זיהויים`),
      bySeverity: "זיהויים לפי חומרה",
      emptyTitle: "אין נתונים בטווח הזה",
      emptyHint: "לא נמצאו זיהויים בין התאריכים שנבחרו. אפשר לבחור טווח אחר.",
    },
    editor: {
      back: "חזרה לכללים",
      title: "עריכת כלל",
      activeLabel: "מצב הכלל",
      notFoundTitle: "הכלל הזה לא קיים.",
      notFoundHint: (ruleId) => `אין כלל עם המזהה "${ruleId}". ייתכן שהוא הוסר.`,
      details: "פרטי הכלל",
      category: "קטגוריה",
      severity: "חומרה",
      keywords: "מילות מפתח",
      keywordsHeading: { he: "עברית · עם תחיליות וסיומות", en: "אנגלית" },
      languageName: { he: "עברית", en: "אנגלית" },
      addKeywordLabel: { he: "הוספת מילת מפתח בעברית", en: "הוספת מילת מפתח באנגלית" },
      add: "הוספה",
      removeKeyword: (keyword) => `הסרת ${keyword}`,
      keywordNotes: {
        he: [
          ["מתאים גם עם עד שתי אותיות תחילית לפני המילה: ", "ו, ה, ש, ב, ל, מ, כ", "."],
          ["מתאים גם עם הסיומות ת, ים, ות. האות ו בתוך מילת המפתח היא אופציונלית."],
          ["ניקוד ואותיות סופיות (ם, ן, ך, ף, ץ) לא משפיעים על ההתאמה."],
        ],
        en: [["מתאים למילה שלמה בלבד."]],
        both: [
          "בשתי השפות: אותיות גדולות באנגלית לא משפיעות, ",
          { ltr: "0" },
          ", ",
          { ltr: "1" },
          " ו-",
          { ltr: "@" },
          " נחשבים כ-",
          { ltr: "o" },
          ", ",
          { ltr: "i" },
          " ו-",
          { ltr: "a" },
          ", ואות שחוזרת שלוש פעמים או יותר נחשבת כאות אחת.",
        ],
      },
      keywordProblem: {
        empty: "יש להקליד מילה קודם.",
        tooLong: "מילת מפתח יכולה להכיל עד 100 תווים.",
        duplicate: "המילה הזאת כבר ברשימה.",
        full: "בשפה אחת אפשר עד 50 מילות מפתח.",
      },
      reason: "הסבר לכותבים (טיוטות של הודעות)",
      readerReason: "הסבר לקוראים (פוסטים, תגובות והודעות)",
      readerLabel: (language) => language === "he" ? "הסבר לקוראים בעברית" : "הסבר לקוראים באנגלית",
      reasonLabel: (language) => (language === "he" ? "עברית" : "אנגלית"),
      characters: (used, max) => `${used} / ${max}`,
      rewrites: "ניסוחים חלופיים (רק להודעות DM יוצאות, עד 5)",
      rewriteLabel: (language, n) => `ניסוח חלופי ${n} ב${language === "he" ? "עברית" : "אנגלית"}`,
      addRewrite: "הוספת ניסוח",
      removeRewrite: (language, n) => `הסרת ניסוח חלופי ${n} ב${language === "he" ? "עברית" : "אנגלית"}`,
      rewritesLocked: "בכללי פגיעה עצמית אין ניסוחים חלופיים: מוצג כרטיס תמיכה במקומם. אפשר להסיר ניסוחים קיימים, אבל לא להוסיף חדשים.",
      testBox: {
        title: "תיבת בדיקה",
        hint: "כותבים משפט לדוגמה ובודקים לפני ששומרים. הבדיקה רצה בדפדפן על הכללים הפעילים, עם השינויים שעוד לא נשמרו. שום דבר לא נשלח ולא נשמר.",
        sampleLabel: "משפט לדוגמה",
        run: "בדיקה",
        blank: "יש להקליד קודם משפט לדוגמה.",
        invalid: "יש לתקן את הבעיות שמופיעות למטה לפני הבדיקה: הבדיקה משתמשת בכלל בדיוק כפי שיישמר.",
        stale: "המשפט או הכלל השתנו. יש ללחוץ על בדיקה שוב.",
        match: "יש התאמה",
        noMatch: "אין התאמה",
        noMatchDetail: (tested) => `אף אחד מ${tested === 1 ? "הכלל הפעיל" : `-${tested} הכללים הפעילים`} לא התאים למשפט הזה.`,
        language: (name) => `השפה שזוהתה: ${name}`,
        editedMatched: "הכלל הזה התאים",
        editedNotMatched: "הכלל הזה לא התאים",
        editedOff: "הכלל כבוי בטיוטה, ולכן לא השתתף בבדיקה.",
        others: "כללים פעילים אחרים שהתאימו:",
        words: "מילות מפתח:",
      },
      save: "שמירה",
      cancel: "ביטול",
      saving: "שומרים…",
      noChanges: "אין שינויים לשמירה.",
      saveFailed: {
        generic: "אי אפשר היה לשמור את הכלל. השינויים שלך עדיין כאן. אפשר לנסות שוב.",
        network: "אין חיבור לשרת. השינויים שלך עדיין כאן. אפשר לנסות שוב.",
        notFound: "הכלל הזה כבר לא קיים, ולכן אי אפשר לשמור את השינויים. השינויים שלך עדיין כאן.",
        rejected: "השרת לא קיבל את השינויים האלה. כדאי לבדוק אותם ולנסות שוב. השינויים שלך עדיין כאן.",
      },
      problemsTitle: (count) => (count === 1 ? "יש לתקן בעיה אחת לפני השמירה" : `יש לתקן ${count} בעיות לפני השמירה`),
      issues: {
        keywordsMin: (language) => `שדה חובה: יש להוסיף לפחות מילת מפתח אחת ב${language}.`,
        keywordsMax: (language, max) => `מילות מפתח ב${language}: עד ${max}.`,
        keywordEmpty: (language, n) => `מילת מפתח ${n} ב${language} ריקה.`,
        keywordTooLong: (language, n, max) => `מילת מפתח ${n} ב${language} ארוכה מ-${max} תווים.`,
        reasonEmpty: (language) => `שדה חובה: חסרה סיבה ב${language}.`,
        reasonTooLong: (language, max) => `הסיבה ב${language} ארוכה מ-${max} תווים.`,
        rewritesMax: (language, max) => `ניסוחים חלופיים ב${language}: עד ${max}.`,
        rewriteEmpty: (language, n) => `ניסוח חלופי ${n} ב${language} ריק. אפשר למלא אותו או להסיר.`,
        rewriteTooLong: (language, n, max) => `ניסוח חלופי ${n} ב${language} ארוך מ-${max} תווים.`,
        selfHarmRewrites: "בכלל פגיעה עצמית אסור שיהיו ניסוחים חלופיים. יש להסיר אותם או לבחור קטגוריה אחרת.",
        other: "הכלל אינו תקין.",
      },
    },
    watchlist: {
      title: "רשימת מעקב בטיחות",
      subtitle: "חשבונות שסומנו לבדיקה לאחר שה-AI זיהה סימני פיתוי או תוכן מיני לא רצוי. סימון לבדיקה אינו קביעה שהחשבון ביצע הפרה.",
      tabsLabel: "תצוגות רשימת המעקב",
      overview: "סקירה",
      accounts: "חשבונות",
      disclaimer: "חשד של AI על סמך תוכן ההודעה. שם המשתמש שדווח אינו מאומת: רמת הביטחון מתארת את התוכן ולא את הכותב.",
      refresh: "רענון",
      emptyTitle: "אין חשבונות מסומנים",
      emptyHint: "חשבונות מופיעים כאן רק אחרי שה-AI בשרת אישר ברמת ביטחון גבוהה סימני פיתוי או תוכן מיני לא רצוי.",
      partialNote: (loaded) => `נטענו רק ${loaded} החשבונות הראשונים, ולכן המספרים חלקיים.`,
      risk: { suspected: "חשוד", high_risk: "סיכון גבוה", critical: "קריטי" },
      overviewView: {
        kpiFlagged: "חשבונות מסומנים",
        kpiIncidents: "אירועים שנשמרו",
        kpiRepeat: "חשבונות עם 2+ אירועים",
        kpiRepeatHint: "שני אירועים או יותר",
        kpiCritical: "חשבונות ברמת סיכון קריטית",
        kpiCriticalHint: "רמת סיכון AI: קריטית",
        riskChartTitle: "חשבונות לפי רמת סיכון AI",
        riskChartHint: "טווחי ביטחון בסיווג התוכן",
        donutCenter: "חשבונות",
        incidentsChartTitle: "חשבונות לפי מספר אירועים",
        incidentsChartHint: "אירועים שנשמרו לכל חשבון",
        buckets: { one: "אירוע אחד", few: "2–4 אירועים", many: "5+ אירועים" },
        chartSummary: (title, parts) => `${title}: ${parts}`,
        accountsCount: (count) => (count === 1 ? "חשבון אחד" : `${count} חשבונות`),
      },
      accountsView: {
        searchLabel: "חיפוש לפי שם משתמש",
        searchPlaceholder: "username",
        sortLabel: "מיון",
        sort: { incidents: "מספר אירועים", risk: "רמת סיכון AI", confidence: "ביטחון בסיווג התוכן", lastSeen: "זיהוי אחרון" },
        columns: { username: "שם משתמש באינסטגרם שדווח", incidents: "אירועים", risk: "רמת סיכון AI", confidence: "ביטחון בסיווג התוכן", lastSeen: "זיהוי אחרון", attribution: "שיוך" },
        unverified: "לא מאומת",
        tableLabel: "חשבונות מסומנים",
        loadedNote: (loaded) => `החיפוש והמיון חלים רק על ${loaded} החשבונות שנטענו.`,
        showing: (from, to, total) => `מציג ${from}–${to} מתוך ${total} חשבונות`,
        noMatchesTitle: "אין חשבונות שמתאימים לחיפוש",
        noMatchesHint: "כדאי לבדוק את האיות או לנקות את החיפוש.",
        clearSearch: "ניקוי חיפוש",
        openDetails: (username) => `פתיחת פרטים עבור ${username}`,
      },
      drawer: {
        title: "פרטי חשבון",
        close: "סגירה",
        incidents: "אירועים",
        risk: "רמת סיכון AI",
        confidence: "ביטחון בסיווג התוכן",
        confidenceNote: "רמת הביטחון מתארת את התוכן בלבד. היא אינה הוכחה למי כתב אותו או להפרה.",
        firstSeen: "זיהוי ראשון",
        lastSeen: "זיהוי אחרון",
        excerpt: "הקטע האחרון (מוסתר)",
        excerptNote: "פרטים אישיים מוסתרים לפני השמירה.",
        attribution: "שיוך",
        unverified: "לא מאומת",
        unverifiedNote: "שם המשתמש נלקח מהדף של המשתמש המדווח ועלול להיות שגוי או שהוקצה מחדש.",
        actions: "פעולות בדיקה",
        dismiss: "דחייה",
        remove: "הסרה",
        dismissHint: "הסתרת הסימון כחיובי שגוי. רק ראיה חדשה יכולה לסמן שוב.",
        removeHint: "מחיקת הרשומה והראיות שלה.",
        confirmDismissTitle: (username) => `לדחות את ${username}?`,
        confirmDismissBody: "הסימון יוסתר כחיובי שגוי. רק ראיה חדשה שעומדת בתנאים יכולה ליצור סימון חדש.",
        confirmRemoveTitle: (username) => `להסיר את ${username}?`,
        confirmRemoveBody: "הרשומה והראיות השמורות שלה יימחקו. אי אפשר לבטל את הפעולה.",
        confirmDismiss: "דחיית הסימון",
        confirmRemove: "הסרת הרשומה",
        cancel: "ביטול",
        working: "מבצעים…",
        errorGeneric: "אי אפשר היה להשלים את הפעולה. דבר לא השתנה. אפשר לנסות שוב.",
        errorNetwork: "אין חיבור לשרת. דבר לא השתנה. אפשר לנסות שוב.",
        errorNotFound: "הרשומה כבר לא קיימת. הרשימה תתרענן.",
        retry: "לנסות שוב",
      },
    },
    pagination: { pagesLabel: "דפדוף", previous: "הקודם", next: "הבא", page: (number) => `עמוד ${number}` },
    states: {
      loading: "טוען…",
      emptyTitle: "אין כאן עדיין כלום.",
      errorGeneric: "משהו השתבש בטעינה. אפשר לנסות שוב.",
      errorNetwork: "אין חיבור לשרת. כדאי לבדוק את החיבור ולנסות שוב.",
      retry: "לנסות שוב",
    },
  },
};

/** Browser language → UI language: any Hebrew locale ("he", "he-IL", legacy "iw") → he, else en. */
export function detectLanguage(browserLanguage: string | undefined): Language {
  const primary = (browserLanguage ?? "").toLowerCase().split("-")[0];
  return primary === "he" || primary === "iw" ? "he" : "en";
}

export function directionOf(language: Language): "rtl" | "ltr" {
  return language === "he" ? "rtl" : "ltr";
}
