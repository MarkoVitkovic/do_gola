import { GOAL_DISTANCE } from "@/lib/game/engine";
import { type Attack, buildFlow } from "@/lib/game/flow";
import type { MoveView } from "@/lib/game/view";

/** SVG coordinates: own goal at x = 0, halfway line at 500, opponent goal at 1000. */
const WIDTH = 1000;
const CENTER = WIDTH / 2;
const UNIT = CENTER / GOAL_DISTANCE;
const EDGE = 8;
const LANE = 62;
const HALF_ROW = 34;
const MIN_HEIGHT = 330;
const STOPPED_AT = CENTER - 22 * UNIT;

type Row = { readonly kind: "half"; readonly half: 1 | 2 } | { readonly kind: "attack"; readonly attack: Attack };

function goalsWord(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return "gol";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "gola";
  return "golova";
}

function describe(move: MoveView | undefined): string {
  if (!move) return "";
  const answer = move.matchedLabel ?? move.answer ?? "bez odgovora";
  return `${move.prompt}: ${answer}`;
}

function x(metres: number): number {
  return CENTER + metres * UNIT;
}

export function MatchFlow({ history }: { readonly history: readonly MoveView[] }) {
  const flow = buildFlow(history);
  const bySlot = new Map(history.map((m) => [m.slot, m]));

  const rows: Row[] = [];
  for (const attack of flow.attacks) {
    const previous = rows.findLast((r) => r.kind === "attack");
    if (!previous || (previous.kind === "attack" && previous.attack.half !== attack.half)) {
      rows.push({ kind: "half", half: attack.half });
    }
    rows.push({ kind: "attack", attack });
  }

  const content = rows.reduce((sum, r) => sum + (r.kind === "half" ? HALF_ROW : LANE), 0);
  const height = Math.max(MIN_HEIGHT, content + 40);
  let cursor = (height - content) / 2;
  const placed = rows.map((row) => {
    const top = cursor;
    cursor += row.kind === "half" ? HALF_ROW : LANE;
    return { row, top };
  });

  const title =
    flow.goals > 0
      ? `${flow.goals} ${goalsWord(flow.goals)} iz ${flow.attacks.length} napada`
      : flow.closestMiss !== null
        ? `Najbliže golu: ${flow.closestMiss} m`
        : "Bez napada";
  const subtitle =
    flow.goals > 0 && flow.closestMiss !== null && flow.closestMiss < GOAL_DISTANCE
      ? `Najbliže golu bez pogotka: ${flow.closestMiss} m`
      : "Svaki napad kreće sa centra, 50 m do gola.";

  const boxHeight = Math.min(height * 0.62, 400);
  const boxTop = (height - boxHeight) / 2;

  return (
    <section className="flow" aria-labelledby="flow-title">
      <p className="section-title">Tok utakmice</p>
      <h2 id="flow-title" className="flow__title">
        {title}
      </h2>
      <p className="muted small">{subtitle}</p>

      <svg className="flow__pitch" viewBox={`0 0 ${WIDTH} ${height}`} role="img" aria-label={`Tok utakmice. ${title}.`}>
        {/* Turf and chalk */}
        {Array.from({ length: 10 }, (_, i) => (
          <rect key={i} x={i * 100} y={0} width={100} height={height} className={i % 2 ? "flow__turf-b" : "flow__turf-a"} />
        ))}
        <g className="flow__chalk">
          <rect x={EDGE} y={EDGE} width={WIDTH - 2 * EDGE} height={height - 2 * EDGE} />
          <line x1={CENTER} y1={EDGE} x2={CENTER} y2={height - EDGE} />
          <circle cx={CENTER} cy={height / 2} r={74} />
          <rect x={EDGE} y={boxTop} width={150} height={boxHeight} />
          <rect x={WIDTH - EDGE - 150} y={boxTop} width={150} height={boxHeight} />
        </g>
        <rect x={0} y={height / 2 - 40} width={EDGE} height={80} className="flow__net" />
        <rect x={WIDTH - EDGE} y={height / 2 - 40} width={EDGE} height={80} className="flow__net" />
        <text x={24} y={height - 22} className="flow__end-label">
          Tvoj gol
        </text>
        <text x={WIDTH - 24} y={height - 22} className="flow__end-label" textAnchor="end">
          Gol Gostiju
        </text>

        {placed.map(({ row, top }, index) => {
          if (row.kind === "half") {
            return (
              <text key={`h${row.half}`} x={CENTER + 14} y={top + HALF_ROW - 10} className="flow__half">
                {row.half}. poluvrijeme
              </text>
            );
          }
          return <Lane key={index} attack={row.attack} y={top + LANE / 2} bySlot={bySlot} />;
        })}
      </svg>

      <ul className="flow__legend" aria-label="Legenda">
        <li>
          <span className="flow__key flow__key--track" /> napad
        </li>
        <li>⚽ gol</li>
        <li>
          <span className="flow__key flow__key--miss">✕</span> promašaj
        </li>
        <li>
          <span className="flow__key flow__key--counter" /> kontra
        </li>
        <li>🧤 obrana</li>
        <li>🥅 primljen</li>
      </ul>
    </section>
  );
}

