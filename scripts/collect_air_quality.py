"""Archive a snapshot of AirKorea provincial PM2.5 hourly means."""

import argparse
import csv
import json
import os
import re
import time
from datetime import datetime, timedelta
from decimal import Decimal, InvalidOperation
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import unquote, urlencode
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo


KST = ZoneInfo("Asia/Seoul")
ARCHIVE = Path(__file__).resolve().parents[1] / "data" / "live"
SOURCE = "https://www.data.go.kr/data/15073855/openapi.do"
ENDPOINT = "https://apis.data.go.kr/B552584/ArpltnStatsSvc/getCtprvnMesureLIst"
REGULAR_HOURS = (7, 13, 17)
FIRST_REGULAR_SLOT = datetime(2026, 12, 25, 7, tzinfo=KST)
RECOVERY_LOOKBACK = timedelta(hours=24)
# The workflow uses UTC at :00 and makes one retry at :12 for the same KST slot.
SCHEDULE_HOURS = {
    f"{minute} {(hour - 9) % 24} * * *": hour
    for minute in (0, 12)
    for hour in REGULAR_HOURS
}
MAX_MEASUREMENT_LAG = timedelta(hours=3)
FIELDS = (
    "slot_kst", "observed_at_kst", "collected_at_kst", "collection_type",
    "region_key", "region", "pm25_ug_m3",
)
REGIONS = {
    "seoul": "서울", "busan": "부산", "daegu": "대구", "incheon": "인천",
    "gwangju": "광주", "daejeon": "대전", "ulsan": "울산", "sejong": "세종",
    "gyeonggi": "경기", "gangwon": "강원", "chungbuk": "충북", "chungnam": "충남",
    "jeonbuk": "전북", "jeonnam": "전남", "gyeongbuk": "경북", "gyeongnam": "경남",
    "jeju": "제주",
}


class CollectionError(Exception):
    """An error that can be reported without including any request credentials."""


class ObservationUnavailable(CollectionError):
    """The source did not publish an eligible observation for this slot."""


def as_kst(value):
    if not isinstance(value, str):
        raise ValueError("A measurement timestamp must be text.")
    value = value.strip()
    # AirKorea can label the end of a day as 24:00.
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}[T ]24:00(?::00)?", value):
        return (datetime.fromisoformat(value[:10]) + timedelta(days=1)).replace(tzinfo=KST)
    timestamp = datetime.fromisoformat(value.replace("Z", "+00:00"))
    return timestamp.replace(tzinfo=KST) if timestamp.tzinfo is None else timestamp.astimezone(KST)


def get_slot(schedule, run_created_at, now):
    if not schedule:
        return now.replace(second=0, microsecond=0)
    hour = SCHEDULE_HOURS.get(schedule)
    if hour is None or not run_created_at:
        raise CollectionError("예약 실행에는 설정된 cron과 원래 실행 생성 시각이 필요합니다.")
    created = as_kst(run_created_at)
    slot = created.replace(hour=hour, minute=0, second=0, microsecond=0)
    return slot if created >= slot else slot - timedelta(days=1)


def request_items(key):
    query = urlencode({
        "serviceKey": unquote(key),
        "returnType": "json",
        "pageNo": 1,
        "numOfRows": 48,
        "itemCode": "PM25",
        "dataGubun": "HOUR",
        "searchCondition": "WEEK",
    })
    request = Request(
        f"{ENDPOINT}?{query}",
        headers={"User-Agent": "HSC-Class01-AirQuality/1.0", "Accept": "application/json"},
    )
    for attempt in range(3):
        try:
            with urlopen(request, timeout=25) as response:
                payload = response.read(1_000_001)
            break
        except HTTPError as error:
            if error.code not in (429, 500, 502, 503, 504) or attempt == 2:
                raise CollectionError(f"에어코리아 HTTP 응답 오류 {error.code}") from None
        except (URLError, OSError):
            if attempt == 2:
                raise CollectionError("에어코리아 API에 접속할 수 없습니다.") from None
        time.sleep(4 * (attempt + 1))

    try:
        document = json.loads(payload)
        response = document["response"]
        result = str(response["header"]["resultCode"])
    except (ValueError, KeyError, TypeError):
        code = re.search(rb"<returnReasonCode>(\d{1,3})</returnReasonCode>", payload)
        if code:
            raise CollectionError(f"공공데이터포털 오류 코드 {code[1].decode('ascii')}") from None
        raise CollectionError("에어코리아 응답이 예상한 형식과 다릅니다.") from None
    if result not in ("0", "00"):
        label = result if re.fullmatch(r"\d{1,3}", result) else "확인할 수 없음"
        raise CollectionError(f"에어코리아 API 오류 코드 {label}")
    body = response.get("body")
    items = body.get("items") if isinstance(body, dict) else None
    if isinstance(items, dict):
        items = items.get("item")
    if not isinstance(items, list) or not items:
        raise CollectionError("에어코리아 API에서 시간평균 관측을 반환하지 않았습니다.")
    return items


