export const toDate = (time?: string | Date | null): Date =>
  new Date(time ?? 0);

export const toNullableDate = (time?: string | Date | null): Date | null =>
  time ? new Date(time) : null;
