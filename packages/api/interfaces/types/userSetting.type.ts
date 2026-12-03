import {
  Language,
  UserSettingDensity,
  UserSettingStartSurface,
} from "@api/interfaces/enums";
import { z } from "zod";

export const UserSettingSchema = z.object({
  language: z.enum(Language),
  density: z.enum(UserSettingDensity),
  startSurface: z.enum(UserSettingStartSurface),
  reduceMotion: z.boolean(),
  lineWrap: z.boolean(),
  quickInsert: z.boolean(),
  privatePreviews: z.boolean(),
  routineNudges: z.boolean(),
  syncNotifications: z.boolean(),
  quietMode: z.boolean(),
  quietModeStartMinute: z.number().int().min(0).max(1439),
  quietModeEndMinute: z.number().int().min(0).max(1439),
});

export type UserSetting = z.infer<typeof UserSettingSchema>;
