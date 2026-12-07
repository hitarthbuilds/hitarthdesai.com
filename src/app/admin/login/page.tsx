import { signIn } from "../actions";
import { Submit } from "../client";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  const { err } = await searchParams;
  return (
    <main className="adm-center">
      <form action={signIn} className="card adm-narrow">
        <h1>Client outreach</h1>
        <p>Sign in to see the companies it found and the emails it’s sending for you.</p>
        {err && <div className="notice notice-bad">{err}</div>}
        <label htmlFor="password">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required autoFocus />
        <div style={{ marginTop: 16 }}>
          <Submit className="btn btn-primary btn-big" busy="Signing in…" style={{ width: "100%" }}>
            Sign in
          </Submit>
        </div>
      </form>
    </main>
  );
}
