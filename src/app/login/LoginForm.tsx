"use client";

import { useActionState } from "react";
import { login } from "@/app/actions";

export default function LoginForm() {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <form action={action} className="card">
      <div className="brand">CFC <span>Raffle Draw</span></div>
      <p className="muted" style={{ margin: 0 }}>Organizers only. Enter the admin password.</p>
      <label htmlFor="pw" className="small" style={{ fontWeight: 700 }}>Password</label>
      <input id="pw" name="password" type="password" autoComplete="current-password" required autoFocus />
      {state?.error && <p className="note err" style={{ margin: 0 }}>{state.error}</p>}
      <button className="btn primary big" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}
