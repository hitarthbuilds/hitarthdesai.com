import { passkeyCount } from "@/lib/engine/passkeys";
import { PasskeyDoor } from "../passkey";

export const metadata = { title: "Sign in" };
// Whether a passkey exists yet is read on every visit, never at build time.
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  // Without a database the button still shows; pressing it says what is wrong.
  const count = await passkeyCount().catch(() => 1);
  return (
    <main className="adm-gate">
      <p className="adm-gate-top">
        <span>hitarthdesai.com</span>
        <span>Admin</span>
      </p>
      <div className="adm-gate-badge" aria-hidden="true">
        <svg viewBox="0 0 120 120">
          <defs>
            <path id="adm-gate-ring" d="M60,60 m-46,0 a46,46 0 1,1 92,0 a46,46 0 1,1 -92,0" />
          </defs>
          <text>
            <textPath href="#adm-gate-ring" textLength="287">
              Studio admin · hitarthdesai.com ·
            </textPath>
          </text>
        </svg>
        <b>H</b>
      </div>
      <div className="adm-gate-grid">
        <h1>
          <span>Studio</span> <span>admin</span>
        </h1>
        <section className="adm-gate-card">
          <p className="adm-gate-head" aria-hidden="true">
            Sign in <span>Passkey</span>
          </p>
          <PasskeyDoor first={count === 0} />
        </section>
      </div>
    </main>
  );
}
