import "i18next";
import { resources } from "@packages/i18n";

declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "translation";
    resources: (typeof resources)["en"];
    strictKeyChecks: true;
  }
}
