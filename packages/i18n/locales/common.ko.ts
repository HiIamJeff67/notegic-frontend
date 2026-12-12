import { CommonTranslation } from "@i18n/locales/common.type";

export const KoreanCommonTranslation: CommonTranslation = {
  syntax: {
    separator: "",
  },
  common: {
    play: "재생",
    pause: "일시 정지",
    openVideo: "동영상 열기",
    mediaUnavailable: "미디어를 불러올 수 없습니다.",
    loading: "로딩 중...",
    error: "오류",
    success: "성공",
    cancel: "취소",
    confirm: "확인",
    create: "생성",
    save: "저장",
    delete: "삭제",
    edit: "편집",
    choose: "선택하다",
    send: "보내기",
    close: "닫기",
    more: "더 보기",
    toggleSidebar: "사이드바 전환",
    sidebar: "사이드바",
    mobileSidebarDescription: "모바일 사이드바를 표시합니다.",
    commandPalette: "명령 팔레트",
    commandPaletteHint: "App Command (Ctrl 또는 Cmd + K)",
    sidebarHint: "App Sidebar (Ctrl 또는 Cmd + B)",
    searchCommands: "실행할 명령 검색...",
    commandEmpty: "일치하는 명령이 없습니다.",
    commandNavigation: "탐색",
    commandObjects: "개체",
    commandSettings: "설정",
    commandActions: "동작",
    commandResults: "결과",
    commandDomains: "영역",
    commandSubdomains: "하위 영역",
    commandChooseRootShelf: "루트 선반 선택",
    commandChooseSubShelf: "하위 선반 선택",
    commandChooseStation: "스테이션 선택",
    commandOpenPage: "페이지 열기",
    commandLockDomain: "이 범위에 고정",
    commandSearchItems: "여기서 검색",
    commandCreateItem: "만들기",
    commandShowRoutines: "루틴 표시",
    commandRun: "실행",
    commandTurnOn: "켜기",
    commandTurnOff: "끄기",
    commandKindCommand: "명령",
    commandKindDomain: "영역",
    commandKindObject: "객체",
    commandKindSubobject: "하위객체",
    commandKindSetting: "설정",
    commandKindOperation: "동작",
    commandNavigatePreferenceSettings: "환경설정 페이지로 이동",
    commandNavigateAccountSettings: "계정 설정 페이지로 이동",
    commandQuickSettings: "빠른 설정",
    commandStatusRequiresNetwork: "상태는 온라인일 때만 바꿀 수 있습니다.",
    breadcrumb: "이동 경로",
  },
  navigation: {
    home: "홈",
    documents: "문서",
    settings: "설정",
    profile: "프로필",
  },
  homePage: {
    mainTitle: "Notegic",
    secondaryTitle: "보다 인간적인 AI 기반 노트 애플리케이션",
    subtitle: "당신의 디지털 노트 파트너",
    getStarted: "시작하기",
    viewDocs: "문서 보기",
    switchTheme: "테마 전환",
  },
  validation: {
    userPublicId: "올바른 사용자 Public ID(UUID)를 입력하세요.",
    invalidInput: "입력한 내용을 확인한 후 다시 시도하세요.",
    invalidResponse: "작업을 완료할 수 없습니다. 잠시 후 다시 시도하세요.",
    nameRequired: "이름 또는 제목을 입력하세요.",
    nameTooLong: "이름 또는 제목은 128자 이하여야 합니다.",
    shelfName: '선반 이름에는 / \\ : * ? " < > | 문자를 사용할 수 없습니다.',
    description: "설명은 1024자 이하여야 합니다.",
    backgroundUrl:
      "올바른 배경 이미지 URL을 입력하세요. 예: https://example.com/image.jpg",
    authCode: "6자리 숫자 인증 코드를 입력하세요.",
    displayNameLength: "표시 이름은 6–32자여야 합니다.",
    displayNameFormat:
      "표시 이름에는 문자와 숫자가 모두 포함되어야 하며 공백이나 기호는 사용할 수 없습니다.",
    phone: "전화번호는 1–15자리 숫자여야 합니다.",
    headline: "프로필 제목은 64자 이하여야 합니다.",
    introduction: "자기소개는 256자 이하여야 합니다.",
    birthDate: "미래가 아닌 올바른 생년월일을 선택하세요.",
    timeout: "실행 제한 시간은 1–60분 사이의 정수여야 합니다.",
    priority: "우선순위는 0–100 사이의 정수여야 합니다.",
    maxAttempts: "최대 시도 횟수는 1–20 사이의 정수여야 합니다.",
    startDescription: "시작 노드 설명은 1024자 이하여야 합니다.",
    apiKeyName: "API 키 이름은 1–64자여야 합니다.",
    feedbackTitle: "피드백 제목은 앞뒤 공백을 제외하고 1–200자여야 합니다.",
    feedbackDescription:
      "피드백 설명은 앞뒤 공백을 제외하고 1–10,000자여야 합니다.",
    payloadObject: "작업 내용은 JSON 객체여야 합니다.",
    payloadVersion:
      "지원하지 않는 내용 버전입니다. 내용 편집기를 다시 열어 업데이트하세요.",
    payloadPurpose: "작업과 해당 내용에서 같은 동작을 선택하세요.",
    patternBinding: "패턴 설정과 대상을 확인하세요.",
    patternSource: "지원하는 패턴 소스를 선택하세요.",
    blockId: "올바른 Block ID를 입력하세요.",
    blockPackId: "올바른 BlockPack ID를 입력하세요.",
    subShelfRequired: "대상 하위 선반을 선택하세요.",
    rootShelfName: "루트 선반을 선택하고 하위 선반 이름을 입력하세요.",
    templateRequired:
      "대상 하위 선반과 이름을 지정하고 템플릿 블록을 하나 이상 추가하세요.",
    templateContent: "내용 편집기에서 블록 내용을 확인하세요.",
    blockCount: "블록은 1–1000개여야 합니다.",
    routineRequired: "대상 루틴을 선택하세요.",
    stationTitle: "스테이션을 선택하고 루틴 제목을 입력하세요.",
    materialRequired: "대상 자료를 선택하세요.",
    materialContent:
      "상위 하위 선반을 선택하고 자료 이름과 콘텐츠 키를 입력하세요.",
  },
  auth: {
    validation: {
      invalidInput: "입력한 정보를 확인하고 다시 시도해 주세요.",
      nameLength: "이름은 6~32자로 입력해 주세요.",
      nameFormat:
        "이름에는 문자와 숫자를 모두 포함하고 공백이나 기호는 사용하지 마세요.",
      emailFormat:
        "name@example.com과 같은 올바른 이메일 주소를 입력해 주세요.",
      accountRequired: "계정 이름이나 이메일 주소를 입력해 주세요.",
      accountFormat:
        "올바른 이메일 주소나 영문자와 숫자를 모두 포함한 계정 이름을 입력해 주세요.",
      passwordRequired: "비밀번호를 입력해 주세요.",
      passwordTooShort: "비밀번호는 8자 이상이어야 합니다.",
      passwordTooLong: "비밀번호는 1024자 이하여야 합니다.",
      passwordStrength:
        "비밀번호에 영문 대문자, 소문자, 숫자와 기호를 포함해 주세요.",
      passwordMismatch: "두 비밀번호가 일치하지 않습니다.",
      oauthCodeInvalid: "로그인을 완료하지 못했습니다. 다시 시도해 주세요.",
      invalidResponse:
        "작업을 완료하지 못했습니다. 잠시 후 다시 시도해 주세요.",
    },
    login: "로그인",
    useAnotherAccount: "다른 계정으로 로그인",
    register: "회원가입",
    resetPassword: "비밀번호 재설정",
    logout: "로그아웃",
    account: "계정",
    name: "이름",
    email: "이메일",
    password: "비밀번호",
    confirmPassword: "비밀번호 확인",
    newPassword: "새 비밀번호",
    confirmNewPassword: "새 비밀번호 확인",
    authCode: "인증 코드",
    accountExample: "예: example123@email.com 또는 myName123",
    nameExample: "예: myName123",
    emailExample: "예: example123@email.com",
    passwordExample: "예: example-password123(&@#$",
    authCodeExample: "예: 123456",
    userRole: "사용자 역할",
    userPlan: "사용자 플랜",
    forgetPassword: "비밀번호를 잊으셨나요?",
    passwordResetAccountNotFound:
      "이 이메일 주소로 등록된 계정을 찾을 수 없습니다. 주소를 확인하거나 새 계정을 등록하세요。",
    haveNotRegisterAnAccount: "아직 계정을 등록하지 않으셨나요？",
    alreadyHaveAnAccount: "이미 계정이 있으신가요？",
    authenticationPanelSubtitle: "인증 패널",
    oopsIForgotMyAccount: "앗! 제 계정을 잊어버렸어요..",
    pleaseInputValidName:
      "유효한 이름을 입력해 주세요. 영문자와 숫자를 포함하며 최소 8자여야 합니다.",
    pleaseInputValidEmail: "유효한 이메일을 입력해 주세요.",
    pleaseInputValidAccount:
      "유효한 계정을 입력해 주세요. 이름 또는 이메일이어야 합니다",
    pleaseInputValidAuthCode: "유효한 인증 코드를 입력해 주세요",
    pleaseInputStrongPassword: "강력한 비밀번호를",
    pleaseMakeSurePasswordAndConfirmPasswordAreMatch:
      "비밀번호와 비밀번호 확인이 일치하는지 확인해 주세요.",
    turnstileRequired: "사람인지 확인을 완료해 주세요",
    turnstileUnavailable:
      "사람 확인을 일시적으로 사용할 수 없습니다. 잠시 후 다시 시도해 주세요",
  },
  themes: {
    theme: "테마",
    defaultDark: "기본 다크",
    defaultLight: "기본 라이트",
    defaultNeon: "기본 네온",
    defaultOcean: "기본 오션",
    defaultStandard: "기본 스탠다드",
    defaultForest: "기본 포레스트",
    defaultPhoenix: "기본 피닉스",
    defaultPearl: "기본 펄",
    defaultSakura: "기본 사쿠라",
    defaultCitrus: "기본 시트러스",
  },
  languages: {
    language: "언어",
    english: "영어",
    traditionalChinese: "번체 중국어",
    simpleChinese: "간체 중국어",
    japanese: "일본어",
    korean: "한국어",
  },
  error: {
    encounterUnknownError: "알 수 없는 오류가 발생했습니다",
    urlNotFound: "URL을 찾을 수 없습니다",
    unauthorized: "권한 없음",
    permissionDeniedDueTo: "다음 이유로 권한이 거부되었습니다:",
    apiError: {
      register: {
        failedToRegister:
          "등록에 실패했습니다. 잠시 후 다시 시도하거나 문의해 주세요",
        duplicateName:
          "이 이름은 이미 등록되어 있습니다. 다른 이름을 선택해 주세요",
        duplicateEmail:
          "이 이메일은 이미 등록되어 있습니다. 다른 이메일을 선택해 주세요",
      },
      login: {
        failedToLogin:
          "로그인에 실패했습니다. 잠시 후 다시 시도하거나 문의해 주세요",
        wrongPassword: "비밀번호가 틀렸습니다. 다시 시도해 주세요",
      },
      logout: {
        failedToLogout:
          "로그아웃에 실패했습니다. 잠시 후 다시 시도하거나 문의해 주세요",
      },
      getUser: {
        failedToGetUser:
          "사용자 정보 가져오기에 실패했습니다. 잠시 후 다시 시도하거나 문의해 주세요",
      },
    },
    localDatabaseError:
      "로컬 데이터베이스에 연결할 수 없습니다. 잠시 후 다시 시도하거나 저희에게 문의해 주세요",
  },
  localDBRecovery: {
    title: "로컬 데이터 복구가 필요합니다",
    description:
      "로컬 데이터는 보존되었으며 자동으로 파괴적인 초기화를 수행하지 않았습니다.",
    rebuildWarning:
      "재구축하면 이 브라우저의 로컬 데이터베이스, 모든 테이블, 동기화 대기 변경 사항, 문서 초안 및 첨부 파일 캐시가 삭제됩니다. 동기화되지 않은 데이터는 사라집니다. 클라우드나 다른 브라우저의 데이터는 삭제되지 않습니다. 먼저 다른 Notegic 탭을 닫아 주세요.",
    rebuildHelp:
      "먼저 진단 및 로컬 데이터를 내보내고 두 파일을 저장한 뒤 재구축하세요. 이후 로그인하여 클라우드 데이터가 나타나는지 확인하고, 여전히 누락된 경우 신고하세요.",
    backupHelp:
      "“내보내기”에서 진단 및 로컬 데이터를 다운로드하고 두 파일을 저장한 후 계속하세요.",
    confirmRebuild:
      "두 파일을 저장했으며 이 브라우저의 로컬 데이터를 영구 삭제하는 데 동의합니다.",
    reportHelp:
      "재구축을 시도한 후 로그인하여 앱에서 클라우드 데이터를 확인하세요. 데이터가 여전히 없거나 재구축에 실패하면 신고하세요. 해결될 때까지 내보낸 파일을 보관하세요.",
    reportPrivacy:
      "이메일에 진단 파일을 첨부하세요. 로컬 데이터에는 개인 노트와 파일이 포함될 수 있으므로 필요한 경우에만 내용을 확인한 뒤 첨부하세요. 파일이 자동으로 첨부되거나 전송되지는 않습니다.",
    confirmReport:
      "재구축을 시도했고 앱을 열 수 있는 경우 클라우드 데이터를 확인했지만 문제가 남아 있습니다.",
    reportSubject: "로컬 데이터 복구 문제",
    reportBody:
      "진단 및 로컬 데이터를 내보내고 재구축을 시도했지만 문제가 남아 있습니다.\n\n진행 단계 및 결과:\n\n누락된 데이터(있는 경우):\n\n진단 파일을 첨부하세요. 로컬 데이터는 필요한 경우에만 내용을 확인하여 첨부하세요.",
    rebuildAttemptedDescription:
      "수동 재구축을 시도했습니다. 일부 로컬 데이터가 이미 삭제되었을 수 있습니다. 내보낸 파일을 보관하세요.",
    technicalDetails: "기술 세부 정보",
    exportSaved: "{{path}}에 저장했습니다",
    remoteCleanup: {
      title: "Notegic 클라우드 데이터가 초기화되었습니다",
      description:
        "Notegic은 베타에서 정식 버전으로 전환하면서 클라우드 데이터를 초기화했습니다. 이 기기의 데이터는 초기화 전에 만들어졌으며 유일하게 남은 사본일 수 있습니다. 계속하기 전에 내보내세요.",
      rebuildWarning:
        "재구축하면 이 기기의 Notegic 로컬 데이터가 초기화된 클라우드 데이터로 대체됩니다. 초기화 전에 만든 데이터는 클라우드에서 돌아오지 않으므로 로컬 데이터 내보내기 파일을 보관하세요.",
      rebuildHelp:
        "먼저 진단 정보와 로컬 데이터를 내보낸 뒤 재구축하세요. 두 파일을 모두 보관하고, 데이터가 필요하면 문제를 신고하면서 선택한 파일을 첨부하세요.",
      confirmRebuild:
        "두 내보내기 파일을 저장했으며 이 기기의 로컬 데이터를 초기화된 클라우드 데이터로 대체하는 데 동의합니다.",
    },
    phases: {
      workerConnectionPending: "로컬 데이터베이스 워커를 기다리는 중",
      workerConnected: "로컬 데이터베이스 워커에 연결됨",
      migrationLockPending: "마이그레이션 잠금을 기다리는 중",
      migrationLockAcquired: "마이그레이션 잠금을 획득함",
      readingVersion: "로컬 데이터베이스 버전을 읽는 중",
      freezingLocalWrites: "로컬 데이터 변경을 일시 중지하는 중",
      waitingForLocalOperations: "로컬 작업이 완료되기를 기다리는 중",
      checkingTransactionQueue: "대기 중인 로컬 변경을 확인하는 중",
      flushingYjs: "대기 중인 문서 변경을 저장하는 중",
      checkingRebuildability:
        "로컬 데이터를 안전하게 재구축할 수 있는지 확인하는 중",
      exportingLocalData: "로컬 데이터를 내보내는 중",
      clearingLocalStorage: "재구축 가능한 로컬 데이터를 삭제하는 중",
      rebuilding: "로컬 데이터베이스를 재구축하는 중",
      bootstrapping: "로컬 데이터베이스를 생성하는 중",
      migrating: "로컬 데이터베이스 마이그레이션을 적용하는 중",
      verifying: "로컬 데이터베이스를 확인하는 중",
      verifyingSchema: "로컬 데이터베이스 스키마를 확인하는 중",
      resynchronizing: "로컬 데이터를 다시 동기화하는 중",
      ready: "로컬 데이터베이스 준비 완료",
      failed: "로컬 데이터베이스 초기화 실패",
      needsAction: "로컬 데이터에 확인이 필요합니다",
      manualRecovery: "로컬 데이터베이스를 수동으로 복구해야 합니다",
    },
    labels: {
      rebuildEligibility: "재구축 조건",

      currentPhase: "현재 단계",
      recoveryResult: "복구 결과",
      recoverability: "복구 가능성",
      databaseVersion: "데이터베이스 버전",
      targetVersion: "목표 버전",
    },
    results: {
      success: "성공",
      retryable: "다시 시도할 수 있음",
      needsAction: "확인 필요",
      safeToRebuild: "안전하게 재구축 가능",
      manualRecovery: "수동 복구 필요",
    },
    actions: {
      export: "내보내기",
      report: "문제 신고",
      sendEmail: "이메일 열기",

      retry: "다시 시도",
      exportDiagnostics: "진단 정보 내보내기",
      exportLocalData: "로컬 데이터 내보내기",
      checkRebuildEligibility: "조건 확인",
      rebuildLocalData: "재구축",
    },
    confirmExport:
      "이 내보내기 파일에는 노트와 개인 작업 공간 데이터가 포함될 수 있습니다. 계속하시겠습니까?",
    errors: {
      retryFailed: "다시 시도가 완료되지 않았습니다.",
      exportFailed: "로컬 데이터 내보내기에 실패했습니다.",
      readOnlyUnavailable:
        "로컬 데이터베이스 상태를 확인할 수 없어 읽기 전용 모드를 사용할 수 없습니다.",
      rebuildFailed: "로컬 데이터 재구축에 실패했습니다.",
      preflightFailed: "재구축 안전 확인에 실패했습니다.",
    },
  },
  settings: {
    accountSettings: "계정 설정",
    preferences: "환경설정",
  },
};
