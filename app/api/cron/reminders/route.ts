import { type NextRequest, NextResponse } from "next/server";
import { sendDailyReminders } from "@/lib/push/service";

/** Vercel Cron calls this every evening with `Authorization: Bearer <CRON_SECRET>`. */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const run = await sendDailyReminders();
    console.log("daily reminders", run);
    return NextResponse.json(run);
  } catch (error) {
    console.error("daily reminders failed", error);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
