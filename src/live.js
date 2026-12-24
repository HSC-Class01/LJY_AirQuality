const liveBase = "https://raw.githubusercontent.com/HSC-Class01/LJY_AirQuality/main/data/live/";
const liveFields = [
  "slot_kst", "observed_at_kst", "collected_at_kst", "collection_type",
  "region_key", "region", "pm25_ug_m3",
];
const liveArchive = {
  started: false,
  busy: false,
  checkedAt: 0,
  request: 0,
  months: [],
  month: "",
  day: "",
  slot: "",
  region: "",
  rows: [],
};
const liveDate = (stamp) => stamp.slice(0, 10);
const liveTime = (stamp) => stamp.slice(11, 16);
const liveClock = (stamp) => `${liveDate(stamp)} ${liveTime(stamp)}`;
const liveSlotKey = (row) => `${row.slot_kst}|${row.collection_type}`;
const liveMode = (row) => (row.collection_type === "scheduled" ? "정기" : "수동");
const liveEscape = (value) => String(value).replace(/[&<>"']/g,
  (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);

async function fetchLiveFile(name, version) {
  const url = new URL(name, liveBase);
  url.searchParams.set("v", version);
  const response = await fetch(url, { cache: "no-store", credentials: "omit", signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`Archive HTTP ${response.status}`);
  return response.text();
}

function parseLiveRows(text) {
  // The collector writes field values with neither commas nor line breaks.
  const [header, ...lines] = text.trimEnd().split(/\r?\n/);
  if (header !== liveFields.join(",")) throw new Error("Unrecognized archive columns");
  return lines.map((line) => {
    const cells = line.split(",");
    const [slot, observed, collected, mode, key, region, value] = cells;
    if (cells.length !== liveFields.length ||
        ![slot, observed, collected].every((stamp) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+09:00$/.test(stamp) && Number.isFinite(Date.parse(stamp))) ||
        !["scheduled", "manual"].includes(mode) || !/^[a-z-]+$/.test(key) || !/^[가-힣 ]+$/.test(region) ||
        !/^(?:\d+(?:\.\d+)?|)$/.test(value)) {
      throw new Error("Invalid archive row");
    }
    return {
      slot_kst: slot,
      observed_at_kst: observed,
      collected_at_kst: collected,
      collection_type: mode,
      region_key: key,
      region,
      pm25_ug_m3: value === "" ? null : Number(value),
      csvLine: line,
    };
  }).sort((a, b) => liveSlotKey(b).localeCompare(liveSlotKey(a)) || areaNames.compare(a.region, b.region));
}

function setLiveStatus(message) {
  byId("live-status").textContent = message;
}

async function loadLiveArchive(requestedMonth = "") {
  const request = ++liveArchive.request;
  liveArchive.started = true;
  liveArchive.busy = true;
  liveArchive.checkedAt = Date.now();
  byId("live-refresh").disabled = true;
  if (!liveArchive.rows.length) setLiveStatus("수집 기록을 불러오는 중입니다.");

  try {
    const tick = Math.floor(Date.now() / 60000);
    const manifest = JSON.parse(await fetchLiveFile("manifest.json", tick));
    if (request !== liveArchive.request) return;
    if (manifest.schema_version !== 1 || !Array.isArray(manifest.months)) {
      throw new Error("Unrecognized archive manifest");
    }
    const months = manifest.months.filter((item) =>
      /^\d{4}-(?:0[1-9]|1[0-2])$/.test(item.month) &&
      Number.isInteger(item.rows) && item.rows > 0 && typeof item.last_slot_kst === "string"
    ).sort((a, b) => b.month.localeCompare(a.month));

    if (!months.length) {
      liveArchive.months = months;
      liveArchive.rows = [];
      byId("live-results").hidden = true;
      setLiveStatus("아직 저장된 실시간 기록이 없습니다. 첫 수집이 끝나면 이곳에서 이전 기록을 조회할 수 있습니다.");
      return;
    }

    const month = months.find((item) => item.month === requestedMonth) ?? months[0];
    const blob = await fetchLiveFile(`${month.month}.csv`, `${month.last_slot_kst}-${month.rows}`);
    if (request !== liveArchive.request) return;
    const rows = parseLiveRows(blob);
    if (rows.length < month.rows) throw new Error("Archive file and manifest are out of sync");

    const monthChanged = liveArchive.month !== month.month;
    const followingLatest = liveArchive.rows.length > 0 &&
      liveArchive.day === liveDate(liveArchive.rows[0].slot_kst) &&
      liveArchive.slot === liveSlotKey(liveArchive.rows[0]);
    liveArchive.months = months;
    liveArchive.month = month.month;
    liveArchive.rows = rows;
    if (monthChanged || followingLatest) {
      liveArchive.day = liveDate(rows[0].slot_kst);
      liveArchive.slot = liveSlotKey(rows[0]);
    }
    byId("live-results").hidden = false;
    setLiveStatus("");
    renderLiveFilters();
    renderLiveResults();
  } catch (_error) {
    if (request !== liveArchive.request) return;
    byId("live-month").value = liveArchive.month;
    setLiveStatus("수집 기록을 불러오지 못했습니다. 잠시 후 새로 고침을 이용해 주세요.");
  } finally {
    if (request === liveArchive.request) {
      liveArchive.busy = false;
      byId("live-refresh").disabled = false;
    }
  }
}

function renderLiveFilters() {
  const monthChoices = liveArchive.months.map(({ month }) =>
    [month, `${month.slice(0, 4)}년 ${Number(month.slice(-2))}월`]);
  options(byId("live-month"), monthChoices, liveArchive.month);

  const rows = liveArchive.rows;
  const dates = [...new Set(rows.map((row) => liveDate(row.slot_kst)))];
  if (liveArchive.day && !dates.includes(liveArchive.day)) liveArchive.day = dates[0];
  options(byId("live-day"), [["", "전체 날짜"], ...dates.map((date) => [date, date])], liveArchive.day);

  const dateRows = rows.filter((row) => !liveArchive.day || liveDate(row.slot_kst) === liveArchive.day);
  const slots = [...new Map(dateRows.map((row) => [liveSlotKey(row), row])).values()];
  if (liveArchive.slot && !slots.some((row) => liveSlotKey(row) === liveArchive.slot)) {
    liveArchive.slot = "";
  }
  options(byId("live-slot"), [["", "전체 회차"], ...slots.map((row) => [
    liveSlotKey(row), `${liveArchive.day ? liveTime(row.slot_kst) : liveClock(row.slot_kst)} ${liveMode(row)}`,
  ])], liveArchive.slot);

  const areas = [...new Map(rows.map((row) => [row.region_key, row.region]))]
    .sort((a, b) => areaNames.compare(a[1], b[1]));
  if (liveArchive.region && !areas.some(([key]) => key === liveArchive.region)) liveArchive.region = "";
  options(byId("live-region"), [["", "전체 시도"], ...areas], liveArchive.region);
}

function filteredLiveRows() {
  return liveArchive.rows.filter((row) =>
    (!liveArchive.day || liveDate(row.slot_kst) === liveArchive.day) &&
    (!liveArchive.slot || liveSlotKey(row) === liveArchive.slot) &&
    (!liveArchive.region || row.region_key === liveArchive.region)
  );
}

function renderLiveResults() {
  const latest = liveArchive.rows[0];
  const current = liveArchive.rows.filter((row) => liveSlotKey(row) === liveSlotKey(latest));
  const values = current.filter((row) => row.pm25_ug_m3 != null);
  const peak = values.length ? Math.max(...values.map((row) => row.pm25_ug_m3)) : null;
  const leaders = peak == null ? [] : values.filter((row) => row.pm25_ug_m3 === peak).map((row) => row.region);
  const leaderText = leaders.length ? `${leaders.join(" · ")} ${number(peak)}㎍/㎥` : "—";
  byId("live-summary").innerHTML = [
    ["선택 월의 최근 수집 회차", `${liveClock(latest.slot_kst)} ${liveMode(latest)}`],
    ["최근 회차의 측정시각", liveClock(latest.observed_at_kst)],
    ["최근 회차 최고 농도", leaderText],
  ].map(([label, value]) => `<div><dt>${label}</dt><dd>${liveEscape(value)}</dd></div>`).join("");

  const rows = filteredLiveRows();
  byId("live-count").textContent = `${number(rows.length)}행 · 시도별 PM₂.₅ 시간평균`;
  byId("live-download").disabled = !rows.length;
  byId("live-body").innerHTML = rows.map((row) => `
    <tr>
      <td>${liveClock(row.slot_kst)}<span class="live-mode">${liveMode(row)}</span></td>
      <td>${liveClock(row.observed_at_kst)}</td>
      <td>${liveClock(row.collected_at_kst)}</td>
      <th scope="row">${liveEscape(row.region)}</th>
      <td class="number">${number(row.pm25_ug_m3)}</td>
    </tr>
  `).join("") || '<tr><td colspan="5">선택한 조건의 기록이 없습니다.</td></tr>';
  renderLiveChart();
}

function renderLiveChart() {
  const all = liveArchive.rows;
  const key = liveArchive.region || (all.some((row) => row.region_key === "seoul") ? "seoul" : all[0].region_key);
  const rows = all.filter((row) => row.region_key === key).reverse();
  const region = rows[0].region;
  byId("live-chart-caption").textContent = `${region} · ${liveArchive.month} 전체 회차 · 단위 ㎍/㎥`;
  const known = rows.filter((row) => row.pm25_ug_m3 != null);
  if (!known.length) {
    byId("live-chart").innerHTML = '<p class="live-empty-chart">선택한 시도의 월간 관측값이 없습니다.</p>';
    return;
  }

  const stamp = (row) => Date.parse(row.slot_kst);
  const first = stamp(rows[0]);
  const last = stamp(rows.at(-1));
  const halfDay = 12 * 60 * 60 * 1000;
  const onePoint = first === last;
  const tickY = Math.max(2, Math.ceil(Math.max(...known.map((row) => row.pm25_ug_m3)) / 5));
  const { x, y } = plotArea(47, 16, 724, 177, onePoint ? first - halfDay : first, onePoint ? last + halfDay : last, 0, tickY * 5);
  const grid = Array.from({ length: 6 }, (_, i) => i * tickY)
    .map((tick) => gridLine(47, y(tick), 771, y(tick)) + axisLabel(38, y(tick) + 4, tick, "end"))
    .join("");
  const interval = Math.max(1, Math.ceil((rows.length - 1) / 4));
  const tickIndices = [...new Set([0, ...rows.map((_, i) => i).filter((i) => i % interval === 0 && i < rows.length - 1), rows.length - 1])];
  const labels = tickIndices.map((i) => {
    const row = rows[i];
    const anchor = onePoint || (i > 0 && i < rows.length - 1) ? "middle" : i === 0 ? "start" : "end";
    return axisLabel(x(stamp(row)), y(0) + 23, `${row.slot_kst.slice(5, 10)} ${liveTime(row.slot_kst)}`, anchor);
  }).join("");

  const path = [];
  const points = [];
  let prior = null;
  for (const row of rows) {
    if (row.pm25_ug_m3 == null) {
      prior = null;
      continue;
    }
    const time = stamp(row);
    const cx = x(time).toFixed(1);
    const cy = y(row.pm25_ug_m3).toFixed(1);
    const join = prior !== null && time - prior <= 15 * 60 * 60 * 1000;
    path.push(`${join ? "L" : "M"}${cx},${cy}`);
    const title = `${region} ${liveClock(row.slot_kst)} 회차 · ${liveClock(row.observed_at_kst)} 관측 ${number(row.pm25_ug_m3)}㎍/㎥`;
    points.push(`<circle cx="${cx}" cy="${cy}" r="4" fill="#166759" stroke="#fff" stroke-width="1.2"><title>${liveEscape(title)}</title></circle>`);
    prior = time;
  }
  byId("live-chart").innerHTML = `<svg viewBox="0 0 795 233" role="img" aria-label="${liveEscape(region)} 월간 초미세먼지 수집 기록">
    ${grid}${labels}<path d="${path.join(" ")}" fill="none" stroke="#166759" stroke-width="2.6"/>${points.join("")}</svg>`;
}

function refreshLiveArchive() {
  const latest = liveArchive.months[0]?.month;
  return loadLiveArchive(liveArchive.month === latest ? "" : liveArchive.month);
}

function renderLiveArchive() {
  if (!liveArchive.started) void refreshLiveArchive();
}

function initLiveArchive() {
  onChange("live-month", (month) => { void loadLiveArchive(month); });
  onChange("live-day", (day) => {
    liveArchive.day = day;
    liveArchive.slot = "";
    renderLiveFilters();
    renderLiveResults();
  });
  onChange("live-slot", (slot) => { liveArchive.slot = slot; renderLiveResults(); });
  onChange("live-region", (region) => { liveArchive.region = region; renderLiveResults(); });
  byId("live-refresh").addEventListener("click", refreshLiveArchive);
  byId("live-download").addEventListener("click", () => {
    const csv = [liveFields.join(","), ...filteredLiveRows().map((row) => row.csvLine), ""].join("\n");
    download(`airkorea_pm25_${liveArchive.month}.csv`, csv);
  });
  setInterval(() => {
    if (state.view === "live" && !document.hidden && !liveArchive.busy && Date.now() - liveArchive.checkedAt >= 300000) {
      void refreshLiveArchive();
    }
  }, 60000);
}
