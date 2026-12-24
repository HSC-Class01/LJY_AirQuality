# 데이터 사전 및 출처

| 파일 | 관측 단위 | 범위 | 출처 |
|---|---|---|---|
| [annual_pm25.csv](annual_pm25.csv) | 연도 × 전국/시도 | 2015~2024년, 180행. 2015년 세종 PM₂.₅ 결측 | [지표누리 시도별 초미세먼지 통계표](https://www.index.go.kr/unity/potal/eNara/sub/showStblGams3.do?freq=Y&idx_cd=8058&period=N&stts_cd=805804). 원출처 국립환경과학원 「대기환경연보」 |
| [pm25_bad_days.csv](pm25_bad_days.csv) | 연도 × 시도 | 2024년, 17행 | [국가데이터처 「국민 삶의 질 2025」 환경 편](https://mods.go.kr/boardDownload.es?bid=246&list_no=443849&seq=5#page=46)의 2024년 시도별 초미세먼지 농도 및 나쁨 이상 일수. 원출처 국립환경과학원 「대기환경연보」 |
| [census_age.csv](census_age.csv) | 연도 × 전국/시도 | 2023~2024년, 36행 | [국가데이터처 「2024년 인구주택총조사 결과」](https://mods.go.kr/boardDownload.es?bid=203&list_no=437767&seq=3) 표 9. 기준일은 각 연도 11월 1일 |
| [regional_panel.csv](regional_panel.csv) | 연도 × 전국/시도 | 2015~2024년, 180행 | 위 표를 연도와 시도 코드로 결합 |
| [regions.json](regions.json) | 전국/시도 | 2024년 분석에 사용한 시도명과 2자리 코드 | 전국 대표값에는 프로젝트 코드 `00`을 부여 |
| [province_map.json](province_map.json) | 시도 | 17개 시도 | 국가공간정보포털(V-World) 시도 경계(2023-07-29 배포). [KnellBalm/kr-admin-geojson](https://github.com/KnellBalm/kr-admin-geojson)에서 정리한 경계를 대시보드용 SVG 경로로 투영·단순화. 지도 라벨은 2024년 시도명 |

## 열과 단위

| 열 | 설명 |
|---|---|
| `year`, `region_code`, `region` | 기준연도, 문자열 2자리 지역 코드, 시도 약칭 |
| `pm25_ug_m3` | 초미세먼지 연평균 농도(㎍/㎥). 지표누리 공표값이며 전국 행은 시도별 농도의 인구가중 평균 |
| `pm25_bad_days` | 일평균 36㎍/㎥ 이상(나쁨·매우 나쁨)인 날의 수. 시도별 2024년 제공 |
| `age_0_14_pct`, `age_15_64_pct`, `age_65_plus_pct` | 등록센서스 전체 인구 대비 각 연령대 구성비(%), 공표 소수 첫째 자리 |
| `age_0_14_thousand`, `age_15_64_thousand`, `age_65_plus_thousand` | 등록센서스 연령대별 인구(천 명), 공표 단위. 반올림된 인구의 합이 공표 총인구와 다를 수 있음 |
| `both_pm25_and_older` | 초미세먼지 연평균이 15㎍/㎥를 초과하고, 65세 이상 비중이 같은 해 전국 비중 이상이면 1, 그 밖에 두 자료가 있으면 0. 전국 행 및 자료 없는 관측은 빈 값 |

CSV에서 빈칸은 미공표 또는 현재 수집 범위 밖의 값입니다. 대시보드에서 유소년을 선택하면 65세 이상 대신 0~14세의 해당 연도 전국 비중을 적용합니다. 현재 국내 PM₂.₅ 연평균 비교선 15㎍/㎥는 [환경정책기본법 시행령 별표 1](https://www.law.go.kr/LSW/flDownload.do?bylClsCd=110201&flSeq=159250987)을 따릅니다. 2018년 기준 강화 전의 연도에도 추이 비교용으로 같은 선을 표시합니다.

## 실시간 초미세먼지 패널

[월별 파일](live/)의 형식은 `YYYY-MM.csv`입니다. 한 행은 수집 회차 × API가 제공하는 시도 한 곳입니다. 행정구역 명칭과 구분은 에어코리아 실시간 API의 제공 범위를 따릅니다. 연도별 공표 통계와 출처 및 기준시점이 다릅니다.

| 열 | 설명 |
|---|---|
| `slot_kst` | 정기 수집의 예약 시각 또는 수동 수집에 사용한 시각, 한국 시간 |
| `observed_at_kst` | 에어코리아 자료의 측정시각, 한국 시간 |
| `collected_at_kst` | API 응답을 받은 실제 시각, 한국 시간 |
| `collection_type` | `scheduled`는 정기 수집, `manual`은 초기 수집과 수동 실행 |
| `region_key`, `region` | API 시도 항목의 식별자와 한글 명칭 |
| `pm25_ug_m3` | 시도별 PM₂.₅ 잠정 시간평균(㎍/㎥). 공표값이 결측이면 빈칸 |

정기 회차는 예약 시각부터 3시간 전까지의 자료 중 예약 시각을 넘지 않는 가장 최근 측정을 이용합니다. 자료가 반환되지 않은 회차는 월별 패널에 추가하지 않습니다. 같은 정기 회차에 이미 저장된 관측은 보존합니다. 대시보드는 `manifest.json`에서 월별 파일 목록을 읽습니다.

출처는 [한국환경공단 「에어코리아 대기오염통계 현황」 시도별 실시간 평균정보](https://www.data.go.kr/data/15073855/openapi.do)입니다. 공표 농도값을 그대로 보존하고, 회차와 출처를 함께 기록합니다.
