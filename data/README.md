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
