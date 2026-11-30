"use client";

import { useActionState } from "react";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { signInAction, type SignInState } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SweetAlertError } from "@/components/ui/sweet-alert-error";
import { showLoadingAlert } from "@/lib/sweet-alert";
import { markAdminTabActive, clearAdminTabSession } from "@/lib/auth/tab-session";
import { useEffect } from "react";
import Swal from "sweetalert2";

const initialState: SignInState = {};

export function LoginForm() {
  const [state, formAction, pending] = useActionState(
    signInAction,
    initialState,
  );

  useEffect(() => {
    if (pending) {
      showLoadingAlert("Signing in", "Verifying your administrator account...");
    } else if (Swal.isLoading()) {
      Swal.close();
    }
  }, [pending]);

  useEffect(() => {
    if (state.error) {
      clearAdminTabSession();
    }
  }, [state.error]);

  return (
    <>
      <SweetAlertError message={state.error} title="Sign-in failed" />
      <form
        action={formAction}
        className="space-y-5"
        onSubmit={() => {
          markAdminTabActive();
        }}
      >
      <div className="space-y-2">
        <label className="text-sm font-medium" htmlFor="email">
          Email address
        </label>
        <Input
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          id="email"
          name="email"
          placeholder="you@example.com"
          required
          type="email"
        />
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium" htmlFor="password">
          Password
        </label>
        <Input
          autoComplete="current-password"
          id="password"
          name="password"
          placeholder="Enter your password"
          required
          type="password"
        />
      </div>

      <Button className="w-full" disabled={pending} size="lg" type="submit">
        {pending ? (
          <>
            <LoaderCircle aria-hidden="true" className="animate-spin" />
            Signing in
          </>
        ) : (
          <>
            Sign in
            <ArrowRight aria-hidden="true" />
          </>
        )}
      </Button>
      </form>
    </>
  );
}
