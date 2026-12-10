import { createHash, randomUUID } from "node:crypto";
import { createServer } from "node:http";

const host = "127.0.0.1";
const port = 4176;
const user = {
  __typename: "PublicUser",
  publicId: "00000000-0000-4000-8000-0000000000f1",
  name: "fakeuser1",
  displayName: "fakeuser1",
  email: "fake-account@notegic.test",
  role: "Normal",
  plan: "Free",
  status: "Online",
  avatarURL: "",
  info: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};
const timestamp = "2026-01-01T00:00:00.000Z";
const rootShelfId = "10000000-0000-4000-8000-000000000001";
const topSubShelfId = "10000000-0000-4000-8000-000000000002";
const nestedSubShelfId = "10000000-0000-4000-8000-000000000003";
const materialId = "10000000-0000-4000-8000-000000000004";
const blockPackId = "10000000-0000-4000-8000-000000000005";
const rootShelves = new Map([
  [
    rootShelfId,
    {
      id: rootShelfId,
      name: "Fake Workspace",
      deletedAt: null,
      updatedAt: timestamp,
      createdAt: timestamp,
      lastAnalyzedAt: timestamp,
    },
  ],
]);
const subShelves = new Map([
  [
    topSubShelfId,
    {
      id: topSubShelfId,
      name: "Sample Shelf",
      rootShelfId,
      prevSubShelfId: null,
      path: [],
      nextSubShelfIds: [nestedSubShelfId],
      itemIds: [],
      deletedAt: null,
      updatedAt: timestamp,
      createdAt: timestamp,
    },
  ],
  [
    nestedSubShelfId,
    {
      id: nestedSubShelfId,
      name: "Nested Shelf",
      rootShelfId,
      prevSubShelfId: topSubShelfId,
      path: [topSubShelfId],
      nextSubShelfIds: [],
      itemIds: [materialId, blockPackId],
      deletedAt: null,
      updatedAt: timestamp,
      createdAt: timestamp,
    },
  ],
]);
const materials = new Map([
  [
    materialId,
    {
      id: materialId,
      parentSubShelfId: nestedSubShelfId,
      rootShelfId,
      name: "Sample Material",
      size: 0,
      contentType: "none",
      parseMediaType: "none",
      objectKey: "",
      deletedAt: null,
      updatedAt: timestamp,
      createdAt: timestamp,
    },
  ],
]);
const blockPacks = new Map([
  [
    blockPackId,
    {
      id: blockPackId,
      parentSubShelfId: nestedSubShelfId,
      rootShelfId,
      name: "Sample BlockPack",
      icon: null,
      headerBackgroundURL: null,
      blockCount: 0,
      deletedAt: null,
      updatedAt: timestamp,
      createdAt: timestamp,
    },
  ],
]);

const stations = new Map();
const routines = new Map();
const routineTags = new Map();
const routineTasks = new Map();
// Keyed by `${routineTaskId}:${previousRoutineTaskId}`, as the backend identifies an edge.
const routineTaskDependencies = new Map();
// The backend produces records when it runs a routine; tests seed them through __test/records.
const routineRecords = new Map();
const routineTaskRecords = new Map();
const records = new Map([
  ["root-shelves", rootShelves],
  ["sub-shelves", subShelves],
  ["materials", materials],
  ["block-packs", blockPacks],
  ["stations", stations],
  ["routines", routines],
  ["routine-tags", routineTags],
  ["routine-tasks", routineTasks],
  ["routine-records", routineRecords],
  ["routine-task-records", routineTaskRecords],
]);
const hardDeletedRecords = new Set(["routine-tags", "routine-tasks"]);
const createRequests = new Map();
let outage = false;
let failure = null;

const respond = (response, status, body, origin) => {
  response.writeHead(status, {
    "Content-Type": "application/json",
    ...(origin === "http://127.0.0.1:4175"
      ? {
          "Access-Control-Allow-Origin": origin,
          "Access-Control-Allow-Headers":
            "Authorization, Content-Type, User-Agent, X-CSRF-Token",
          "Access-Control-Allow-Methods":
            "GET, POST, PUT, PATCH, DELETE, OPTIONS",
          "Access-Control-Allow-Credentials": "true",
          Vary: "Origin",
        }
      : {}),
  });
  response.end(JSON.stringify(body));
};

const rejectRequest = (response, status, reason, operation, message, origin) =>
  respond(
    response,
    status,
    {
      success: false,
      data: null,
      exception: {
        reason,
        domain: "FakeApi",
        operation,
        message,
        retryable: status >= 500,
      },
    },
    origin
  );

