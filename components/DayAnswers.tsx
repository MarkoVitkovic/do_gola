import { AnswerList } from "@/app/igra/AnswerList";
import type { CategoryInsight } from "@/lib/game/insights";

function slotLabel(slot: number): string {
  if (slot <= 4) return `1. poluvrijeme · ${slot}. pitanje`;
  if (slot <= 8) return `2. poluvrijeme · ${slot - 4}. pitanje`;
  return "Nadoknada";
}

/** A past day's questions, each expandable into every correct answer. */
export function DayAnswers({ categories }: { readonly categories: readonly CategoryInsight[] }) {
  if (categories.length === 0) return <p className="muted small">Za ovaj dan nema pitanja.</p>;

  return (
    <ul className="day-answers">
      {categories.map((category) => {
        const mine = category.answers.find((a) => a.mine);
        return (
          <li key={category.slot}>
            <details className="day-q">
              <summary className="day-q__summary">
                <span className="day-q__head">
                  <span className="day-q__slot">{slotLabel(category.slot)}</span>
                  <span className="day-q__count">{category.answers.length} odgovora</span>
                </span>
                <span className="day-q__prompt">{category.prompt}</span>
                {mine ? (
                  <span className="day-q__mine">
                    Tvoj odgovor: <strong>{mine.label}</strong>
                  </span>
                ) : null}
              </summary>
              <div className="day-q__body">
                <AnswerList insight={category} />
              </div>
            </details>
          </li>
        );
      })}
    </ul>
  );
}
