import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  signInWithIdToken: vi.fn(),
  signInWithOAuth: vi.fn(),
  signInWithOtp: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      signInWithIdToken: mocks.signInWithIdToken,
      signInWithOAuth: mocks.signInWithOAuth,
      signInWithOtp: mocks.signInWithOtp,
    },
  },
}));

import { gisMomentOutcome, sendMagicLink, signInWithGoogle } from "@/lib/auth-helpers";

type NotificationStub = {
  isNotDisplayed: () => boolean;
  isSkippedMoment: () => boolean;
  isDismissedMoment: () => boolean;
  getNotDisplayedReason?: () => string;
  getSkippedReason?: () => string;
  getDismissedReason?: () => string;
};

function notification(overrides: Partial<NotificationStub>): NotificationStub {
  return {
    isNotDisplayed: () => false,
    isSkippedMoment: () => false,
    isDismissedMoment: () => false,
    ...overrides,
  };
}

type GisConfig = {
  callback: (response: { credential: string }) => void;
  error_callback?: (error: { type?: string; message?: string }) => void;
};

let gisConfig: GisConfig | null = null;
let promptListener: ((n: NotificationStub) => void) | null = null;

function stubGoogle(promptBehavior?: (listener: (n: NotificationStub) => void) => void) {
  gisConfig = null;
  promptListener = null;
  (globalThis as unknown as { window: unknown }).window = {
    location: { origin: "https://www.auguredu.com.ng" },
    google: {
      accounts: {
        id: {
          initialize: (config: GisConfig) => {
            gisConfig = config;
          },
          prompt: (listener?: (n: NotificationStub) => void) => {
            promptListener = listener ?? null;
            if (listener && promptBehavior) promptBehavior(listener);
          },
        },
      },
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.signInWithIdToken.mockResolvedValue({ error: null });
  mocks.signInWithOAuth.mockResolvedValue({ error: null });
  mocks.signInWithOtp.mockResolvedValue({ error: null });
  stubGoogle();
});

describe("gisMomentOutcome", () => {
  it("maps a plain dismissal to dismissed (busy reset, no redirect)", () => {
    const n = notification({
      isDismissedMoment: () => true,
      getDismissedReason: () => "user_cancel",
    });
    expect(gisMomentOutcome(n)).toBe("dismissed");
  });

  it("waits for the credential when dismissal reason is credential_returned", () => {
    const n = notification({
      isDismissedMoment: () => true,
      getDismissedReason: () => "credential_returned",
    });
    expect(gisMomentOutcome(n)).toBe("await-credential");
  });

  it("maps not-displayed and skipped moments to the OAuth fallback", () => {
    expect(
      gisMomentOutcome(notification({ isNotDisplayed: () => true, getNotDisplayedReason: () => "origin_mismatch" })),
    ).toBe("fallback");
    expect(gisMomentOutcome(notification({ isSkippedMoment: () => true }))).toBe("fallback");
  });

  it("ignores a notification with no terminal moment", () => {
    expect(gisMomentOutcome(notification({}))).toBe("ignore");
  });
});

describe("signInWithGoogle settlement", () => {
  it("resolves dismissed when the user closes the prompt, without redirecting", async () => {
    stubGoogle((listener) =>
      listener(notification({ isDismissedMoment: () => true, getDismissedReason: () => "tap_outside" })),
    );
    await expect(signInWithGoogle()).resolves.toBe("dismissed");
    expect(mocks.signInWithOAuth).not.toHaveBeenCalled();
  });

  it("rejects not-displayed into the hosted OAuth fallback", async () => {
    stubGoogle((listener) =>
      listener(notification({ isNotDisplayed: () => true, getNotDisplayedReason: () => "origin_mismatch" })),
    );
    await expect(signInWithGoogle()).resolves.toBe("redirecting");
    expect(mocks.signInWithOAuth).toHaveBeenCalledTimes(1);
  });

  it("settles via error_callback instead of hanging when GIS errors (origin_mismatch)", async () => {
    stubGoogle();
    const promise = signInWithGoogle();
    await vi.waitFor(() => expect(gisConfig?.error_callback).toBeTypeOf("function"));
    gisConfig!.error_callback!({ type: "origin_mismatch", message: "origin_mismatch" });
    await expect(promise).resolves.toBe("redirecting");
    expect(mocks.signInWithOAuth).toHaveBeenCalledTimes(1);
  });

  it("does not let a credential_returned dismissal race the credential callback", async () => {
    stubGoogle((listener) =>
      listener(notification({ isDismissedMoment: () => true, getDismissedReason: () => "credential_returned" })),
    );
    const promise = signInWithGoogle();
    await vi.waitFor(() => expect(gisConfig?.callback).toBeTypeOf("function"));
    gisConfig!.callback({ credential: "test-id-token" });
    await expect(promise).resolves.toBe("signed-in");
    expect(mocks.signInWithIdToken).toHaveBeenCalledWith({ provider: "google", token: "test-id-token" });
    expect(mocks.signInWithOAuth).not.toHaveBeenCalled();
  });
});

describe("sendMagicLink captcha token (disabled by default)", () => {
  it("sends no captchaToken when none is given (today's behaviour)", async () => {
    await expect(sendMagicLink("ada@school.edu")).resolves.toBeUndefined();
    expect(mocks.signInWithOtp).toHaveBeenCalledTimes(1);
    const call = mocks.signInWithOtp.mock.calls[0][0] as {
      options: Record<string, unknown>;
    };
    expect(call.options.emailRedirectTo).toBe(
      "https://www.auguredu.com.ng/auth/callback",
    );
    expect("captchaToken" in call.options).toBe(false);
  });

  it("passes the token through to Supabase when present", async () => {
    await sendMagicLink("ada@school.edu", "tok-1");
    const call = mocks.signInWithOtp.mock.calls[0][0] as {
      options: Record<string, unknown>;
    };
    expect(call.options.captchaToken).toBe("tok-1");
  });

  it("trims a padded token and omits a blank one", async () => {
    await sendMagicLink("ada@school.edu", "  tok-2  ");
    let call = mocks.signInWithOtp.mock.calls.at(-1)![0] as {
      options: Record<string, unknown>;
    };
    expect(call.options.captchaToken).toBe("tok-2");

    vi.clearAllMocks();
    mocks.signInWithOtp.mockResolvedValue({ error: null });
    await sendMagicLink("ada@school.edu", "   ");
    call = mocks.signInWithOtp.mock.calls[0][0] as {
      options: Record<string, unknown>;
    };
    expect("captchaToken" in call.options).toBe(false);
  });

  it("still throws the Supabase error for the caller to show", async () => {
    mocks.signInWithOtp.mockResolvedValue({
      error: new Error("captcha_failed"),
    });
    await expect(sendMagicLink("ada@school.edu", "tok-1")).rejects.toThrow(
      "captcha_failed",
    );
  });
});
