export const RoutineAdmissionStates = [
  "Unknown",
  "Paused",
  "NoEntry",
  "QuotaBlocked",
  "DependencyBlocked",
  "Eligible",
  "Unavailable",
] as const;

export type RoutineAdmissionState = (typeof RoutineAdmissionStates)[number];
