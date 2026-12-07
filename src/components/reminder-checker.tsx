import { useEffect } from "react";
import { checkDueReminders, ensureDefaultReminders } from "@/lib/reminders";

/** Ticks every 30s and fires due study/prediction reminders. Mount once in root. */
export function ReminderChecker() {
  useEffect(() => {
    ensureDefaultReminders();
    checkDueReminders().catch(() => {});
    const t = setInterval(() => {
      checkDueReminders().catch(() => {});
    }, 30000);
    return () => clearInterval(t);
  }, []);
  return null;
}
