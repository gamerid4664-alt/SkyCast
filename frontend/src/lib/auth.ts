import { createAuthClient } from "@neon/auth";
import { BetterAuthReactAdapter } from "@neon/auth/react/adapters";

export interface AuthUser {
  id: string;
  email: string;
  name?: string | null;
}

const neonAuthUrl = (import.meta.env.VITE_NEON_AUTH_URL || "").trim();

export const isNeonAuthConfigured =
  Boolean(neonAuthUrl) && !neonAuthUrl.includes("your-neon-auth");

export const authClient = isNeonAuthConfigured
  ? createAuthClient(neonAuthUrl, {
      adapter: BetterAuthReactAdapter(),
    })
  : null;

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === "object" && "message" in err && typeof err.message === "string") {
    return err.message;
  }
  return fallback;
}

export async function getActiveSessionUser(): Promise<AuthUser | null> {
  if (!authClient) return null;
  try {
    const res = await authClient.getSession();
    const user = res.data?.user;
    if (!user?.id || !user.email) return null;
    return {
      id: user.id,
      email: user.email,
      name: user.name,
    };
  } catch {
    return null;
  }
}

export async function signInWithEmail(
  email: string,
  password: string,
): Promise<{ user: AuthUser | null; error: string | null }> {
  if (!authClient) {
    return { user: null, error: "Neon Auth URL is not configured." };
  }
  try {
    const res = await authClient.signIn.email({ email: email.trim(), password });
    if (res.error) {
      return { user: null, error: res.error.message || "Invalid email or password." };
    }
    const user = res.data?.user;
    if (!user?.id || !user.email) {
      return { user: null, error: "Sign-in succeeded, but no user session was returned." };
    }
    return {
      user: { id: user.id, email: user.email, name: user.name },
      error: null,
    };
  } catch (err) {
    return { user: null, error: extractErrorMessage(err, "Unable to sign in right now.") };
  }
}

export async function signUpWithEmail(
  name: string,
  email: string,
  password: string,
): Promise<{ user: AuthUser | null; error: string | null }> {
  if (!authClient) {
    return { user: null, error: "Neon Auth URL is not configured." };
  }
  try {
    const res = await authClient.signUp.email({
      name: name.trim(),
      email: email.trim(),
      password,
    });
    if (res.error) {
      return { user: null, error: res.error.message || "Unable to create account." };
    }
    const user = res.data?.user;
    if (!user?.id || !user.email) {
      return { user: null, error: "Account created, please sign in to continue." };
    }
    return {
      user: { id: user.id, email: user.email, name: user.name },
      error: null,
    };
  } catch (err) {
    return { user: null, error: extractErrorMessage(err, "Unable to create account right now.") };
  }
}

export async function signOutAccount(): Promise<void> {
  if (!authClient) return;
  try {
    await authClient.signOut();
  } catch {
    // Ignore sign-out transport errors cleanly
  }
}
