import {
  MaterialContentType as GraphQLMaterialContentType,
  RoutinePeriod as GraphQLRoutinePeriod,
  RoutinePhase as GraphQLRoutinePhase,
  RoutineTaskPurpose as GraphQLRoutineTaskPurpose,
  SupportedIcon as GraphQLSupportedIcon,
  UserStatus as GraphQLUserStatus,
} from "@packages/api/graphql/generated/graphql";
import {
  MaterialContentType,
  RoutinePeriod,
  RoutinePhase,
  RoutineTaskPurpose,
  SupportedIcon,
  UserStatus,
} from "@packages/api/interfaces/enums";

const routinePeriodToGraphQL: Record<RoutinePeriod, GraphQLRoutinePeriod> = {
  [RoutinePeriod.Daily]: GraphQLRoutinePeriod.RoutinePeriodDaily,
  [RoutinePeriod.Weekly]: GraphQLRoutinePeriod.RoutinePeriodWeekly,
  [RoutinePeriod.Monthly]: GraphQLRoutinePeriod.RoutinePeriodMonthly,
};

const routinePhaseToGraphQL: Record<RoutinePhase, GraphQLRoutinePhase> = {
  [RoutinePhase.Plan]: GraphQLRoutinePhase.RoutinePhasePlan,
  [RoutinePhase.Execution]: GraphQLRoutinePhase.RoutinePhaseExecution,
  [RoutinePhase.Recovery]: GraphQLRoutinePhase.RoutinePhaseRecovery,
  [RoutinePhase.Analysis]: GraphQLRoutinePhase.RoutinePhaseAnalysis,
};

const routineTaskPurposeToGraphQL: Record<
  RoutineTaskPurpose,
  GraphQLRoutineTaskPurpose
> = Object.fromEntries(
  Object.values(RoutineTaskPurpose).map(purpose => [
    purpose,
    GraphQLRoutineTaskPurpose[
      `RoutineTaskPurpose${purpose}` as keyof typeof GraphQLRoutineTaskPurpose
    ],
  ])
) as Record<RoutineTaskPurpose, GraphQLRoutineTaskPurpose>;

const supportedIconToGraphQL: Record<SupportedIcon, GraphQLSupportedIcon> = {
  [SupportedIcon.Books]: GraphQLSupportedIcon.SupportedIconBooks,
  [SupportedIcon.Calendar]: GraphQLSupportedIcon.SupportedIconCalendar,
  [SupportedIcon.CheckMark]: GraphQLSupportedIcon.SupportedIconCheckMark,
  [SupportedIcon.Clock]: GraphQLSupportedIcon.SupportedIconClock,
  [SupportedIcon.Fire]: GraphQLSupportedIcon.SupportedIconFire,
  [SupportedIcon.FolderOpen]: GraphQLSupportedIcon.SupportedIconFolderOpen,
  [SupportedIcon.GrinningFace]: GraphQLSupportedIcon.SupportedIconGrinningFace,
  [SupportedIcon.Lightbulb]: GraphQLSupportedIcon.SupportedIconLightbulb,
  [SupportedIcon.Notebook]: GraphQLSupportedIcon.SupportedIconNotebook,
  [SupportedIcon.PencilPaper]: GraphQLSupportedIcon.SupportedIconPencilPaper,
  [SupportedIcon.Pin]: GraphQLSupportedIcon.SupportedIconPin,
  [SupportedIcon.RedHeart]: GraphQLSupportedIcon.SupportedIconRedHeart,
  [SupportedIcon.Rocket]: GraphQLSupportedIcon.SupportedIconRocket,
  [SupportedIcon.SmilingFaceWithSmilingEyes]:
    GraphQLSupportedIcon.SupportedIconSmilingFaceWithSmilingEyes,
  [SupportedIcon.Star]: GraphQLSupportedIcon.SupportedIconStar,
};

const userStatusToGraphQL: Record<UserStatus, GraphQLUserStatus> = {
  [UserStatus.Online]: GraphQLUserStatus.Online,
  [UserStatus.AFK]: GraphQLUserStatus.Afk,
  [UserStatus.DoNotDisturb]: GraphQLUserStatus.DoNotDisturb,
  [UserStatus.Offline]: GraphQLUserStatus.Offline,
};

const graphQLUserStatusToLocal: Record<GraphQLUserStatus, UserStatus> = {
  [GraphQLUserStatus.Online]: UserStatus.Online,
  [GraphQLUserStatus.Afk]: UserStatus.AFK,
  [GraphQLUserStatus.DoNotDisturb]: UserStatus.DoNotDisturb,
  [GraphQLUserStatus.Offline]: UserStatus.Offline,
};

const graphQLRoutinePeriodToLocal: Record<GraphQLRoutinePeriod, RoutinePeriod> =
  Object.fromEntries(
    Object.entries(routinePeriodToGraphQL).map(([period, graphqlPeriod]) => [
      graphqlPeriod,
      period,
    ])
  ) as Record<GraphQLRoutinePeriod, RoutinePeriod>;

