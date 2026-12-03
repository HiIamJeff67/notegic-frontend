import { WebURLPathDictionary } from "@lib/url/web";

// Linked package source can run in SSR before Vite creates import.meta.env.
const API_VERSION = import.meta.env?.VITE_APPLICATION_VERSION;

const configuredAPIBaseURL = import.meta.env?.VITE_API_BASE_PATH?.trim();
const configuredRealtimeBaseURL =
  import.meta.env?.VITE_REALTIME_BASE_PATH?.trim();

export const CurrentAPIBaseURL =
  configuredAPIBaseURL ||
  (import.meta.env?.PROD ? API_VERSION : `api/development/${API_VERSION}`);
export const CurrentRealtimeBaseURL =
  configuredRealtimeBaseURL ||
  (import.meta.env?.PROD ? API_VERSION : `realtime/development/${API_VERSION}`);

const notFoundURL = (): string => {
  const base = (import.meta.env?.VITE_APP_BASE_PATH ?? "/").replace(/\/+$/, "");
  const path = WebURLPathDictionary.notFound;
  if (base === "" || base === "/") return `/${path}`;
  return `${base}/${path}`;
};

export const APIURLPathDictionary = {
  notFound: notFoundURL,
  base: () => {
    const origin = APIURLPathDictionary.origin().replace(/\/+$/, "");
    const path = `${CurrentAPIBaseURL ?? ""}`.replace(/^\/+|\/+$/g, "");
    return path === "" ? origin : `${origin}/${path}`;
  },
  origin: (): string => {
    const configured = import.meta.env?.VITE_API_DOMAIN_URL?.trim();
    if (!configured) return notFoundURL();
    if (!import.meta.env?.DEV || typeof window === "undefined")
      return configured;
    const host = window.location.hostname;
    if (host !== "localhost" && host !== "127.0.0.1") return configured;
    return configured.replace(
      /^((?:https?|wss?):\/\/)(?:localhost|127\.0\.0\.1)(?=[:/]|$)/,
      `$1${host}`
    );
  },
  auth: {
    register: "auth/register",
    registerViaGoogle: "auth/register-via-google",
    registerViaGithub: "auth/register-via-github",
    registerViaX: "auth/register-via-x",
    registerViaDiscord: "auth/register-via-discord",
    login: "auth/login",
    loginViaGoogle: "auth/login-via-google",
    loginViaGithub: "auth/login-via-github",
    loginViaX: "auth/login-via-x",
    loginViaDiscord: "auth/login-via-discord",
    logout: "auth/logout",
    sendAuthCode: "auth/send-auth-code",
    validateEmail: "auth/validate-email",
    resetEmail: "auth/reset-email",
    forgetPassword: "auth/forget-password",
    nativeRequests: "auth/native/requests",
    nativeAuthorize: "auth/native/authorize",
    nativeExchange: "auth/native/exchange",
    nativeRefresh: "auth/native/refresh",
    nativeRevoke: "auth/native/revoke",
    resetMe: "auth/reset-me",
    deleteMe: "auth/delete-me",
  },
  user: {
    getUserData: "users/data",
    getMe: "users/me",
    updateMe: "users/me",
  },
  userInfo: {
    getMyInfo: "me/info/",
    updateMyInfo: "me/info/",
  },
  userSetting: {
    getMySetting: "me/settings/",
    updateMySetting: "me/settings/",
  },
  userAccount: {
    getMyAccount: "me/account/",
    updatedMyAccount: "me/account/",
    prepareOAuthOperation: "me/account/oauth-operations",
    bindGoogleAccount: "me/account/google",
    bindGithubAccount: "me/account/github",
    bindXAccount: "me/account/x",
    bindDiscordAccount: "me/account/discord",
    unbindGoogleAccount: "me/account/google",
    unbindGithubAccount: "me/account/github",
    unbindXAccount: "me/account/x",
    unbindDiscordAccount: "me/account/discord",
  },
  userQuota: {
    getMyQuota: "me/quota/",
  },
  apiKey: {
    create: "me/api-keys/create",
    list: "me/api-keys/",
    revoke: (publicId: string) => `me/api-keys/${publicId}`,
  },
  rootShelf: {
    getMyRootShelfById: (rootShelfId: string) => `root-shelves/${rootShelfId}`,
    createRootShelf: "root-shelves/",
    createRootShelves: "root-shelves/batch",
    upsertRootShelfPermission: (rootShelfId: string, userPublicId: string) =>
      `root-shelves/${rootShelfId}/permissions/${userPublicId}`,
    deleteRootShelfPermissions: (rootShelfId: string) =>
      `root-shelves/${rootShelfId}/permissions`,
    transferOwnership: (rootShelfId: string) =>
      `root-shelves/${rootShelfId}/ownership`,
    leave: (rootShelfId: string) =>
      `root-shelves/${rootShelfId}/memberships/me`,
    updateMyRootShelfById: (rootShelfId: string) =>
      `root-shelves/${rootShelfId}`,
    updateMyRootShelvesByIds: "root-shelves/batch",
    restoreMyRootShelfById: (rootShelfId: string) =>
      `root-shelves/${rootShelfId}/restore`,
    restoreMyRootShelvesByIds: "root-shelves/batch/restore",
    deleteMyRootShelfById: (rootShelfId: string) =>
      `root-shelves/${rootShelfId}`,
    deleteMyRootShelvesByIds: "root-shelves/batch",
    hardDeleteMyRootShelvesByIds: "root-shelves/batch/permanently",
  },
  subShelf: {
    getMySubShelfById: (subShelfId: string) => `sub-shelves/${subShelfId}`,
    getMySubShelvesByPrevSubShelfId: (prevSubShelfId: string) =>
      `sub-shelves/prev-sub-shelf/${prevSubShelfId}`,
    getMySubShelvesByRootShelfId: (rootShelfId: string) =>
      `sub-shelves/root-shelf/${rootShelfId}`,
    getMySubShelvesAndItemsByPrevSubShelfId: (prevSubShelfId: string) =>
      `sub-shelves/prev-sub-shelf/${prevSubShelfId}/items`,
    createSubShelfByRootShelfId: (rootShelfId: string) =>
      `sub-shelves/root-shelf/${rootShelfId}`,
    createSubShelvesByRootShelfIds: "sub-shelves/batch",
    updateMySubShelfById: (subShelfId: string) => `sub-shelves/${subShelfId}`,
    updateMySubShelvesByIds: "sub-shelves/batch",
    moveMySubShelf: (subShelfId: string) =>
      `sub-shelves/${subShelfId}/position`,
    moveMySubShelvesByRootShelfId: "sub-shelves/position",
    moveMySubShelvesByRootShelfIds: "sub-shelves/batch/position",
    restoreMySubShelfById: (subShelfId: string) =>
      `sub-shelves/${subShelfId}/restore`,
    restoreMySubShelvesByIds: "sub-shelves/batch/restore",
    deleteMySubShelfById: (subShelfId: string) => `sub-shelves/${subShelfId}`,
    deleteMySubShelvesByIds: "sub-shelves/batch",
    hardDeleteMySubShelvesByIds: "sub-shelves/batch/permanently",
  },
  material: {
    createObjectTicket: "materials/object-ticket",
    resolveObjectTicket: "materials/object-ticket/resolve",
    getMyMaterialById: (materialId: string) => `materials/${materialId}`,
    getMyMaterialAndItsParentById: (materialId: string) =>
      `materials/${materialId}/parent`,
    getMyMaterialsByParentSubShelfId: (parentSubShelfId: string) =>
      `materials/sub-shelf/${parentSubShelfId}`,
    getMyMaterialsByRootShelfId: (rootShelfId: string) =>
      `materials/root-shelf/${rootShelfId}`,
    createMyMaterial: (parentSubShelfId: string) =>
      `materials/sub-shelf/${parentSubShelfId}`,
    updateMyMaterialById: (materialId: string) => `materials/${materialId}`,
    saveMyMaterialById: (materialId: string) =>
      `materials/${materialId}/content`,
    moveMyMaterialById: (materialId: string) =>
      `materials/${materialId}/parent`,
    moveMyMaterialsByIds: "materials/batch/parent",
    restoreMyMaterialById: (materialId: string) =>
      `materials/${materialId}/restore`,
    restoreMyMaterialsByIds: "materials/batch/restore",
    deleteMyMaterialById: (materialId: string) => `materials/${materialId}`,
    deleteMyMaterialsByIds: "materials/batch",
    hardDeleteMyMaterialsByIds: "materials/batch/permanently",
  },
  blockPack: {
    getMyBlockPackById: (blockPackId: string) => `block-packs/${blockPackId}`,
    getMyBlockPacksByParentSubShelfId: (parentSubShelfId: string) =>
      `block-packs/sub-shelf/${parentSubShelfId}`,
    getMyBlockPacksByRootShelfId: (rootShelfId: string) =>
      `block-packs/root-shelf/${rootShelfId}`,
    createBlockPack: (parentSubShelfId: string) =>
      `block-packs/sub-shelf/${parentSubShelfId}`,
    createBlockPacks: "block-packs/batch",
    updateMyBlockPackById: (blockPackId: string) =>
      `block-packs/${blockPackId}`,
    updateMyBlockPacksByIds: "block-packs/batch",
    moveMyBlockPackById: (blockPackId: string) =>
      `block-packs/${blockPackId}/position`,
    moveMyBlockPacksByParentSubShelfId: "block-packs/position",
    moveMyBlockPacksByParentSubShelfIds: "block-packs/batch/position",
    restoreMyBlockPackById: (blockPackId: string) =>
      `block-packs/${blockPackId}/restore`,
    restoreMyBlockPacksByIds: "block-packs/batch/restore",
    deleteMyBlockPackById: (blockPackId: string) =>
      `block-packs/${blockPackId}`,
    deleteMyBlockPacksByIds: "block-packs/batch",
    hardDeleteMyBlockPacksByIds: "block-packs/batch/permanently",
  },
  block: {
    getMyBlockById: (blockId: string) => `blocks/${blockId}`,
    getMyBlocksByIds: "blocks/batch",
    getMyBlocksByBlockPackId: (blockPackId: string) =>
      `blocks/block-pack/${blockPackId}`,
  },
  realtime: {
    webSocket: (endpoint: string): string => {
      const configured = import.meta.env?.VITE_REALTIME_WEBSOCKET_URL?.trim();
      if (!configured || !endpoint.trim()) return notFoundURL();
      if (!import.meta.env?.DEV || typeof window === "undefined") {
        return `${configured.replace(/\/+$/, "")}/${endpoint.replace(/^\/+/, "")}`;
      }
      const host = window.location.hostname;
      const aligned =
        host === "localhost" || host === "127.0.0.1"
          ? configured.replace(
              /^((?:https?|wss?):\/\/)(?:localhost|127\.0\.0\.1)(?=[:/]|$)/,
              `$1${host}`
            )
          : configured;
      return `${aligned.replace(/\/+$/, "")}/${endpoint.replace(/^\/+/, "")}`;
    },
    createMyRealtimeConnectionTicket: "realtime/connection/ticket",
    createMyBlockPackChannelTicket: "realtime/channel/block-pack/ticket",
    getBlockPackParticipants: (blockPackId: string) =>
      `block-pack/${blockPackId}/participants`,
  },
  notification: {
    list: "notifications/",
    unreadCount: "notifications/unread-count",
    read: "notifications/read",
    delete: "notifications/",
  },
  feedback: {
    submitReport: "feedback/reports",
  },
  station: {
    visualizeMyTotalCount: "stations/visualizations/total-count",
    getMyStationById: (stationId: string) => `stations/${stationId}`,
    getAllMyStations: "stations/",
    createStation: "stations/",
    createStations: "stations/batch",
    updateMyStationById: (stationId: string) => `stations/${stationId}`,
    updateMyStationsByIds: "stations/batch",
    restoreMyStationById: (stationId: string) =>
      `stations/${stationId}/restore`,
    restoreMyStationsByIds: "stations/batch/restore",
    deleteMyStationById: (stationId: string) => `stations/${stationId}`,
    deleteMyStationsByIds: "stations/batch",
    hardDeleteMyStationById: (stationId: string) =>
      `stations/${stationId}/permanently`,
    hardDeleteMyStationsByIds: "stations/batch/permanently",
    transferOwnership: (stationId: string) => `stations/${stationId}/ownership`,
    leave: (stationId: string) => `stations/${stationId}/memberships/me`,
  },
  routine: {
    visualizeMyRoutineStatusCount: "routines/visualizations/status-count",
    visualizeMyRoutinePeriodCount: "routines/visualizations/period-count",
    visualizeMyRoutineScheduledStartAtCount:
      "routines/visualizations/scheduled-start-at-count",
    visualizeMyRoutineScheduledEndAtCount:
      "routines/visualizations/scheduled-end-at-count",
    getMyRoutineById: (routineId: string) => `routines/${routineId}`,
    getMyRoutinesByStationId: (stationId: string) =>
      `routines/station/${stationId}`,
    getMyRoutinesByTimeRange: "routines/",
    createRoutineByStationId: (stationId: string) =>
      `routines/station/${stationId}`,
    createRoutinesByStationIds: "routines/batch",
    updateMyRoutineById: (routineId: string) => `routines/${routineId}`,
    updateMyRoutinesByIds: "routines/batch",
    linkRoutineTagById: (routineId: string, routineTagId: string) =>
      `routines/${routineId}/tags/${routineTagId}`,
    linkRoutineTagsByIds: "routines/tags",
    linkRoutineTaskById: (routineId: string, routineTaskId: string) =>
      `routines/${routineId}/tasks/${routineTaskId}`,
    linkRoutineTasksByIds: "routines/tasks",
    linkRoutineItemById: (routineId: string, itemId: string) =>
      `routines/${routineId}/items/${itemId}`,
    linkRoutineItemsByIds: "routines/items",
    restoreMyRoutineById: (routineId: string) =>
      `routines/${routineId}/restore`,
    restoreMyRoutinesByIds: "routines/batch/restore",
    deleteMyRoutineById: (routineId: string) => `routines/${routineId}`,
    deleteMyRoutinesByIds: "routines/batch",
    hardDeleteMyRoutineById: (routineId: string) =>
      `routines/${routineId}/permanently`,
    hardDeleteMyRoutinesByIds: "routines/batch/permanently",
  },
  routineTag: {
    getMyRoutineTagById: (routineTagId: string) =>
      `routine-tags/${routineTagId}`,
    getAllMyRoutineTags: "routine-tags/",
    createRoutineTag: "routine-tags/",
    createRoutineTags: "routine-tags/batch",
    updateMyRoutineTagById: (routineTagId: string) =>
      `routine-tags/${routineTagId}`,
    updateMyRoutineTagsByIds: "routine-tags/batch",
    hardDeleteMyRoutineTagById: (routineTagId: string) =>
      `routine-tags/${routineTagId}/permanently`,
    hardDeleteMyRoutineTagsByIds: "routine-tags/batch/permanently",
  },
  routineTask: {
    visualizeMyRoutineTaskPurposeCount:
      "routine-tasks/visualizations/purpose-count",
    getMyRoutineTaskById: (routineTaskId: string) =>
      `routine-tasks/${routineTaskId}`,
    getMyRoutineTasksByRoutineId: (routineId: string) =>
      `routine-tasks/routine/${routineId}`,
    getAllMyRoutineTasks: "routine-tasks/",
    createRoutineTaskByRoutineId: (routineId: string) =>
      `routine-tasks/routine/${routineId}`,
    updateMyRoutineTaskById: (routineTaskId: string) =>
      `routine-tasks/${routineTaskId}`,
    hardDeleteMyRoutineTaskById: (routineTaskId: string) =>
      `routine-tasks/${routineTaskId}/permanently`,
    hardDeleteMyRoutineTasksByIds: "routine-tasks/batch/permanently",
  },
  routineTaskDependency: {
    updateGraphByRoutineId: (routineId: string) =>
      `routine-task-dependencies/routine/${routineId}/graph`,
    getByRoutineId: (routineId: string) =>
      `routine-task-dependencies/routine/${routineId}`,
    createByRoutineId: (routineId: string) =>
      `routine-task-dependencies/routine/${routineId}`,
    updateByRoutineId: (routineId: string) =>
      `routine-task-dependencies/routine/${routineId}`,
    deleteByRoutineId: (routineId: string) =>
      `routine-task-dependencies/routine/${routineId}`,
  },
  routineTaskRecord: {
    visualizeMyRoutineTaskRecordStatusCount:
      "routine-task-records/visualizations/status-count",
    visualizeMyRoutineTaskRecordPurposeCount:
      "routine-task-records/visualizations/purpose-count",
    visualizeMyRoutineTaskRecordScheduledAtCount:
      "routine-task-records/visualizations/scheduled-at-count",
    visualizeMyRoutineTaskRecordActualStartedAtCount:
      "routine-task-records/visualizations/actual-started-at-count",
    visualizeMyRoutineTaskRecordActualEndedAtCount:
      "routine-task-records/visualizations/actual-ended-at-count",
    getMyRoutineTaskRecordsByRoutineTaskId: (routineTaskId: string) =>
      `routine-task-records/routine-task/${routineTaskId}`,
  },
};
