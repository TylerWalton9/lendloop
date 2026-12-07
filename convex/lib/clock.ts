import { env } from "../_generated/server";
import { todayInZone } from "./dates";

export function appTimeZone(): string {
  return env.APP_TIMEZONE || "America/Los_Angeles";
}

export function appToday(now = new Date()): string {
  return todayInZone(appTimeZone(), now);
}
