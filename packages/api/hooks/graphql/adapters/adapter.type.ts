import type { Client } from "@api/local/client";
export type SearchLocalDatabase = Pick<Client, "select">;

export type SearchObservationWriter = (rows: any[]) => Promise<void>;

export type GraphQLSearchAdapter = {
  applyRemote: (data?: any) => Promise<void>;
  readLocal: (input: any) => Promise<any>;
};
