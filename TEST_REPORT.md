# 테스트 결과 및 기술적 한계

## 검증 환경

2026-12-15에 Windows, Node.js 24.24.0, Chrome 159.0.8154.59에서 확인했습니다. Chrome은 헤드리스 모드의 가상 카메라를 사용했습니다. 가상 카메라로 확인하기 어려운 동작은 모의 입력을 사용했습니다. 아이폰 Safari 실기기와 iOS 시스템 저장 메뉴는 검증 대기입니다.

## Windows 테스트 결과

| 항목 | 확인 결과 |
| --- | --- |
| 로컬 실행 | HTML·CSS·JS가 올바른 MIME 유형으로 로드되고, 없는 자원과 개발 서버 소스 경로는 `404`를 반환했습니다. |
| 미리보기와 모바일 레이아웃 | 폭 390 CSS 픽셀에서 가로 넘침 없이 인라인 영상이 표시됐습니다. 영상 트랙만 열렸습니다. |
| 해상도와 FPS | 기본 영상은 1920 × 1080, 측정 FPS는 약 20이었습니다. 트랙 설정은 20.0 fps, 가상 장치가 노출한 범위는 가로 1–3840, 세로 1–2160이었습니다. |
| 해상도 시험 | 640 × 480 적용과 미리보기 갱신을 확인했습니다. 9999 × 9999 요청은 `OverconstrainedError`를 반환했고 진행 중이던 영상은 640 × 480을 유지했습니다. |
| 기기 선택 | 가상 장치 1개의 목록과 `deviceId` 선택으로 미리보기가 재개되는 것을 확인했습니다. 모의 방향 값으로 후면에서 전면으로 요청을 바꾸고 이전 트랙이 종료되는 것도 확인했습니다. |
| 촬영 및 파일 저장 | 가상 카메라에서 ImageCapture로 640 × 480 사진을 촬영했습니다. 미리보기, 실제 파일 다운로드, 사진 지우기를 확인했습니다. ImageCapture 미노출과 호출 실패를 각각 주입해 Canvas 대체 촬영도 확인했습니다. |
| 권한 및 해제 | 모의 권한 거부 시 `NotAllowedError` 안내와 재시도가 동작했습니다. 종료 버튼, 방향 변경, `visibilitychange`, `pagehide`, 종료 뒤 늦게 도착한 스트림에서 트랙이 해제됐습니다. |
| 배포 경로와 보안 컨텍스트 | 로컬에서 GitHub Pages와 같은 `/ai-camera-coach/` 하위 경로에 제공했을 때 CSS·JS 로드와 미리보기 시작을 확인했습니다. 보안 컨텍스트가 아닌 HTTP 주소에서는 카메라를 비활성화하고 HTTPS 안내를 표시했습니다. |
| 네트워크 및 오류 | 브라우저에서 페이지를 테스트하는 동안 외부 요청과 처리되지 않은 런타임 오류가 관찰되지 않았습니다. |

## 기술적 한계

- `getCapabilities()`가 표시하는 너비와 높이는 각각의 범위입니다. 가로와 세로 범위에 들어가는 모든 조합이 동작한다는 의미는 아닙니다. 페이지의 해상도 시험으로 지정한 조합의 트랙 적용 여부를 확인할 수 있습니다. 노출된 트랙 설정과 영상 요소가 디코딩한 크기가 다를 수 있습니다. [Capabilities, constraints, and settings · MDN](https://developer.mozilla.org/en-US/docs/Web/API/Media_Capture_and_Streams_API/Constraints)
- 카메라 이름과 기기 목록은 권한과 브라우저의 노출 정책에 영향을 받습니다. 방향은 트랙 설정이 보고하는 값을 표시하며, 초광각·광각·망원 렌즈를 모두 열거할 수 있는지는 기기에서 확인해야 합니다. 줌·초점·노출은 해당 트랙이 노출한 제어 정보를 표시합니다. [카메라 목록 API · MDN](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/enumerateDevices)
- WebKit은 Safari 18.4에서 Image Capture API 지원을 추가했습니다. 앱은 실제 `takePhoto()` 함수를 확인하며, 호출 실패 또는 3초 동안 응답이 없을 때 Canvas 경로를 사용합니다. Canvas 사진의 해상도는 현재 영상 프레임에 따르며, ImageCapture 결과의 크기와 형식은 브라우저가 결정합니다. [WebKit의 Safari 18.4 변경 사항](https://webkit.org/blog/16574/webkit-features-in-safari-18-4/) · [ImageCapture.takePhoto · MDN](https://developer.mozilla.org/en-US/docs/Web/API/ImageCapture/takePhoto)
- 현재 FPS는 최근 측정 구간에 브라우저가 미리보기에 제출한 프레임을 바탕으로 계산합니다. 프레임 콜백이 없으면 재생 품질 카운터의 추정값을 표시합니다. 카메라 트랙의 설정 FPS는 별도로 표시합니다. [영상 프레임 콜백 · MDN](https://developer.mozilla.org/en-US/docs/Web/API/HTMLVideoElement/requestVideoFrameCallback)
- 모바일 파일 저장 및 시스템 공유 메뉴의 선택지는 iOS 버전과 브라우저에 따라 확인이 필요합니다. 아이폰에서는 신뢰할 수 있는 HTTPS 주소를 사용해야 합니다. [카메라 접근 조건 · MDN](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)

## 아이폰 실기기 검증 항목

| 항목 | 확인할 내용 | 상태 |
| --- | --- | --- |
| 기기·브라우저 | 아이폰 모델, iOS 버전, Safari 버전, HTTPS 테스트 주소 기록 | 대기 |
| 권한 | 첫 실행 허용, 거부 시 안내, 권한 변경 뒤 재시도 | 대기 |
| 카메라 | 후면으로 시작, 전면과 후면 전환, 목록 갱신과 카메라 선택 | 대기 |
| 진단 | 세로·가로 방향별 영상 및 트랙 크기, 프리셋 결과, FPS, 노출되는 제어 기록 | 대기 |
| 촬영 | 촬영 방식, 사진 크기·방향·형식, 파일과 시스템 저장 옵션 확인 | 대기 |
| 해제 | 종료 버튼, 앱 전환 및 페이지 이탈 시 카메라 사용 표시가 사라지는지 확인 | 대기 |
| 배포 | 승인 후 GitHub Pages의 프로젝트 하위 경로와 HTTPS 카메라 동작 확인 | 대기 |
