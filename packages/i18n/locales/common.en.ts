import { CommonTranslation } from "@i18n/locales/common.type";

export const EnglishCommonTranslation: CommonTranslation = {
  syntax: {
    separator: " ",
  },
  common: {
    play: "Play",
    pause: "Pause",
    openVideo: "Open video",
    mediaUnavailable: "Media could not be loaded.",
    loading: "Loading...",
    error: "Error",
    success: "Success",
    cancel: "Cancel",
    confirm: "Confirm",
    create: "Create",
    save: "Save",
    delete: "Delete",
    edit: "Edit",
    choose: "Choose",
    send: "Send",
    close: "Close",
    more: "More",
    toggleSidebar: "Toggle sidebar",
    sidebar: "Sidebar",
    mobileSidebarDescription: "Displays the mobile sidebar.",
    commandPalette: "Command palette",
    commandPaletteHint: "App Command (Ctrl or Cmd + K)",
    sidebarHint: "App Sidebar (Ctrl or Cmd + B)",
    searchCommands: "Search for a command to run...",
    commandEmpty: "No matching commands.",
    commandNavigation: "Navigations",
    commandObjects: "Objects",
    commandSettings: "Settings",
    commandActions: "Actions",
    commandResults: "Results",
    commandDomains: "Domains",
    commandSubdomains: "Sub domains",
    commandChooseRootShelf: "Choose a root shelf",
    commandChooseSubShelf: "Choose a sub shelf",
    commandChooseStation: "Choose a station",
    commandOpenPage: "Open page",
    commandLockDomain: "Focus this area",
    commandSearchItems: "Search here",
    commandCreateItem: "Create",
    commandShowRoutines: "Show routines",
    commandRun: "Run",
    commandTurnOn: "Turn on",
    commandTurnOff: "Turn off",
    commandKindCommand: "Command",
    commandKindDomain: "Domain",
    commandKindObject: "Object",
    commandKindSubobject: "Subobject",
    commandKindSetting: "Setting",
    commandKindOperation: "Operation",
    commandNavigatePreferenceSettings: "Navigate to preference settings page",
    commandNavigateAccountSettings: "Navigate to account settings page",
    commandQuickSettings: "Quick settings",
    commandStatusRequiresNetwork: "Status can only be changed while online.",
    breadcrumb: "Breadcrumb",
  },
  navigation: {
    home: "Home",
    documents: "Documents",
    settings: "Settings",
    profile: "Profile",
  },
  homePage: {
    mainTitle: "Notegic",
    secondaryTitle: "A More Humanized AI-Driven Note-Taking Application",
    subtitle: "Your digital note-taking companion",
    getStarted: "Get Started",
    viewDocs: "View Docs",
    switchTheme: "Switch Theme",
  },
  validation: {
    userPublicId: "Enter a valid user Public ID (UUID).",
    invalidInput: "Check the information you entered and try again.",
    invalidResponse: "Unable to complete this action. Please try again later.",
    nameRequired: "Enter a name or title.",
    nameTooLong: "Name or title must be no more than 128 characters.",
    shelfName: 'Shelf names cannot contain / \\ : * ? " < > |.',
    description: "Description must be no more than 1024 characters.",
    backgroundUrl:
      "Enter a valid background image URL, such as https://example.com/image.jpg.",
    authCode: "Enter a 6-digit verification code.",
    displayNameLength: "Display name must be 6–32 characters.",
    displayNameFormat:
      "Display name must contain letters and numbers, without spaces or symbols.",
    phone: "Phone number must contain 1–15 digits.",
    headline: "Headline must be no more than 64 characters.",
    introduction: "Introduction must be no more than 256 characters.",
    birthDate: "Choose a valid birth date that is not in the future.",
    timeout: "Timeout must be a whole number of minutes from 1 to 60.",
    priority: "Priority must be a whole number from 0 to 100.",
    maxAttempts: "Maximum attempts must be a whole number from 1 to 20.",
    startDescription:
      "Starting node description must be no more than 1024 characters.",
    apiKeyName: "API key name must contain 1–64 characters.",
    feedbackTitle:
      "Feedback title must contain 1–200 characters, excluding surrounding spaces.",
    feedbackDescription:
      "Feedback description must contain 1–10,000 characters, excluding surrounding spaces.",
    payloadObject: "Enter a JSON object for the task payload.",
    payloadVersion:
      "This payload version is not supported. Reopen the payload editor to update it.",
    payloadPurpose: "Choose the same action in the task and its payload.",
    patternBinding: "Check the pattern binding and its target.",
    patternSource: "Choose a supported pattern source.",
    blockId: "Enter a valid Block ID.",
    blockPackId: "Enter a valid BlockPack ID.",
    subShelfRequired: "Choose a target sub shelf.",
    rootShelfName: "Choose a root shelf and enter a sub shelf name.",
    templateRequired:
      "Choose a target sub shelf, enter a name and add at least one template block.",
    templateContent: "Check the block content in the payload editor.",
    blockCount: "Include between 1 and 1000 blocks.",
    routineRequired: "Choose a target routine.",
    stationTitle: "Choose a station and enter a routine title.",
    materialRequired: "Choose a target material.",
    materialContent:
      "Choose a parent sub shelf and provide a material name and content key.",
  },
  auth: {
    validation: {
      invalidInput: "Check the information you entered and try again.",
      nameLength: "Name must be 6–32 characters.",
      nameFormat:
        "Name must contain letters and numbers, without spaces or symbols.",
      emailFormat: "Enter a valid email address, such as name@example.com.",
      accountRequired: "Enter your account name or email address.",
      accountFormat:
        "Enter a valid email address or an account name containing both letters and numbers.",
      passwordRequired: "Enter your password.",
      passwordTooShort: "Password must be at least 8 characters.",
      passwordTooLong: "Password must be no more than 1024 characters.",
      passwordStrength:
        "Password must include uppercase and lowercase letters, a number and a symbol.",
      passwordMismatch: "The passwords do not match.",
      oauthCodeInvalid: "Sign-in could not be completed. Please try again.",
      invalidResponse:
        "Unable to complete this action. Please try again later.",
    },
    login: "Login",
    useAnotherAccount: "Use another account",
    register: "Register",
    resetPassword: "Reset Password",
    logout: "Logout",
    account: "Account",
    name: "Name",
    email: "Email",
    password: "Password",
    confirmPassword: "Confirm Password",
    newPassword: "New Password",
    confirmNewPassword: "Confirm New Password",
    authCode: "Auth Code",
    accountExample: "e.g. example123@email.com or myName123",
    nameExample: "e.g. myName123",
    emailExample: "e.g. example123@email.com",
    passwordExample: "e.g. example-password123(&@#$",
    authCodeExample: "e.g. 123456",
    userRole: "User Role",
    userPlan: "User Plan",
    forgetPassword: "Forgot Password?",
    passwordResetAccountNotFound:
      "No account was found for this email. Check the address or register a new account.",
    haveNotRegisterAnAccount: "Haven't register an account?",
    alreadyHaveAnAccount: "Already have an account?",
    authenticationPanelSubtitle: "Authentication panel for",
    oopsIForgotMyAccount: "Oops! I forgot my account..",
    pleaseInputValidName:
      "Please input a valid name which should be alphanumeric and at least 8 characters",
    pleaseInputValidEmail: "Please input a valid email",
    pleaseInputValidAccount:
      "Please input a valid account which should be either a name or an email",
    pleaseInputValidAuthCode: "Please input a valid authentication code",
    pleaseInputStrongPassword: "Please input a strong password",
    pleaseMakeSurePasswordAndConfirmPasswordAreMatch:
      "Please make sure the password and confirm password are the same",
    turnstileRequired: "Please complete the human verification",
    turnstileUnavailable:
      "Human verification is temporarily unavailable. Please try again",
  },
  themes: {
    theme: "Theme",
    defaultDark: "Default Dark",
    defaultLight: "Default Light",
    defaultNeon: "Default Neon",
    defaultOcean: "Default Ocean",
    defaultStandard: "Default Standard",
    defaultForest: "Default Forest",
    defaultPhoenix: "Default Phoenix",
    defaultPearl: "Default Pearl",
    defaultSakura: "Default Sakura",
    defaultCitrus: "Default Citrus",
  },
  languages: {
    language: "Language",
    english: "English",
    traditionalChinese: "Traditional Chinese",
    simpleChinese: "Simple Chinese",
    japanese: "Japanese",
    korean: "Korean",
  },
  error: {
    encounterUnknownError: "Encounter an unknown error",
    urlNotFound: "URL not found",
    unauthorized: "Unauthorized",
    permissionDeniedDueTo: "Permission denied due to:",
    apiError: {
      register: {
        failedToRegister:
          "Failed to register, please wait for a second or contact with us",
        duplicateName:
          "This name has already been registered, please choose another one",
        duplicateEmail:
          "This email has already been registered, please choose another one",
      },
      login: {
        failedToLogin:
          "Failed to login, please wait for a second or contact with us",
        wrongPassword: "Wrong password, please try again",
      },
      logout: {
        failedToLogout:
          "Failed to logout, please wait for a second or contact with us",
      },
      getUser: {
        failedToGetUser:
          "Failed to get user, please wait for a second or contact with us",
      },
    },
    localDatabaseError:
      "Unavailable to connect to local database, please wait and try again or contact wit us",
  },
  localDBRecovery: {
    title: "Local data recovery required",
    description:
      "Your local data has been preserved; no automatic destructive reset was performed.",
    rebuildWarning:
      "Rebuild removes this browser’s local database, including all tables, pending changes, document drafts and attachment caches. Unsynced data will be lost. Cloud data and other browsers are not deleted. Close other Notegic tabs first.",
    rebuildHelp:
      "First export diagnostics and local data. Rebuild only after saving both files. Then sign in and check whether your cloud data appears before reporting missing data.",
    backupHelp:
      "Use Export to download diagnostics and local data, then save both files before continuing.",
    confirmRebuild:
      "I have saved both exports and agree to permanently discard this browser’s local data.",
    reportHelp:
      "After trying Rebuild, sign in and open the app to check your cloud data. If data is still missing, or rebuilding failed, report the issue. Keep your exports until it is resolved.",
    reportPrivacy:
      "Attach the diagnostics file in your email. Local data may contain private notes and files; attach it only if needed, after reviewing it. Files are never attached or sent automatically.",
    confirmReport:
      "I tried rebuilding and checked my cloud data if the app could open; the problem remains.",
    reportSubject: "Local data recovery problem",
    reportBody:
      "I exported diagnostics and local data and tried rebuilding. The problem remains.\n\nSteps and result:\n\nMissing data (if any):\n\nPlease attach the diagnostics file. Include reviewed local data only if necessary.",
    rebuildAttemptedDescription:
      "A manual rebuild was attempted. Keep your exports; some local data may already have been removed.",
    technicalDetails: "Technical details",
    exportSaved: "Saved to {{path}}",
    remoteCleanup: {
      title: "Notegic cloud data was reset",
      description:
        "Notegic reset its cloud data while moving from beta to the official release. The data on this device was created before the reset and may be the only remaining copy. Export it before continuing.",
      rebuildWarning:
        "Rebuild replaces this device’s local Notegic data with the reset cloud data. Data created before the reset will not return from the cloud, so keep your local data export.",
      rebuildHelp:
        "Export diagnostics and local data first, then rebuild. Keep both files. If you need data from them, report the issue and attach the files you choose.",
      confirmRebuild:
        "I have saved both exports and agree to replace this device’s local data with the reset cloud data.",
    },
    phases: {
      workerConnectionPending: "Waiting for the local database worker",
      workerConnected: "Connected to the local database worker",
      migrationLockPending: "Waiting for the migration lock",
      migrationLockAcquired: "Migration lock acquired",
      readingVersion: "Reading the local database version",
      freezingLocalWrites: "Pausing local data changes",
      waitingForLocalOperations: "Waiting for local operations to finish",
      checkingTransactionQueue: "Checking pending local changes",
      flushingYjs: "Saving pending document changes",
      checkingRebuildability:
        "Checking whether local data can be rebuilt safely",
      exportingLocalData: "Exporting local data",
      clearingLocalStorage: "Clearing rebuildable local data",
      rebuilding: "Rebuilding the local database",
      bootstrapping: "Creating the local database",
      migrating: "Applying a local database migration",
      verifying: "Verifying the local database",
      verifyingSchema: "Verifying the local database schema",
      resynchronizing: "Resynchronizing local data",
      ready: "Local database ready",
      failed: "Local database initialization failed",
      needsAction: "Local data needs your attention",
      manualRecovery: "The local database needs manual recovery",
    },
    labels: {
      rebuildEligibility: "Rebuild eligibility",

      currentPhase: "Current phase",
      recoveryResult: "Recovery result",
      recoverability: "Recoverability",
      databaseVersion: "Database version",
      targetVersion: "Target version",
    },
    results: {
      success: "Success",
      retryable: "Can retry",
      needsAction: "Needs attention",
      safeToRebuild: "Safe to rebuild",
      manualRecovery: "Manual recovery required",
    },
    actions: {
      export: "Export",
      report: "Report",
      sendEmail: "Open email",

      retry: "Retry",
      exportDiagnostics: "Export diagnostics",
      exportLocalData: "Export local data",
      checkRebuildEligibility: "Check Eligibility",
      rebuildLocalData: "Rebuild",
    },
    confirmExport:
      "This export may contain notes and personal workspace data. Continue?",
    errors: {
      retryFailed: "Retry did not complete.",
      exportFailed: "Local data export failed.",
      readOnlyUnavailable:
        "Read-only mode is unavailable because the local database state cannot be verified.",
      rebuildFailed: "Local data rebuild failed.",
      preflightFailed: "Rebuild safety check failed.",
    },
  },
  settings: {
    accountSettings: "Account Settings",
    preferences: "Preferences",
  },
};