function Lane({
  attack,
  y,
  bySlot,
}: {
  readonly attack: Attack;
  readonly y: number;
  readonly bySlot: ReadonlyMap<number, MoveView>;
}) {
  const end = x(attack.reached);
  const counter = attack.counter;
  const counterEnd = counter?.result === "conceded" ? EDGE + 6 : STOPPED_AT;
  const missMove = attack.missSlot ? bySlot.get(attack.missSlot) : undefined;
  const counterMove = counter?.slot ? bySlot.get(counter.slot) : undefined;

  return (
    <g>
      {/* Kick-off spot */}
      <circle cx={CENTER} cy={y} r={6} className="flow__spot" />

      {counter ? (
        <g tabIndex={0} className="flow__hit">
          <title>
            {counter.result === "conceded"
              ? `Kontra završila golom. ${describe(counterMove)}`
              : counter.result === "stopped"
                ? `Kontra zaustavljena. ${describe(counterMove)}`
                : "Kontra bez odluke"}
          </title>
          <line x1={CENTER - 10} y1={y} x2={counterEnd + 18} y2={y} className="flow__counter" />
          <polygon
            points={`${counterEnd + 18},${y - 9} ${counterEnd + 2},${y} ${counterEnd + 18},${y + 9}`}
            className="flow__counter-head"
          />
          {counter.result === "conceded" ? (
            <text x={counterEnd + 34} y={y - 14} className="flow__emoji" textAnchor="middle">
              🥅
            </text>
          ) : (
            <text x={counterEnd - 4} y={y + 9} className="flow__emoji" textAnchor="end">
              {counter.result === "stopped" ? "🧤" : "?"}
            </text>
          )}
        </g>
      ) : null}

      {attack.steps.length > 0 ? <line x1={CENTER} y1={y} x2={end} y2={y} className="flow__track" /> : null}

      {attack.steps.map((step) => {
        const move = bySlot.get(step.slot);
        return (
          <g key={step.slot} tabIndex={0} className="flow__hit">
            <title>{`+${step.to - step.from} m · ${describe(move)}`}</title>
            <circle cx={x(step.to)} cy={y} r={18} className="flow__target" />
            {step.goal ? (
              <text x={x(step.to) - 14} y={y + 10} className="flow__emoji" textAnchor="end">
                ⚽
              </text>
            ) : (
              <circle cx={x(step.to)} cy={y} r={8} className="flow__dot" />
            )}
          </g>
        );
      })}

      {attack.end === "miss" ? (
        <g tabIndex={0} className="flow__hit">
          <title>{`Promašaj. ${describe(missMove)}`}</title>
          <circle cx={end + 22} cy={y} r={18} className="flow__target" />
          <path
            d={`M${end + 14},${y - 8} l16,16 m0,-16 l-16,16`}
            className="flow__miss"
          />
        </g>
      ) : null}

      {attack.end !== "goal" && attack.reached > 0 ? (
        <text x={end} y={y - 16} className="flow__metres" textAnchor="middle">
          {attack.reached} m
        </text>
      ) : null}
    </g>
  );
}
