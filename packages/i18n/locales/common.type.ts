export interface CommonTranslation {
  syntax: {
    separator: string;
  };
  common: {
    play: string;
    pause: string;
    openVideo: string;
    mediaUnavailable: string;
    loading: string;
    error: string;
    success: string;
    cancel: string;
    confirm: string;
    create: string;
    save: string;
    delete: string;
    edit: string;
    choose: string;
    send: string;
    close: string;
    more: string;
    toggleSidebar: string;
    sidebar: string;
    mobileSidebarDescription: string;
    commandPalette: string;
    commandPaletteHint: string;
    sidebarHint: string;
    searchCommands: string;
    commandEmpty: string;
    commandNavigation: string;
    commandObjects: string;
    commandSettings: string;
    commandActions: string;
    commandResults: string;
    commandDomains: string;
    commandSubdomains: string;
    commandChooseRootShelf: string;
    commandChooseSubShelf: string;
    commandChooseStation: string;
    commandOpenPage: string;
    commandLockDomain: string;
    commandSearchItems: string;
    commandCreateItem: string;
    commandShowRoutines: string;
    commandRun: string;
    commandTurnOn: string;
    commandTurnOff: string;
    commandKindCommand: string;
    commandKindDomain: string;
    commandKindObject: string;
    commandKindSubobject: string;
    commandKindSetting: string;
    commandKindOperation: string;
    commandNavigatePreferenceSettings: string;
    commandNavigateAccountSettings: string;
    commandQuickSettings: string;
    commandStatusRequiresNetwork: string;
    breadcrumb: string;
  };
  navigation: {
    home: string;
    documents: string;
    settings: string;
    profile: string;
  };
  homePage: {
    mainTitle: string;
    secondaryTitle: string;
    subtitle: string;
    getStarted: string;
    viewDocs: string;
    switchTheme: string;
  };
  validation: {
    userPublicId: string;
    invalidInput: string;
    invalidResponse: string;
    nameRequired: string;
    nameTooLong: string;
    shelfName: string;
    description: string;
    backgroundUrl: string;
    authCode: string;
    displayNameLength: string;
    displayNameFormat: string;
    phone: string;
    headline: string;
    introduction: string;
    birthDate: string;
    timeout: string;
    priority: string;
    maxAttempts: string;
    startDescription: string;
    apiKeyName: string;
    feedbackTitle: string;
    feedbackDescription: string;
    payloadObject: string;
    payloadVersion: string;
    payloadPurpose: string;
    patternBinding: string;
    patternSource: string;
    blockId: string;
    blockPackId: string;
    subShelfRequired: string;
    rootShelfName: string;
    templateRequired: string;
    templateContent: string;
    blockCount: string;
    routineRequired: string;
    stationTitle: string;
    materialRequired: string;
    materialContent: string;
  };
  auth: {
    validation: {
      invalidInput: string;
      nameLength: string;
      nameFormat: string;
      emailFormat: string;
      accountRequired: string;
      accountFormat: string;
      passwordRequired: string;
      passwordTooShort: string;
      passwordTooLong: string;
      passwordStrength: string;
      passwordMismatch: string;
      oauthCodeInvalid: string;
      invalidResponse: string;
    };
    login: string;
    useAnotherAccount: string;
    register: string;
    resetPassword: string;
    logout: string;
    account: string;
    name: string;
    email: string;
    password: string;
    confirmPassword: string;
    newPassword: string;
    confirmNewPassword: string;
    authCode: string;
    accountExample: string;
    nameExample: string;
    emailExample: string;
    passwordExample: string;
    authCodeExample: string;
    userRole: string;
    userPlan: string;
    forgetPassword: string;
    passwordResetAccountNotFound: string;
    haveNotRegisterAnAccount: string;
    alreadyHaveAnAccount: string;
    authenticationPanelSubtitle: string;
    oopsIForgotMyAccount: string;
    pleaseInputValidName: string;
    pleaseInputValidEmail: string;
    pleaseInputValidAccount: string;
    pleaseInputValidAuthCode: string;
    pleaseInputStrongPassword: string;
    pleaseMakeSurePasswordAndConfirmPasswordAreMatch: string;
    turnstileRequired: string;
    turnstileUnavailable: string;
  };
  themes: {
    theme: string;
    defaultDark: string;
    defaultLight: string;
    defaultNeon: string;
    defaultOcean: string;
    defaultStandard: string;
    defaultForest: string;
    defaultPhoenix: string;
    defaultPearl: string;
    defaultSakura: string;
    defaultCitrus: string;
  };
  languages: {
    language: string;
    english: string;
    traditionalChinese: string;
    simpleChinese: string;
    japanese: string;
    korean: string;
  };
  error: {
    encounterUnknownError: string;
    urlNotFound: string;
    unauthorized: string;
    permissionDeniedDueTo: string;
    apiError: {
      register: {
        failedToRegister: string;
        duplicateName: string;
        duplicateEmail: string;
      };
      login: {
        failedToLogin: string;
        wrongPassword: string;
      };
      logout: {
        failedToLogout: string;
      };
      getUser: {
        failedToGetUser: string;
        // notFound: string;
      };
    };
    localDatabaseError: string;
  };
  localDBRecovery: {
    title: string;
    description: string;
    rebuildWarning: string;
    rebuildHelp: string;
    backupHelp: string;
    confirmRebuild: string;
    reportHelp: string;
    reportPrivacy: string;
    confirmReport: string;
    reportSubject: string;
    reportBody: string;
    rebuildAttemptedDescription: string;
    technicalDetails: string;
    exportSaved: string;
    remoteCleanup: {
      title: string;
      description: string;
      rebuildWarning: string;
      rebuildHelp: string;
      confirmRebuild: string;
    };
    phases: {
      workerConnectionPending: string;
      workerConnected: string;
      migrationLockPending: string;
      migrationLockAcquired: string;
      readingVersion: string;
      freezingLocalWrites: string;
      waitingForLocalOperations: string;
      checkingTransactionQueue: string;
      flushingYjs: string;
      checkingRebuildability: string;
      exportingLocalData: string;
      clearingLocalStorage: string;
      rebuilding: string;
      bootstrapping: string;
      migrating: string;
      verifying: string;
      verifyingSchema: string;
      resynchronizing: string;
      ready: string;
      failed: string;
      needsAction: string;
      manualRecovery: string;
    };
    labels: {
      rebuildEligibility: string;
      currentPhase: string;
      recoveryResult: string;
      recoverability: string;
      databaseVersion: string;
      targetVersion: string;
    };
    results: {
      success: string;
      retryable: string;
      needsAction: string;
      safeToRebuild: string;
      manualRecovery: string;
    };
    actions: {
      export: string;
      report: string;
      sendEmail: string;
      retry: string;
      exportDiagnostics: string;
      exportLocalData: string;
      checkRebuildEligibility: string;
      rebuildLocalData: string;
    };
    confirmExport: string;
    errors: {
      retryFailed: string;
      exportFailed: string;
      readOnlyUnavailable: string;
      rebuildFailed: string;
      preflightFailed: string;
    };
  };
  settings: {
    accountSettings: string;
    preferences: string;
    // accountSetting: {};
    // preference: {
    //   appearance: {
    //     fontSize: string;
    //     compactMode: string;
    //     enableAnimation: string;
    //     interfaceLanguage: string;
    //   };
    //   privacy: {
    //     publicProfile: {}
    //     usageStates: {}
    //   }
    // };
  };
}
