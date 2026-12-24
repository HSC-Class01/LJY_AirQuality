"use strict";

const dataset = JSON.parse(document.getElementById("dataset").textContent);
const byId = (id) => document.getElementById(id);
const regions = new Map(dataset.regions.map((region) => [region.code, region]));
const records = dataset.rows.map((values) =>
  Object.fromEntries(dataset.fields.map((field, index) => [field, values[index]]))
);
const byYear = new Map(dataset.years.map((year) => [year, records.filter((record) => record.year === year)]));
const lookup = new Map(records.map((record) => [recordKey(record.year, record.region_code), record]));
const years = dataset.years;
const ageYears = dataset.ageYears;
const daysYears = dataset.daysYears;
const reference = dataset.pm25Reference;
const latestYear = years.at(-1);
const lastJointYear = ageYears.at(-1);
const provinceList = dataset.regions.filter((region) => region.code !== "00");
const latestLeader = [...regionalRows(latestYear)].sort(compareNumbers("pm25_ug_m3"))[0];
const pm25Field = "pm25_ug_m3";
const dayField = "pm25_bad_days";
const ageOptions = {
  age_65_plus_pct: { title: "65세 이상", size: "age_65_plus_thousand", tick: 4 },
  age_0_14_pct: { title: "0~14세", size: "age_0_14_thousand", tick: 2 },
};

const state = {
  view: "overview",
  overviewYear: latestYear,
  mapMetric: pm25Field,
  region: latestLeader.region_code,
  trendFirst: latestLeader.region_code,
  trendSecond: "11",
  healthYear: lastJointYear,
  ageMetric: "age_65_plus_pct",
  dataYear: latestYear,
  query: "",
  sort: { key: pm25Field, direction: "descending" },
};

