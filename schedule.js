export const TIME_ZONE = "Asia/Seoul";

export function seoulNow(now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23"
    }).formatToParts(now).filter((part) => part.type !== "literal").map((part) => [part.type, part.value])
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

export function nextDate(date) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
}

export function isWeekend(date) {
  const [year, month, day] = date.split("-").map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return weekday === 0 || weekday === 6;
}

export function dayType(date, holidays, override = null) {
  if (override) return override;
  if (holidays === null) return "weekday";
  return isWeekend(date) || (holidays[date.slice(0, 4)] || []).includes(date) ? "holiday" : "weekday";
}

export function timesFor(route, direction, type) {
  const stop = route[direction];
  return stop ? (stop.times || stop[type] || []) : [];
}

export function minutesOf(time) {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
}

export function departures(routes, direction, type, routeId = "all") {
  return routes
    .filter((route) => routeId === "all" || route.id === routeId)
    .flatMap((route) => timesFor(route, direction, type).map((time) => ({
      route: route.id, from: route[direction].from, to: route[direction].to,
      time, minutes: minutesOf(time)
    })))
    .sort((a, b) => a.minutes - b.minutes || a.route.localeCompare(b.route, "ko"));
}

export function upcoming(routes, direction, date, holidays, now, override = null, routeId = "all") {
  const type = dayType(date, holidays, override);
  const current = departures(routes, direction, type, routeId);
  const isToday = date === now.date;
  const recentTrips = isToday ? current.filter((trip) => trip.minutes >= now.minutes - 30 && trip.minutes < now.minutes) : [];
  const remaining = isToday ? current.filter((trip) => trip.minutes >= now.minutes) : current;
  if (remaining.length || !isToday) return { trips: remaining, recentTrips, date, tomorrow: false };

  const tomorrow = nextDate(date);
  return {
    trips: departures(routes, direction, dayType(tomorrow, holidays), routeId),
    recentTrips,
    date: tomorrow,
    tomorrow: true
  };
}
