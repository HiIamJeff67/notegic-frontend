import type { OutboxStatus } from "@api/local/repositories/inputs/outbox.input";

export type SettleOutboxOutput = {
  sequence: number;
  status: OutboxStatus;
};
