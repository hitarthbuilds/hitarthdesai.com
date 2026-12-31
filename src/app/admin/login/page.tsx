import { passkeyCount } from "@/lib/engine/passkeys";
import { PasskeyDoor } from "../passkey";

export const metadata = { title: "Sign in" };
// Whether a passkey exists yet is read on every visit, never at build time.
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  // Without a database the button still shows; pressing it says what is wrong.
  const count = await passkeyCount().catch(() => 1);
  return (
    <main className="adm-center">
      <section className="card adm-narrow">
        <span className="adm-mark" aria-hidden="true">
          H
        </span>
        <h1>Studio admin</h1>
        <PasskeyDoor first={count === 0} />
      </section>
    </main>
  );
}
