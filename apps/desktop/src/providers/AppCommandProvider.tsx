import { useGetMyRoutinesByStationId } from "@packages/api/hooks/routine.hook";
import { useGetMyRoutineTasksByRoutineId } from "@packages/api/hooks/routineTask.hook";
import { useCreateSubShelfByRootShelfId } from "@packages/api/hooks/subShelf.hook";
import { useUpdateMe } from "@packages/api/hooks/user.hook";
import { ItemType } from "@packages/api/interfaces/enums/itemType.enum";
import {
  AllUserStatus,
  UserStatus,
} from "@packages/api/interfaces/enums/userStatus.enum";
import type { Client } from "@packages/api/local/client";
import { defaultClient } from "@packages/api/local/client";
import {
  type AppCommandCandidate,
  AppCommandContext,
  type AppCommandIcon,
} from "@packages/components/hooks/useAppCommand";
import toast from "@packages/components/toast/toast";
import {
  type Density,
  type EditorWidth,
  type LocalPreferences,
  type StartSurface,
} from "@packages/hooks/providers/LocalPreferencesProvider";
import { useDebounceValue } from "@packages/hooks/useDebounce";
import { useLocalPreferences } from "@packages/hooks/useLocalPreferences";
import { useNetwork } from "@packages/hooks/useNetwork";
import { useTheme } from "@packages/hooks/useTheme";
import { useTranslation } from "@packages/hooks/useTranslation";
import { AllLanguageData } from "@packages/i18n/availableLanguages";
import { tError } from "@packages/i18n/error";
import { matchesSearch } from "@packages/lib/search/searchPage";
import { useNavigate } from "@tanstack/react-router";
import type { UUID } from "crypto";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { GetMyRoutinesByStationId } from "@/api/functions/routine.function";
import { CreateSubShelfByRootShelfId } from "@/api/functions/subShelf.function";
import { UpdateMe } from "@/api/functions/user.function";
import { useSession } from "@/hooks/useSession";
import { useModal } from "@/hooks/useModal";
import { useShelfItem } from "@/hooks/useShelfItem";
import { useStationRoutine } from "@/hooks/useStationRoutine";
import type { RootShelfTree } from "@/providers/ShelfItemProvider/ShelfItemTreeProvider";

const searchPageSize = 10;

type ObjectDomain =
  | "rootShelf"
  | "subShelf"
  | "material"
  | "blockPack"
  | "station"
  | "routineTag"
  | "routine"
  | "routineTask";

type RootDomain = ObjectDomain | "preferences" | "account";

type Placement = "material" | "blockPack" | "subShelf" | "routine";

type BooleanPreference = {
  [Key in keyof LocalPreferences]: LocalPreferences[Key] extends boolean
    ? Key
    : never;
}[keyof LocalPreferences];

type ChoicePreference =
  | "density"
  | "startSurface"
  | "editorWidth"
  | "cleanupAfterDays"
  | "theme"
  | "language"
  | "status";

type PreferenceKey = BooleanPreference | ChoicePreference;

type CommandStep =
  | { kind: "domain"; domain: RootDomain }
  | { kind: "place"; create: Placement }
  | {
      kind: "instance";
      domain: ObjectDomain;
      id: string;
      name: string;
      rootShelfId?: string;
      parentSubShelfId?: string;
      stationId?: string;
      routineId?: string;
    }
  | { kind: "preference"; key: PreferenceKey };

type Hit = {
  id: string;
  name: string;
  domain: ObjectDomain;
  rootShelfId?: string;
  parentSubShelfId?: string;
  stationId?: string;
  routineId?: string;
};

type CommandHost = {
  shelves: RootShelfTree[];
  stations: { id: string; name: string }[];
  routineTags: { id: string; name: string }[];
  routineTasks: { id: string; title: string; routineId: string }[];
  createSubShelfAfter: (
    rootShelfId: string,
    previousSubShelfId: string
  ) => void;
  createRootShelf: () => void;
  createSubShelf: (rootShelfId: string) => void;
  createMaterial: (rootShelfId: string, parentSubShelfId: string) => void;
  createBlockPack: (rootShelfId: string, parentSubShelfId: string) => void;
  createStation: () => void;
  createRoutineTag: () => void;
  createRoutine: (stationId: string, stationName: string) => void;
  rename: (id: string, name: string) => void;
  deleteRootShelf: (id: string, name: string) => void;
  deleteSubShelf: (rootShelfId: string, id: string, name: string) => void;
  deleteItem: (
    rootShelfId: string,
    parentSubShelfId: string,
    id: string
  ) => Promise<void>;
  deleteStation: (id: string, name: string) => void;
  renameStation: (id: string) => void;
  renameRoutine: (id: string) => void;
  renameRoutineTask: (id: string, name: string) => void;
  renameRoutineTag: (id: string) => void;
  deleteRoutine: (id: string, name: string) => void;
  deleteRoutineTag: (id: string) => Promise<void>;
  createRoutineTask: (id: string, title: string) => void;
  viewRecords: (
    id: string,
    domain: "routine" | "routineTask",
    title: string
  ) => void;
  openInspector: (target: {
    type: "station" | "routine" | "routineTag" | "routineTask";
    id: string;
  }) => void;
  orchestrate: (id: string) => void;
  setStatus: (status: UserStatus) => Promise<void>;
};

const booleanPreferences: BooleanPreference[] = [
  "reduceMotion",
  "tactileFeedback",
  "manualDashboardWidth",
  "lineWrap",
  "spellcheck",
  "quickInsert",
  "blockDragHandle",
  "localVault",
  "offlineQueue",
  "cacheAttachments",
  "privatePreviews",
  "clipboardGuard",
  "desktopNotifications",
  "routineNudges",
  "syncNotifications",
  "quietMode",
];

const pageOf = (hits: Hit[], query: string) =>
  hits.filter(hit => matchesSearch(hit.name, query)).slice(0, searchPageSize);

