import { LocalDatabaseClientExceptions } from "@packages/api/exceptions/client/localDatabase.exception";
import { NotegicLocalDatabaseError } from "@packages/api/exceptions/errors/localDatabase.error";
import { useSearchRootShelvesLazyQuery } from "@packages/api/hooks/graphql/useSearchShelves";
import {
  useDeleteRootShelfPermissions,
  useUpsertRootShelfPermission,
} from "@packages/api/hooks/rootShelf.hook";
import {
  DeleteRootShelfPermissions,
  UpsertRootShelfPermission,
} from "../../../api/functions/rootShelf.function";
import Participants from "./BlockPackParticipantsDropdown";
import "@blocknote/core/style.css";
import { useEditorState } from "@blocknote/react";
import { RealtimePermission } from "@packages/api/interfaces/enums";
import type { Client } from "@packages/api/local/client";
import { BlockPackDocument } from "@packages/api/local/schemas";
import LoadingCover from "@packages/components/covers/LoadingCover/LoadingCover";
import {
  useBlockPackRealtimeChannel,
  useRealtime,
} from "@packages/components/hooks/useRealtime";
import { Button } from "@packages/components/shadcn/button";
import toast from "@packages/components/toast/toast";
import { useTranslation } from "@packages/hooks/useTranslation";
import { tError } from "@packages/i18n/error";
import {
  NOTEGIC_BLOCKNOTE_YJS_FRAGMENT_NAME,
  NotegicBlockPackEditor,
  notegicBlockPackSchema,
} from "@packages/lib/blockpack";
import type { BlockPackDocumentStore } from "@packages/lib/blockpack/blockPackYjsCoordinator";
import type { BlockPackMeta } from "@packages/reducers/blockPackMeta.reducer";
import type { UUID } from "crypto";
import { eq } from "drizzle-orm";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import * as Y from "yjs";
import { useWindow } from "@/hooks/useWindow";
import { readBlockPackDocument } from "../../../api/local/blockPackDocument";
import { RealtimeProvider } from "../../../providers/RealtimeProvider";
import Content from "./BlockPackEditorContent";

const documentKey = (id: string) => `notegic.blockPack.document.${id}`;
type Failure = { phase: "load" | "save"; error: unknown };
type Props = {
  client: Client;
  ownerPublicId: string;
  blockPackId: string;
  authorName: string;
  name: string;
  updatedAt?: Date;
  createdAt?: Date;
  meta?: BlockPackMeta;
  path?: ReactNode;
};

