import { Avatar } from "@/components/Avatar";
import type { DayLeaderboard as Board, LeaderboardRow } from "@/lib/game/leaderboard";

interface Props {
  readonly board: Board;
  /** Today's board still moves until midnight. */
  readonly provisional: boolean;
}

function diff(row: LeaderboardRow): string {
  const d = row.goalsFor - row.goalsAgainst;
  return d > 0 ? `+${d}` : d < 0 ? `−${Math.abs(d)}` : "0";
}

export function DayLeaderboard({ board, provisional }: Props) {
  if (board.players === 0) return null;

  return (
    <section className="panel" aria-labelledby="leaderboard-title">
      <div className="leaderboard__head">
        <h2 id="leaderboard-title" className="section-title" style={{ margin: 0 }}>
          Poredak dana
        </h2>
        {board.myPlace !== null ? (
          <span className="leaderboard__mine">
            Tvoje mjesto: <strong>{board.myPlace}.</strong> od {board.players}
          </span>
        ) : (
          <span className="muted small">{board.players} igrača</span>
        )}
      </div>
      <ol className="leaderboard">
        {board.top.map((row) => (
          <Row key={row.userId} row={row} />
        ))}
        {board.me ? (
          <>
            <li className="leaderboard__gap" aria-hidden="true">
              ⋯
            </li>
            <Row row={board.me} />
          </>
        ) : null}
      </ol>
      <p className="muted small" style={{ marginBottom: 0 }}>
        Redoslijed: gol-razlika, zabijeni golovi, metri, pa brzina odgovora.
        {provisional ? " Privremeno, konačno u ponoć." : ""}
      </p>
    </section>
  );
}

function Row({ row }: { readonly row: LeaderboardRow }) {
  return (
    <li className={`leaderboard__row${row.isMe ? " is-me" : ""}`}>
      <span className="leaderboard__place">{row.place}.</span>
      <Avatar id={row.userId} name={row.name} src={row.avatarUrl} size="sm" />
      <span className="leaderboard__name">{row.isMe ? `${row.name} (ti)` : row.name}</span>
      <span className="leaderboard__meters muted small" title="Ukupno metara">
        {row.meters} m
      </span>
      <span className="leaderboard__score">
        {row.goalsFor}:{row.goalsAgainst}
      </span>
      <span className="leaderboard__diff muted small">{diff(row)}</span>
    </li>
  );
}
