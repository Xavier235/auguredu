import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import {
  ownedChatAttachmentPath,
  parseChatUploadPathFromSignedUrl,
  resignStoredAttachments,
  type StoredChatAttachment,
} from "./chat-attachments";

const here = dirname(fileURLToPath(import.meta.url));
const OWNER = "11111111-1111-1111-1111-111111111111";
const OTHER = "22222222-2222-2222-2222-222222222222";
const PATH = `${OWNER}/notes page.pdf`;
const signedUrlFor = (path: string) =>
  `https://proj.supabase.co/storage/v1/object/sign/chat-uploads/${encodeURIComponent(path)}?token=expired-token`;

describe("parseChatUploadPathFromSignedUrl", () => {
  it("recovers the storage path from a signed chat-uploads URL", () => {
    expect(parseChatUploadPathFromSignedUrl(signedUrlFor(PATH))).toBe(PATH);
  });

  it("returns null for anything that is not a chat-uploads signed URL", () => {
    expect(parseChatUploadPathFromSignedUrl("https://example.com/pic.png")).toBeNull();
    expect(parseChatUploadPathFromSignedUrl("")).toBeNull();
    expect(parseChatUploadPathFromSignedUrl(null)).toBeNull();
  });
});

describe("ownedChatAttachmentPath", () => {
  it("accepts the owner's stored path and legacy signed URL", () => {
    expect(
      ownedChatAttachmentPath(
        { url: "", name: "n.pdf", mimeType: "application/pdf", path: PATH },
        OWNER,
      ),
    ).toBe(PATH);
    expect(
      ownedChatAttachmentPath(
        { url: signedUrlFor(PATH), name: "n.pdf", mimeType: "application/pdf" },
        OWNER,
      ),
    ).toBe(PATH);
  });

  it("refuses another user's attachment, by path or by legacy URL", () => {
    const foreign = `${OTHER}/secret.pdf`;
    expect(
      ownedChatAttachmentPath(
        { url: "", name: "s.pdf", mimeType: "application/pdf", path: foreign },
        OWNER,
      ),
    ).toBeNull();
    expect(
      ownedChatAttachmentPath(
        { url: signedUrlFor(foreign), name: "s.pdf", mimeType: "application/pdf" },
        OWNER,
      ),
    ).toBeNull();
  });
});

describe("resignStoredAttachments", () => {
  it("replaces an expired stored URL with a freshly signed one from the stored path", async () => {
    const sign = vi.fn(async (path: string) => `fresh://${path}`);
    const stored: StoredChatAttachment[] = [
      {
        url: "https://expired.example/old",
        name: "notes page.pdf",
        mimeType: "application/pdf",
        path: PATH,
      },
    ];
    const [att] = await resignStoredAttachments(stored, OWNER, sign);
    expect(sign).toHaveBeenCalledWith(PATH);
    expect(att.url).toBe(`fresh://${PATH}`);
    expect(att.path).toBe(PATH);
  });

  it("re-signs legacy rows that only carry the old signed URL", async () => {
    const sign = vi.fn(async (path: string) => `fresh://${path}`);
    const stored: StoredChatAttachment[] = [
      { url: signedUrlFor(PATH), name: "notes page.pdf", mimeType: "application/pdf" },
    ];
    const [att] = await resignStoredAttachments(stored, OWNER, sign);
    expect(sign).toHaveBeenCalledWith(PATH);
    expect(att.url).toBe(`fresh://${PATH}`);
    expect(att.path).toBe(PATH);
  });

  it("never mints a URL for another user's attachment and blanks its URL", async () => {
    const sign = vi.fn(async (path: string) => `fresh://${path}`);
    const stored: StoredChatAttachment[] = [
      {
        url: signedUrlFor(`${OTHER}/secret.pdf`),
        name: "secret.pdf",
        mimeType: "application/pdf",
        path: `${OTHER}/secret.pdf`,
      },
    ];
    const [att] = await resignStoredAttachments(stored, OWNER, sign);
    expect(sign).not.toHaveBeenCalled();
    expect(att.url).toBe("");
  });

  it("keeps the stored URL when signing fails, and leaves non-chat URLs alone", async () => {
    const sign = vi.fn(async () => null);
    const failing: StoredChatAttachment = {
      url: "https://still-valid.example/x.pdf",
      name: "x.pdf",
      mimeType: "application/pdf",
      path: PATH,
    };
    const [att] = await resignStoredAttachments([failing], OWNER, sign);
    expect(att.url).toBe("https://still-valid.example/x.pdf");

    const external: StoredChatAttachment = {
      url: "https://example.com/pic.png",
      name: "pic.png",
      mimeType: "image/png",
    };
    const [ext] = await resignStoredAttachments([external], OWNER, sign);
    expect(ext).toEqual(external);
  });
});

describe("chat attachment wiring", () => {
  it("server reads re-sign stored attachments and new sends persist the path", () => {
    const src = readFileSync(join(here, "chat.functions.ts"), "utf8");
    expect(src).toContain("resignStoredAttachments");
    expect(src).toContain("path: a.path");
  });
});
