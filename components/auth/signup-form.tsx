"use client";

import { RdButton } from "@/components/ui/rd-button";
import { RdField } from "@/components/ui/rd-field";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { authHref, bindLocalSession, enterStudio, oauthReturn, startSocial, type Social } from "@/components/auth/auth-client";
import { RolePicker, SocialRow } from "@/components/auth/auth-parts";
import { createBrowserSupabase } from "@/lib/supabase/client";
import type { AccountRole } from "@/lib/onboarding";

export function SignupForm({
  next,
  initialRole,
  labels,
  initialError,
}: {
  next: string;
  initialRole: AccountRole;
  labels: {
    createTitle: string;
    createSub: string;
    iAm: string;
    teacher: string;
    student: string;
    email: string;
    password: string;
    confirmPassword: string;
    passwordMismatch: string;
    signUpAs: string;
    checkEmail: string;
    wrongRoleTutor: string;
    wrongRoleStudent: string;
    google: string;
    facebook: string;
    zalo: string;
    orWithEmail: string;
    haveAccount: string;
    signInLink: string;
    providerFailed: string;
  };
  initialError?: string | null;
}) {
  const role = initialRole;
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const roleName = role === "tutor" ? labels.teacher : labels.student;

  async function onSocial(provider: Social) {
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      await startSocial(provider, role, next, "signup");
    } catch {
      setError(labels.providerFailed);
      setBusy(false);
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");
    const confirm = String(data.get("confirm") ?? "");
    if (password !== confirm) {
      setError(labels.passwordMismatch);
      setBusy(false);
      return;
    }
    const supabase = createBrowserSupabase();
    try {
      // A leftover session must not survive into this signup. signUp does not
      // replace it when the new account has no session yet.
      await supabase.auth.signOut({ scope: "local" });
      const { data: created, error: signError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { role },
          emailRedirectTo: oauthReturn(role, next),
        },
      });
      if (signError) throw signError;
      const signedUp = created.session?.user.email?.toLowerCase() === email.toLowerCase();
      if (!signedUp) {
        setInfo(labels.checkEmail);
        return;
      }
      const dest = await bindLocalSession({
        role,
        next,
        wrongRoleTutor: labels.wrongRoleTutor,
        wrongRoleStudent: labels.wrongRoleStudent,
      });
      enterStudio(dest);
    } catch (err) {
      setError(err instanceof Error ? err.message : "auth failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-form">
      <h1>{labels.createTitle}</h1>
      <p className="auth-lead">{labels.createSub}</p>
      <RolePicker
        kind="signup"
        role={role}
        next={next}
        label={labels.iAm}
        teacher={labels.teacher}
        student={labels.student}
      />
      <SocialRow busy={busy} labels={labels} onPick={(provider) => void onSocial(provider)} />
      <p className="auth-or">{labels.orWithEmail}</p>
      <form onSubmit={onSubmit} className="auth-fields">
        <RdField
          required
          type="email"
          name="email"
          autoComplete="email"
          label={labels.email}
          suppressHydrationWarning
        />
        <RdField
          required
          type="password"
          name="password"
          minLength={6}
          autoComplete="new-password"
          label={labels.password}
          suppressHydrationWarning
        />
        <RdField
          required
          type="password"
          name="confirm"
          minLength={6}
          autoComplete="new-password"
          label={labels.confirmPassword}
          suppressHydrationWarning
        />
        {error ? <p className="auth-note rd-error" role="alert">{error}</p> : null}
        {info ? <p className="auth-note rd-success" role="status">{info}</p> : null}
        <RdButton type="submit" disabled={busy} aria-busy={busy} block>
          {busy ? "…" : labels.signUpAs.replace("{role}", roleName)}
        </RdButton>
      </form>
      <p className="auth-switch">
        {labels.haveAccount} <Link href={authHref("login", role, next)}>{labels.signInLink}</Link>
      </p>
    </div>
  );
}
