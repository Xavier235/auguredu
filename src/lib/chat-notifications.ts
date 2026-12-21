// Chat notification context (21 Dec 2026, Debola: "let the chat
// notification have context not just blanks").
//
// A chat card that shows only a name and an empty line tells the
// student nothing. Every chat notification is now built in ONE place
// here so DM, group and study-room posts all carry the same useful
// context: who sent it, where (via the title/href), and a short
// preview of the actual message — or "Sent a photo" when there is no
// text. The preview is derived from the real message only; when an
// old stored row has no body we fall back to honest derived words
// ("New chat message — tap to open"), never an invented snippet.

/** Max characters of message text kept in a chat notification preview. */
export const CHAT_NOTIFICATION_PREVIEW_MAX = 120;

function cleanText(value?: string | null): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

/**
 * Short preview of a chat message for a notification body.
 * Text wins when present; a photo-only message reads "Sent a photo"
 * (with the file name when we have it). Never returns empty.
 */
export function chatMessagePreview(
  body?: string | null,
  opts: { hasImage?: boolean; imageName?: string | null } = {},
): string {
  const text = cleanText(body);
  if (text) {
    if (text.length > CHAT_NOTIFICATION_PREVIEW_MAX) {
      return `${text.slice(0, CHAT_NOTIFICATION_PREVIEW_MAX - 1).trimEnd()}…`;
    }
    return text;
  }
  const name = cleanText(opts.imageName);
  if (opts.hasImage || name) return name ? `Sent a photo: ${name}` : "Sent a photo";
  return "New message";
}

/** DM notification: title names the sender, body previews the message. */
export function buildDirectChatNotification(args: {
  senderName: string;
  body?: string | null;
  hasImage?: boolean;
  imageName?: string | null;
}): { title: string; body: string } {
  const sender = cleanText(args.senderName) || "A student";
  return {
    title: `New message from ${sender}`,
    body: chatMessagePreview(args.body, args),
  };
}

/** Group notification: title names the group, body names the sender. */
export function buildGroupChatNotification(args: {
  senderName: string;
  groupName?: string | null;
  body?: string | null;
  hasImage?: boolean;
  imageName?: string | null;
}): { title: string; body: string } {
  const sender = cleanText(args.senderName) || "A student";
  const group = cleanText(args.groupName);
  return {
    title: group ? `New message in ${group}` : "New group message",
    body: `${sender}: ${chatMessagePreview(args.body, args)}`,
  };
}

export type NotificationBodySource = {
  kind?: string | null;
  title?: string | null;
  body?: string | null;
};

/**
 * Body text to DISPLAY for a stored notification.
 *
 * A stored body always wins (trimmed). For a chat row whose body is
 * blank — legacy rows stored before previews existed — derive honest
 * words from the title only: the sender or group named in the title,
 * else a generic tap-to-open line. Never invents a message snippet.
 * Chat rows therefore never display an empty body. Non-chat rows keep
 * the old behaviour (blank stays blank; the title carries them).
 */
export function notificationBodyText(n: NotificationBodySource): string {
  const stored = (n.body ?? "").trim();
  if (stored) return stored;
  if ((n.kind ?? "").trim() !== "chat") return "";
  const title = cleanText(n.title);
  const from = title.match(/^new message from (.+)$/i)?.[1];
  if (from) return `${from} sent you a message — tap to open`;
  const inGroup = title.match(/^new message in (.+)$/i)?.[1];
  if (inGroup) return `New message in ${inGroup} — tap to open`;
  if (/^new group message$/i.test(title)) return "New group message — tap to open";
  return "New chat message — tap to open";
}
