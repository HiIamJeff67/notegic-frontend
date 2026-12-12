import { defaultClient } from "@packages/api/local/client";
import { DiagnosticManager } from "@packages/api/local/diagnostics";
import {
  type RecoverableLocalDB,
  RecoveryManager,
} from "@packages/api/local/recovery";
import { IndexedDB } from "@packages/lib/storage/indexedDB";
import { sql } from "drizzle-orm";
import { saveDownload } from "@/invocations/download.invocation";
import { sidecarSession } from "@/invocations/sidecar.invocation";

const diagnostics = DiagnosticManager.create(
  typeof window === "undefined" ? null : window.localStorage,
  "notegic-local-db-diagnostics:desktop",
  "ready"
);

// macOS shows a colon in a file name as a slash.
const exportFileName = (kind: string) =>
  `notegic-${kind}-${new Date().toISOString().replaceAll(":", "-")}.json`;

export const localDBRecovery: RecoverableLocalDB = {
  getDiagnostics: diagnostics.getState,
  subscribeToDiagnostics: diagnostics.subscribe,
  transitionDiagnostics: diagnostics.transition,
  downloadLocalData: async () => {
    const session = await sidecarSession();
    const response = await fetch(`http://127.0.0.1:${session.port}/database`, {
      headers: { Authorization: `Bearer ${session.token}` },
    });
    if (!response.ok) {
      throw new Error(`Local database export failed with ${response.status}.`);
    }

    return saveDownload(
      exportFileName("local-data"),
      await RecoveryManager.createDataExport(
        new File([await response.blob()], "notegic.sqlite", {
          type: "application/vnd.sqlite3",
        }),
        await IndexedDB.getAllItems()
      )
    );
  },
  downloadDiagnostics: () =>
    saveDownload(
      exportFileName("local-db-diagnostics"),
      RecoveryManager.createDiagnosticExport(diagnostics.getState())
    ),
  rebuild: async options => {
    if (
      !options.diagnosticsExported ||
      !options.localDataExported ||
      !options.discardLocalData
    ) {
      throw new Error(
        "Export diagnostics and local data, then confirm discarding local data before rebuild."
      );
    }
    if (!options.recordCleanup()) {
      throw new Error("Failed to record the local data cleanup timestamp.");
    }

    diagnostics.transition("rebuild-in-progress", {
      result: "safe-to-rebuild",
      recoverability: "safe-to-rebuild",
      rebuildAttemptedAt: Date.now(),
    });
    try {
      const tables = await defaultClient.values<[string]>(
        sql`select name from sqlite_master where type = 'table' and name not like 'sqlite_%'`
      );
      await defaultClient.transaction(async transaction => {
        await transaction.run(sql`PRAGMA defer_foreign_keys = ON`);
        for (const [table] of tables) {
          await transaction.run(sql.raw(`DELETE FROM "${table}"`));
        }
      });
      if (!(await IndexedDB.clearAllItems())) {
        throw new Error(
          "Failed to clear local document and attachment caches."
        );
      }
      diagnostics.transition("bootstrapping", {
        result: "success",
        recoverability: "success",
        rebuildAttemptedAt: Date.now(),
        error: null,
        errorCode: null,
        errorMessage: null,
      });
      window.location.reload();
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      diagnostics.transition("manual-recovery", {
        result: "manual-recovery",
        recoverability: "manual-recovery",
        errorCode: "LOCAL_DB_REBUILD_FAILED",
        errorMessage,
        error: errorMessage,
      });
      throw error;
    }
  },
};
