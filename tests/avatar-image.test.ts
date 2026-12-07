import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { AVATAR_SIZE, encodeAvatar } from "../lib/avatar-image";

async function image(width: number, height: number, format: "png" | "jpeg"): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: { r: 200, g: 40, b: 40 } } })
    .withMetadata({ exif: { IFD0: { Copyright: "secret" } } })
    [format]()
    .toBuffer();
}

describe("encodeAvatar", () => {
  it("crops any picture to a square WebP", async () => {
    const out = await encodeAvatar(await image(800, 400, "jpeg"));
    expect(out).not.toBeNull();
    const meta = await sharp(out as Buffer).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.width).toBe(AVATAR_SIZE);
    expect(meta.height).toBe(AVATAR_SIZE);
  });

  it("drops metadata", async () => {
    const out = await encodeAvatar(await image(300, 300, "png"));
    const meta = await sharp(out as Buffer).metadata();
    expect(meta.exif).toBeUndefined();
  });

  it("rejects bytes that are not an image", async () => {
    expect(await encodeAvatar(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    expect(await encodeAvatar(new Uint8Array(0))).toBeNull();
  });
});