const envelope = data => ({
  success: true,
  data,
  exception: null,
  embedded: { publicId: user.publicId },
});

const readBody = async request => {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
};

const rootNode = root => ({
  __typename: "PrivateRootShelf",
  ...root,
  permission: "Owner",
  subShelfCount: [...subShelves.values()].filter(
    shelf => shelf.rootShelfId === root.id && shelf.deletedAt === null
  ).length,
  itemCount: [...materials.values(), ...blockPacks.values()].filter(
    item => item.rootShelfId === root.id && item.deletedAt === null
  ).length,
  owner: user,
  sharers: [],
  itemIds: [...materials.values(), ...blockPacks.values()]
    .filter(item => item.rootShelfId === root.id && item.deletedAt === null)
    .map(item => item.id),
});

const stationNode = station => ({
  ...station,
  routineCount: [...routines.values()].filter(
    routine => routine.stationId === station.id && routine.deletedAt === null
  ).length,
});

const taskNode = task => ({
  ...task,
  previousRoutineTaskIds: [...routineTaskDependencies.values()]
    .filter(dependency => dependency.routineTaskId === task.id)
    .map(dependency => dependency.previousRoutineTaskId),
});

const materialNode = material => {
  const parent = subShelves.get(material.parentSubShelfId);
  return {
    ...material,
    parentSubShelfName: parent?.name,
    parentSubShelfPrevSubShelfId: parent?.prevSubShelfId,
    parentSubShelfPath: parent?.path,
    parentSubShelfDeletedAt: parent?.deletedAt,
    parentSubShelfUpdatedAt: parent?.updatedAt,
    parentSubShelfCreatedAt: parent?.createdAt,
  };
};

const recordNode = (collection, row) =>
  collection === "root-shelves"
    ? rootNode(row)
    : collection === "stations"
      ? stationNode(row)
      : collection === "routine-tasks"
        ? taskNode(row)
        : collection === "materials"
          ? materialNode(row)
          : row;

const graphQLContentTypes = {
  none: "None",
  "application/json": "Application_JSON",
  "application/pdf": "Application_PDF",
  "text/markdown": "Text_Markdown",
  "text/plain": "Text_Plain",
  "text/html": "Text_HTML",
  "image/png": "Image_PNG",
  "image/jpg": "Image_JPG",
  "image/jpeg": "Image_JPEG",
  "image/gif": "Image_GIF",
  "image/svg+xml": "Image_SVG",
  "image/webp": "Image_WebP",
  "video/mp4": "Video_MP4",
  "video/webm": "Video_WebM",
  "audio/mpeg": "Audio_Mpeg",
};

// Material files keyed by objectKey; a ticket names its objectKey, and resolving it
// returns this server's URL in place of a presigned object-storage URL.
const objects = new Map();

// Like the backend, every task or dependency change is a new routine definition.
const updateDefinition = (routineId, now) => {
  const routine = routines.get(routineId);
  if (!routine) return;
  routine.definitionVersion += 1;
  routine.updatedAt = now;
};

const taskRow = (id, routineId, body, now) => ({
  id,
  routineId,
  kind: body.kind ?? "Action",
  x: body.x ?? 0,
  y: body.y ?? 0,
  title: body.title,
  purpose: body.purpose ?? null,
  payload: body.payload ?? null,
  priority: body.priority ?? 0,
  maxAttempts: body.maxAttempts ?? 1,
  updatedAt: now,
  createdAt: now,
});

const hasDefinitionConflict = (routineId, expectedDefinitionVersion) =>
  expectedDefinitionVersion !== undefined &&
  routines.get(routineId)?.definitionVersion !== expectedDefinitionVersion;

const removeTask = id => {
  const task = routineTasks.get(id);
  routineTasks.delete(id);
  const routine = routines.get(task?.routineId);
  if (routine)
    routine.taskIds = routine.taskIds.filter(taskId => taskId !== id);
  for (const [key, dependency] of routineTaskDependencies)
    if (
      dependency.routineTaskId === id ||
      dependency.previousRoutineTaskId === id
    )
      routineTaskDependencies.delete(key);
};

const connection = (rows, nodeType, map = value => value) => ({
  __typename: `Search${nodeType}Connection`,
  searchEdges: rows.map(node => ({
    __typename: `Search${nodeType}Edge`,
    node: { __typename: `Private${nodeType}`, ...map(node) },
    encodedSearchCursor: null,
  })),
  searchPageInfo: {
    __typename: "SearchPageInfo",
    hasNextPage: false,
    hasPreviousPage: false,
    startEncodedSearchCursor: null,
    endEncodedSearchCursor: null,
  },
  totalCount: rows.length,
  searchTime: 0,
});

