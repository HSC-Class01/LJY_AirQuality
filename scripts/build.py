"""Build the portable dashboard and the analysis CSV from the versioned inputs."""

import csv
import io
import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
SOURCE = ROOT / "src"
PM25_REFERENCE = 15
PANEL_FIELDS = (
    "year",
    "region_code",
    "region",
    "pm25_ug_m3",
    "pm25_bad_days",
    "age_0_14_pct",
    "age_65_plus_pct",
    "age_0_14_thousand",
    "age_15_64_thousand",
    "age_65_plus_thousand",
    "age_15_64_pct",
    "both_pm25_and_older",
)
INPUT_FILES = ("annual_pm25.csv", "pm25_bad_days.csv", "census_age.csv")


def read_table(name, labels, integer_fields, decimal_fields=()):
    table = {}
    with (DATA / name).open(encoding="utf-8", newline="") as source:
        for row in csv.DictReader(source):
            code = row["region_code"]
            if row["region"] != labels.get(code):
                raise ValueError(f"{name}: unknown region or mismatched label {code}")
            key = (int(row["year"]), code)
            if key in table:
                raise ValueError(f"{name}: duplicate row {key}")
            values = {}
            for field in integer_fields:
                values[field] = int(row[field]) if row[field] else None
            for field in decimal_fields:
                values[field] = float(row[field]) if row[field] else None
            table[key] = values
    return table


def write_csv(rows):
    output = io.StringIO(newline="")
    writer = csv.DictWriter(output, PANEL_FIELDS, lineterminator="\n")
    writer.writeheader()
    writer.writerows(rows)
    csv_text = output.getvalue()
    (DATA / "regional_panel.csv").write_text(csv_text, encoding="utf-8")
    return csv_text


def build():
    regions = json.loads((DATA / "regions.json").read_text(encoding="utf-8"))
    geography = json.loads((DATA / "province_map.json").read_text(encoding="utf-8"))
    labels = {region["code"]: region["short"] for region in regions}
    map_codes = [feature["id"] for feature in geography["features"]]
    regional_codes = set(labels) - {"00"}
    if len(regional_codes) != 17 or set(map_codes) != regional_codes or len(map_codes) != 17:
        raise ValueError("The region list and the 17 map features must match.")

    pm25 = read_table(INPUT_FILES[0], labels, ("pm25_ug_m3",))
    days = read_table(INPUT_FILES[1], labels, ("pm25_bad_days",))
    ages = read_table(
        INPUT_FILES[2],
        labels,
        ("age_0_14_thousand", "age_15_64_thousand", "age_65_plus_thousand"),
        ("age_0_14_pct", "age_15_64_pct", "age_65_plus_pct"),
    )
    years = sorted({year for year, _ in pm25})
    days_years = sorted({year for year, _ in days})
    age_years = sorted({year for year, _ in ages})
    for table, table_years, codes in (
        (pm25, years, set(labels)),
        (days, days_years, regional_codes),
        (ages, age_years, set(labels)),
    ):
        if set(table) != {(year, code) for year in table_years for code in codes}:
            raise ValueError("A source table has an incomplete region/year grid.")
        if not set(table).issubset(pm25):
            raise ValueError("A source row cannot be joined to the annual PM2.5 series.")

    rows = []
    for year in years:
        national_older = ages.get((year, "00"), {}).get("age_65_plus_pct")
        for code, name in labels.items():
            key = year, code
            pm = pm25[key]["pm25_ug_m3"]
            older = ages.get(key, {}).get("age_65_plus_pct")
            both = None
            if code != "00" and None not in (pm, older, national_older):
                both = int(pm > PM25_REFERENCE and older >= national_older)
            rows.append({
                "year": year,
                "region_code": code,
                "region": name,
                **pm25[key],
                **days.get(key, {}),
                **ages.get(key, {}),
                "both_pm25_and_older": both,
            })

    csv_text = write_csv(rows)
    downloads = {name: (DATA / name).read_text(encoding="utf-8") for name in INPUT_FILES}
    downloads["regional_panel.csv"] = csv_text
    payload = {
        "years": years,
        "daysYears": days_years,
        "ageYears": age_years,
        "pm25Reference": PM25_REFERENCE,
        "regions": regions,
        "geography": geography,
        "fields": PANEL_FIELDS,
        "rows": [[row.get(field) for field in PANEL_FIELDS] for row in rows],
        "downloads": downloads,
    }
    serialized = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).replace(
        "<", "\\u003c"
    )
    page = (SOURCE / "page.html").read_text(encoding="utf-8")
    for marker, source in {
        "@@STYLE@@": (SOURCE / "dashboard.css").read_text(encoding="utf-8"),
        "@@PAYLOAD@@": serialized,
        "@@SCRIPT@@": "\n".join(
            (SOURCE / name).read_text(encoding="utf-8")
            for name in ("dashboard.js", "live.js")
        ) + "\ninit();",
    }.items():
        page = page.replace(marker, source)
    (ROOT / "index.html").write_text(page, encoding="utf-8")


if __name__ == "__main__":
    build()
