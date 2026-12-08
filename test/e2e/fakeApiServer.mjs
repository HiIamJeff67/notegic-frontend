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
  if (
    input.isDeletedAt !== undefined &&
    Boolean(row.deletedAt) !== input.isDeletedAt
  )
    return false;
  if (
    input.query &&
    !row.name.toLowerCase().includes(input.query.toLowerCase())
  )
    return false;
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
      material => ({ ...material, contentType: "None" })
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
  if (
    field === "searchStations" ||
    field === "searchRoutines" ||
    field === "searchRoutineTags" ||
    field === "searchRoutineTasks" ||
    field === "searchRoutineRecords" ||
    field === "searchRoutineTaskRecords" ||
    field === "searchBlocks" ||
    field === "searchThemes"
  )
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
  if (request.method === "GET" && url.pathname === "/__test/health") {
    respond(response, 200, { userPublicId: user.publicId }, origin);
    return;
  }
  if (request.method === "GET" && url.pathname === "/__test/root-shelves") {
    const root = [...rootShelves.values()].find(
      shelf => shelf.name === url.searchParams.get("name")
    );
    respond(response, 200, root ?? null, origin);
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

  if (path === "root-shelves/" && request.method === "POST") {
    const body = await readBody(request);
    const id = body.id ?? randomUUID();
    const now = new Date().toISOString();
    const root = {
      id,
      name: body.name,
      deletedAt: null,
      updatedAt: now,
      createdAt: now,
      lastAnalyzedAt: now,
    };
    rootShelves.set(id, root);
    respond(
      response,
      200,
      envelope({ id, lastAnalyzedAt: now, createdAt: now }),
      origin
    );
    return;
  }
  const rootPath = path.match(/^root-shelves\/([^/]+)(?:\/(restore))?$/);
  if (rootPath) {
    const [, id, action] = rootPath;
    const root = rootShelves.get(id);
    if (!root) {
      respond(
        response,
        404,
        { success: false, data: null, exception: { name: "NotFound" } },
        origin
      );
      return;
    }
    if (request.method === "GET") {
      respond(response, 200, envelope(rootNode(root)), origin);
      return;
    }
    if (request.method === "PUT") {
      const body = await readBody(request);
      root.name = body.values?.name ?? root.name;
      root.updatedAt = new Date().toISOString();
      respond(response, 200, envelope({ updatedAt: root.updatedAt }), origin);
      return;
    }
    if (request.method === "DELETE") {
      const now = new Date().toISOString();
      root.deletedAt = now;
      root.updatedAt = now;
      respond(response, 200, envelope({ deletedAt: now }), origin);
      return;
    }
    if (request.method === "PATCH" && action === "restore") {
      root.deletedAt = null;
      root.updatedAt = new Date().toISOString();
      respond(response, 200, envelope({ updatedAt: root.updatedAt }), origin);
      return;
    }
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