const matchesInput = (row, input = {}) => {
  if (Boolean(row.deletedAt) !== Boolean(input.isDeletedAt)) return false;
  if (
    input.query &&
    !(row.name ?? row.title).toLowerCase().includes(input.query.toLowerCase())
  )
    return false;
  if (input.stationId && row.stationId !== input.stationId) return false;
  if (input.routineId && row.routineId !== input.routineId) return false;
  if (input.rootShelfId && row.rootShelfId !== input.rootShelfId) return false;
  if (
    input.prevSubShelfId !== undefined &&
    row.prevSubShelfId !== input.prevSubShelfId
  )
    return false;
  if (input.parentSubShelfId && row.parentSubShelfId !== input.parentSubShelfId)
    return false;
  return true;
};

const search = (field, input) => {
  if (field === "searchRootShelves") {
    return connection(
      [...rootShelves.values()].filter(root => matchesInput(root, input)),
      "RootShelf",
      rootNode
    );
  }
  if (field === "searchSubShelves") {
    return connection(
      [...subShelves.values()].filter(shelf => matchesInput(shelf, input)),
      "SubShelf"
    );
  }
  if (field === "searchMaterials") {
    return connection(
      [...materials.values()].filter(material => matchesInput(material, input)),
      "Material",
      material => ({
        ...material,
        contentType: graphQLContentTypes[material.contentType],
      })
    );
  }
  if (field === "searchBlockPacks") {
    return connection(
      [...blockPacks.values()].filter(pack => matchesInput(pack, input)),
      "BlockPack"
    );
  }
  if (field === "searchItems") {
    const items = [
      ...[...materials.values()].map(item => ({
        ...item,
        type: "ItemType_Material",
      })),
      ...[...blockPacks.values()].map(item => ({
        ...item,
        type: "ItemType_BlockPack",
      })),
    ].filter(item => matchesInput(item, input));
    return connection(items, "Item", item => ({
      __typename: "PrivateItem",
      id: item.id,
      name: item.name,
      type: item.type,
      parentSubShelfId: item.parentSubShelfId,
      rootShelfId: item.rootShelfId,
      deletedAt: item.deletedAt,
      updatedAt: item.updatedAt,
      createdAt: item.createdAt,
      routineIds: [],
    }));
  }
  if (field === "searchStations") {
    return connection(
      [...stations.values()].filter(station => matchesInput(station, input)),
      "Station",
      station => ({
        __typename: "PrivateSearchableStation",
        ...stationNode(station),
      })
    );
  }
  if (field === "searchRoutines") {
    return connection(
      [...routines.values()].filter(routine => matchesInput(routine, input)),
      "Routine",
      routine => ({ __typename: "PrivateSearchableRoutine", ...routine })
    );
  }
  if (field === "searchRoutineTags") {
    return connection(
      [...routineTags.values()].filter(tag => matchesInput(tag, input)),
      "RoutineTag"
    );
  }
  if (field === "searchRoutineTasks") {
    return connection(
      [...routineTasks.values()].filter(task => matchesInput(task, input)),
      "RoutineTask",
      taskNode
    );
  }
  if (field === "searchRoutineRecords") {
    return connection(
      [...routineRecords.values()].filter(
        record =>
          (!input.routineIds.length ||
            input.routineIds.includes(record.routineId)) &&
          (!input.status || record.status === input.status)
      ),
      "RoutineRecord"
    );
  }
  // As in the backend, each filter applies only when the input sets it.
  if (field === "searchRoutineTaskRecords") {
    return connection(
      [...routineTaskRecords.values()].filter(
        record =>
          (!input.routineTaskIds.length ||
            input.routineTaskIds.includes(record.routineTaskId)) &&
          (!input.routineIds?.length ||
            input.routineIds.includes(
              routineRecords.get(record.routineRecordId)?.routineId
            )) &&
          (!input.routineRecordId ||
            record.routineRecordId === input.routineRecordId) &&
          (!input.status || record.status === input.status)
      ),
      "RoutineTaskRecord"
    );
  }
  if (field === "searchBlocks" || field === "searchThemes")
    return connection([], field.slice("search".length));
  if (field === "searchUsers") return connection([user], "User");
  return null;
};

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", `http://${host}:${port}`);
  const origin = request.headers.origin;
  const authorization = request.headers.authorization;
  if (
    authorization !== undefined &&
    authorization !== "Bearer notegic-local-fake-e2e-token"
  ) {
    respond(response, 401, envelope(null), origin);
    return;
  }
  if (request.method === "OPTIONS") {
    response.writeHead(204, {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Headers":
        "Authorization, Content-Type, User-Agent, X-CSRF-Token",
      "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
      "Access-Control-Allow-Credentials": "true",
      Vary: "Origin",
    });
    response.end();
    return;
  }
  const objectPath = url.pathname.match(/^\/__objects\/(.+)$/);
  if (request.method === "GET" && objectPath) {
    const object = objects.get(decodeURIComponent(objectPath[1]));
    response.writeHead(object ? 200 : 404, {
      "Content-Type": object?.contentType ?? "text/plain",
      "Access-Control-Allow-Origin": "*",
    });
    response.end(object?.content);
    return;
  }
  if (request.method === "GET" && url.pathname === "/__test/health") {
    respond(response, 200, { userPublicId: user.publicId }, origin);
    return;
  }
  const testRecords = url.pathname.match(/^\/__test\/records\/([a-z-]+)$/);
  if (request.method === "GET" && testRecords) {
    const name = url.searchParams.get("name");
    const id = url.searchParams.get("id");
    const row = [...(records.get(testRecords[1])?.values() ?? [])].find(
      record =>
        (record.name ?? record.title) === name && (!id || record.id === id)
    );
    respond(
      response,
      200,
      row ? { ...row, createRequests: createRequests.get(row.id) ?? 0 } : null,
      origin
    );
    return;
  }
  if (request.method === "POST" && testRecords) {
    const row = await readBody(request);
    records.get(testRecords[1])?.set(row.id, row);
    respond(response, 200, row, origin);
    return;
  }
  if (request.method === "POST" && url.pathname === "/__test/failure") {
    const prefix = url.searchParams.get("prefix");
    failure =
      prefix === null
        ? null
        : {
            method: url.searchParams.get("method"),
            prefix,
            status: Number(url.searchParams.get("status")),
            once: url.searchParams.get("once") === "true",
          };
    respond(response, 200, { failure }, origin);
    return;
  }
  if (request.method === "POST" && url.pathname === "/__test/outage") {
    outage = url.searchParams.get("enabled") === "true";
    respond(response, 200, { outage }, origin);
    return;
  }

  const path = url.pathname.replace(/^\/v1\/?/, "");
  const hasFakeBearer = authorization === "Bearer notegic-local-fake-e2e-token";
  const hasFakeCookie = request.headers.cookie
    ?.split(";")
    .some(
      cookie => cookie.trim() === "accessToken=notegic-local-fake-e2e-token"
    );
  if (url.pathname.startsWith("/v1/") && !hasFakeBearer && !hasFakeCookie) {
    respond(response, 401, envelope(null), origin);
    return;
  }
  const failed =
    outage && request.method !== "GET" && path !== "graphql/"
      ? { status: 503 }
      : failure?.method === request.method && path.startsWith(failure.prefix)
        ? failure
        : null;
  if (failed) {
    if (failed.once) failure = null;
    rejectRequest(
      response,
      failed.status,
      failed.status >= 500 ? "Unavailable" : "InvalidRequest",
      path,
      `Fake API ${failed.status >= 500 ? "outage" : "rejection"}`,
      origin
    );
    return;
  }

  if (request.method === "GET" && path === "users/data") {
    respond(response, 200, envelope(user), origin);
    return;
  }
  if (request.method === "GET" && path === "users/me") {
    const { avatarURL: _avatarURL, ...me } = user;
    respond(response, 200, envelope(me), origin);
    return;
  }
  if (request.method === "GET" && path === "me/quota/") {
    respond(
      response,
      200,
      envelope({
        rootShelfCount: rootShelves.size,
        blockPackCount: blockPacks.size,
        blockCount: 0,
        materialCount: materials.size,
        workflowCount: 0,
        additionalItemCount: 0,
        stationCount: 0,
        routineCount: 0,
        routineTagCount: 0,
        routineTaskExecutionMinutesUsed: 0,
        cycleStartedAt: timestamp,
        nextResetAt: "2027-01-01T00:00:00.000Z",
        updatedAt: timestamp,
      }),
      origin
    );
    return;
  }
  if (request.method === "GET" && path === "me/info/") {
    respond(
      response,
      200,
      envelope({
        avatarURL: null,
        coverBackgroundURL: null,
        header: null,
        introduction: null,
        gender: "PreferNotToSay",
        country: null,
        birthDate: timestamp,
        updatedAt: timestamp,
      }),
      origin
    );
    return;
  }
  if (request.method === "GET" && path === "me/settings/") {
    respond(
      response,
      200,
      envelope({
        language: "English",
        density: "Balanced",
        startSurface: "Dashboard",
        reduceMotion: false,
        lineWrap: true,
        quickInsert: true,
        privatePreviews: false,
        routineNudges: true,
        syncNotifications: true,
        quietMode: false,
        quietModeStartMinute: 1320,
        quietModeEndMinute: 420,
      }),
      origin
    );
    return;
  }
  if (request.method === "GET" && path === "notifications/unread-count") {
    respond(response, 200, envelope({ count: 0 }), origin);
    return;
  }
  if (request.method === "POST" && path === "realtime/connection/ticket") {
    respond(
      response,
      200,
      envelope({
        realtimeEndpoint: "realtime/development/local-e2e",
        realtimeProtocolVersion: 1,
        connectionTicket: "notegic-local-fake-e2e-ticket",
        expiresAt: "2027-01-01T00:00:00.000Z",
      }),
      origin
    );
    return;
  }
  if (request.method === "POST" && path === "graphql/") {
    const body = await readBody(request);
    const field = body.query?.match(/\b(search[A-Z]\w*)\s*\(/)?.[1];
    const data = search(field, body.variables?.input);
    respond(
      response,
      200,
      data
        ? { data: { [field]: data } }
        : {
            errors: [
              { message: `Unsupported fake query: ${field ?? "unknown"}` },
            ],
          },
      origin
    );
    return;
  }

  const created = (id, row, store, data = {}) => {
    store.set(id, row);
    createRequests.set(id, (createRequests.get(id) ?? 0) + 1);
    respond(
      response,
      200,
      envelope({
        id,
        createdAt: row.createdAt,
        lastAnalyzedAt: row.createdAt,
        ...data,
      }),
      origin
    );
  };
  const rejectDefinitionConflict = () =>
    rejectRequest(
      response,
      409,
      "DefinitionConflict",
      path,
      "The routine was changed; refresh before applying this edit",
      origin
    );
  const createPath = path.match(
    /^(root-shelves|sub-shelves\/root-shelf|materials\/sub-shelf|block-packs\/sub-shelf|stations|routines\/station|routine-tags|routine-tasks\/routine)\/([^/]*)$/
  );
  if (request.method === "POST" && createPath) {
    const [, collection, parentId] = createPath;
    const body = await readBody(request);
    const id = body.id ?? randomUUID();
    const now = new Date().toISOString();
    const parent = subShelves.get(parentId);
    const lifecycle = { deletedAt: null, updatedAt: now, createdAt: now };
    if (collection === "root-shelves") {
      created(
        id,
        { id, name: body.name, ...lifecycle, lastAnalyzedAt: now },
        rootShelves
      );
      return;
    }
    if (collection === "sub-shelves/root-shelf") {
      const prev = subShelves.get(body.prevSubShelfId);
      prev?.nextSubShelfIds.push(id);
      created(
        id,
        {
          id,
          name: body.name,
          rootShelfId: parentId,
          prevSubShelfId: body.prevSubShelfId ?? null,
          path: prev ? [...prev.path, prev.id] : [],
          nextSubShelfIds: [],
          itemIds: [],
          ...lifecycle,
        },
        subShelves
      );
      return;
    }
    if (collection === "materials/sub-shelf") {
      parent?.itemIds.push(id);
      created(
        id,
        {
          id,
          parentSubShelfId: parentId,
          rootShelfId: parent?.rootShelfId,
          name: body.name,
          size: 0,
          contentType: "none",
          parseMediaType: "none",
          objectKey: "",
          ...lifecycle,
        },
        materials
      );
      return;
    }
    if (collection === "block-packs/sub-shelf") {
      parent?.itemIds.push(id);
      created(
        id,
        {
          id,
          parentSubShelfId: parentId,
          rootShelfId: parent?.rootShelfId,
          name: body.name,
          icon: body.icon ?? null,
          headerBackgroundURL: body.headerBackgroundURL ?? null,
          blockCount: 0,
          ...lifecycle,
        },
        blockPacks
      );
      return;
    }
    if (collection === "stations") {
      created(
        id,
        {
          id,
          name: body.name,
          description: body.description ?? "",
          icon: body.icon ?? null,
          headerBackgroundURL: body.headerBackgroundURL ?? null,
          permission: "Owner",
          ...lifecycle,
        },
        stations
      );
      return;
    }
    if (collection === "routines/station") {
      const scheduledEndAt = new Date(Date.now() + 3_600_000).toISOString();
      created(
        id,
        {
          id,
          stationId: parentId,
          title: body.title,
          description: body.description ?? "",
          phase: null,
          timeoutSeconds: body.timeoutSeconds ?? 300,
          isActive: body.isActive ?? true,
          hasCustomSchedule: body.hasCustomSchedule ?? false,
          admissionState: "Unknown",
          definitionVersion: 1,
          isPinned: body.isPinned ?? false,
          scheduledStartAt: body.scheduledStartAt ?? now,
          scheduledEndAt: body.scheduledEndAt ?? scheduledEndAt,
          period: body.period ?? null,
          timezone: body.timezone ?? "UTC",
          tagIds: [],
          taskIds: [],
          itemIds: [],
          ...lifecycle,
        },
        routines
      );
      return;
    }
    if (collection === "routine-tags") {
      created(
        id,
        {
          id,
          name: body.name,
          color: body.color,
          icon: body.icon ?? null,
          updatedAt: now,
          createdAt: now,
        },
        routineTags
      );
      return;
    }
    if (hasDefinitionConflict(parentId, body.expectedDefinitionVersion)) {
      rejectDefinitionConflict();
      return;
    }
    routines.get(parentId)?.taskIds.push(id);
    updateDefinition(parentId, now);
    created(id, taskRow(id, parentId, body, now), routineTasks, {
      definitionVersion: routines.get(parentId)?.definitionVersion,
    });
    return;
  }

  const batchPath = path.match(/^([a-z-]+)\/batch\/(restore|permanently)$/);
  const batchStore = batchPath ? records.get(batchPath[1]) : undefined;
  if (
    batchStore &&
    request.method === (batchPath[2] === "restore" ? "PATCH" : "DELETE")
  ) {
    const ids = Object.values(await readBody(request)).find(Array.isArray);
    const rows = (ids ?? []).flatMap(id => batchStore.get(id) ?? []);
    const now = new Date().toISOString();
    for (const row of rows)
      if (batchPath[1] === "routine-tasks") {
        removeTask(row.id);
        updateDefinition(row.routineId, now);
      } else if (batchPath[2] === "permanently") batchStore.delete(row.id);
      else Object.assign(row, { deletedAt: null, updatedAt: now });
    respond(
      response,
      200,
      envelope(
        batchPath[2] === "permanently"
          ? { deletedAt: now }
          : rows.map(row => recordNode(batchPath[1], row))
      ),
      origin
    );
    return;
  }

  if (request.method === "POST" && path === "materials/object-ticket") {
    const { objectKey } = await readBody(request);
    const expiresAt = new Date(Date.now() + 60_000).toISOString();
    respond(
      response,
      200,
      envelope({ objectTicket: objectKey, expiresAt }),
      origin
    );
    return;
  }
  if (request.method === "POST" && path === "materials/object-ticket/resolve") {
    const { objectTicket } = await readBody(request);
    respond(
      response,
      200,
      envelope({
        objectURL: `http://${host}:${port}/__objects/${encodeURIComponent(objectTicket)}`,
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      }),
      origin
    );
    return;
  }
  const contentPath = path.match(/^materials\/([0-9a-f-]{36})\/content$/);
  if (request.method === "PUT" && contentPath) {
    const material = materials.get(contentPath[1]);
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const contentFile = (
      await new Request(url, {
        method: "PUT",
        headers: { "Content-Type": request.headers["content-type"] },
        body: Buffer.concat(chunks),
      }).formData()
    ).get("contentFile");
    const content = Buffer.from(await contentFile.arrayBuffer());
    const now = new Date().toISOString();
    Object.assign(material, {
      size: content.length,
      contentType: contentFile.type,
      parseMediaType: contentFile.type,
      objectKey: `materials/${material.id}`,
      updatedAt: now,
    });
    objects.set(material.objectKey, {
      content,
      contentType: contentFile.type,
    });
    respond(response, 200, envelope({ updatedAt: now }), origin);
    return;
  }

  const recordPath = path.match(
    /^([a-z-]+)\/([0-9a-f-]{36})(?:\/(restore|permanently|position|parent))?$/
  );
  const store = recordPath ? records.get(recordPath[1]) : undefined;
  if (recordPath && store) {
    const [, collection, id, action] = recordPath;
    const row = store.get(id);
    if (!row) {
      respond(
        response,
        404,
        { success: false, data: null, exception: { name: "NotFound" } },
        origin
      );
      return;
    }
    const now = new Date().toISOString();
    if (request.method === "GET") {
      respond(response, 200, envelope(recordNode(collection, row)), origin);
      return;
    }
    if (request.method === "PUT" && !action) {
      const body = await readBody(request);
      if (
        collection === "routine-tasks" &&
        hasDefinitionConflict(row.routineId, body.expectedDefinitionVersion)
      ) {
        rejectDefinitionConflict();
        return;
      }
      Object.assign(row, body.values);
      for (const [field, isNull] of Object.entries(body.setNull ?? {}))
        if (isNull) row[field] = null;
      row.updatedAt = now;
      if (collection === "routine-tasks") updateDefinition(row.routineId, now);
      respond(
        response,
        200,
        envelope({
          updatedAt: now,
          definitionVersion: routines.get(row.routineId)?.definitionVersion,
        }),
        origin
      );
      return;
    }
    if (request.method === "DELETE") {
      if (collection === "routine-tasks") {
        removeTask(id);
        updateDefinition(row.routineId, now);
      } else if (action === "permanently" || hardDeletedRecords.has(collection))
        store.delete(id);
      else {
        row.deletedAt = now;
        row.updatedAt = now;
      }
      respond(
        response,
        200,
        envelope({
          deletedAt: now,
          definitionVersion: routines.get(row.routineId)?.definitionVersion,
        }),
        origin
      );
      return;
    }
    if (
      request.method === "PUT" &&
      (action === "position" || action === "parent")
    ) {
      const body = await readBody(request);
      if (collection === "sub-shelves") {
        const destination = subShelves.get(body.destinationSubShelfId);
        const previous = subShelves.get(row.prevSubShelfId);
        if (previous)
          previous.nextSubShelfIds = previous.nextSubShelfIds.filter(
            nextId => nextId !== id
          );
        destination?.nextSubShelfIds.push(id);
        const path = destination ? [...destination.path, destination.id] : [];
        for (const shelf of subShelves.values())
          if (shelf.path.includes(id))
            Object.assign(shelf, {
              rootShelfId: body.destinationRootShelfId,
              path: [...path, ...shelf.path.slice(shelf.path.indexOf(id))],
            });
        Object.assign(row, {
          rootShelfId: body.destinationRootShelfId,
          prevSubShelfId: destination?.id ?? null,
          path,
        });
      } else {
        const source = subShelves.get(row.parentSubShelfId);
        const destination = subShelves.get(body.destinationParentSubShelfId);
        if (source)
          source.itemIds = source.itemIds.filter(itemId => itemId !== id);
        destination?.itemIds.push(id);
        Object.assign(row, {
          parentSubShelfId: body.destinationParentSubShelfId,
          rootShelfId: destination?.rootShelfId,
        });
      }
      row.updatedAt = now;
      respond(response, 200, envelope({ updatedAt: now }), origin);
      return;
    }
    if (request.method === "PATCH" && action === "restore") {
      row.deletedAt = null;
      row.updatedAt = now;
      respond(response, 200, envelope(recordNode(collection, row)), origin);
      return;
    }
  }

  const dependencyPath = path.match(
    /^routine-task-dependencies\/routine\/([0-9a-f-]{36})(\/graph)?$/
  );
  const dependencyRoutine = dependencyPath && routines.get(dependencyPath[1]);
  if (dependencyRoutine) {
    const routineId = dependencyRoutine.id;
    const now = new Date().toISOString();
    const routineDependencies = () =>
      [...routineTaskDependencies.values()].filter(
        dependency =>
          routineTasks.get(dependency.routineTaskId)?.routineId === routineId
      );
    if (request.method === "GET" && !dependencyPath[2]) {
      respond(response, 200, envelope(routineDependencies()), origin);
      return;
    }
    const body = await readBody(request);
    if (hasDefinitionConflict(routineId, body.expectedDefinitionVersion)) {
      rejectDefinitionConflict();
      return;
    }
    const dependencyKey = dependency =>
      `${dependency.routineTaskId}:${dependency.previousRoutineTaskId}`;
    const createDependency = dependency =>
      routineTaskDependencies.set(dependencyKey(dependency), {
        routineTaskId: dependency.routineTaskId,
        previousRoutineTaskId: dependency.previousRoutineTaskId,
        description: dependency.description ?? "",
        progress: dependency.progress ?? 0,
        updatedAt: now,
        createdAt: now,
      });
    const updateDependency = dependency => {
      const current = routineTaskDependencies.get(dependencyKey(dependency));
      if (!current) return;
      current.description = dependency.description ?? current.description;
      current.progress = dependency.progress ?? current.progress;
      current.updatedAt = now;
    };
    if (request.method === "PUT" && dependencyPath[2]) {
      for (const task of body.tasks.creates) {
        routineTasks.set(task.id, taskRow(task.id, routineId, task, now));
        dependencyRoutine.taskIds.push(task.id);
      }
      for (const { routineTaskId, values } of body.tasks.updates)
        Object.assign(routineTasks.get(routineTaskId) ?? {}, values, {
          updatedAt: now,
        });
      for (const id of body.tasks.deletes) removeTask(id);
      body.dependencies.creates.forEach(createDependency);
      body.dependencies.updates.forEach(updateDependency);
      for (const dependency of body.dependencies.deletes)
        routineTaskDependencies.delete(dependencyKey(dependency));
      updateDefinition(routineId, now);
      respond(
        response,
        200,
        envelope({
          definitionVersion: dependencyRoutine.definitionVersion,
          tasks: [...routineTasks.values()]
            .filter(task => task.routineId === routineId)
            .map(taskNode),
          dependencies: routineDependencies(),
          updatedAt: now,
        }),
        origin
      );
      return;
    }
    if (request.method === "DELETE") {
      const deletedCount = Number(
        routineTaskDependencies.delete(dependencyKey(body))
      );
      updateDefinition(routineId, now);
      respond(response, 200, envelope({ deletedCount }), origin);
      return;
    }
    if (request.method === "POST") createDependency(body);
    else updateDependency(body);
    updateDefinition(routineId, now);
    respond(
      response,
      200,
      envelope(routineTaskDependencies.get(dependencyKey(body)) ?? null),
      origin
    );
    return;
  }

  const areDeleted = url.searchParams.get("areDeleted") === "true";
  const listed = rows =>
    rows.filter(row => Boolean(row.deletedAt) === areDeleted);
  if (request.method === "GET" && path === "stations/") {
    respond(
      response,
      200,
      envelope(listed([...stations.values()]).map(stationNode)),
      origin
    );
    return;
  }
  const routineList = path.match(/^routines\/(?:station\/([^/]+))?$/);
  if (request.method === "GET" && routineList) {
    respond(
      response,
      200,
      envelope(
        listed([...routines.values()]).filter(
          routine => !routineList[1] || routine.stationId === routineList[1]
        )
      ),
      origin
    );
    return;
  }
  if (request.method === "GET" && path === "routine-tags/") {
    respond(response, 200, envelope([...routineTags.values()]), origin);
    return;
  }
  const taskList = path.match(/^routine-tasks\/(?:routine\/([^/]+))?$/);
  if (request.method === "GET" && taskList) {
    respond(
      response,
      200,
      envelope(
        [...routineTasks.values()]
          .filter(task => !taskList[1] || task.routineId === taskList[1])
          .map(taskNode)
      ),
      origin
    );
    return;
  }

  const shelfList = path.match(/^sub-shelves\/root-shelf\/([^/]+)$/);
  if (request.method === "GET" && shelfList) {
    const rows = [...subShelves.values()].filter(
      row =>
        row.rootShelfId === shelfList[1] &&
        Boolean(row.deletedAt) ===
          (url.searchParams.get("areDeleted") === "true")
    );
    respond(response, 200, envelope(rows), origin);
    return;
  }
  for (const [prefix, rows] of [
    ["materials/root-shelf/", materials],
    ["block-packs/root-shelf/", blockPacks],
  ]) {
    if (request.method !== "GET" || !path.startsWith(prefix)) continue;
    const id = path.slice(prefix.length);
    const areDeleted = url.searchParams.get("areDeleted") === "true";
    respond(
      response,
      200,
      envelope(
        [...rows.values()].filter(
          row => row.rootShelfId === id && Boolean(row.deletedAt) === areDeleted
        )
      ),
      origin
    );
    return;
  }

  console.warn(`Fake API has no ${request.method} route for ${path}`);
  respond(
    response,
    404,
    { success: false, data: null, exception: { name: "NotFound" } },
    origin
  );
});

server.on("upgrade", (request, socket) => {
  const key = request.headers["sec-websocket-key"];
  if (
    request.url !== "/realtime/development/local-e2e" ||
    request.headers["sec-websocket-protocol"] !==
      "notegic-local-fake-e2e-ticket" ||
    typeof key !== "string"
  ) {
    socket.destroy();
    return;
  }

  const accept = createHash("sha1")
    .update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
    .digest("base64");
  socket.write(
    [
      "HTTP/1.1 101 Switching Protocols",
      "Upgrade: websocket",
      "Connection: Upgrade",
      `Sec-WebSocket-Accept: ${accept}`,
      "Sec-WebSocket-Protocol: notegic-local-fake-e2e-ticket",
      "\r\n",
    ].join("\r\n")
  );
});

server.listen(port, host, () =>
  console.info(`Fake API listening on http://${host}:${port}`)
);
