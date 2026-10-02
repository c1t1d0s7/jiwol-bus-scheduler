import { dayType, departures, isWeekend, seoulNow, upcoming } from "./schedule.js";

const $ = (selector) => document.querySelector(selector);
const state = { direction: "outbound", routeId: "all", date: seoulNow().date, override: null, routes: [], holidays: null };
const dayNames = ["일", "월", "화", "수", "목", "금", "토"];
let nextDisplayKey = "";

function dateLabel(date) {
  const [year, month, day] = date.split("-").map(Number);
  return `${month}월 ${day}일 (${dayNames[new Date(Date.UTC(year, month - 1, day)).getUTCDay()]})`;
}

function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

function waitLabel(minutes) {
  if (minutes < 0) return `${Math.abs(minutes)}분 전`;
  if (minutes === 0) return "출발 시각";
  if (minutes < 60) return `${minutes}분 뒤`;
  const hours = Math.floor(minutes / 60);
  return minutes % 60 ? `${hours}시간 ${minutes % 60}분 뒤` : `${hours}시간 뒤`;
}

function renderFilters() {
  const container = $("#route-filters");
  const available = state.routes.filter((route) => route[state.direction]);
  if (state.routeId !== "all" && !available.some((route) => route.id === state.routeId)) state.routeId = "all";
  const options = [["all", "전체"], ...available.map((route) => [route.id, route.id])];
  const buttons = [...container.children];
  if (buttons.length !== options.length || buttons.some((button, index) => button.dataset.routeId !== options[index][0])) {
    container.replaceChildren();
    for (const [id, label] of options) {
      const button = element("button", "route-filter", label);
      button.type = "button";
      button.dataset.routeId = id;
      button.addEventListener("click", () => { state.routeId = id; render(); });
      container.append(button);
    }
  }
  for (const button of container.children) {
    const active = button.dataset.routeId === state.routeId;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  }
}

function renderNext(now) {
  const result = upcoming(state.routes, state.direction, state.date, state.holidays, now, state.override, state.routeId);
  const list = $("#next-list");
  $("#next-date").textContent = result.tomorrow ? `다음 출발 · ${dateLabel(result.date)}` : "";
  const recentCount = result.recentTrips.length;
  const trips = [...result.recentTrips, ...result.trips.slice(0, 3)];
  const details = trips.map((trip, index) => index >= recentCount && result.tomorrow ? "내일" : waitLabel(trip.minutes - now.minutes));
  const displayKey = JSON.stringify([result.date, result.tomorrow, trips, details]);
  if (displayKey === nextDisplayKey) return;
  nextDisplayKey = displayKey;
  list.replaceChildren();
  if (!trips.length) {
    list.append(element("div", "empty-state", "선택한 조건의 버스 시간이 없습니다."));
    return;
  }
  trips.forEach((trip, index) => {
    const card = element("article", `next-card${index < recentCount ? " is-recent" : index === recentCount ? " featured" : ""}`);
    const left = element("div", "next-card-main");
    const badge = element("span", "route-badge", trip.route);
    const path = element("span", "stop-path", `${trip.from} 출발 → ${trip.to}`);
    path.title = path.textContent;
    const right = element("div", "next-card-time");
    const time = element("strong", "departure-time", trip.time);
    const description = element("span", "countdown", details[index]);
    left.append(badge, path);
    right.append(time, description);
    card.append(left, right);
    list.append(card);
  });
}

