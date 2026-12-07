import { type NextRequest, NextResponse } from "next/server";
import { sendStreakRescues } from "@/lib/push/service";

/** Vercel Cron calls this every morning with `Authorization: Bearer <CRON_SECRET>`. */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const run = await sendStreakRescues();
    console.log("streak rescues", run);
    return NextResponse.json(run);
  } catch (error) {
    console.error("streak rescues failed", error);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