def parse_concentration(value):
    if value is None:
        return ""
    reading = str(value).strip()
    if reading in ("", "-", "—", "-999"):
        return ""
    try:
        amount = Decimal(reading)
    except InvalidOperation:
        raise CollectionError("초미세먼지 농도가 숫자 형식이 아닙니다.") from None
    if not amount.is_finite() or amount < 0:
        raise CollectionError("초미세먼지 농도의 범위를 확인해야 합니다.")
    return format(amount, "f")


def sample_for_cutoff(items, cutoff, *, max_lag=MAX_MEASUREMENT_LAG):
    readings = {}
    timestamps = []
    codes = set()
    kinds = set()
    for item in items:
        if not isinstance(item, dict):
            continue
        code = re.sub(r"[\s.\-]", "", str(item.get("itemCode") or "").upper())
        kind = re.sub(r"\s", "", str(item.get("dataGubun") or "").upper())
        if re.fullmatch(r"[A-Z0-9가-힣]{1,16}", code):
            codes.add(code)
        if re.fullmatch(r"[A-Z0-9가-힣]{1,16}", kind):
            kinds.add(kind)
        raw_stamp = item.get("dataTime")
        if not isinstance(raw_stamp, str) or not re.match(r"^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}", raw_stamp.strip()):
            continue
        try:
            stamp = as_kst(raw_stamp)
        except ValueError:
            continue
        timestamps.append(stamp)
        if code not in ("", "PM25"):
            continue
        # The live HOUR endpoint returns the numeric category 1.
        if kind not in ("", "1", "HOUR", "HOURLY", "시간", "시간평균", "시간평균값", "1시간", "1시간평균"):
            continue
        if cutoff - max_lag <= stamp <= cutoff:
            if stamp in readings and readings[stamp] != item:
                raise CollectionError("같은 측정시각에 서로 다른 시도별 값이 반환됐습니다.")
            readings[stamp] = item
    if not readings:
        response_range = f"{min(timestamps):%Y-%m-%d %H:%M}~{max(timestamps):%Y-%m-%d %H:%M}" if timestamps else "시각을 읽을 수 없음"
        raise ObservationUnavailable(
            f"수집 기준시각 {cutoff:%Y-%m-%d %H:%M}의 조회 범위에서 초미세먼지 시간평균이 없습니다. "
            f"API {len(items)}건 · 시각 범위 {response_range} KST · "
            f"항목 {', '.join(sorted(codes)) or '없음'} · 자료 구분 {', '.join(sorted(kinds)) or '없음'}"
        )
    observed = max(readings)
    item = readings[observed]
    values = [
        (key, label, parse_concentration(item[key]))
        for key, label in REGIONS.items() if key in item
    ]
    # Keep a combined region distinct if an API response publishes it explicitly.
    for key, value in item.items():
        if re.sub(r"[^a-z]", "", key.lower()) in ("jeonnamgwangju", "gwangjujeonnam"):
            values.append(("jeonnam-gwangju", "전남광주", parse_concentration(value)))
            break
    if len(values) < 15 or not any(amount != "" for _, _, amount in values):
        raise CollectionError("전국 시도별 응답이 불완전하거나 모든 값이 결측입니다.")
    return observed, values


def existing_rows(path):
    if not path.exists():
        return []
    with path.open(encoding="utf-8", newline="") as source:
        reader = csv.DictReader(source)
        if tuple(reader.fieldnames or ()) != FIELDS:
            raise CollectionError(f"{path.name}의 열 구성이 일치하지 않습니다.")
        return list(reader)