const graphQLRoutinePhaseToLocal: Record<GraphQLRoutinePhase, RoutinePhase> =
  Object.fromEntries(
    Object.entries(routinePhaseToGraphQL).map(([phase, graphqlPhase]) => [
      graphqlPhase,
      phase,
    ])
  ) as Record<GraphQLRoutinePhase, RoutinePhase>;

const graphQLRoutineTaskPurposeToLocal: Record<
  GraphQLRoutineTaskPurpose,
  RoutineTaskPurpose
> = Object.fromEntries(
  Object.entries(routineTaskPurposeToGraphQL).map(
    ([purpose, graphqlPurpose]) => [graphqlPurpose, purpose]
  )
) as Record<GraphQLRoutineTaskPurpose, RoutineTaskPurpose>;

const graphQLSupportedIconToLocal: Record<GraphQLSupportedIcon, SupportedIcon> =
  Object.fromEntries(
    Object.entries(supportedIconToGraphQL).map(([icon, graphqlIcon]) => [
      graphqlIcon,
      icon,
    ])
  ) as Record<GraphQLSupportedIcon, SupportedIcon>;

export const toGraphQLRoutinePeriod = (
  period?: RoutinePeriod | string | null
) => (period ? routinePeriodToGraphQL[period as RoutinePeriod] : null);

export const fromGraphQLRoutinePeriod = (
  period?: GraphQLRoutinePeriod | null
) => (period ? graphQLRoutinePeriodToLocal[period] : null);

export const toGraphQLRoutinePhase = (phase?: RoutinePhase | null) =>
  phase ? routinePhaseToGraphQL[phase] : null;

export const fromGraphQLRoutinePhase = (phase?: GraphQLRoutinePhase | null) =>
  phase ? graphQLRoutinePhaseToLocal[phase] : null;

export const toGraphQLRoutineTaskPurpose = (
  purpose?: RoutineTaskPurpose | string | null
) =>
  purpose
    ? routineTaskPurposeToGraphQL[purpose as RoutineTaskPurpose]
    : GraphQLRoutineTaskPurpose.RoutineTaskPurposeCreateBlockPack;

export const fromGraphQLRoutineTaskPurpose = (
  purpose: GraphQLRoutineTaskPurpose
) => graphQLRoutineTaskPurposeToLocal[purpose];

export const toGraphQLSupportedIcon = (icon?: SupportedIcon | null) =>
  icon ? supportedIconToGraphQL[icon] : null;

export const fromGraphQLSupportedIcon = (icon?: GraphQLSupportedIcon | null) =>
  icon ? graphQLSupportedIconToLocal[icon] : null;

export const toGraphQLUserStatus = (status: UserStatus | string) =>
  userStatusToGraphQL[status as UserStatus];

export const fromGraphQLUserStatus = (status: GraphQLUserStatus) =>
  graphQLUserStatusToLocal[status];

const materialContentTypeToGraphQL: Record<
  MaterialContentType,
  GraphQLMaterialContentType
> = {
  [MaterialContentType.None]: GraphQLMaterialContentType.None,
  [MaterialContentType.JSON]: GraphQLMaterialContentType.ApplicationJson,
  [MaterialContentType.PDF]: GraphQLMaterialContentType.ApplicationPdf,
  [MaterialContentType.Markdown]: GraphQLMaterialContentType.TextMarkdown,
  [MaterialContentType.PlainText]: GraphQLMaterialContentType.TextPlain,
  [MaterialContentType.HTML]: GraphQLMaterialContentType.TextHtml,
  [MaterialContentType.PNG]: GraphQLMaterialContentType.ImagePng,
  [MaterialContentType.JPG]: GraphQLMaterialContentType.ImageJpg,
  [MaterialContentType.JPEG]: GraphQLMaterialContentType.ImageJpeg,
  [MaterialContentType.GIF]: GraphQLMaterialContentType.ImageGif,
  [MaterialContentType.SVG]: GraphQLMaterialContentType.ImageSvg,
  [MaterialContentType.WebP]: GraphQLMaterialContentType.ImageWebP,
  [MaterialContentType.MP4]: GraphQLMaterialContentType.VideoMp4,
  [MaterialContentType.WebM]: GraphQLMaterialContentType.VideoWebM,
  [MaterialContentType.MP3]: GraphQLMaterialContentType.AudioMpeg,
};

const graphQLMaterialContentTypeToLocal = Object.fromEntries(
  Object.entries(materialContentTypeToGraphQL).map(([type, graphqlType]) => [
    graphqlType,
    type,
  ])
) as Record<GraphQLMaterialContentType, MaterialContentType>;

export const toGraphQLMaterialContentType = (value: MaterialContentType) =>
  materialContentTypeToGraphQL[value];
export const fromGraphQLMaterialContentType = (
  value: GraphQLMaterialContentType
) => graphQLMaterialContentTypeToLocal[value];
