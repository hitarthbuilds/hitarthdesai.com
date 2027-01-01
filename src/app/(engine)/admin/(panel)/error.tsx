"use client";

/**
 * Shown in place of a panel page when something on it fails. The usual cause is a form sent from a
 * tab left open after the session ended: the sign-in check turns the request away before it reaches
 * the form's action, so nothing is saved, and the browser gets a page where it expected an answer.
 * Reloading sorts both cases out: signed out, it lands on the sign-in page.
 */
export default function PanelError() {
  return (
    <>
      <header className="now-head">
        <div>
          <h1>Not done</h1>
        </div>
      </header>
      <div className="stack">
        <section className="card" role="alert">
          <p>The panel couldn’t finish that. If you were signed out in the meantime, nothing was saved: reload and sign in again.</p>
          <div className="btn-row" style={{ marginTop: 14 }}>
            <button type="button" className="btn btn-primary" onClick={() => location.reload()}>
              Reload
            </button>
          </div>
        </section>
      </div>
    </>
  );
}
