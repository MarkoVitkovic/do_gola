/** Shown instantly on navigation while the server renders the page (game state, leagues). */
export default function Loading() {
  return (
    <div className="loading" role="status" aria-live="polite">
      <span className="loading__ball" aria-hidden="true">
        ⚽
      </span>
      <span className="muted small">Učitavam…</span>
    </div>
  );
}
