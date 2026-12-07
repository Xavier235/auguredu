import { supabase } from "@/integrations/supabase/client";

export function normalizeNigeriaPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("234")) return `+${digits}`;
  if (digits.startsWith("0") && digits.length >= 10) return `+234${digits.slice(1)}`;
  if (digits.length === 10) return `+234${digits}`;
  return raw.startsWith("+") ? raw : `+${digits}`;
}

export function validateNigeriaPhone(phone: string): boolean {
  return /^\+234[789]\d{9}$/.test(phone);
}

export async function sendPhoneOtp(rawPhone: string) {
  const phone = normalizeNigeriaPhone(rawPhone);
  if (!validateNigeriaPhone(phone)) {
    throw new Error("Enter a valid Nigerian number, e.g. 0906 111 2222");
  }
  const { error } = await supabase.auth.signInWithOtp({ phone });
  if (error) throw error;
  return phone;
}

export async function verifyPhoneOtp(phone: string, token: string) {
  const { error } = await supabase.auth.verifyOtp({ phone, token, type: "sms" });
  if (error) throw error;
}

export async function sendMagicLink(email: string) {
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
  });
  if (error) throw error;
}

export async function signInWithGoogleDirect() {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${window.location.origin}/auth/callback`,
      skipBrowserRedirect: false,
    },
  });
  if (error) throw error;
}
