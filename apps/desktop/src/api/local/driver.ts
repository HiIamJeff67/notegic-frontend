import type { Driver } from "@packages/api/local/client";
import { LocalDatabaseClientExceptions } from "@packages/api/exceptions/client/localDatabase.exception";
import { NotegicLocalDatabaseError } from "@packages/api/exceptions/errors/localDatabase.error";

export const sidecarDriver = (session: {
  port: number;
  token: string;
}): Driver => {
  const clientId = crypto.randomUUID();

  return {
    fork: () => sidecarDriver(session),
    execute: async (sql, params, method) => {
      const response = await fetch(`http://127.0.0.1:${session.port}/sql`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          clientId,
          sql,
          params: params.map(value =>
            value instanceof Uint8Array
              ? { type: "Buffer", data: Array.from(value) }
              : value
          ),
          method,
        }),
      });

      if (!response.ok) {
        throw new NotegicLocalDatabaseError(
          LocalDatabaseClientExceptions.LocalDatabaseUnavailable()
        );
      }

      const payload = (await response.json()) as { rows?: unknown[] | null };

      const binary = (value: unknown) => {
        if (
          value !== null &&
          typeof value === "object" &&
          "type" in value &&
          value.type === "Buffer" &&
          "data" in value &&
          Array.isArray(value.data)
        )
          return Uint8Array.from(value.data);

        return value;
      };

      return {
        rows: payload.rows?.map(row =>
          Array.isArray(row) ? row.map(binary) : binary(row)
        ),
      };
    },
  };
};