const CommandState = ({
  host,
  children,
}: {
  host: CommandHost | null;
  children: ReactNode;
}) => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const theme = useTheme();
  const { isOnline } = useNetwork();
  const preferences = useLocalPreferences();
  const session = useSession();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [steps, setSteps] = useState<CommandStep[]>([]);
  const [fetchedRoutines, setFetchedRoutines] = useState<Hit[]>([]);
  const deferredQuery = useDebounceValue(query, 200);
  const last = steps[steps.length - 1];

  const placement = [...steps]
    .reverse()
    .find(
      (step): step is Extract<CommandStep, { kind: "place" }> =>
        step.kind === "place"
    );

  const locked = (domain: ObjectDomain) =>
    [...steps]
      .reverse()
      .find(
        (step): step is Extract<CommandStep, { kind: "instance" }> =>
          step.kind === "instance" && step.domain === domain
      );

  const lockedRoot = locked("rootShelf");
  const lockedSubShelf = locked("subShelf");
  const lockedStation = locked("station");
  const lockedRoutine = locked("routine");
  const searchTarget =
    last?.kind === "place"
      ? last.create === "routine"
        ? "station"
        : last.create === "subShelf"
          ? "rootShelf"
          : "subShelf"
      : last?.kind === "instance" && last.domain === "rootShelf"
        ? "subShelf"
        : last?.kind === "instance" && last.domain === "subShelf"
          ? "item"
          : last?.kind === "instance" && last.domain === "station"
            ? "routine"
            : last?.kind === "instance" && last.domain === "routine"
              ? "routineTask"
              : last?.kind === "domain" &&
                  last.domain !== "preferences" &&
                  last.domain !== "account"
                ? last.domain
                : null;
  const stationRoutines = useGetMyRoutinesByStationId(
    session.client ?? defaultClient,
    session.account?.publicId ?? "",
    lockedStation
      ? { param: { stationId: lockedStation.id, areDeleted: false } }
      : undefined
  );
  const routineTasks = useGetMyRoutineTasksByRoutineId(
    session.client ?? defaultClient,
    session.account?.publicId ?? "",
    lockedRoutine
      ? { param: { routineId: lockedRoutine.id, areDeleted: false } }
      : undefined
  );
  const stationKey = (host?.stations ?? [])
    .map(station => station.id)
    .join("\0");
  const stationsRef = useRef(host?.stations ?? []);
  stationsRef.current = host?.stations ?? [];

  useEffect(() => {
    if (searchTarget !== "routine" || lockedStation) return;

    let cancelled = false;
    void Promise.all(
      stationsRef.current.map(station =>
        GetMyRoutinesByStationId({
          param: { stationId: station.id, areDeleted: false },
        })
          .then(response =>
            (response.data ?? []).map(routine => ({
              id: routine.id,
              name: routine.title,
              domain: "routine" as const,
              stationId: station.id,
            }))
          )
          .catch(() => [])
      )
    ).then(groups => {
      if (!cancelled) setFetchedRoutines(groups.flat());
    });

    return () => {
      cancelled = true;
    };
  }, [lockedStation, searchTarget, stationKey]);

  const hits = useMemo<Hit[]>(() => {
    if (!host || !searchTarget) return [];

    const shelves = host.shelves;

    const subShelves = shelves.flatMap(shelf =>
      shelf.subShelves.map(subShelf => ({
        id: subShelf.id,
        name: subShelf.name,
        domain: "subShelf" as const,
        rootShelfId: shelf.id,
      }))
    );

    const items = shelves.flatMap(shelf =>
      shelf.subShelves.flatMap(subShelf =>
        subShelf.items.map(item => ({
          id: item.id,
          name: item.name,
          domain:
            item.type === ItemType.Material
              ? ("material" as const)
              : ("blockPack" as const),
          rootShelfId: shelf.id,
          parentSubShelfId: subShelf.id,
        }))
      )
    );

    if (searchTarget === "rootShelf") {
      return pageOf(
        shelves.map(shelf => ({
          id: shelf.id,
          name: shelf.name,
          domain: "rootShelf" as const,
        })),
        deferredQuery
      );
    }

    if (searchTarget === "subShelf") {
      return pageOf(
        subShelves.filter(
          subShelf => !lockedRoot || subShelf.rootShelfId === lockedRoot.id
        ),
        deferredQuery
      );
    }

    if (searchTarget === "material" || searchTarget === "blockPack") {
      return pageOf(
        items.filter(item => item.domain === searchTarget),
        deferredQuery
      );
    }

    if (searchTarget === "item") {
      return pageOf(
        items.filter(item => item.parentSubShelfId === lockedSubShelf?.id),
        deferredQuery
      );
    }

    if (searchTarget === "station") {
      return pageOf(
        host.stations.map(station => ({
          id: station.id,
          name: station.name,
          domain: "station" as const,
        })),
        deferredQuery
      );
    }

    if (searchTarget === "routineTag") {
      return pageOf(
        host.routineTags.map(tag => ({
          id: tag.id,
          name: tag.name,
          domain: "routineTag" as const,
        })),
        deferredQuery
      );
    }

    if (searchTarget === "routine") {
      const rows = lockedStation
        ? (stationRoutines.data?.data ?? []).map(routine => ({
            id: routine.id,
            name: routine.title,
            domain: "routine" as const,
            stationId: lockedStation.id,
          }))
        : fetchedRoutines;

      return pageOf(rows, deferredQuery);
    }

    const taskRows = lockedRoutine
      ? (routineTasks.data?.data ?? []).map(task => ({
          id: task.id,
          name: task.title,
          domain: "routineTask" as const,
          routineId: lockedRoutine.id,
        }))
      : host.routineTasks.map(task => ({
          id: task.id,
          name: task.title,
          domain: "routineTask" as const,
          routineId: task.routineId,
        }));

    return pageOf(taskRows, deferredQuery);
  }, [
    deferredQuery,
    fetchedRoutines,
    host,
    lockedRoot,
    lockedStation,
    lockedSubShelf,
    routineTasks.data,
    searchTarget,
    stationRoutines.data,
  ]);

  const preferenceLabel = useCallback(
    (key: PreferenceKey) => {
      if (key === "density")
        return t("settingsPage.preferences.appearance.density");

      if (key === "theme")
        return t("settingsPage.preferences.appearance.theme");

      if (key === "language")
        return t("settingsPage.preferences.appearance.language");

      if (key === "startSurface")
        return t("settingsPage.preferences.privacy.startSurface");

      if (key === "editorWidth")
        return t("settingsPage.preferences.editor.pageWidth");

      if (key === "cleanupAfterDays")
        return t("settingsPage.preferences.offline.cleanupPeriod");

      if (key === "status") return t("settingsPage.account.fields.status");

      if (key === "reduceMotion")
        return t("settingsPage.preferences.appearance.reduceMotion");

      if (key === "tactileFeedback")
        return t("settingsPage.preferences.appearance.tactileFeedback");

      if (key === "manualDashboardWidth")
        return t("settingsPage.preferences.dashboard.manualWidth");

      if (key === "lineWrap")
        return t("settingsPage.preferences.editor.lineWrap");

      if (key === "spellcheck")
        return t("settingsPage.preferences.editor.spellcheck");

      if (key === "quickInsert")
        return t("settingsPage.preferences.editor.quickInsert");

      if (key === "blockDragHandle")
        return t("settingsPage.preferences.editor.dragHandle");

      if (key === "localVault")
        return t("settingsPage.preferences.offline.localDatabase");

      if (key === "offlineQueue")
        return t("settingsPage.preferences.offline.offlineQueue");

      if (key === "cacheAttachments")
        return t("settingsPage.preferences.offline.attachmentCache");

      if (key === "privatePreviews")
        return t("settingsPage.preferences.privacy.privatePreviews");

      if (key === "clipboardGuard")
        return t("settingsPage.preferences.privacy.clipboardGuard");

      if (key === "desktopNotifications")
        return t("settingsPage.preferences.notifications.desktop");

      if (key === "routineNudges")
        return t("settingsPage.preferences.notifications.routine");

      if (key === "syncNotifications")
        return t("settingsPage.preferences.notifications.sync");

      return t("settingsPage.preferences.notifications.quietMode");
    },
    [t]
  );

  const candidates = useMemo<AppCommandCandidate[]>(() => {
    const operation = (
      id: string,
      label: string,
      icon?: AppCommandIcon
    ): AppCommandCandidate => ({
      id,
      label,
      hint: "operation",
      icon,
      group: "operation",
    });

    const setting = (key: PreferenceKey): AppCommandCandidate => ({
      id: `preference:${key}`,
      label: preferenceLabel(key),
      hint: "setting",
      group: "settings",
    });

    if (!last) {
      const navigation: AppCommandCandidate[] = [
        {
          id: "navigate:dashboard",
          label: t("workspace.navigation.dashboard"),
          hint: "operation",
          icon: "dashboard",
          group: "navigation",
        },
      ];

      if (!host) return navigation;

      return [
        ...navigation,
        {
          id: "navigate:routines",
          label: t("workspace.navigation.routinesOverview"),
          hint: "operation",
          icon: "routines",
          group: "navigation",
        },
        {
          id: "navigate:trash",
          label: t("workspace.navigation.trash"),
          hint: "operation",
          icon: "trash",
          group: "navigation",
        },
        {
          id: "domain:rootShelf",
          label: t("workspace.trash.rootShelves"),
          hint: "domain",
          icon: "shelves",
          group: "domain",
        },
        {
          id: "domain:subShelf",
          label: t("workspace.menu.subShelves"),
          hint: "domain",
          icon: "subShelf",
          group: "domain",
        },
        {
          id: "domain:material",
          label: t("workspace.menu.materials"),
          hint: "domain",
          icon: "material",
          group: "domain",
        },
        {
          id: "domain:blockPack",
          label: t("workspace.menu.blockPacks"),
          hint: "domain",
          icon: "blockPack",
          group: "domain",
        },
        {
          id: "domain:routine",
          label: t("workspace.navigation.routines"),
          hint: "domain",
          icon: "routines",
          group: "domain",
        },
        {
          id: "domain:station",
          label: t("workspace.navigation.stations"),
          hint: "domain",
          icon: "station",
          group: "domain",
        },
        {
          id: "domain:routineTag",
          label: t("workspace.navigation.routineTags"),
          hint: "domain",
          icon: "routineTag",
          group: "domain",
        },
        {
          id: "domain:preferences",
          label: t("workspace.navigation.preferenceSettings"),
          hint: "domain",
          icon: "preferences",
          group: "settings",
        },
        {
          id: "domain:account",
          label: t("workspace.navigation.accountSettings"),
          hint: "domain",
          icon: "account",
          group: "settings",
        },
      ];
    }

    if (last.kind === "domain" && last.domain === "preferences") {
      const sections = [
        [
          "appearance",
          t("settingsPage.preferences.appearance.title"),
          "appearance",
        ],
        [
          "dashboard",
          t("settingsPage.preferences.dashboard.title"),
          "dashboard",
        ],
        ["editor", t("settingsPage.preferences.editor.title"), "editor"],
      ] as const;

      return [
        {
          id: "operation:openPreferences",
          label: t("common.commandNavigatePreferenceSettings"),
          hint: "operation",
          icon: "preferences",
          group: "navigation",
        },
        ...sections.map(([section, label, icon]) => ({
          id: `section:preferences:${section}`,
          label,
          hint: "operation" as const,
          icon,
          group: "navigation" as const,
        })),
        {
          id: "operation:report",
          label: t("workspace.navigation.report"),
          hint: "operation",
          icon: "report",
          group: "navigation",
        },
        setting("density"),
        setting("theme"),
        setting("language"),
        setting("reduceMotion"),
        setting("startSurface"),
        setting("editorWidth"),
        setting("lineWrap"),
        setting("spellcheck"),
        setting("quickInsert"),
        setting("blockDragHandle"),
        setting("tactileFeedback"),
        setting("manualDashboardWidth"),
        setting("localVault"),
        setting("offlineQueue"),
        setting("cacheAttachments"),
        setting("cleanupAfterDays"),
        setting("privatePreviews"),
        setting("clipboardGuard"),
        setting("desktopNotifications"),
        setting("routineNudges"),
        setting("syncNotifications"),
        setting("quietMode"),
      ];
    }

    if (last.kind === "domain" && last.domain === "account") {
      const sections = [
        ["personal", t("settingsPage.account.personal.title"), "account"],
        ["account", t("settingsPage.account.account.title"), "identity"],
        ["upgrade", t("settingsPage.account.upgrade.title"), "upgrade"],
      ] as const;

      return [
        {
          id: "operation:openAccount",
          label: t("common.commandNavigateAccountSettings"),
          hint: "operation",
          icon: "account",
          group: "navigation",
        },
        ...sections.map(([section, label, icon]) => ({
          id: `section:account:${section}`,
          label,
          hint: "operation" as const,
          icon,
          group: "navigation" as const,
        })),
        setting("status"),
      ];
    }

    if (last.kind === "preference") {
      if (last.key === "status") {
        return AllUserStatus.map(status =>
          operation(
            `operation:status:${status}`,
            t(`settingsPage.account.statuses.${status}`)
          )
        );
      }

      if (last.key === "density") {
        return [
          operation(
            "operation:density:comfortable",
            t("settingsPage.preferences.appearance.comfortable")
          ),
          operation(
            "operation:density:balanced",
            t("settingsPage.preferences.appearance.balanced")
          ),
          operation(
            "operation:density:compact",
            t("settingsPage.preferences.appearance.compact")
          ),
        ];
      }

      if (last.key === "startSurface") {
        return [
          operation(
            "operation:startSurface:dashboard",
            t("settingsPage.preferences.privacy.dashboard")
          ),
          operation(
            "operation:startSurface:routines",
            t("settingsPage.preferences.privacy.routines")
          ),
        ];
      }

      if (last.key === "editorWidth") {
        return [
          operation(
            "operation:editorWidth:narrow",
            t("settingsPage.preferences.editor.narrow")
          ),
          operation(
            "operation:editorWidth:standard",
            t("settingsPage.preferences.editor.standard")
          ),
          operation(
            "operation:editorWidth:wide",
            t("settingsPage.preferences.editor.wide")
          ),
        ];
      }

      if (last.key === "cleanupAfterDays") {
        return [7, 30, 90, 180, 365].map(days =>
          operation(
            `operation:cleanupAfterDays:${days}`,
            t("settingsPage.preferences.offline.cleanupDays", { count: days })
          )
        );
      }

      if (last.key === "theme") {
        return theme.availableThemes.map(item =>
          operation(`operation:theme:${item.id}`, t(item.translationKey))
        );
      }

      if (last.key === "language") {
        return AllLanguageData.map(language =>
          operation(`operation:language:${language.code}`, language.nativeName)
        );
      }

      if (!booleanPreferences.includes(last.key as BooleanPreference))
        return [];

      const enabled = preferences.preferences[last.key as BooleanPreference];

      return [
        operation(
          "operation:toggle",
          enabled ? t("common.commandTurnOff") : t("common.commandTurnOn")
        ),
      ];
    }

    const rows: AppCommandCandidate[] = hits.map(hit => ({
      id: `instance:${hit.id}`,
      label: hit.name,
      hint: hit.domain,
      icon: hit.domain,
      group: "instance",
    }));

    if (!host || last.kind === "place") return rows;

    const actions: AppCommandCandidate[] = [];

    if (last.kind === "domain" && last.domain === "rootShelf") {
      actions.push(
        operation(
          "operation:createRootShelf",
          t("workspace.navigation.createRootShelf"),
          "create"
        ),
        operation(
          "operation:placeSubShelf",
          t("workspace.menu.newSubShelf"),
          "create"
        )
      );
    }

    if (last.kind === "domain" && last.domain === "subShelf") {
      actions.push(
        operation(
          "operation:placeSubShelf",
          t("workspace.menu.newSubShelf"),
          "create"
        )
      );
    }

    if (last.kind === "domain" && last.domain === "material") {
      actions.push(
        operation(
          "operation:placeMaterial",
          t("workspace.menu.newMaterial"),
          "create"
        )
      );
    }

    if (last.kind === "domain" && last.domain === "blockPack") {
      actions.push(
        operation(
          "operation:placeBlockPack",
          t("workspace.menu.newBlockPack"),
          "create"
        )
      );
    }

    if (last.kind === "domain" && last.domain === "routine") {
      actions.push(
        operation(
          "operation:placeRoutine",
          t("workspace.table.routine"),
          "create"
        )
      );
    }

    if (last.kind === "domain" && last.domain === "station") {
      actions.push(
        operation(
          "operation:createStation",
          t("workspace.navigation.createStation"),
          "create"
        )
      );
    }

    if (last.kind === "domain" && last.domain === "routineTag") {
      actions.push(
        operation(
          "operation:createRoutineTag",
          t("workspace.navigation.createRoutineTag"),
          "create"
        )
      );
    }

    if (last.kind === "instance" && last.domain === "rootShelf") {
      actions.push(
        operation(
          "operation:createSubShelf",
          t("workspace.menu.subShelf"),
          "create"
        ),
        operation("operation:rename", t("workspace.menu.rename"), "rename"),
        operation("operation:delete", t("workspace.menu.delete"), "trash")
      );
    }

    if (last.kind === "instance" && last.domain === "subShelf") {
      actions.push(
        operation(
          "operation:createMaterial",
          t("workspace.menu.material"),
          "create"
        ),
        operation(
          "operation:createBlockPack",
          t("workspace.menu.blockPack"),
          "create"
        ),
        operation(
          "operation:createNestedSubShelf",
          t("workspace.menu.subShelf"),
          "create"
        ),
        operation(
          "operation:renameSubShelf",
          t("workspace.menu.rename"),
          "rename"
        ),
        operation(
          "operation:deleteSubShelf",
          t("workspace.menu.delete"),
          "trash"
        )
      );
    }

    if (last.kind === "instance" && last.domain === "material") {
      actions.push(
        operation(
          "operation:openMaterial",
          t("workspace.menu.open"),
          "material"
        ),
        operation("operation:renameItem", t("workspace.menu.rename"), "rename"),
        operation(
          "operation:deleteMaterial",
          t("workspace.menu.delete"),
          "trash"
        )
      );
    }

    if (last.kind === "instance" && last.domain === "blockPack") {
      actions.push(
        operation(
          "operation:openBlockPack",
          t("workspace.menu.open"),
          "blockPack"
        ),
        operation("operation:renameItem", t("workspace.menu.rename"), "rename"),
        operation(
          "operation:deleteBlockPack",
          t("workspace.menu.delete"),
          "trash"
        )
      );
    }

    if (last.kind === "instance" && last.domain === "station") {
      actions.push(
        operation(
          "operation:overview",
          t("workspace.menu.viewInOverview"),
          "overview"
        ),
        operation(
          "operation:inspector",
          t("workspace.menu.openInspector"),
          "inspector"
        ),
        operation(
          "operation:createRoutine",
          t("workspace.table.routine"),
          "create"
        ),
        operation("operation:rename", t("workspace.menu.rename"), "rename"),
        operation("operation:delete", t("workspace.menu.delete"), "trash")
      );
    }

    if (last.kind === "instance" && last.domain === "routine") {
      actions.push(
        operation(
          "operation:open",
          t("workspace.menu.viewInOverview"),
          "overview"
        ),
        operation(
          "operation:viewTaskRecords",
          t("workspace.menu.viewAllTaskRecords"),
          "records"
        ),
        operation(
          "operation:inspector",
          t("workspace.menu.openInspector"),
          "inspector"
        ),
        operation(
          "operation:orchestrate",
          t("workspace.menu.orchestrateRoutineTasks"),
          "orchestrate"
        ),
        operation(
          "operation:createRoutineTask",
          t("workspace.table.task"),
          "create"
        ),
        operation(
          "operation:renameRoutine",
          t("workspace.menu.rename"),
          "rename"
        ),
        operation(
          "operation:deleteRoutine",
          t("workspace.menu.delete"),
          "trash"
        )
      );
    }

    if (last.kind === "instance" && last.domain === "routineTask") {
      actions.push(
        operation(
          "operation:viewRecords",
          t("workspace.menu.viewAllRecords"),
          "records"
        ),
        operation(
          "operation:inspector",
          t("workspace.menu.openInspector"),
          "inspector"
        ),
        operation(
          "operation:renameRoutineTask",
          t("workspace.menu.rename"),
          "rename"
        )
      );
    }

    if (last.kind === "instance" && last.domain === "routineTag") {
      actions.push(
        operation(
          "operation:inspector",
          t("workspace.menu.openInspector"),
          "inspector"
        ),
        operation("operation:rename", t("workspace.menu.rename"), "rename"),
        operation("operation:delete", t("workspace.menu.delete"), "trash")
      );
    }

    return [...rows, ...actions];
  }, [
    hits,
    host,
    last,
    preferenceLabel,
    preferences.preferences,
    t,
    theme.availableThemes,
  ]);

  const choose = useCallback(
    async (id: string) => {
      const finish = () => {
        setSteps([]);
        setQuery("");

        return true;
      };

      const go = (path: string, params?: Record<string, string>) => {
        void navigate({ to: path, params });

        return finish();
      };

      if (id === "navigate:dashboard") return go("/app/dashboard");

      if (id === "navigate:routines") return go("/app/routines");

      if (id === "navigate:trash") return go("/app/trash");

      if (id === "operation:report") {
        void navigate({
          to: "/app/setting/preferences",
          hash: "feedback",
        });

        return finish();
      }

      if (id === "operation:openPreferences")
        return go("/app/setting/preferences");

      if (id === "operation:openAccount") return go("/app/setting/account");

      if (
        id.startsWith("section:account:") ||
        id.startsWith("section:preferences:")
      ) {
        const [, page, section] = id.split(":");
        void navigate({ to: `/app/setting/${page}`, hash: section });

        return finish();
      }

      if (id.startsWith("domain:")) {
        setQuery("");
        setSteps([
          { kind: "domain", domain: id.slice("domain:".length) as RootDomain },
        ]);

        return false;
      }

      if (id.startsWith("preference:")) {
        setQuery("");

        setSteps(current => [
          ...current,
          {
            kind: "preference",
            key: id.slice("preference:".length) as PreferenceKey,
          },
        ]);

        return false;
      }

      if (
        id === "operation:placeMaterial" ||
        id === "operation:placeBlockPack" ||
        id === "operation:placeSubShelf" ||
        id === "operation:placeRoutine"
      ) {
        const create: Placement =
          id === "operation:placeMaterial"
            ? "material"
            : id === "operation:placeBlockPack"
              ? "blockPack"
              : id === "operation:placeSubShelf"
                ? "subShelf"
                : "routine";
        setQuery("");

        setSteps(current => [...current, { kind: "place", create }]);

        return false;
      }

      if (id.startsWith("operation:density:") && preferences) {
        preferences.updatePreference(
          "density",
          id.slice("operation:density:".length) as Density
        );

        return finish();
      }

      if (id.startsWith("operation:startSurface:")) {
        preferences.updatePreference(
          "startSurface",
          id.slice("operation:startSurface:".length) as StartSurface
        );

        return finish();
      }

      if (id.startsWith("operation:editorWidth:")) {
        preferences.updatePreference(
          "editorWidth",
          id.slice("operation:editorWidth:".length) as EditorWidth
        );

        return finish();
      }

      if (id.startsWith("operation:cleanupAfterDays:")) {
        preferences.updatePreference(
          "cleanupAfterDays",
          Number(id.slice("operation:cleanupAfterDays:".length))
        );

        return finish();
      }

      if (id.startsWith("operation:theme:")) {
        await theme.switchCurrentTheme(id.slice("operation:theme:".length));

        return finish();
      }

      if (id.startsWith("operation:language:")) {
        await i18n.changeLanguage(id.slice("operation:language:".length));

        return finish();
      }

      if (id === "operation:toggle" && last?.kind === "preference") {
        const key = last.key as BooleanPreference;

        if (key === "desktopNotifications" && !preferences.preferences[key]) {
          await preferences.requestNotificationPermission();

          return finish();
        }

        preferences.updatePreference(key, !preferences.preferences[key]);

        return finish();
      }

      if (id.startsWith("operation:status:")) {
        if (!isOnline || !host) {
          toast.error(t("common.commandStatusRequiresNetwork"));

          return false;
        }

        try {
          await host.setStatus(
            id.slice("operation:status:".length) as UserStatus
          );
          toast.success(t("settingsPage.account.messages.accountUpdated"));

          return finish();
        } catch (error) {
          toast.error(tError(error, t));

          return false;
        }
      }

      if (!host) return false;

      if (id === "operation:createRootShelf") {
        host.createRootShelf();

        return finish();
      }

      if (id === "operation:createStation") {
        host.createStation();

        return finish();
      }

      if (id === "operation:createRoutineTag") {
        host.createRoutineTag();

        return finish();
      }

      if (
        id === "operation:createSubShelf" &&
        last?.kind === "instance" &&
        last.domain === "rootShelf"
      ) {
        host.createSubShelf(last.id);

        return finish();
      }

      if (
        id === "operation:createNestedSubShelf" &&
        last?.kind === "instance" &&
        last.domain === "subShelf" &&
        last.rootShelfId
      ) {
        host.createSubShelfAfter(last.rootShelfId, last.id);

        return finish();
      }

      if (
        id === "operation:createMaterial" &&
        last?.kind === "instance" &&
        last.rootShelfId
      ) {
        host.createMaterial(last.rootShelfId, last.id);

        return finish();
      }

      if (
        id === "operation:createBlockPack" &&
        last?.kind === "instance" &&
        last.rootShelfId
      ) {
        host.createBlockPack(last.rootShelfId, last.id);

        return finish();
      }

      if (id === "operation:createRoutine" && last?.kind === "instance") {
        host.createRoutine(last.id, last.name);

        return finish();
      }

      if (
        id === "operation:rename" &&
        last?.kind === "instance" &&
        (last.domain === "rootShelf" || last.domain === "station")
      ) {
        if (last.domain === "rootShelf") {
          host.rename(last.id, last.name);
        } else {
          host.renameStation(last.id);
        }

        return finish();
      }

      if (
        (id === "operation:renameSubShelf" || id === "operation:renameItem") &&
        last?.kind === "instance"
      ) {
        host.rename(last.id, last.name);

        return finish();
      }

      if (id === "operation:renameStation" && last?.kind === "instance") {
        host.renameStation(last.id);

        return finish();
      }

      if (id === "operation:renameRoutine" && last?.kind === "instance") {
        host.renameRoutine(last.id);

        return finish();
      }

      if (id === "operation:renameRoutineTask" && last?.kind === "instance") {
        host.renameRoutineTask(last.id, last.name);

        return finish();
      }

      if (
        id === "operation:rename" &&
        last?.kind === "instance" &&
        last.domain === "routineTag"
      ) {
        host.renameRoutineTag(last.id);

        return finish();
      }

      if (
        id === "operation:delete" &&
        last?.kind === "instance" &&
        last.domain === "rootShelf"
      ) {
        host.deleteRootShelf(last.id, last.name);

        return finish();
      }

      if (
        id === "operation:deleteSubShelf" &&
        last?.kind === "instance" &&
        last.domain === "subShelf"
      ) {
        host.deleteSubShelf(last.rootShelfId ?? "", last.id, last.name);

        return finish();
      }

      if (
        id === "operation:delete" &&
        last?.kind === "instance" &&
        last.domain === "station"
      ) {
        host.deleteStation(last.id, last.name);

        return finish();
      }

      if (
        (id === "operation:deleteMaterial" &&
          last?.kind === "instance" &&
          last.domain === "material") ||
        (id === "operation:deleteBlockPack" &&
          last?.kind === "instance" &&
          last.domain === "blockPack")
      ) {
        if (!last.rootShelfId || !last.parentSubShelfId) return false;

        void host
          .deleteItem(last.rootShelfId, last.parentSubShelfId, last.id)
          .then(() =>
            toast.success(
              t("workspace.notifications.deleted", { name: last.name })
            )
          )
          .catch(error => toast.error(tError(error, t)));

        return finish();
      }

      if (id === "operation:deleteRoutine" && last?.kind === "instance") {
        host.deleteRoutine(last.id, last.name);

        return finish();
      }

      if (
        id === "operation:delete" &&
        last?.kind === "instance" &&
        last.domain === "routineTag"
      ) {
        void host
          .deleteRoutineTag(last.id)
          .catch(error => toast.error(tError(error, t)));

        return finish();
      }

      if (id === "operation:inspector" && last?.kind === "instance") {
        if (
          last.domain !== "station" &&
          last.domain !== "routine" &&
          last.domain !== "routineTag" &&
          last.domain !== "routineTask"
        )
          return false;

        host.openInspector({ type: last.domain, id: last.id });

        return finish();
      }

      if (id === "operation:overview" && last?.kind === "instance") {
        return go("/app/routines/$stationId", { stationId: last.id });
      }

      if (id === "operation:openMaterial" && last?.kind === "instance") {
        return go("/app/material-viewer/$materialId", {
          materialId: last.id,
        });
      }

      if (id === "operation:openBlockPack" && last?.kind === "instance") {
        return go("/app/block-pack-editor/$blockPackId", {
          blockPackId: last.id,
        });
      }

      if (id === "operation:open" && last?.kind === "instance") {
        if (last.domain !== "routine" || !last.stationId) return false;

        return go("/app/routines/$stationId", { stationId: last.stationId });
      }

      if (id === "operation:viewTaskRecords" && last?.kind === "instance") {
        host.viewRecords(last.id, "routine", last.name);

        return finish();
      }

      if (id === "operation:viewRecords" && last?.kind === "instance") {
        host.viewRecords(last.id, "routineTask", last.name);

        return finish();
      }

      if (id === "operation:orchestrate" && last?.kind === "instance") {
        host.orchestrate(last.id);

        return finish();
      }

      if (id === "operation:createRoutineTask" && last?.kind === "instance") {
        host.createRoutineTask(last.id, last.name);

        return finish();
      }

      if (!id.startsWith("instance:")) return false;

      const hit = hits.find(item => `instance:${item.id}` === id);

      if (!hit) return false;

      if (placement?.create === "subShelf" && hit.domain === "rootShelf") {
        host.createSubShelf(hit.id);

        return finish();
      }

      if (
        (placement?.create === "material" ||
          placement?.create === "blockPack") &&
        hit.domain === "subShelf" &&
        hit.rootShelfId
      ) {
        if (placement.create === "material") {
          host.createMaterial(hit.rootShelfId, hit.id);
        } else {
          host.createBlockPack(hit.rootShelfId, hit.id);
        }

        return finish();
      }

      if (placement?.create === "routine" && hit.domain === "station") {
        host.createRoutine(hit.id, hit.name);

        return finish();
      }

      setQuery("");

      setSteps(current => [
        ...current,
        {
          kind: "instance",
          domain: hit.domain,
          id: hit.id,
          name: hit.name,
          rootShelfId: hit.rootShelfId,
          parentSubShelfId: hit.parentSubShelfId,
          stationId: hit.stationId,
          routineId: hit.routineId,
        },
      ]);

      return false;
    },
    [
      hits,
      host,
      i18n,
      isOnline,
      last,
      navigate,
      placement,
      preferences,
      t,
      theme,
    ]
  );

  const path = useMemo(
    () =>
      steps.map(step => {
        if (step.kind === "instance") return step.name;

        if (step.kind === "place") {
          if (step.create === "material") return t("workspace.menu.material");

          if (step.create === "blockPack") return t("workspace.menu.blockPack");

          if (step.create === "routine") return t("workspace.table.routine");

          return t("workspace.menu.subShelf");
        }

        if (step.kind === "domain") {
          if (step.domain === "rootShelf")
            return t("workspace.trash.rootShelves");

          if (step.domain === "subShelf") return t("workspace.menu.subShelves");

          if (step.domain === "material") return t("workspace.menu.materials");

          if (step.domain === "blockPack")
            return t("workspace.menu.blockPacks");

          if (step.domain === "station")
            return t("workspace.navigation.stations");

          if (step.domain === "routineTag")
            return t("workspace.navigation.routineTags");

          if (step.domain === "routine")
            return t("workspace.navigation.routines");

          if (step.domain === "routineTask")
            return t("workspace.table.routineTasks");

          if (step.domain === "account")
            return t("workspace.navigation.accountSettings");

          return t("workspace.navigation.preferenceSettings");
        }

        return preferenceLabel(step.key);
      }),
    [preferenceLabel, steps, t]
  );

  const prompt =
    last?.kind === "place"
      ? last.create === "routine"
        ? t("common.commandChooseStation")
        : last.create === "subShelf"
          ? t("common.commandChooseRootShelf")
          : t("common.commandChooseSubShelf")
      : null;

  const visit = useCallback((index: number) => {
    setQuery("");

    setSteps(current => current.slice(0, index + 1));
  }, []);

  const back = useCallback(() => {
    setQuery("");

    setSteps(current => current.slice(0, -1));
  }, []);

  const reset = useCallback(() => {
    setQuery("");

    setSteps(current => (current.length === 0 ? current : []));
  }, []);

  const value = useMemo(
    () => ({
      open,
      setOpen,
      query,
      setQuery,
      steps,
      path,
      prompt,
      candidates,
      choose,
      visit,
      back,
      reset,
    }),
    [back, candidates, choose, open, path, prompt, query, reset, steps, visit]
  );

  return (
    <AppCommandContext.Provider value={value}>
      {children}
    </AppCommandContext.Provider>
  );
};

