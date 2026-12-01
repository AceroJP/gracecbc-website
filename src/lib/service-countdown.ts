const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;

export type ServiceCountdown = {
  targetMs: number;
  days: number;
  hours: number;
  minutes: number;
};

/**
 * Computes the next occurrence of (serviceDay, serviceTime) in Asia/Manila (UTC+8, no DST).
 * Identical math on both server and client when given the same reference timestamp.
 */
export function getNextServiceOccurrence(
  serviceDay: string,
  serviceTime: string,
  nowMs: number = Date.now(),
): ServiceCountdown | null {
  if (!/^[0-6]$/.test(serviceDay) || !/^\d{2}:\d{2}$/.test(serviceTime)) {
    return null;
  }

  const targetDay = Number(serviceDay);
  const [targetHour, targetMinute] = serviceTime.split(":").map(Number);

  // Shift current UTC time by +8h so UTC getters represent Asia/Manila wall-clock time
  const manilaNow = new Date(nowMs + MANILA_OFFSET_MS);
  const currentDay = manilaNow.getUTCDay();
  const currentHour = manilaNow.getUTCHours();
  const currentMinute = manilaNow.getUTCMinutes();
  const currentSecond = manilaNow.getUTCSeconds();

  let dayDiff = (targetDay - currentDay + 7) % 7;
  const nowMinutesIntoDay = currentHour * 60 + currentMinute + currentSecond / 60;
  const targetMinutesIntoDay = targetHour * 60 + targetMinute;

  if (dayDiff === 0 && targetMinutesIntoDay <= nowMinutesIntoDay) {
    dayDiff = 7;
  }

  const targetManilaMs = Date.UTC(
    manilaNow.getUTCFullYear(),
    manilaNow.getUTCMonth(),
    manilaNow.getUTCDate() + dayDiff,
    targetHour,
    targetMinute,
    0,
    0,
  );
  const targetUtcMs = targetManilaMs - MANILA_OFFSET_MS;
  const diffMs = Math.max(0, targetUtcMs - nowMs);

  const totalMinutes = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;

  return { targetMs: targetUtcMs, days, hours, minutes };
}

function formatIcsUtc(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${d.getUTCFullYear()}` +
    `${pad(d.getUTCMonth() + 1)}` +
    `${pad(d.getUTCDate())}T` +
    `${pad(d.getUTCHours())}` +
    `${pad(d.getUTCMinutes())}` +
    `${pad(d.getUTCSeconds())}Z`
  );
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

export function buildServiceIcs({
  title,
  location,
  description,
  startMs,
  durationMinutes = 90,
}: {
  title: string;
  location?: string;
  description?: string;
  startMs: number;
  durationMinutes?: number;
}): string {
  const dtStart = formatIcsUtc(startMs);
  const dtEnd = formatIcsUtc(startMs + durationMinutes * 60 * 1000);
  const dtStamp = formatIcsUtc(Date.now());
  const uid = `gcbc-service-${startMs}@gracecbc`;

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//GCBC//Worship Service//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escapeIcsText(title || "Sunday Worship Service")}`,
    location ? `LOCATION:${escapeIcsText(location)}` : "",
    description ? `DESCRIPTION:${escapeIcsText(description)}` : "",
    "END:VEVENT",
    "END:VCALENDAR",
  ].filter(Boolean);

  return `${lines.join("\r\n")}\r\n`;
}