def write_month(path, rows):
    temporary = path.with_suffix(".tmp")
    with temporary.open("w", encoding="utf-8", newline="") as output:
        writer = csv.DictWriter(output, fieldnames=FIELDS, lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
    temporary.replace(path)


def write_manifest(directory):
    monthly = []
    for path in sorted(directory.glob("????-??.csv")):
        rows = existing_rows(path)
        if not rows:
            continue
        slots = {row["slot_kst"] for row in rows}
        monthly.append({
            "month": path.stem,
            "rows": len(rows),
            "last_slot_kst": max(slots),
        })
    manifest = {"schema_version": 1, "source": SOURCE, "months": monthly}
    temporary = directory / "manifest.tmp"
    temporary.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temporary.replace(directory / "manifest.json")


def recent_regular_slots(now):
    first = max(FIRST_REGULAR_SLOT, now - RECOVERY_LOOKBACK)
    for day in (now.date() - timedelta(days=1), now.date()):
        for hour in REGULAR_HOURS:
            slot = datetime(day.year, day.month, day.day, hour, tzinfo=KST)
            if first <= slot <= now:
                yield slot


def archive(*, schedule, run_created_at, recover_only=False):
    key = os.environ.get("AIRKOREA_SERVICE_KEY", "").strip()
    if not key:
        raise CollectionError("에어코리아 인증키가 설정되지 않았습니다.")
    now = datetime.now(KST)
    rows_by_month = {}

    def rows_for(slot):
        month = ARCHIVE / f"{slot:%Y-%m}.csv"
        if month not in rows_by_month:
            rows_by_month[month] = existing_rows(month)
        return month, rows_by_month[month]

    def recorded(slot, kind):
        _, rows = rows_for(slot)
        stamp = slot.isoformat(timespec="seconds")
        return any(row["slot_kst"] == stamp and row["collection_type"] == kind for row in rows)

    targets = []
    primary_slot = None
    if not recover_only:
        primary_slot = get_slot(schedule, run_created_at, now)
        kind = "scheduled" if schedule else "manual"
        if not recorded(primary_slot, kind):
            targets.append((primary_slot, kind, False))

    for slot in recent_regular_slots(now):
        if (not schedule or slot != primary_slot) and not recorded(slot, "scheduled"):
            targets.append((slot, "scheduled", True))
    if not targets:
        print("추가할 수집 회차가 없습니다.")
        return

    items = request_items(key)
    captured_at = datetime.now(KST).isoformat(timespec="seconds")
    changed = set()
    for slot, kind, recovering in targets:
        cutoff = now if kind == "manual" else slot
        max_lag = timedelta() if recovering else MAX_MEASUREMENT_LAG
        try:
            observed, values = sample_for_cutoff(items, cutoff, max_lag=max_lag)
        except ObservationUnavailable:
            if not recovering:
                raise
            print(f"{slot:%Y-%m-%d %H:%M} KST 보완 대상의 정시 관측값이 없습니다.")
            continue

        month, rows = rows_for(slot)
        stamp = slot.isoformat(timespec="seconds")
        for region_key, region, concentration in values:
            rows.append({
                "slot_kst": stamp,
                "observed_at_kst": observed.isoformat(timespec="seconds"),
                "collected_at_kst": captured_at,
                "collection_type": kind,
                "region_key": region_key,
                "region": region,
                "pm25_ug_m3": concentration,
            })
        changed.add(month)
        note = " (누락 회차 보완)" if recovering else ""
        print(f"{stamp} 회차 · {observed:%Y-%m-%d %H:%M} KST 관측 · {len(values)}개 지역{note}")

    if changed:
        ARCHIVE.mkdir(parents=True, exist_ok=True)
        for month in sorted(changed):
            rows = rows_by_month[month]
            rows.sort(key=lambda row: (row["slot_kst"], row["collection_type"], row["region_key"]))
            write_month(month, rows)
        write_manifest(ARCHIVE)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--schedule", default="")
    parser.add_argument("--created-at", default="")
    parser.add_argument("--recover-only", action="store_true")
    args = parser.parse_args()
    try:
        archive(schedule=args.schedule, run_created_at=args.created_at, recover_only=args.recover_only)
    except CollectionError as error:
        parser.exit(1, str(error) + "\n")


if __name__ == "__main__":
    main()