const SignedInCommand = ({
  client,
  ownerPublicId,
  children,
}: {
  client: Client;
  ownerPublicId: string;
  children: ReactNode;
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const modal = useModal();
  const shelf = useShelfItem();
  const sidebar = useStationRoutine();
  const inspector = useStationRoutine();
  const updateMe = useUpdateMe(client, UpdateMe);
  const createSubShelfAfter = useCreateSubShelfByRootShelfId(
    client,
    ownerPublicId
  );
  const host: CommandHost = {
    shelves: shelf.shelvesRef.current,
    stations: sidebar.stations,
    routineTags: sidebar.routineTags,
    routineTasks: sidebar.routineTasks,
    createRootShelf: () =>
      modal.open("CreateShelfItemDialog", {
        dialogHeader: t("workspace.navigation.createRootShelfDialog"),
        dialogDescription: t("workspace.navigation.typeRootShelfName"),
        inputPlaceholder: t("workspace.navigation.typeNewName"),
        onCancel: modal.close,
        onCreate: async name => {
          try {
            await shelf.createRootShelf(name);
            toast.success(
              t("workspace.notifications.created", { name: name.trim() })
            );
          } catch (error) {
            toast.error(tError(error, t));
          }
        },
      }),
    createSubShelf: rootShelfId => {
      const name = t("workspace.menu.newSubShelf");
      void shelf
        .createSubShelf(rootShelfId, name)
        .then(() =>
          toast.success(t("workspace.notifications.created", { name }))
        )
        .catch(error => toast.error(tError(error, t)));
    },
    createSubShelfAfter: (rootShelfId, previousSubShelfId) => {
      const name = t("workspace.menu.newSubShelf");
      void createSubShelfAfter
        .mutateAsync({
          body: { rootShelfId, prevSubShelfId: previousSubShelfId, name },
          affected: { rootShelfId, prevSubShelfId: previousSubShelfId },
        })
        .then(() => {
          shelf.refresh({ rootShelfIds: [rootShelfId] });
          toast.success(t("workspace.notifications.created", { name }));
        })
        .catch(error => toast.error(tError(error, t)));
    },
    createMaterial: (rootShelfId, parentSubShelfId) => {
      const name = t("workspace.menu.newMaterial");
      void shelf
        .createItem(rootShelfId, parentSubShelfId, name, ItemType.Material)
        .then(() =>
          toast.success(t("workspace.notifications.created", { name }))
        )
        .catch(error => toast.error(tError(error, t)));
    },
    createBlockPack: (rootShelfId, parentSubShelfId) => {
      const name = t("workspace.menu.newBlockPack");
      void shelf
        .createItem(rootShelfId, parentSubShelfId, name, ItemType.BlockPack)
        .then(() =>
          toast.success(t("workspace.notifications.created", { name }))
        )
        .catch(error => toast.error(tError(error, t)));
    },
    createStation: () => modal.open("CreateStationDialog", {}),
    createRoutineTag: () => modal.open("CreateRoutineTagDialog", {}),
    createRoutine: (stationId, stationName) =>
      modal.open("CreateRoutineDialog", {
        stationId: stationId as UUID,
        stationName,
      }),
    rename: (id, name) => shelf.startRenaming(id, name),
    deleteRootShelf: (id, name) =>
      modal.open("DeleteShelfItemDialog", {
        dialogHeader: t("workspace.menu.deleteRootShelf"),
        dialogDescription: t("workspace.menu.deleteRootDescription", { name }),
        onDelete: async () => {
          await shelf.deleteRootShelf(id);
          toast.success(t("workspace.notifications.deleted", { name }));
        },
        onCancel: modal.close,
      }),
    deleteSubShelf: (rootShelfId, id, name) => {
      if (!rootShelfId) return;

      modal.open("DeleteShelfItemDialog", {
        dialogHeader: t("workspace.menu.deleteSubShelf"),
        dialogDescription: t("workspace.menu.deleteSubDescription", { name }),
        onDelete: async () => {
          await shelf.deleteSubShelf(rootShelfId, id);
          toast.success(t("workspace.notifications.deleted", { name }));
        },
        onCancel: modal.close,
      });
    },
    deleteItem: (rootShelfId, parentSubShelfId, id) =>
      shelf.deleteItem(rootShelfId, parentSubShelfId, id),
    deleteStation: (id, name) => {
      modal.open("DeleteStationDialog", {
        stationId: id as UUID,
        stationName: name,
      });
    },
    renameStation: id => {
      const station = sidebar.getStationById(id as UUID);
      if (station) sidebar.startRenamingStation(station);
    },
    renameRoutine: id => {
      const routine = sidebar.getRoutineById(id as UUID);
      if (routine) sidebar.startRenamingRoutine(routine);
    },
    renameRoutineTask: (id, currentName) =>
      modal.open("RenameDialog", {
        dialogHeader: t("workspace.menu.renameRoutineTaskDialog"),
        dialogDescription: t("workspace.menu.renameRoutineTaskDescription"),
        currentName,
        inputPlaceholder: t("workspace.navigation.typeNewName"),
        onRename: name => sidebar.renameRoutineTask(id as UUID, name),
        onCancel: modal.close,
      }),
    renameRoutineTag: id => {
      const routineTag = sidebar.getRoutineTagById(id as UUID);
      if (routineTag) sidebar.startRenamingRoutineTag(routineTag);
    },
    deleteRoutine: (id, name) =>
      modal.open("DeleteRoutineDialog", {
        routineId: id as UUID,
        routineTitle: name,
      }),
    deleteRoutineTag: async id => {
      const name = sidebar.getRoutineTagById(id as UUID)?.name ?? "";
      await sidebar.hardDeleteRoutineTag(id as UUID);
      toast.success(t("workspace.notifications.deleted", { name }));
    },
    createRoutineTask: (id, title) => {
      const routine = sidebar.getRoutineById(id as UUID);
      const station = routine
        ? sidebar.getStationById(routine.stationId)
        : undefined;
      modal.open("CreateRoutineTaskDialog", {
        routineId: id as UUID,
        routineTitle: routine?.title ?? title,
        stationName: station?.name,
      });
    },
    viewRecords: (id, domain, title) => {
      const task =
        domain === "routineTask"
          ? sidebar.getRoutineTaskById(id as UUID)
          : undefined;
      const routine =
        domain === "routine"
          ? sidebar.getRoutineById(id as UUID)
          : task
            ? sidebar.getRoutineById(task.routineId)
            : undefined;
      modal.open("RoutineTaskRecordDialog", {
        routineTitle: routine?.title ?? title,
        ...(domain === "routine" && { routineId: id as UUID }),
        routineTaskIds:
          domain === "routine" ? (routine?.routineTaskIds ?? []) : [id as UUID],
      });
    },
    openInspector: target =>
      inspector.openInspector({ ...target, id: target.id as UUID }),
    orchestrate: id => {
      void navigate({
        to: "/app/routines/$routineId/dependency-graph-editor",
        params: { routineId: id },
      });
    },
    setStatus: async status => {
      await updateMe.mutateAsync({
        body: { values: { status }, setNull: { status: false } },
      });
    },
  };

  return <CommandState host={host}>{children}</CommandState>;
};

export const AppCommandProvider = ({ children }: { children: ReactNode }) => {
  const session = useSession();

  if (!session.client || !session.account) {
    return <CommandState host={null}>{children}</CommandState>;
  }

  return (
    <SignedInCommand
      client={session.client}
      ownerPublicId={session.account.publicId}
    >
      {children}
    </SignedInCommand>
  );
};
