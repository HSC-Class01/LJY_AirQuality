# 대기질과 건강취약성

전국 17개 시도의 초미세먼지(PM₂.₅)와 취약 연령대 인구를 비교하는 HSC-Class01 공공데이터 프로젝트입니다.

- [대시보드](https://hsc-class01.github.io/LJY_AirQuality/) · [실시간·수집 기록](https://hsc-class01.github.io/LJY_AirQuality/#live)
- [통합 CSV](data/regional_panel.csv) · [자료 설명과 출처](data/README.md)
- [오프라인 HTML](index.html) 파일은 GitHub의 **Download raw file**로 내려받아 브라우저에서 열 수 있습니다. 연도별 데이터와 화면이 한 파일에 들어 있습니다. 실시간 수집 기록을 보려면 인터넷 연결이 필요합니다.

## 2024년 결과

| 항목 | 수치 |
|---|---|
| 전국 인구가중 PM₂.₅ | 16㎍/㎥, 전년 19㎍/㎥ |
| 시도별 최고·최저 | 인천 19㎍/㎥ · 강원, 전남, 경남, 제주 각 13㎍/㎥ |
| 현행 연평균 기준선(15㎍/㎥) 초과 | 17개 시도 중 8곳 |
| 나쁨 이상 일수 최다 | 서울·경기 각 24일 |
| 연평균 15㎍/㎥ 초과이면서 고령인구 비율이 같은 해 전국 비율(19.5%) 이상 | 충북, 충남, 전북, 경북 |

전남은 65세 이상 인구 비중이 26.3%로 가장 높았고, PM₂.₅ 연평균은 13㎍/㎥였습니다. 농도와 인구 구성을 나란히 제시해 두 조건을 각각 살펴볼 수 있습니다. 수치는 [지표누리](https://www.index.go.kr/unity/potal/eNara/sub/showStblGams3.do?freq=Y&idx_cd=8058&period=N&stts_cd=805804), [국민 삶의 질 2025](https://mods.go.kr/boardDownload.es?bid=246&list_no=443849&seq=5#page=46), [2024년 인구주택총조사](https://mods.go.kr/board.es?act=view&bid=203&list_no=437767&mid=a10301020200)를 이용했습니다.

## 화면 구성

| 화면 | 내용 |
|---|---|
| 대기질 현황 | 시도 지도와 순위. 2015~2024년 PM₂.₅ 연평균 및 2024년 나쁨 이상 일수 |
| 실시간·수집 기록 | 월·날짜·회차·시도별 PM₂.₅ 시간평균 자료, 시도별 월간 추이, 조회 결과 CSV |
| 장기 추이 | 전국 인구가중 평균과 선택한 시도의 추이, 전국 및 17개 시도의 연도별 표 |
| 건강취약성 | 2023~2024년 인구주택총조사의 65세 이상 또는 0~14세 비중을 같은 해 대기질과 비교하는 산점도와 표 |
| 데이터·출처 | 연도·시도 검색, 지표별 정렬, CSV 내려받기, 공식 출처 |

건강취약성은 연령 구성으로 살펴봅니다. 대기질은 측정망의 시도 집계값으로, 동일한 시도 내에서도 측정 지점과 생활권에 따라 농도가 다를 수 있습니다. 산점도의 두 기준은 지역 비교에 사용하는 기준이며, 개인별 노출과 질병 발생률은 분석 범위 밖입니다.

## 실시간 수집

[Collect AirKorea PM2.5](https://github.com/HSC-Class01/LJY_AirQuality/actions/workflows/collect-air-quality.yml)는 한국 시간으로 매일 07:00, 13:00, 17:00에 [한국환경공단 에어코리아 대기오염통계 API](https://www.data.go.kr/data/15073855/openapi.do)의 시도별 초미세먼지 시간평균을 확인합니다. 정기 실행이 지연되거나 실패하면 12분 뒤 같은 회차를 다시 확인합니다. API에 해당 시각의 관측값이 남아 있으면 최근 24시간의 누락 회차도 보완합니다.

1. 공공데이터포털에서 해당 API의 **활용신청**을 완료하고 일반 인증키를 발급받습니다.
2. [GitHub Actions Secrets](https://github.com/HSC-Class01/LJY_AirQuality/settings/secrets/actions)에서 **New repository secret**을 선택해 `AIRKOREA_SERVICE_KEY`라는 이름으로 저장합니다.
3. 바로 첫 자료를 수집하려면 [Actions의 Collect AirKorea PM2.5](https://github.com/HSC-Class01/LJY_AirQuality/actions/workflows/collect-air-quality.yml)에서 **Run workflow**를 누릅니다. 다음 정기 실행부터 자동으로 수집해도 됩니다.

수집 회차와 시도를 기준으로 [월별 패널 CSV](data/live/)에 레코드를 추가합니다. 각 행에서 원자료 측정시각과 실제 수집시각을 확인할 수 있습니다. 대시보드는 기본 브랜치의 월 목록과 CSV를 읽어, 수집 데이터가 추가될 때 별도의 GitHub Pages 배포 없이 갱신합니다.

## 새로 만들기

`python3 scripts/build.py`를 실행하면 저장된 공식 통계 CSV를 결합하여 `data/regional_panel.csv`와 대시보드 `index.html`을 생성합니다. 화면의 HTML·CSS·JavaScript는 `src/`에 있습니다. 대기질·인구 원자료에는 열별 단위와 출처를 확인한 뒤 새 연도를 추가할 수 있습니다.

[GitHub Pages 설정](https://github.com/HSC-Class01/LJY_AirQuality/settings/pages)에서 **Deploy from a branch**를 사용합니다. 게시 브랜치가 `gh-pages`이면 이 브랜치에 생성 결과를 반영합니다. 기본 브랜치에서 바로 게시할 경우 `main` 및 `/(root)`를 선택합니다.