function EditorSession({
  client,
  ownerPublicId,
  blockPackId,
  authorName,
  name,
  updatedAt,
  createdAt,
  meta,
  path,
  store,
  failure,
  saving,
  retryLoad,
  flush,
}: Props & {
  store: BlockPackDocumentStore;
  failure: Failure | null;
  saving: boolean;
  retryLoad: () => void;
  flush: () => Promise<void>;
}) {
  const { close, onCloseRequested } = useWindow();
  const { t } = useTranslation();
  const [searchRootShelves, searchRootShelvesQuery] =
    useSearchRootShelvesLazyQuery();
  const upsertPermissionMutator = useUpsertRootShelfPermission(
    UpsertRootShelfPermission
  );
  const deletePermissionsMutator = useDeleteRootShelfPermissions(
    DeleteRootShelfPermissions
  );
  const permission =
    meta?.permission === "Read"
      ? RealtimePermission.Read
      : RealtimePermission.Write;
  const channel = useBlockPackRealtimeChannel(blockPackId as UUID, permission);
  const realtime = useRealtime();
  const [session, setSession] = useState<{
    editor: ReturnType<typeof NotegicBlockPackEditor.create>;
    editable: boolean;
  }>();
  const [loadError, setLoadError] = useState<unknown>();
  useEffect(() => {
    let cancelled = false;
    setSession(undefined);
    setLoadError(undefined);
    void (async () => {
      const stored = await readBlockPackDocument(
        client,
        ownerPublicId,
        blockPackId
      );
      await channel.provider.whenReady();
      if (cancelled) return;
      let legacy: string | null = null;
      try {
        legacy = sessionStorage.getItem(documentKey(blockPackId));
      } catch {
        /* SQLite is authoritative when browser storage is unavailable. */
      }
      if (legacy && stored.editable) {
        const bytes = Uint8Array.from(atob(legacy), char => char.charCodeAt(0));
        Y.applyUpdate(channel.doc, bytes);
        await flush();
        try {
          sessionStorage.removeItem(documentKey(blockPackId));
        } catch {
          /* The recovered document is already committed in SQLite. */
        }
      }
      if (cancelled) return;
      const editor = NotegicBlockPackEditor.create({
        schema: notegicBlockPackSchema,
        collaboration: {
          fragment: channel.doc.getXmlFragment(
            NOTEGIC_BLOCKNOTE_YJS_FRAGMENT_NAME
          ),
          provider: channel.provider,
          user: {
            name: authorName,
            color: "#64748b",
            publicId: ownerPublicId,
          } as { name: string; color: string },
          showCursorLabels: "activity",
        },
        trailingBlock: true,
      });
      setSession({ editor, editable: stored.editable });
    })().catch(error => {
      if (!cancelled) setLoadError(error);
    });
    return () => {
      cancelled = true;
    };
  }, [
    client,
    ownerPublicId,
    blockPackId,
    authorName,
    channel.doc,
    channel.provider,
  ]);
  useEffect(() => {
    if (session) {
      const editable =
        session.editable &&
        !failure &&
        !channel.lifecycleErrorCode &&
        channel.permission === RealtimePermission.Write &&
        channel.status !== "readOnly";

      if (session.editor.isEditable !== editable)
        session.editor.isEditable = editable;
    }
  }, [
    session,
    failure,
    channel.lifecycleErrorCode,
    channel.permission,
    channel.status,
  ]);
  useEffect(() => {
    if (
      channel.lifecycleErrorCode &&
      ![
        "resync_required",
        "resubscribe_required",
        "channel_backpressure",
        "worker_unavailable",
      ].includes(channel.lifecycleErrorCode)
    )
      window.dispatchEvent(
        new CustomEvent("notegic:block-pack-room-unavailable", {
          detail: {
            rootShelfId: meta?.rootId,
            blockPackId,
            reason: channel.lifecycleErrorCode,
          },
        })
      );
  }, [channel.lifecycleErrorCode, blockPackId, meta?.rootId]);
  const storageState = useRef({ saving, failure });
  storageState.current = { saving, failure };
  useEffect(() => {
    const preventUnload = (event: BeforeUnloadEvent) => {
      if (!storageState.current.saving && !storageState.current.failure) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", preventUnload);
    let active = true,
      closing = false;
    const subscription = onCloseRequested(async event => {
      event.preventDefault();
      if (!active || closing) return;
      closing = true;
      try {
        await channel.provider.flushPendingDocumentUpdatesNow();
        await channel.provider.snapshotLocalDocument();
        await flush();
        await close();
      } catch (error) {
        closing = false;
        toast.error(tError(error, t));
      }
    });
    void subscription?.catch(error => toast.error(tError(error, t)));
    return () => {
      active = false;
      window.removeEventListener("beforeunload", preventUnload);
      void subscription
        ?.then(unlisten => unlisten())
        .catch(error => toast.error(tError(error, t)));
    };
  }, [channel.provider, close, flush, onCloseRequested, t]);
  const blockCount = useEditorState({
    editor: session?.editor ?? null,
    selector: ({ editor }) => {
      let count = 0;
      editor?.forEachBlock(() => {
        count++;
        return true;
      });
      return count;
    },
  });
  if (
    channel.lifecycleErrorCode &&
    ![
      "resync_required",
      "resubscribe_required",
      "channel_backpressure",
      "worker_unavailable",
    ].includes(channel.lifecycleErrorCode)
  )
    return (
      <main className="flex h-full items-center justify-center p-6">
        <p role="alert">{t("workspace.pages.blockPackNotFound")}</p>
      </main>
    );
  if (!session || loadError || failure?.phase === "load")
    return (
      <>
        <LoadingCover condition={!loadError && !failure} />
        {(loadError || failure) && (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-4">
            <p role="alert">{t("workspace.viewer.documentLoadFailed")}</p>
            <Button onClick={retryLoad}>
              {t("localDBRecovery.actions.retry")}
            </Button>
          </div>
        )}
      </>
    );
  const state =
    failure ||
    !session.editable ||
    channel.permission === RealtimePermission.Read
      ? "readOnly"
      : channel.status === "error"
        ? "syncError"
        : channel.hasSubscribed
          ? "ready"
          : "connecting";
  return (
    <Content
      blockPackMeta={{
        ...meta,
        id: blockPackId as UUID,
        name,
        blockCount: blockCount ?? 0,
        updatedAt,
        createdAt,
      }}
      editor={session.editor}
      state={state}
      path={path}
      maximumBlockCount={channel.maximumBlockCount}
      rejectQuotaExceededEdit={() => {
        channel.provider.setReadOnly(true);
        session.editor.undo();
        channel.provider.setReadOnly(
          channel.permission === RealtimePermission.Read
        );
        channel.provider.queueDocumentSnapshot();
      }}
      resync={() =>
        realtime.resyncBlockPackChannel(blockPackId as UUID, permission)
      }
    >
      {meta && (
        <Participants
          searchRootShelves={searchRootShelves}
          searchRootShelvesQuery={{
            data:
              searchRootShelvesQuery.dataState === "complete"
                ? searchRootShelvesQuery.data
                : undefined,
          }}
          upsertPermissionMutator={upsertPermissionMutator}
          deletePermissionsMutator={deletePermissionsMutator}
          blockPackId={meta.id}
          rootShelfId={meta.rootId}
          currentUserPublicId={ownerPublicId}
          isEditorReady={state === "ready" || state === "readOnly"}
        />
      )}
      <span
        role="status"
        aria-label={t("workspace.viewer.documentStorage")}
        className={
          failure || saving ? "text-xs text-muted-foreground" : "sr-only"
        }
      >
        {failure
          ? t("workspace.viewer.documentSaveFailed")
          : saving
            ? t("workspace.viewer.documentSaving")
            : t("workspace.viewer.documentSaved")}
      </span>
      {failure && (
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            void store
              .save(
                ownerPublicId,
                blockPackId as UUID,
                Y.encodeStateAsUpdate(channel.doc),
                Y.encodeStateVector(channel.doc),
                true
              )
              .catch(() => {})
          }
        >
          {t("localDBRecovery.actions.retry")}
        </Button>
      )}
    </Content>
  );
}
export default function BlockPackEditor(props: Props) {
  const { t } = useTranslation();
  const [failure, setFailure] = useState<Failure | null>(null);
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const writes = useRef(Promise.resolve());
  const count = useRef(0);
  const store = useMemo<BlockPackDocumentStore>(() => {
    const commit = (operation: () => Promise<void>) => {
      count.current++;
      setSaving(true);
      const write = writes.current
        .catch(() => {})
        .then(operation)
        .then(() => {
          setFailure(null);
        })
        .catch(error => {
          setFailure({ phase: "save", error });
          throw error;
        })
        .finally(() => {
          count.current--;
          if (count.current === 0) setSaving(false);
        });
      writes.current = write;
      return write;
    };
    return {
      load: async (owner, id) => {
        if (owner !== props.ownerPublicId)
          throw new NotegicLocalDatabaseError(
            LocalDatabaseClientExceptions.NotPermitted()
          );
        try {
          const row = await readBlockPackDocument(props.client, owner, id);
          return {
            update: row.snapshot,
            stateVector: row.stateVector,
            needsFlush: row.needsFlush,
          };
        } catch (error) {
          setFailure({ phase: "load", error });
          throw error;
        }
      },
      save: (owner, id, update, _vector, needsFlush) =>
        commit(() =>
          props.client.transaction(async tx => {
            if (owner !== props.ownerPublicId)
              throw new NotegicLocalDatabaseError(
                LocalDatabaseClientExceptions.NotPermitted()
              );
            const current = await readBlockPackDocument(tx, owner, id);
            if (needsFlush && !current.editable)
              throw new NotegicLocalDatabaseError(
                LocalDatabaseClientExceptions.NotPermitted()
              );
            const snapshot = Y.mergeUpdates([current.snapshot, update]);
            await tx
              .update(BlockPackDocument)
              .set({
                snapshot,
                stateVector: Y.encodeStateVectorFromUpdate(snapshot),
                needsFlush,
                updatedAt: new Date(),
              })
              .where(eq(BlockPackDocument.blockPackId, id))
              .run();
          })
        )
          .then(() => {
            try {
              sessionStorage.removeItem(documentKey(id));
            } catch {
              /* A browser-storage cleanup must not fail a committed SQLite save. */
            }
          })
          .catch(error => {
            try {
              let binary = "";
              for (const byte of update) binary += String.fromCharCode(byte);
              sessionStorage.setItem(documentKey(id), btoa(binary));
            } catch {
              /* The session fallback must not hide the durable write failure. */
            }
            throw error;
          }),
      remove: (owner, id) =>
        commit(() =>
          props.client.transaction(async tx => {
            if (owner !== props.ownerPublicId)
              throw new NotegicLocalDatabaseError(
                LocalDatabaseClientExceptions.NotPermitted()
              );
            await readBlockPackDocument(tx, owner, id);
            await tx
              .update(BlockPackDocument)
              .set({
                snapshot: new Uint8Array([0, 0]),
                stateVector: new Uint8Array([0]),
                needsFlush: false,
                updatedAt: new Date(),
              })
              .where(eq(BlockPackDocument.blockPackId, id))
              .run();
          })
        ),
      saveRejectedDraft: (owner, id, rejectedSnapshot) =>
        commit(() =>
          props.client.transaction(async tx => {
            if (owner !== props.ownerPublicId)
              throw new NotegicLocalDatabaseError(
                LocalDatabaseClientExceptions.NotPermitted()
              );
            await readBlockPackDocument(tx, owner, id);
            await tx
              .update(BlockPackDocument)
              .set({ rejectedSnapshot, updatedAt: new Date() })
              .where(eq(BlockPackDocument.blockPackId, id))
              .run();
          })
        ),
    };
  }, [props.client, props.ownerPublicId, attempt]);
  const flush = useMemo(
    () => async () => {
      do {
        await writes.current;
      } while (count.current > 0);
    },
    []
  );
  useEffect(() => {
    if (failure) toast.error(tError(failure.error, t));
  }, [failure, t]);
  return (
    <RealtimeProvider
      key={`${props.ownerPublicId}:${props.blockPackId}:${attempt}`}
      userPublicId={props.ownerPublicId}
      store={store}
      isReadOnly={!!failure}
    >
      <EditorSession
        {...props}
        store={store}
        failure={failure}
        saving={saving}
        flush={flush}
        retryLoad={() => {
          setFailure(null);
          setAttempt(value => value + 1);
        }}
      />
    </RealtimeProvider>
  );
}
