import type { UUID } from "crypto";

export const queryKeys = {
  user: {
    all: () => ["user"] as const,
    data: (isAsync: boolean = false, ownerPublicId?: string) =>
      ownerPublicId === undefined
        ? (["user", isAsync ? "dataAsync" : "data"] as const)
        : (["user", isAsync ? "dataAsync" : "data", ownerPublicId] as const),
    me: (isAsync: boolean = false, ownerPublicId?: string) =>
      ownerPublicId === undefined
        ? (["user", isAsync ? "meAsync" : "me"] as const)
        : (["user", isAsync ? "meAsync" : "me", ownerPublicId] as const),
  },
  userInfo: {
    all: () => ["userInfo"] as const,
    my: () => ["userInfo", "my"] as const,
  },
  userAccount: {
    all: () => ["userAccount"] as const,
    my: () => ["userAccount", "my"] as const,
  },
  userQuota: {
    all: () => ["userQuota"] as const,
    my: () => ["userQuota", "my"] as const,
  },
  userSetting: {
    all: () => ["userSetting"] as const,
    my: () => ["userSetting", "my"] as const,
  },
  apiKey: {
    all: () => ["apiKey"] as const,
    my: () => ["apiKey", "my"] as const,
  },
  rootShelf: {
    all: () => ["rootShelf"] as const,
    oneById: (
      rootShelfId: UUID | undefined,
      isDeleted: boolean = false,
      ownerPublicId?: string
    ) =>
      ownerPublicId === undefined
        ? (["rootShelf", "oneById", rootShelfId, isDeleted] as const)
        : ([
            "rootShelf",
            "oneById",
            rootShelfId,
            isDeleted,
            ownerPublicId,
          ] as const),
    permission: (rootShelfId?: UUID) =>
      ["rootShelf", "permission", rootShelfId] as const,
  },
  subShelf: {
    all: () => ["subShelf"] as const,
    oneById: (subShelfId?: UUID, isDeleted: boolean = false) =>
      ["subShelf", "oneById", subShelfId, isDeleted] as const,
    manyByPrevSubShelfId: (
      prevSubShelfId?: UUID | null,
      areDeleted: boolean = false
    ) =>
      ["subShelf", "manyByPrevSubShelfId", prevSubShelfId, areDeleted] as const,
    manyAndItemsByPrevSubShelfId: (
      prevSubShelfId?: UUID | null,
      areDeleted: boolean = false
    ) =>
      [
        "subShelf",
        "manyAndItemsByPrevSubShelfId",
        prevSubShelfId,
        areDeleted,
      ] as const,
    manyByRootShelfId: (rootShelfId?: UUID, areDeleted: boolean = false) =>
      ["subShelf", "manyByRootShelfId", rootShelfId, areDeleted] as const,
  },
  material: {
    byId: (id: UUID) => ["material", "oneById", id] as const,
    all: () => ["material"] as const,
    objectTicket: (objectTicket?: string | null) =>
      ["material", "objectTicket", objectTicket] as const,
    objectURL: (
      id: UUID,
      objectKey: string | undefined,
      metadataUpdatedAt: number
    ) => ["material", "objectURL", id, objectKey, metadataUpdatedAt] as const,
    oneById: (
      id?: UUID,
      withParent: boolean = false,
      isDeleted: boolean = false,
      ownerPublicId?: string
    ) =>
      withParent
        ? ownerPublicId === undefined
          ? (["material", "oneById", id, "withParent", isDeleted] as const)
          : ([
              "material",
              "oneById",
              id,
              "withParent",
              isDeleted,
              ownerPublicId,
            ] as const)
        : ownerPublicId === undefined
          ? (["material", "oneById", id, isDeleted] as const)
          : (["material", "oneById", id, isDeleted, ownerPublicId] as const),
    manyByParentSubShelfId: (
      parentSubShelfId?: UUID,
      areDeleted: boolean = false
    ) =>
      [
        "material",
        "manyByParentSubShelfId",
        parentSubShelfId,
        areDeleted,
      ] as const,
    manyByRootShelfId: (rootShelfId?: UUID, areDeleted: boolean = false) =>
      ["material", "manyByRootShelfId", rootShelfId, areDeleted] as const,
  },
  blockPack: {
    all: () => ["blockPack"] as const,
    oneById: (id?: UUID, isDeleted: boolean = false, ownerPublicId?: string) =>
      ownerPublicId === undefined
        ? (["blockPack", "oneById", id, isDeleted] as const)
        : (["blockPack", "oneById", id, isDeleted, ownerPublicId] as const),
    manyByParentSubShelfId: (
      parentSubShelfId?: UUID,
      areDeleted: boolean = false
    ) =>
      [
        "blockPack",
        "manyByParentSubShelfId",
        parentSubShelfId,
        areDeleted,
      ] as const,
    manyByRootShelfId: (rootShelfId?: UUID, areDeleted: boolean = false) =>
      ["blockPack", "manyByRootShelfId", rootShelfId, areDeleted] as const,
  },
  block: {
    all: () => ["block"] as const,
    oneById: (id?: UUID) => ["block", "oneById", id] as const,
    manyByIds: (ids?: UUID[]) =>
      [
        "block",
        "manyByIds",
        ids && ids.length > 0 ? ids.slice().sort().join(",") : undefined,
      ] as const,
    manyByBlockPackId: (blockPackId?: UUID) =>
      ["block", "manyByBlockPackId", blockPackId] as const,
  },
  realtime: {
    all: () => ["realtime"] as const,
    blockPackParticipants: (blockPackId?: UUID) =>
      ["realtime", "blockPackParticipants", blockPackId] as const,
  },
  notification: {
    all: () => ["notification"] as const,
    list: () => ["notification", "list"] as const,
    unreadCount: () => ["notification", "unreadCount"] as const,
  },
  station: {
    all: () => ["station"] as const,
    visualizeMyTotalCount: (permission?: string) =>
      ["station", "visualizeMyTotalCount", permission] as const,
    myAll: (areDeleted: boolean = false, ownerPublicId?: string) =>
      ["station", "myAll", areDeleted, ownerPublicId] as const,
    oneById: (
      routineId?: UUID,
      isDeleted: boolean = false,
      ownerPublicId?: string
    ) => ["station", "oneById", routineId, isDeleted, ownerPublicId] as const,
    permission: (stationId?: UUID) =>
      ["station", "permission", stationId] as const,
  },
  routine: {
    all: () => ["routine"] as const,
    visualizeMyStatusCount: (permission?: string) =>
      ["routine", "visualizeMyStatusCount", permission] as const,
    visualizeMyPeriodCount: (permission?: string) =>
      ["routine", "visualizeMyPeriodCount", permission] as const,
    visualizeMyScheduledStartAtCount: (
      permission?: string,
      timeHourUnit?: number,
      startedAt?: Date,
      endedAt?: Date
    ) =>
      [
        "routine",
        "visualizeMyScheduledStartAtCount",
        permission,
        timeHourUnit,
        startedAt?.getTime(),
        endedAt?.getTime(),
      ] as const,
    visualizeMyScheduledEndAtCount: (
      permission?: string,
      timeHourUnit?: number,
      startedAt?: Date,
      endedAt?: Date
    ) =>
      [
        "routine",
        "visualizeMyScheduledEndAtCount",
        permission,
        timeHourUnit,
        startedAt?.getTime(),
        endedAt?.getTime(),
      ] as const,
    oneById: (
      routineId?: UUID,
      isDeleted: boolean = false,
      ownerPublicId?: string
    ) => ["routine", "oneById", routineId, isDeleted, ownerPublicId] as const,
    manyByStationId: (
      stationId?: UUID,
      areDeleted: boolean = false,
      ownerPublicId?: string
    ) =>
      [
        "routine",
        "manyByStationId",
        stationId,
        areDeleted,
        ownerPublicId,
      ] as const,
    manyByTimeRange: (
      from?: Date,
      to?: Date,
      routineIds?: UUID[],
      areDeleted: boolean = false,
      ownerPublicId?: string
    ) =>
      [
        "routine",
        "manyByTimeRange",
        from?.getTime(),
        to?.getTime(),
        routineIds && routineIds.length > 0
          ? routineIds.slice().sort().join(",")
          : undefined,
        areDeleted,
        ownerPublicId,
      ] as const,
  },
  routineTag: {
    all: () => ["routineTag"] as const,
    myAll: (areDeleted: boolean = false, ownerPublicId?: string) =>
      ["routineTag", "myAll", areDeleted, ownerPublicId] as const,
    oneById: (
      routineTagId?: UUID,
      isDeleted: boolean = false,
      ownerPublicId?: string
    ) =>
      [
        "routineTag",
        "oneById",
        routineTagId,
        isDeleted,
        ownerPublicId,
      ] as const,
  },
  routineTask: {
    all: () => ["routineTask"] as const,
    visualizeMyPurposeCount: (permission?: string) =>
      ["routineTask", "visualizeMyPurposeCount", permission] as const,
    myAll: (areDeleted: boolean = false, ownerPublicId?: string) =>
      ownerPublicId === undefined
        ? (["routineTask", "myAll", areDeleted] as const)
        : (["routineTask", "myAll", areDeleted, ownerPublicId] as const),
    oneById: (
      routineTaskId?: UUID,
      isDeleted: boolean = false,
      ownerPublicId?: string
    ) =>
      ownerPublicId === undefined
        ? (["routineTask", "oneById", routineTaskId, isDeleted] as const)
        : ([
            "routineTask",
            "oneById",
            routineTaskId,
            isDeleted,
            ownerPublicId,
          ] as const),
    manyByRoutineId: (
      routineId?: UUID,
      areDeleted: boolean = false,
      ownerPublicId?: string
    ) =>
      ownerPublicId === undefined
        ? (["routineTask", "manyByRoutineId", routineId, areDeleted] as const)
        : ([
            "routineTask",
            "manyByRoutineId",
            routineId,
            areDeleted,
            ownerPublicId,
          ] as const),
    manyByRoutineIds: (
      routineIds?: UUID[],
      areDeleted: boolean = false,
      ownerPublicId?: string
    ) =>
      ownerPublicId === undefined
        ? ([
            "routineTask",
            "manyByRoutineIds",
            routineIds && routineIds.length > 0
              ? routineIds.slice().sort().join(",")
              : undefined,
            areDeleted,
          ] as const)
        : ([
            "routineTask",
            "manyByRoutineIds",
            routineIds && routineIds.length > 0
              ? routineIds.slice().sort().join(",")
              : undefined,
            areDeleted,
            ownerPublicId,
          ] as const),
  },
  routineTaskDependency: {
    all: () => ["routineTaskDependency"] as const,
    byRoutineId: (routineId?: UUID, ownerPublicId?: string) =>
      [
        "routineTaskDependency",
        "byRoutineId",
        routineId,
        ownerPublicId,
      ] as const,
    refreshByRoutineId: (routineId?: UUID, ownerPublicId?: string) =>
      [
        "routineTaskDependency",
        "refreshByRoutineId",
        routineId,
        ownerPublicId,
      ] as const,
  },
  routineTaskRecord: {
    all: () => ["routineTaskRecord"] as const,
    recentByRoutineTaskId: (routineTaskId?: UUID, limit?: number) =>
      [
        "routineTaskRecord",
        "recentByRoutineTaskId",
        routineTaskId,
        limit,
      ] as const,
    visualizeMyStatusCount: (permission?: string, routineTaskIds?: UUID[]) =>
      [
        "routineTaskRecord",
        "visualizeMyStatusCount",
        permission,
        routineTaskIds && routineTaskIds.length > 0
          ? routineTaskIds.slice().sort().join(",")
          : undefined,
      ] as const,
    visualizeMyPurposeCount: (permission?: string, routineTaskIds?: UUID[]) =>
      [
        "routineTaskRecord",
        "visualizeMyPurposeCount",
        permission,
        routineTaskIds && routineTaskIds.length > 0
          ? routineTaskIds.slice().sort().join(",")
          : undefined,
      ] as const,
    visualizeMyScheduledAtCount: (
      permission?: string,
      timeHourUnit?: number,
      startedAt?: Date,
      endedAt?: Date,
      routineTaskIds?: UUID[]
    ) =>
      [
        "routineTaskRecord",
        "visualizeMyScheduledAtCount",
        permission,
        timeHourUnit,
        startedAt?.getTime(),
        endedAt?.getTime(),
        routineTaskIds && routineTaskIds.length > 0
          ? routineTaskIds.slice().sort().join(",")
          : undefined,
      ] as const,
    visualizeMyActualStartedAtCount: (
      permission?: string,
      timeHourUnit?: number,
      startedAt?: Date,
      endedAt?: Date,
      routineTaskIds?: UUID[]
    ) =>
      [
        "routineTaskRecord",
        "visualizeMyActualStartedAtCount",
        permission,
        timeHourUnit,
        startedAt?.getTime(),
        endedAt?.getTime(),
        routineTaskIds && routineTaskIds.length > 0
          ? routineTaskIds.slice().sort().join(",")
          : undefined,
      ] as const,
    visualizeMyActualEndedAtCount: (
      permission?: string,
      timeHourUnit?: number,
      startedAt?: Date,
      endedAt?: Date,
      routineTaskIds?: UUID[]
    ) =>
      [
        "routineTaskRecord",
        "visualizeMyActualEndedAtCount",
        permission,
        timeHourUnit,
        startedAt?.getTime(),
        endedAt?.getTime(),
        routineTaskIds && routineTaskIds.length > 0
          ? routineTaskIds.slice().sort().join(",")
          : undefined,
      ] as const,
  },
};