const numberFormat = new Intl.NumberFormat("ko-KR");
const decimalFormat = new Intl.NumberFormat("ko-KR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const number = (value) => (value == null ? "—" : numberFormat.format(value));
const percent = (value) => (value == null ? "—" : `${decimalFormat.format(value)}%`);
const signed = (value) => (value === 0 ? "0" : `${value > 0 ? "+" : "−"}${number(Math.abs(value))}`);
const yearRange = (values) => (values.length === 1 ? `${values[0]}년` : `${values[0]}–${values.at(-1)}`);
const rowFor = (year, code) => lookup.get(recordKey(year, code));
const national = (year) => rowFor(year, "00");
const fullName = (code) => regions.get(code).name;
const mapScalePm = [
  { max: 14, label: "≤14", color: "#b0dacf" },
  { max: 15, label: "15", color: "#7abcae" },
  { max: 17, label: "16–17", color: "#f1d49d" },
  { max: 20, label: "18–20", color: "#e9ac72" },
  { max: 25, label: "21–25", color: "#ce7e58" },
  { max: Infinity, label: "≥26", color: "#a94e33" },
];
const mapScaleDays = [
  { max: 5, label: "≤5", color: "#d4e9e2" },
  { max: 10, label: "6–10", color: "#a3cec0" },
  { max: 15, label: "11–15", color: "#75ac9d" },
  { max: 20, label: "16–20", color: "#458c79" },
  { max: Infinity, label: "≥21", color: "#246550" },
];
const missingColor = "#dce3e1";
const areaNames = new Intl.Collator("ko");
const indexUnits = { [pm25Field]: "㎍/㎥", [dayField]: "일" };

function recordKey(year, code) {
  return `${year}:${code}`;
}

function regionalRows(year) {
  return byYear.get(year).filter((row) => row.region_code !== "00");
}

function compareNumbers(key, direction = "descending") {
  return (a, b) => {
    const valueA = a[key];
    const valueB = b[key];
    if (valueA == null) return valueB == null ? 0 : 1;
    if (valueB == null) return -1;
    return direction === "ascending" ? valueA - valueB : valueB - valueA;
  };
}

function intervalColor(value, scale) {
  return value == null ? missingColor : scale.find((entry) => value <= entry.max).color;
}

function options(select, choices, current) {
  select.replaceChildren(...choices.map(([value, label]) => new Option(label, value)));
  select.value = current;
}

function yearOptions(select, choices, current, includeAll = false) {
  const values = [...choices].reverse().map((year) => [year, `${year}년`]);
  if (includeAll) values.unshift(["all", "전체 연도"]);
  options(select, values, current);
}

function swatch(color, label) {
  return `<span class="legend-item"><i class="swatch" style="background:${color}" aria-hidden="true"></i>${label}</span>`;
}

function stat(label, value, unit, hint) {
  return `<article class="stat"><p class="metric">${label}</p><p class="value">${value}<small>${unit}</small></p><p class="hint">${hint}</p></article>`;
}

function highBoth(record, field, share) {
  return record[pm25Field] != null && record[field] != null
    && record[pm25Field] > reference && record[field] >= share;
}

function renderOverview() {
  const year = state.overviewYear;
  const rows = regionalRows(year);
  const dayAvailable = daysYears.includes(year);
  const dayOption = Array.from(byId("map-metric").options).find((option) => option.value === dayField);
  dayOption.disabled = !dayAvailable;
  dayOption.textContent = dayAvailable ? "나쁨 이상 일수" : `나쁨 이상 일수 (${yearRange(daysYears)} 자료)`;
  if (!dayAvailable) state.mapMetric = pm25Field;
  byId("map-metric").value = state.mapMetric;

  const means = rows.map((row) => row[pm25Field]).filter((value) => value != null);
  const highest = Math.max(...means);
  const leaders = rows.filter((row) => row[pm25Field] === highest).map((row) => row.region);
  const above = means.filter((value) => value > reference);
  const difference = national(year - 1) ? national(year)[pm25Field] - national(year - 1)[pm25Field] : null;
  const both = rows.filter((row) => row.both_pm25_and_older === 1);

  const fourth = ageYears.includes(year)
    ? stat("농도와 고령인구 비중 모두 높음", both.length, "곳", both.map((row) => row.region).join(" · ") || "해당 시도 없음")
    : stat("시도별 연평균 농도 격차", highest - Math.min(...means), "㎍/㎥", "시도별 최고값과 최저값의 차이");
  byId("overview-stats").innerHTML = [
    stat("전국 PM₂.₅ 연평균", number(national(year)[pm25Field]), "㎍/㎥",
      difference == null ? "전국 인구가중 평균" : `전년 대비 ${signed(difference)}㎍/㎥ · 인구가중`),
    stat("가장 높은 시도", number(highest), "㎍/㎥", leaders.join(" · ")),
    stat("현행 연평균 기준선 초과", `${above.length} / ${means.length}`, "곳", `${reference}㎍/㎥ 초과 · 자료가 있는 시도 기준`),
    fourth,
  ].join("");

  renderMap(year, rows, state.mapMetric);
  renderRanks(year, rows, state.mapMetric);
  byId("overview-note").textContent = dayAvailable
    ? "나쁨 이상 일수는 일평균 36㎍/㎥ 이상인 날을 센 값입니다. 연평균 비교에는 현행 기준선 15㎍/㎥를 적용합니다."
    : `나쁨 이상 일수는 ${yearRange(daysYears)} 자료를 제공합니다. 연평균 비교에는 현행 기준선 15㎍/㎥를 적용합니다.`;
}

function renderMap(year, rows, metric) {
  const scale = metric === pm25Field ? mapScalePm : mapScaleDays;
  const unit = indexUnits[metric];
  const values = new Map(rows.map((row) => [row.region_code, row[metric]]));
  const isCallout = ({ anchor, label }) => anchor[0] !== label[0] || anchor[1] !== label[1];
  const shapes = [...dataset.geography.features].sort((a, b) => Number(isCallout(a)) - Number(isCallout(b)));
  const groups = shapes.map(({ id, path, anchor, label }) => {
    const region = regions.get(id);
    const value = values.get(id);
    const title = `${region.name} ${value == null ? "자료 없음" : `${number(value)}${unit}`}`;
    const inside = anchor[0] === label[0] && anchor[1] === label[1];
    const labelElement = inside
      ? `<text class="map-label-in" x="${label[0]}" y="${label[1]}" text-anchor="middle" dominant-baseline="central">${region.short}</text>`
      : `<line class="map-leader" x1="${anchor[0]}" y1="${anchor[1]}" x2="${label[0]}" y2="${label[1]}"/>
         <circle class="map-anchor" cx="${anchor[0]}" cy="${anchor[1]}" r="2.6"/>
         <rect class="map-label-out" x="${label[0] - 17}" y="${label[1] - 9}" width="34" height="18" rx="5"/>
         <text x="${label[0]}" y="${label[1]}" text-anchor="middle" dominant-baseline="central">${region.short}</text>`;
    return `<g class="map-region" data-region="${id}" role="button" tabindex="0" aria-label="${title}" aria-pressed="${state.region === id}">
      <title>${title}</title><path d="${path}" fill="${intervalColor(value, scale)}" fill-rule="evenodd"/>${labelElement}</g>`;
  });
  byId("province-map").innerHTML = `<svg viewBox="${dataset.geography.viewBox}" role="group" aria-label="${year}년 전국 시도별 대기질 지도">${groups.join("")}</svg>`;
  byId("map-caption").textContent = `${year}년 · 단위 ${unit}`;
  byId("map-legend").innerHTML = scale.map((entry) => swatch(entry.color, entry.label)).join("")
    + (rows.some((row) => row[metric] == null) ? swatch(missingColor, "자료 없음") : "");
}

function renderRanks(year, rows, metric) {
  const pmMode = metric === pm25Field;
  const unit = indexUnits[metric];
  const ordered = [...rows].sort(compareNumbers(metric));
  const maximum = Math.ceil(Math.max(pmMode ? reference : 5, ...ordered.map((row) => row[metric] ?? 0)) / 5) * 5;
  byId("rank-caption").textContent = pmMode
    ? `연평균 농도(㎍/㎥) · 막대의 점선은 ${reference}㎍/㎥`
    : "일평균 36㎍/㎥ 이상인 날(일)";
  byId("ranking-bars").innerHTML = ordered.map((row) => {
    const value = row[metric];
    const rank = value == null ? "—" : ordered.findIndex((item) => item[metric] === value) + 1;
    const color = intervalColor(value, pmMode ? mapScalePm : mapScaleDays);
    const label = `${fullName(row.region_code)} ${value == null ? "자료 없음" : `${number(value)}${unit}`}`;
    return `<button type="button" class="rank-row" data-region="${row.region_code}" aria-label="${label}" aria-pressed="${state.region === row.region_code}">
      <span class="rank-no">${rank}</span><span class="rank-name">${row.region}</span>
      <span class="bar-track" aria-hidden="true"><i class="bar-fill" style="--bar-color:${color};--value-width:${(value ?? 0) / maximum * 100}%"></i>
      ${pmMode ? `<i class="bar-guide" style="--guide:${reference / maximum * 100}%"></i>` : ""}</span>
      <span class="rank-value">${number(value)}</span></button>`;
  }).join("");
  const row = rowFor(year, state.region);
  const yearAgo = rowFor(year - 1, state.region);
  const change = row[pm25Field] != null && yearAgo?.[pm25Field] != null
    ? ` · 전년 대비 ${signed(row[pm25Field] - yearAgo[pm25Field])}㎍/㎥` : "";
  const days = row[dayField] == null ? "" : ` · 나쁨 이상 ${number(row[dayField])}일`;
  byId("map-detail").innerHTML = `<strong>${fullName(state.region)}</strong><span>PM₂.₅ ${row[pm25Field] == null ? "자료 없음" : `${number(row[pm25Field])}㎍/㎥`}${change}${days}</span>`;
}

function gridLine(x1, y1, x2, y2, className = "plot-grid") {
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${className}"/>`;
}

function axisLabel(x, y, label, anchor = "middle", className = "axis-label") {
  return `<text class="${className}" x="${x}" y="${y}" text-anchor="${anchor}">${label}</text>`;
}

function plotArea(x0, y0, width, height, xMin, xMax, yMin, yMax) {
  return {
    x: (value) => x0 + (value - xMin) / (xMax - xMin) * width,
    y: (value) => y0 + (yMax - value) / (yMax - yMin) * height,
  };
}

function renderTrends() {
  const series = [
    { code: "00", color: "#154e44", name: "전국 인구가중" },
    { code: state.trendFirst, color: "#b15a2f", name: fullName(state.trendFirst) },
  ];
  if (state.trendSecond && state.trendSecond !== state.trendFirst) {
    series.push({ code: state.trendSecond, color: "#5366a1", name: fullName(state.trendSecond) });
  }
  const seriesRows = series.map((line) => ({ ...line, rows: years.map((year) => rowFor(year, line.code)) }));
  const maxPm = Math.max(...seriesRows.flatMap((line) => line.rows.map((row) => row[pm25Field] ?? 0)));
  const xMin = years[0];
  const xMax = years.at(-1);
  const yMax = Math.max(30, Math.ceil((maxPm + 1) / 5) * 5);
  const { x, y } = plotArea(53, 20, 823, 229, xMin, xMax, 0, yMax);
  const grid = Array.from({ length: yMax / 5 + 1 }, (_, i) => i * 5)
    .map((tick) => gridLine(x(xMin), y(tick), x(xMax), y(tick)) + axisLabel(42, y(tick) + 4, tick, "end")).join("");
  const labels = years.map((year) => axisLabel(x(year), y(0) + 22, year)).join("");
  const paths = seriesRows.map(({ rows, color, name }) => {
    let liftPen = true;
    const commands = [];
    const dots = [];
    for (const row of rows) {
      const value = row[pm25Field];
      if (value == null) {
        liftPen = true;
        continue;
      }
      const cx = x(row.year).toFixed(1);
      const cy = y(value).toFixed(1);
      commands.push(`${liftPen ? "M" : "L"}${cx},${cy}`);
      liftPen = false;
      dots.push(`<circle cx="${cx}" cy="${cy}" r="4" fill="${color}" stroke="#fff" stroke-width="1.5"><title>${name} ${row.year}년 ${number(value)}㎍/㎥</title></circle>`);
    }
    return `<path d="${commands.join(" ")}" fill="none" stroke="${color}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>${dots.join("")}`;
  }).join("");

  byId("trend-legend").innerHTML = series.map((line) => swatch(line.color, line.name)).join("");
  byId("trend-chart").innerHTML = `<svg class="trend-svg" viewBox="0 0 907 285" role="img" aria-label="선택 시도 두 곳과 전국의 초미세먼지 추이">
    ${grid}${gridLine(x(xMin), y(reference), x(xMax), y(reference), "plot-reference")}${labels}${paths}</svg>`;
  byId("trend-summary").innerHTML = seriesRows.map(({ rows, name }) => {
    const available = rows.filter((row) => row[pm25Field] != null);
    const first = available[0];
    const last = available.at(-1);
    return `<div><span>${name}</span><strong>${number(first[pm25Field])} → ${number(last[pm25Field])}㎍/㎥</strong><span>${first.year}~${last.year}년 변화 ${signed(last[pm25Field] - first[pm25Field])}㎍/㎥</span></div>`;
  }).join("");
}

function renderHeatTable() {
  const header = `<thead><tr><th scope="col">시도</th>${years.map((year) => `<th scope="col" class="heat-number">${year}</th>`).join("")}</tr></thead>`;
  const body = dataset.regions.map(({ code, short }) => {
    const cells = years.map((year) => {
      const value = rowFor(year, code)[pm25Field];
      const color = intervalColor(value, mapScalePm);
      return `<td class="heat-number" style="background:${color};color:${value != null && value >= 26 ? "#fff" : "#182e29"}">${number(value)}</td>`;
    }).join("");
    return `<tr class="${code === "00" ? "national" : ""}"><th scope="row">${short}</th>${cells}</tr>`;
  }).join("");
  byId("heat-table").innerHTML = `<table>${header}<tbody>${body}</tbody></table>`;
}

function renderHealth() {
  const year = state.healthYear;
  const field = state.ageMetric;
  const age = ageOptions[field];
  const baseline = national(year)[field];
  const rows = regionalRows(year);
  const joint = rows.filter((row) => highBoth(row, field, baseline));
  const ordered = [...joint].sort(compareNumbers(field));
  const current = rowFor(year, state.region);
  const jointLabel = joint.length === 0 ? "해당 시도 없음" : `${joint.length}개 시도`;
  byId("health-rule").textContent = `PM₂.₅ 연평균 ${reference}㎍/㎥ 초과 및 ${age.title} 비중이 같은 해 전국 ${percent(baseline)} 이상`;
  byId("candidate-list").innerHTML = `<p class="candidate-summary">${jointLabel}</p>` + ordered.map((row) =>
    `<button class="candidate-row" type="button" data-region="${row.region_code}" aria-pressed="${state.region === row.region_code}">
      <strong>${fullName(row.region_code)}</strong><span>${number(row[pm25Field])}㎍/㎥ · ${percent(row[field])}</span></button>`
  ).join("");
  byId("health-detail").innerHTML = `<strong>${fullName(state.region)}</strong><span>PM₂.₅ ${number(current[pm25Field])}㎍/㎥ · ${age.title} ${percent(current[field])} (${number(current[age.size])}천 명)</span>`;
  byId("scatter-legend").innerHTML = swatch("#b56437", "두 기준 충족") + swatch("#368778", "시도") + swatch("#fff3df", "두 기준 충족 구간");
  renderScatter(rows, field, baseline, age);
  renderHealthTable(year, rows, field, baseline);
}

function renderScatter(rows, field, baseline, age) {
  const available = rows.filter((row) => row[pm25Field] != null && row[field] != null);
  const airValues = available.map((row) => row[pm25Field]);
  const shares = available.map((row) => row[field]);
  const xMin = Math.floor((Math.min(reference, ...airValues) - 1) / 2) * 2;
  const xMax = Math.ceil((Math.max(reference, ...airValues) + 1) / 2) * 2;
  const yStep = age.tick;
  const yMin = Math.max(0, Math.floor((Math.min(baseline, ...shares) - 1) / yStep) * yStep);
  const yMax = Math.ceil((Math.max(baseline, ...shares) + 1) / yStep) * yStep;
  const { x, y } = plotArea(55, 28, 516, 248, xMin, xMax, yMin, yMax);
  const gridY = Array.from({ length: (yMax - yMin) / yStep + 1 }, (_, i) => yMin + i * yStep)
    .map((tick) => gridLine(x(xMin), y(tick), x(xMax), y(tick)) + axisLabel(45, y(tick) + 4, tick, "end")).join("");
  const gridX = Array.from({ length: (xMax - xMin) / 2 + 1 }, (_, i) => xMin + i * 2)
    .map((tick) => axisLabel(x(tick), y(yMin) + 18, tick)).join("");
  const grid = `<rect class="plot-highlight" x="${x(reference)}" y="${y(yMax)}" width="${x(xMax) - x(reference)}" height="${y(baseline) - y(yMax)}"/>
    ${gridY}${gridX}${gridLine(x(xMin), y(yMin), x(xMax), y(yMin), "plot-axis")}
    ${gridLine(x(xMin), y(yMin), x(xMin), y(yMax), "plot-axis")}
    ${gridLine(x(reference), y(yMin), x(reference), y(yMax), "plot-reference")}
    ${gridLine(x(xMin), y(baseline), x(xMax), y(baseline), "plot-reference")}`;
  const points = available.map((row) => {
    const cx = x(row[pm25Field]);
    const cy = y(row[field]);
    const flagged = highBoth(row, field, baseline);
    const selected = row.region_code === state.region;
    const title = `${fullName(row.region_code)} PM₂.₅ ${number(row[pm25Field])}㎍/㎥, ${age.title} ${percent(row[field])}`;
    return `<g class="scatter-point" data-region="${row.region_code}" role="button" tabindex="0" aria-label="${title}" aria-pressed="${selected}">
      <title>${title}</title>
      <circle cx="${cx}" cy="${cy}" r="${selected ? 7.5 : 6.2}" fill="${flagged ? "#b56437" : "#368778"}"/>
      ${flagged || selected ? `<text x="${cx + 8}" y="${cy - 7}" class="scatter-label">${row.region}</text>` : ""}</g>`;
  }).join("");
  byId("scatter-chart").innerHTML = `<svg class="scatter-svg" viewBox="0 0 605 325" role="group" aria-label="시도별 PM₂.₅ 농도와 ${age.title} 인구 비중 산점도">
    ${grid}${axisLabel(55, 16, `${age.title} 비중 (%)`, "start", "axis-title")}${axisLabel(313, 318, "PM₂.₅ 연평균 (㎍/㎥)", "middle", "axis-title")}${points}</svg>`;
}

function renderHealthTable(year, rows, field, baseline) {
  const header = `<thead><tr><th scope="col">시도</th><th scope="col" class="number">PM₂.₅ (㎍/㎥)</th>
    <th scope="col" class="number">65세 이상 (%)</th><th scope="col" class="number">0~14세 (%)</th>
    <th scope="col" class="number">65세 이상 (천 명)</th><th scope="col" class="number">0~14세 (천 명)</th><th scope="col">두 기준</th></tr></thead>`;
  const tableRows = [national(year), ...[...rows].sort(compareNumbers(field))];
  const body = tableRows.map((row) => {
    const flagged = row.region_code !== "00" && highBoth(row, field, baseline);
    const rowClass = row.region_code === "00" ? "national" : row.region_code === state.region ? "selected" : "";
    return `<tr class="${rowClass}"><th scope="row">${row.region}</th>
      <td class="number">${number(row[pm25Field])}</td>
      <td class="number">${percent(row.age_65_plus_pct)}</td><td class="number">${percent(row.age_0_14_pct)}</td>
      <td class="number">${number(row.age_65_plus_thousand)}</td><td class="number">${number(row.age_0_14_thousand)}</td>
      <td class="${flagged ? "flag" : ""}">${flagged ? "충족" : "—"}</td></tr>`;
  }).join("");
  byId("health-table-caption").textContent = `${year}년 · 연령대별 인구는 인구주택총조사 공표값`;
  byId("health-table").innerHTML = `<table>${header}<tbody>${body}</tbody></table>`;
}

function filteredData() {
  const { key, direction } = state.sort;
  const yearRows = state.dataYear === "all" ? records : byYear.get(state.dataYear);
  const search = state.query.trim().replace(/\s/g, "");
  const matching = yearRows.filter((row) => !search || fullName(row.region_code).includes(search) || row.region.includes(search));
  const byValue = key === "region"
    ? (a, b) => areaNames.compare(a.region, b.region) * (direction === "ascending" ? 1 : -1)
    : compareNumbers(key, direction);
  return matching.sort((a, b) => byValue(a, b) || b.year - a.year || areaNames.compare(a.region, b.region));
}

function renderData() {
  const selected = filteredData();
  byId("panel-body").innerHTML = selected.map((row) => `
    <tr class="${row.region_code === "00" ? "national" : ""}"><td>${row.year}</td><th scope="row">${row.region}</th>
    <td class="number">${number(row[pm25Field])}</td><td class="number">${number(row[dayField])}</td>
    <td class="number">${percent(row.age_65_plus_pct)}</td><td class="number">${percent(row.age_0_14_pct)}</td>
    <td class="number">${number(row.age_65_plus_thousand)}</td><td class="number">${number(row.age_0_14_thousand)}</td></tr>`
  ).join("") || '<tr><td colspan="8">검색에 맞는 시도가 없습니다.</td></tr>';
  byId("table-count").textContent = `${selected.length}행 · 전국 인구가중 농도와 시도별 수치 포함`;
  byId("download-filtered").disabled = selected.length === 0;
  for (const button of byId("panel-table").querySelectorAll("[data-sort]")) {
    const cell = button.closest("th");
    if (button.dataset.sort === state.sort.key) cell.setAttribute("aria-sort", state.sort.direction);
    else cell.removeAttribute("aria-sort");
  }
}

function download(name, contents) {
  const url = URL.createObjectURL(new Blob(["\uFEFF", contents], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function selectRegion(code) {
  state.region = code;
  if (state.view === "overview") {
    renderOverview();
    state.trendFirst = code;
    recomputeTrendOptions();
  } else if (state.view === "health") {
    renderHealth();
  }
}

function bindRegionButtons(element) {
  element.addEventListener("click", (event) => {
    const button = event.target.closest("[data-region]");
    if (!button) return;
    const activeBefore = document.activeElement === button;
    const code = button.dataset.region;
    selectRegion(code);
    if (activeBefore) element.querySelector(`[data-region="${code}"]`)?.focus({ preventScroll: true });
  });
  element.addEventListener("keydown", (event) => {
    const button = event.target.closest('g[data-region]');
    if (button && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    }
  });
}

const controllers = {
  overview: renderOverview,
  live: renderLiveArchive,
  trends: renderTrends,
  health: renderHealth,
  data: renderData,
};
const tabs = [...document.querySelectorAll('[role="tab"]')];

function showTab(name, focus = false) {
  if (!Object.hasOwn(controllers, name)) name = "overview";
  state.view = name;
  for (const tab of tabs) {
    const id = tab.getAttribute("aria-controls");
    const active = id === name;
    byId(id).hidden = !active;
    tab.setAttribute("aria-selected", active);
    tab.tabIndex = active ? 0 : -1;
    if (active && focus) tab.focus();
  }
  controllers[name]();
  if (location.hash !== `#${name}`) history.replaceState(null, "", `#${name}`);
}

function onChange(id, handle) {
  byId(id).addEventListener("change", (event) => handle(event.target.value));
}

function recomputeTrendOptions() {
  if (state.trendFirst === state.trendSecond) state.trendSecond = "";
  options(byId("trend-first"), provinceList.map(({ code, name }) => [code, name]), state.trendFirst);
  options(byId("trend-second"), [
    ["", "선택 안 함"],
    ...provinceList.filter(({ code }) => code !== state.trendFirst).map(({ code, name }) => [code, name]),
  ], state.trendSecond);
}

function init() {
  byId("coverage-air").textContent = yearRange(years);
  byId("coverage-age").textContent = yearRange(ageYears);
  yearOptions(byId("overview-year"), years, state.overviewYear);
  yearOptions(byId("health-year"), ageYears, state.healthYear);
  yearOptions(byId("data-year"), years, state.dataYear, true);
  recomputeTrendOptions();
  renderHeatTable();

  onChange("overview-year", (value) => { state.overviewYear = Number(value); renderOverview(); });
  onChange("map-metric", (value) => { state.mapMetric = value; renderOverview(); });
  onChange("trend-first", (value) => { state.trendFirst = value; recomputeTrendOptions(); renderTrends(); });
  onChange("trend-second", (value) => { state.trendSecond = value; renderTrends(); });
  onChange("health-year", (value) => { state.healthYear = Number(value); renderHealth(); });
  onChange("health-age", (value) => { state.ageMetric = value; renderHealth(); });
  onChange("data-year", (value) => { state.dataYear = value === "all" ? value : Number(value); renderData(); });

  for (const id of ["province-map", "ranking-bars", "scatter-chart", "candidate-list"]) {
    bindRegionButtons(byId(id));
  }
  byId("data-region").addEventListener("input", (event) => { state.query = event.target.value; renderData(); });
  for (const button of byId("panel-table").querySelectorAll("[data-sort]")) {
    button.addEventListener("click", () => {
      const key = button.dataset.sort;
      const direction = state.sort.key === key && state.sort.direction === "descending"
        ? "ascending" : key === "region" && state.sort.key !== key ? "ascending" : "descending";
      state.sort = { key, direction };
      renderData();
    });
  }
  for (const button of document.querySelectorAll("[data-download]")) {
    button.addEventListener("click", () => download(button.dataset.download, dataset.downloads[button.dataset.download]));
  }
  byId("download-filtered").addEventListener("click", () => {
    const lines = filteredData().map((row) => dataset.fields.map((field) => row[field] ?? "").join(","));
    download("regional_panel_filtered.csv", [dataset.fields.join(","), ...lines, ""].join("\n"));
  });
  for (const [index, tab] of tabs.entries()) {
    tab.addEventListener("click", () => showTab(tab.getAttribute("aria-controls")));
    tab.addEventListener("keydown", (event) => {
      const move = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 };
      if (!Object.hasOwn(move, event.key)) return;
      event.preventDefault();
      const next = tabs[(move[event.key] + tabs.length) % tabs.length];
      showTab(next.getAttribute("aria-controls"), true);
    });
  }
  initLiveArchive();
  window.addEventListener("hashchange", () => showTab(location.hash.slice(1)));
  showTab(location.hash.slice(1));
}

