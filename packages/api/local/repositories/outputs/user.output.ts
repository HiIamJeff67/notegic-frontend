export type GetLoggedInUserOutput = {
  publicId: string;
  name: string;
  displayName: string;
  email: string;
} | null;

export type UpsertLoggedInUserOutput = {
  publicId: string;
  changed: boolean;
};