function renderTimetable(now, type) {
  const list = $("#timetable-list");
  list.replaceChildren();
  const routes = state.routes.filter((route) => route[state.direction] && (state.routeId === "all" || route.id === state.routeId));
  let total = 0;
  for (const route of routes) {
    const trips = departures([route], state.direction, type);
    total += trips.length;
    const section = element("section", "route-card");
    const heading = element("div", "route-card-heading");
    const title = element("h3", "route-title", route.id);
    const path = element("p", "route-path", `${route[state.direction].from} → ${route[state.direction].to} · ${route[state.direction].from} 출발 기준`);
    const count = element("span", "route-count", `${trips.length}회 운행`);
    const headingText = element("div", "route-heading-text");
    headingText.append(title, path);
    heading.append(headingText, count);
    const grid = element("div", "time-grid");
    const firstUpcoming = trips.find((trip) => trip.minutes >= now.minutes)?.time;
    for (const trip of trips) {
      const passed = trip.minutes < now.minutes;
      const chip = element("span", `time-chip${passed ? " is-past" : ""}${trip.time === firstUpcoming ? " is-next" : ""}`, trip.time);
      if (trip.time === firstUpcoming) chip.setAttribute("aria-label", `${trip.time}, 이 노선의 다음 버스`);
      grid.append(chip);
    }
    section.append(heading, grid);
    list.append(section);
  }
  $("#trip-count").textContent = `총 ${total}회`;
}

function render() {
  const now = seoulNow();
  if (state.date !== now.date) {
    state.date = now.date;
    state.override = null;
  }
  const type = dayType(state.date, state.holidays, state.override);
  const isHoliday = (state.holidays?.[state.date.slice(0, 4)] || []).includes(state.date);
  $("#clock-date").textContent = dateLabel(now.date);
  $("#clock-time").textContent = `${String(Math.floor(now.minutes / 60)).padStart(2, "0")}:${String(now.minutes % 60).padStart(2, "0")}`;
  const automaticType = dayType(state.date, state.holidays);
  $("#day-auto").textContent = `${automaticType === "holiday" ? "주말·공휴일" : "평일"} · ${state.holidays === null ? "기본" : "자동"}`;
  $("#day-toggle").hidden = false;
  $("#day-toggle").value = state.override || "auto";
  const note = $("#holiday-note");
  const unavailable = state.holidays === null;
  const noCoverage = !unavailable && !Object.hasOwn(state.holidays, state.date.slice(0, 4)) && !isWeekend(state.date);
  const selectedType = type === "holiday" ? "주말·공휴일" : "평일";
  note.hidden = !unavailable && !noCoverage && !isHoliday;
  note.textContent = unavailable
    ? `공휴일 정보를 읽지 못해 자동 판정할 수 없습니다. ${selectedType} 시간표를 표시합니다.`
    : noCoverage
    ? `${state.date.slice(0, 4)}년 공휴일 정보가 없어 공휴일 여부를 판정할 수 없습니다. ${selectedType} 시간표를 표시합니다.`
    : isHoliday ? "법정 공휴일로 등록된 날짜입니다." : "";

  for (const button of document.querySelectorAll(".direction-tab")) {
    const active = button.dataset.direction === state.direction;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  }
  renderFilters();
  renderNext(now);
  renderTimetable(now, type);
}

async function main() {
  try {
    const [scheduleResult, holidayResult] = await Promise.allSettled([
      loadJson("./data/schedule.json"), loadJson("./data/holidays.json")
    ]);
    if (scheduleResult.status === "rejected") throw scheduleResult.reason;
    state.routes = scheduleResult.value.routes;
    state.holidays = holidayResult.status === "fulfilled" ? holidayResult.value : null;
    document.querySelectorAll(".direction-tab").forEach((button) => button.addEventListener("click", () => {
      state.direction = button.dataset.direction;
      render();
    }));
    $("#day-toggle").addEventListener("change", (event) => {
      state.override = event.target.value === "auto" ? null : event.target.value;
      render();
    });
    render();
    setInterval(render, 15_000);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) render();
    });
  } catch (error) {
    $("#clock").textContent = "시간표를 열 수 없어요";
    $("#next-list").replaceChildren(element("div", "empty-state", "시간표 파일을 불러오지 못했습니다. 페이지를 새로고침해 주세요."));
    console.error(error);
  }
}

async function loadJson(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error("시간표 파일을 읽지 못했습니다.");
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(console.error);
}

main();
