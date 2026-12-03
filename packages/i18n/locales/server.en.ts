import type { ServerTranslation } from "@i18n/locales/server.type";

export const EnglishServerTranslation = {
  error: {
    LocalDatabaseUnavailable: "Local storage is unavailable. Please try again.",
    InvalidLoggedInUser: "Please sign in again to continue.",
    NotPermitted: "You do not have permission to perform this action.",

    ZodParsingFailed:
      "Some data has an invalid format. Please check and try again.",
    DefinitionConflict:
      "This routine changed. Review the latest version before saving.",
    RescheduleRequired:
      "Choose a future schedule before activating this routine.",
    QuotaExceeded: "Your current plan's quota has been reached.",
    InternalServerError: "Something went wrong on our side. Please try again.",
    MissingNetwork: "The network is unavailable.",
    InvalidDto: "Some submitted information is invalid.",
    InvalidInput: "The submitted input is invalid.",
    InvalidRequest: "The request is invalid.",
    InvalidAuthenticationCode: "The sign-in code is invalid or has expired.",
    TokenExchangeFailed: "Sign-in could not be completed. Please try again.",
    OAuthProviderUnavailable:
      "The sign-in provider is temporarily unavailable.",
    ResponseReadFailed: "The sign-in provider returned an unreadable response.",
    InvalidResponse: "The sign-in provider returned an invalid response.",
    WrongPassword: "The password is incorrect.",
    XAccountNotLinked:
      "An existing Notegic account uses the email address from X. Sign in with your usual method, then link X in Account settings.",
    DiscordAccountNotLinked:
      "This Discord account is not linked to Notegic. Sign in with your usual method, then link Discord in Account settings.",
    XEmailRequired:
      "To create a Notegic account with X, confirm your email address on X, then allow Notegic to access it when you try again.",
    DiscordEmailRequired:
      "Verify your email on Discord and grant Notegic access to it to create an account.",
    GoogleCredentialAlreadyBound:
      "Your Notegic account already has a Google account linked.",
    GithubCredentialAlreadyBound:
      "Your Notegic account already has a GitHub account linked.",
    XCredentialAlreadyBound:
      "Your Notegic account already has a X account linked.",
    DiscordCredentialAlreadyBound:
      "Your Notegic account already has a Discord account linked.",
    WrongAuthCode: "The verification code is incorrect.",
    LoginBlockedDueToTryingTooManyTimes:
      "Too many sign-in attempts. Please try again later.",
    AuthCodeBlockedDueToTryingTooManyTimes:
      "Too many verification code requests. Please try again later.",
    OAuthPasswordSetupRequired:
      "Set a password before disconnecting your last sign-in provider.",
    PermissionDeniedDueToUserRole:
      "This action requires the Normal account role or higher. Verify your email under Account settings → Security, then try again.",
    PermissionDeniedDueToUserPlan:
      "Your current plan does not allow this action.",
    PermissionDeniedDueToInvalidRequestOriginDomain:
      "This request origin is not allowed.",
    PermissionDeniedDueToTooManyRequests:
      "Too many requests. Please wait and try again.",
    TurnstileVerificationFailed: "Human verification failed. Please try again.",
    TurnstileProviderUnavailable:
      "Human verification is temporarily unavailable.",
    InvalidCSRFToken:
      "Your security token is missing or invalid. Refresh the page and try again.",
    RefreshFailed: "Your session could not be refreshed. Please sign in again.",
    SessionUnavailable: "Your session is unavailable. Please sign in again.",
    InvalidSession: "Your session is invalid. Please sign in again.",
    Unauthorized: "Please sign in to continue.",
    PermissionDenied: "You do not have permission to perform this action.",
    NotFound: "The requested item could not be found.",
    DuplicateName: "This name is already in use.",
    DuplicateEmail: "This email address is already in use.",
    NoChanges: "No changes were made.",
    FailedToGet: "The requested information could not be loaded.",
    FailedToCreate: "The item could not be created. Please try again.",
    FailedToUpdate: "The item could not be updated. Please try again.",
    FailedToDelete: "The item could not be deleted. Please try again.",
    QueryFailed: "The request could not be completed. Please try again.",
    GenerationFailed: "The requested item could not be generated.",
    FileTooLarge: "The file is too large.",
    InvalidType: "The file type is not supported.",
    StorageUnavailable: "File storage is temporarily unavailable.",
    EmailServiceUnavailable: "Email delivery is temporarily unavailable.",
    InvalidChannelPermission:
      "You do not have permission to access this channel.",
    RoomAdmissionUnavailable:
      "A realtime connection could not be established. Please try again.",
  },
} satisfies ServerTranslation;
