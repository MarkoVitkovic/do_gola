"use client";

import { type FormEvent, type KeyboardEvent, useCallback, useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import type { ChatPage } from "@/lib/league/chat";
import { type ChatMessage, MESSAGE_MAX } from "@/lib/league/chat-core";
import { deleteMessageAction, fetchMessagesAction, postMessageAction } from "./chat-actions";

const POLL_MS = 15_000;
const ZONE = "Europe/Zagreb";

const dayKey = (date: Date) => date.toLocaleDateString("en-CA", { timeZone: ZONE });

function when(iso: string): string {
  const date = new Date(iso);
  const time = date.toLocaleTimeString("hr-HR", { timeZone: ZONE, hour: "2-digit", minute: "2-digit" });
  if (dayKey(date) === dayKey(new Date())) return time;
  const day = date.toLocaleDateString("hr-HR", { timeZone: ZONE, day: "numeric", month: "numeric" });
  return `${day} ${time}`;
}

function merge(current: readonly ChatMessage[], incoming: readonly ChatMessage[]): ChatMessage[] {
  const byId = new Map(current.map((m) => [m.id, m]));
  for (const m of incoming) byId.set(m.id, m);
  return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

interface Props {
  readonly leagueId: string;
  readonly initial: ChatPage;
}

export function Chat({ leagueId, initial }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([...initial.messages]);
  const [hasOlder, setHasOlder] = useState(initial.hasOlder);
  const [text, setText] = useState("");
  const [spoiler, setSpoiler] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(new Set());
  const listRef = useRef<HTMLOListElement>(null);
  const stickToBottom = useRef(true);
  const latest = useRef<string | undefined>(initial.messages.at(-1)?.createdAt);
  latest.current = messages.at(-1)?.createdAt;

  const scrollToBottom = useCallback(() => {
    const list = listRef.current;
    if (list && stickToBottom.current) list.scrollTop = list.scrollHeight;
  }, []);

  useEffect(scrollToBottom, [messages.length, scrollToBottom]);

  const poll = useCallback(async () => {
    const result = await fetchMessagesAction(leagueId, { after: latest.current });
    if (result.ok && result.value.messages.length > 0) setMessages((cur) => merge(cur, result.value.messages));
  }, [leagueId]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void poll();
    }, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void poll();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [poll]);

  const onScroll = () => {
    const list = listRef.current;
    if (list) stickToBottom.current = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
  };

  const loadOlder = async () => {
    const before = messages[0]?.createdAt;
    if (!before) return;
    const result = await fetchMessagesAction(leagueId, { before });
    if (!result.ok) return setError(result.error);
    stickToBottom.current = false;
    setMessages((cur) => merge(cur, result.value.messages));
    setHasOlder(result.value.hasOlder);
  };

  const send = async (event?: FormEvent) => {
    event?.preventDefault();
    if (sending || text.trim().length === 0) return;
    setSending(true);
    setError(null);
    const result = await postMessageAction(leagueId, text, spoiler);
    setSending(false);
    if (!result.ok) return setError(result.error);
    stickToBottom.current = true;
    setMessages((cur) => merge(cur, [result.value]));
    setText("");
    setSpoiler(false);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send();
    }
  };

  const remove = async (message: ChatMessage) => {
    if (!window.confirm(message.mine ? "Obrisati poruku?" : `Obrisati poruku igrača ${message.name}?`)) return;
    const result = await deleteMessageAction(message.id);
    if (!result.ok) return setError(result.error);
    setMessages((cur) => cur.filter((m) => m.id !== message.id));
  };

  const reveal = (id: string) => setRevealed((cur) => new Set(cur).add(id));

  return (
    <section className="panel chat" aria-labelledby="chat-title">
      <h2 id="chat-title" className="section-title">
        Svlačionica
      </h2>

      {messages.length === 0 ? (
        <p className="muted small">Još nitko nije ništa napisao. Započni ti.</p>
      ) : (
        <ol className="chat__list" ref={listRef} onScroll={onScroll} aria-live="polite">
          {hasOlder ? (
            <li className="chat__older">
              <button type="button" className="link-button small" onClick={() => void loadOlder()}>
                Učitaj starije poruke
              </button>
            </li>
          ) : null}
          {messages.map((m) => {
            const hidden = m.spoiler && !revealed.has(m.id);
            return (
              <li key={m.id} className={`chat__msg${m.mine ? " is-mine" : ""}`}>
                <Avatar id={m.userId} name={m.name} src={m.avatarUrl} size="sm" />
                <div className="chat__bubble">
                  <div className="chat__meta">
                    <span className="chat__name">{m.mine ? "Ti" : m.name}</span>
                    <time className="muted" dateTime={m.createdAt}>
                      {when(m.createdAt)}
                    </time>
                    {m.spoiler ? <span className="chat__tag">spoiler</span> : null}
                    {m.canDelete ? (
                      <button type="button" className="chat__delete" onClick={() => void remove(m)} aria-label="Obriši poruku">
                        ×
                      </button>
                    ) : null}
                  </div>
                  {hidden ? (
                    <button type="button" className="chat__spoiler" onClick={() => reveal(m.id)}>
                      <span className="chat__blur" aria-hidden="true">
                        {m.body}
                      </span>
                      <span className="chat__reveal">Spoiler: klikni za prikaz</span>
                    </button>
                  ) : (
                    <p className="chat__body">{m.body}</p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <form className="chat__form" onSubmit={(e) => void send(e)}>
        <label htmlFor="chat-input" className="sr-only">
          Poruka
        </label>
        <textarea
          id="chat-input"
          className="chat__input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          maxLength={MESSAGE_MAX}
          rows={2}
          placeholder="Napiši poruku ekipi…"
        />
        <div className="chat__controls">
          <label className="chat__spoiler-toggle small">
            <input type="checkbox" checked={spoiler} onChange={(e) => setSpoiler(e.target.checked)} /> Spoiler (sakrij dok
            se ne klikne)
          </label>
          <button type="submit" className="button button--inline" disabled={sending || text.trim().length === 0}>
            {sending ? "Šaljem…" : "Pošalji"}
          </button>
        </div>
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </section>
  );
}
