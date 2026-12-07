"use client";

import { startTransition, useActionState, useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { type AvatarFormState, removeAvatar, uploadAvatar } from "./actions";

/** Pictures leave the browser as a 512 px square JPEG; the server re-encodes to 256 px WebP. */
const UPLOAD_SIZE = 512;

async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = UPLOAD_SIZE;
  canvas.height = UPLOAD_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    UPLOAD_SIZE,
    UPLOAD_SIZE,
  );
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("encode failed"))), "image/jpeg", 0.9),
  );
}

interface Props {
  readonly id: string;
  readonly name: string;
  readonly src: string | null;
}

export function AvatarForm({ id, name, src }: Props) {
  const [uploadState, upload, uploading] = useActionState<AvatarFormState, FormData>(uploadAvatar, {});
  const [removeState, remove, removing] = useActionState<AvatarFormState, FormData>(removeAvatar, {});
  const [last, setLast] = useState<"upload" | "remove" | "local" | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const busy = uploading || removing || preparing;

  async function onPick(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setPreparing(true);
    try {
      const blob = await shrink(file);
      const data = new FormData();
      data.append("avatar", blob, "avatar.jpg");
      setLast("upload");
      startTransition(() => upload(data));
    } catch {
      setLast("local");
      setLocalError("Ne mogu otvoriti tu sliku. Probaj JPG ili PNG.");
    } finally {
      setPreparing(false);
    }
  }

  const message =
    last === "local"
      ? { error: localError ?? undefined }
      : last === "upload"
        ? uploadState
        : last === "remove"
          ? removeState
          : {};

  return (
    <section className="panel" aria-labelledby="avatar-title">
      <details className="rules__item">
        <summary id="avatar-title">Profilna slika</summary>
        <div className="avatar-form">
          <Avatar id={id} name={name} src={src} size="lg" />
          <div className="stack-sm">
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={onPick}
              hidden
            />
            <div className="avatar-form__buttons">
              <button type="button" className="button" disabled={busy} onClick={() => inputRef.current?.click()}>
                {busy && last !== "remove" ? "Spremam…" : src ? "Promijeni sliku" : "Odaberi sliku"}
              </button>
              {src ? (
                <button
                  type="button"
                  className="button button--quiet"
                  disabled={busy}
                  onClick={() => {
                    setLast("remove");
                    startTransition(() => remove(new FormData()));
                  }}
                >
                  {removing ? "Brišem…" : "Ukloni"}
                </button>
              ) : null}
            </div>
            <p className="muted small" style={{ margin: 0 }}>
              Slika se izreže u kvadrat i vide je ostali igrači u ligama.
            </p>
            {message.error ? (
              <p className="form-error" role="alert">
                {message.error}
              </p>
            ) : null}
            {message.notice ? (
              <p className="form-note" role="status">
                {message.notice}
              </p>
            ) : null}
          </div>
        </div>
      </details>
    </section>
  );
}
