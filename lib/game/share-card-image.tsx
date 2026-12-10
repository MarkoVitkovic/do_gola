import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { formatDay } from "../day";
import { GOAL_DISTANCE } from "./engine";
import type { Attack } from "./flow";
import { formatScore, type Result } from "./result";
import type { ShareCardModel } from "./share-card";

export const SHARE_CARD_SIZE = { width: 1080, height: 1350 } as const;

const C = {
  paper: "#14191b",
  surface: "#1d2427",
  surface2: "#252e32",
  ink: "#edf2ef",
  muted: "#94a39c",
  line: "#2d373b",
  lineStrong: "#3b484d",
  grass: "#1f7a46",
  grassLight: "#3fa66b",
  board: "#0b0f10",
  amber: "#f6c33b",
  amberInk: "#1a1404",
  danger: "#f0646f",
  success: "#5cc183",
  draw: "#46545a",
} as const;

const RESULT_TEXT: Readonly<Record<Result, string>> = { W: "Pobjeda", D: "Remi", L: "Poraz" };
const RESULT_BG: Readonly<Record<Result, string>> = { W: C.grass, D: C.draw, L: "#8b2f38" };

const TRACK_WIDTH = 560;
const FLOW_HEIGHT = 560;

let fonts: Promise<{ name: string; data: Buffer; weight: 500 | 600 | 700; style: "normal" }[]> | null = null;

function loadFonts() {
  fonts ??= Promise.all([
    readFile(join(process.cwd(), "assets/fonts/BarlowCondensed-Bold.ttf")),
    readFile(join(process.cwd(), "assets/fonts/Barlow-Medium.ttf")),
    readFile(join(process.cwd(), "assets/fonts/Barlow-SemiBold.ttf")),
  ]).then(([display, medium, semibold]) => [
    { name: "Display", data: display, weight: 700, style: "normal" },
    { name: "Body", data: medium, weight: 500, style: "normal" },
    { name: "Body", data: semibold, weight: 600, style: "normal" },
  ]);
  return fonts;
}

export async function renderShareCard(model: ShareCardModel, headers?: Record<string, string>): Promise<ImageResponse> {
  return new ImageResponse(<ShareCard model={model} />, {
    ...SHARE_CARD_SIZE,
    fonts: await loadFonts(),
    headers,
  });
}

function ShareCard({ model }: { readonly model: ShareCardModel }) {
  const attackCount = model.halves.reduce((n, h) => n + Math.max(1, h.attacks.length), 0);
  const rowHeight = Math.min(64, Math.floor((FLOW_HEIGHT - 2 * 52) / Math.max(1, attackCount)));

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        padding: "64px 72px",
        background: C.paper,
        color: C.ink,
        fontFamily: "Body",
        fontWeight: 500,
      }}
    >
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div
          style={{
            display: "flex",
            padding: "6px 22px 10px",
            borderRadius: 14,
            border: `2px solid ${C.lineStrong}`,
            background: C.board,
            color: C.amber,
            fontFamily: "Display",
            fontWeight: 700,
            fontSize: 52,
          }}
        >
          Do gola?
        </div>
        <div style={{ display: "flex", color: C.muted, fontSize: 32 }}>{formatDay(model.day)}</div>
      </div>

      {/* Scoreboard */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginTop: 44,
          padding: "28px 40px",
          borderRadius: 28,
          border: `2px solid ${C.lineStrong}`,
          background: C.board,
        }}
      >
        <div style={{ display: "flex", width: 280, fontSize: 38, fontWeight: 600 }}>{model.name}</div>
        <div
          style={{
            display: "flex",
            fontFamily: "Display",
            fontWeight: 700,
            fontSize: 190,
            lineHeight: 1,
            color: C.amber,
            letterSpacing: 4,
          }}
        >
          {`${model.score.goalsFor}:${model.score.goalsAgainst}`}
        </div>
        <div style={{ display: "flex", width: 280, justifyContent: "flex-end", fontSize: 38, color: C.muted }}>Gosti</div>
      </div>

      {/* Verdict */}
      <div style={{ display: "flex", alignItems: "center", marginTop: 28, gap: 20 }}>
        <div
          style={{
            display: "flex",
            padding: "8px 22px 10px",
            borderRadius: 10,
            background: RESULT_BG[model.result],
            color: "#fff",
            fontFamily: "Display",
            fontWeight: 700,
            fontSize: 40,
            textTransform: "uppercase",
            letterSpacing: 2,
          }}
        >
          {RESULT_TEXT[model.result]}
        </div>
        <div style={{ display: "flex", flexDirection: "column", fontSize: 28, color: C.muted }}>
          <span>protiv prosječnog igrača dana</span>
          <span style={{ color: C.ink, fontWeight: 600 }}>{formatScore(model.benchmark)}</span>
        </div>
        {model.betterThanPercent === null ? null : (
          <div style={{ display: "flex", flexDirection: "column", marginLeft: "auto", alignItems: "flex-end" }}>
            <span style={{ fontFamily: "Display", fontWeight: 700, fontSize: 56, lineHeight: 1 }}>
              {`${model.betterThanPercent} %`}
            </span>
            <span style={{ fontSize: 26, color: C.muted }}>igrača iza tebe</span>
          </div>
        )}
      </div>

      {/* Match flow */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          marginTop: 40,
          padding: "26px 36px",
          borderRadius: 24,
          background: C.surface,
          border: `2px solid ${C.line}`,
          flexGrow: 1,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <span style={{ fontSize: 24, letterSpacing: 4, textTransform: "uppercase", color: C.muted }}>Tok utakmice</span>
          <span style={{ fontSize: 24, color: C.muted }}>centar → gol, 50 m</span>
        </div>
        {model.halves.map((h) => (
          <div key={h.half} style={{ display: "flex", flexDirection: "column", marginTop: 18 }}>
            <span style={{ fontSize: 26, fontWeight: 600, marginBottom: 6 }}>{h.half === 1 ? "1. poluvrijeme" : "2. poluvrijeme"}</span>
            {h.attacks.length === 0 ? (
              <span style={{ fontSize: 26, color: C.muted, height: rowHeight }}>Bez napada</span>
            ) : (
              h.attacks.map((attack, i) => <AttackRow key={i} attack={attack} height={rowHeight} />)
            )}
          </div>
        ))}
      </div>

      {/* Footer */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 32, fontSize: 28 }}>
        <span style={{ color: C.muted }}>Što rjeđi odgovor, to bliže golu.</span>
        <span style={{ color: C.amber, fontWeight: 600 }}>{model.site}</span>
      </div>
    </div>
  );
}

