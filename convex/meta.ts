import { query } from "./_generated/server";
import { appTimeZone, appToday } from "./lib/clock";

export const clock = query({
  args: {},
  handler: async () => {
    return { today: appToday(), timeZone: appTimeZone() };
  },
});
