import type { Client } from "@api/local/client";
export type SearchLocalDatabase = Pick<Client, "select">;

export type SearchListing = { input: any; firstUnsyncedSequence: number };

export type SearchObservationWriter = (
  rows: any[],
  listing?: SearchListing
) => Promise<void>;

export type GraphQLSearchAdapter = {
  applyRemote: (data?: any, listing?: SearchListing) => Promise<void>;
  readLocal: (input: any) => Promise<any>;
};