function AttackRow({ attack, height }: { readonly attack: Attack; readonly height: number }) {
  const unit = TRACK_WIDTH / GOAL_DISTANCE;
  const barHeight = Math.max(16, Math.round(height * 0.45));
  const goal = attack.end === "goal";
  const label = goal
    ? "GOL"
    : attack.end === "miss"
      ? attack.reached > 0
        ? `${attack.reached} m, promašaj`
        : "Promašaj"
      : `${attack.reached} m, kraj`;
  const counter = attack.counter;

  return (
    <div style={{ display: "flex", alignItems: "center", height }}>
      <div
        style={{
          display: "flex",
          position: "relative",
          width: TRACK_WIDTH,
          height: barHeight,
          borderRadius: 6,
          background: C.surface2,
        }}
      >
        {attack.steps.map((step, i) => {
          const last = i === attack.steps.length - 1;
          const left = Math.round(step.from * unit);
          const width = Math.max(4, Math.round(Math.min(step.to, GOAL_DISTANCE) * unit) - left - (last ? 0 : 4));
          return (
            <div
              key={step.slot}
              style={{
                position: "absolute",
                left,
                top: 0,
                width,
                height: barHeight,
                borderRadius: last ? 6 : 2,
                background: goal && last ? C.amber : C.grassLight,
              }}
            />
          );
        })}
        {attack.end === "miss" ? (
          <div
            style={{
              position: "absolute",
              left: Math.min(TRACK_WIDTH - 8, Math.round(attack.reached * unit) + (attack.reached > 0 ? 4 : 0)),
              top: -4,
              width: 8,
              height: barHeight + 8,
              borderRadius: 3,
              background: C.danger,
            }}
          />
        ) : null}
        {/* Goal mouth */}
        <div
          style={{
            position: "absolute",
            right: -10,
            top: -6,
            width: 6,
            height: barHeight + 12,
            borderRadius: 2,
            background: "rgba(255,255,255,0.85)",
          }}
        />
      </div>
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", marginLeft: 30, fontSize: 26, lineHeight: 1.1 }}>
        <span
          style={{
            color: goal ? C.amber : C.ink,
            fontFamily: goal ? "Display" : "Body",
            fontWeight: goal ? 700 : 500,
            fontSize: goal ? 34 : 26,
          }}
        >
          {label}
        </span>
        {counter && counter.result !== "open" ? (
          <span style={{ fontSize: 22, color: counter.result === "stopped" ? C.success : C.danger }}>
            {counter.result === "stopped" ? "kontra zaustavljena" : "primljen gol"}
          </span>
        ) : null}
      </div>
    </div>
  );
}
