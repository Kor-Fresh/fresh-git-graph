# Fresh Git Graph

[English](../README.md) · 한국어 · [简体中文](README.zh-CN.md)

Orca의 **Git Graph**에서 현재 로컬 저장소 이력을 탐색합니다. 선이나 점에 마우스를 올리면 해당 분기 구간이 강조됩니다. 커밋을 선택하면 파일별 diff가 열리고 커밋이나 브랜치를 우클릭하면 작업 메뉴가 표시됩니다.

![임시 데모 저장소로 실행한 실제 Orca Git Graph](images/git-graph-ko.png)

## 설치 및 열기

Orca 데스크톱 1.4.247 이상과 PATH에 등록된 Git이 필요합니다. [GitHub 저장소](https://github.com/Kor-Fresh/fresh-git-graph)에서 바로 설치할 수 있습니다.

```powershell
orca plugin install Kor-Fresh/fresh-git-graph
```

`approval_required`가 나오면 저장소, 게시자, 버전과 아래 권한을 확인하세요. 신뢰하는 경우에만 Orca가 출력한 `--approve`와 해당 fingerprint를 포함한 설치 명령을 그대로 다시 실행합니다. 이 지문은 승인 대상 파일과 권한에 연결됩니다. 설정 → 플러그인에서 플러그인 사용과 **Git Graph**가 활성화되었는지 확인합니다. 사이드바의 아이콘을 선택하거나 아래 명령으로 엽니다.

```powershell
orca plugin open kor-fresh.fresh-git-graph --panel fresh-git-graph --json
```

- **trusted-worker**는 현재 사용자 권한으로 Node와 Git을 실행합니다. Git 훅과 필터가 실행될 수 있으므로 신뢰하는 저장소에서 사용하세요.
- **workspace:read**로 활성 작업공간과 로컬 경로를 확인합니다.
- **storage:own**에는 언어 선택값만 저장합니다.

## 업데이트와 로컬 설치

`orca plugin update kor-fresh.fresh-git-graph`로 업데이트를 확인합니다. GitHub 설치 시 최신 `vX.Y.Z` 태그를 우선하며, 태그가 없으면 기본 브랜치의 커밋으로 고정됩니다. `pinned`가 표시되면 `orca plugin install Kor-Fresh/fresh-git-graph`를 다시 실행해 최신 버전을 받으세요. 새 승인 요청이 나오면 권한을 다시 확인하세요. 로컬 Git 작업공간을 열면 해당 그래프가 표시됩니다.

로컬 설치를 원하면 플러그인 루트에서 아래 명령을 실행하고 같은 승인 절차를 따르세요. 업데이트 시 해당 폴더를 다시 복사합니다.

```powershell
orca plugin inspect . --json
orca plugin install . --json
```

## 기능과 제한

새 커밋은 저장소에 설정된 Git 작성자 정보를 사용합니다. 새 메시지는 `feat:: `로 시작해야 합니다.

텍스트 또는 해시, 브랜치, 작성자, 날짜 범위(양 끝 포함), 변경된 파일·폴더를 조합할 수 있습니다. 브랜치와 경로는 Git에서 최대 400개를 조회하고 나머지 필터는 조회한 범위에 적용합니다. 좁은 화면에서는 상단 브랜치 버튼으로 트리를 엽니다. 하위 메뉴는 마우스를 올리거나 클릭해 엽니다. 체크아웃·체리픽·병합·리베이스 등은 방향과 명령을 확인한 뒤 실행합니다. 변경 파일이 있으면 대부분의 작업을 차단하고 스테이징 커밋과 작업 중단에는 별도 검사를 적용합니다.

설정 ⚙ → 언어에서 자동, English, 한국어, 简体中文을 선택합니다. 기본값인 자동은 Orca 언어와 시스템 언어를 차례로 확인하고 미지원 언어는 영어로 표시합니다. 필터를 초기화해도 언어는 유지됩니다.

로컬 작업공간 전용입니다. 병합 diff는 첫 부모 기준이며 Git 명령별 출력은 4 MiB까지입니다. 대화형 리베이스와 강제 푸시는 지원하지 않습니다. GitHub 조회와 푸시는 인증된 GitHub CLI가 필요하며 푸시는 Kor-Fresh 계정과 단일 HTTPS GitHub origin(.git)만 허용합니다. 원격 작업은 별도로 확인합니다.
