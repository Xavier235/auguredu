// Settings page sections, in reading order. The jump links at the top of
// /settings are built from this list, so every section on the page has a
// matching shortcut and the order here is the order on the page.

export type SettingsSection = { id: string; label: string };

export const SETTINGS_SECTIONS: SettingsSection[] = [
  { id: "account", label: "Account" },
  { id: "profile-basics", label: "Profile" },
  { id: "security", label: "Security & 2FA" },
  { id: "study-profile", label: "Study profile" },
  { id: "preferences", label: "Preferences" },
  { id: "privacy-help", label: "Privacy & help" },
  { id: "help-tour", label: "Help tour" },
  { id: "your-data", label: "Your data" },
  { id: "session", label: "Session" },
];

export const settingsSectionHref = (id: string) => `#${id}`;
