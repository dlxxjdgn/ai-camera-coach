# AI Camera Coach

아이폰 Safari에서 개인적으로 사용할 한국어 실시간 촬영 코칭 웹앱 프로젝트입니다. 현재 페이지는 Phase 0~1의 카메라 기술 검증 도구입니다. 사용자 인터페이스는 HTML, CSS, JavaScript 모듈로 구성되어 있으며, 빌드나 패키지 설치 없이 실행됩니다.

## Windows에서 실행

프로젝트 폴더에서 Node.js가 설치된 PowerShell을 열어 실행합니다.

```powershell
node dev-server.mjs
```

[로컬 테스트 페이지](http://localhost:8000/)를 열고 **카메라 시작**을 누른 뒤 권한을 허용합니다. 다른 포트를 사용하려면 `node dev-server.mjs 8080`으로 실행합니다. 개발 서버는 이 컴퓨터의 `localhost`에만 연결되며 `Ctrl+C`로 종료할 수 있습니다.

1. 앱은 먼저 후면 카메라를 요청합니다. 장치가 해당 방향을 제공하지 않으면 기본 카메라를 시도하고 화면에 표시합니다.
2. **전면으로 전환** 또는 **후면으로 전환**으로 방향을 바꿉니다. **카메라 목록**은 브라우저가 선택 가능한 기기를 제공할 때 사용할 수 있습니다. 미리보기 중 목록에서 기기를 바꾸면 새 카메라가 열립니다.
3. **카메라 진단**에서 실제 영상 크기, 트랙 설정, 측정 FPS, 노출된 해상도 범위와 제어 항목을 확인합니다. **해상도 시험**에서는 640 × 480, 1280 × 720, 1920 × 1080 요청의 적용 여부를 확인할 수 있습니다. 브라우저 호환성 패널을 열면 ImageCapture 등의 API 감지 결과를 볼 수 있습니다.
4. **사진 촬영** 후 **파일로 저장**을 누릅니다. 브라우저가 파일 공유를 제공하면 **공유 메뉴 열기**에서 시스템 저장 옵션을 사용할 수 있습니다. 표시되는 옵션은 브라우저와 운영체제에 따라 달라집니다.
5. **카메라 종료**를 누르면 미리보기와 카메라 트랙이 종료됩니다. 페이지가 숨겨지거나 페이지를 떠날 때도 스트림을 해제합니다.

## 아이폰 Safari에서 확인

카메라 접근에는 보안 컨텍스트가 필요합니다. 아이폰에서 Windows의 일반 HTTP LAN 주소를 열면 카메라를 사용할 수 없습니다. 사용자 승인 후 배포한 GitHub Pages HTTPS 주소 또는 아이폰이 인증서를 신뢰하는 로컬 HTTPS 환경에서 테스트하세요. [카메라 접근 조건 · MDN](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)

권한을 허용한 다음 후면·전면 전환, 카메라 목록, 실제 해상도와 FPS, 촬영 결과의 방식과 크기, 파일 저장, 탭 전환 뒤 종료 상태를 확인하세요. 기기와 iOS 버전별 기록 양식은 [TEST_REPORT.md](./TEST_REPORT.md)에 있습니다.

## GitHub Pages 배포 준비

`index.html`과 `.nojekyll`은 저장소 루트에 있고, CSS와 JavaScript는 상대 경로로 로드합니다. 공개 저장소 생성과 배포 승인 후 코드를 푸시하고, GitHub **Settings → Pages**에서 **Deploy from a branch → main → /(root)**를 선택합니다. 생성된 HTTPS 주소에서 모바일 카메라를 검증합니다. [배포 소스 설정 · GitHub Docs](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## 처리 방식과 개인정보

- 카메라 미리보기에는 영상 트랙만 사용합니다. 촬영은 `ImageCapture.takePhoto()`를 우선 사용하고, API를 사용할 수 없거나 요청이 실패하면 Canvas에서 현재 영상 프레임을 JPEG로 인코딩합니다.
- 앱은 영상이나 사진을 업로드하지 않습니다. 미디어는 브라우저 메모리에 두고, 사용자가 저장 또는 시스템 공유 메뉴를 직접 선택할 수 있습니다. 마지막 사진은 지우기, 새 촬영, 페이지 이탈 시 메모리에서 해제합니다.
- 외부 스크립트, 분석 서비스, API 서버를 사용하지 않습니다. 코칭, MediaPipe 모델, 설치 및 오프라인 지원은 [ROADMAP.md](./ROADMAP.md)에 정리했습니다.

## 파일 구조

| 파일 | 역할 |
| --- | --- |
| `index.html`, `styles.css` | 한국어 카메라 검증 화면과 반응형 레이아웃 |
| `src/app.js` | 화면 갱신, 기기 선택, 스트림 수명 관리 |
| `src/camera.js` | 카메라 요청과 트랙 해제, 오류 안내 |
| `src/diagnostics.js` | 카메라 제어 항목 및 FPS 측정 |
| `src/photo.js` | ImageCapture 및 Canvas 촬영, 파일 생성 |
| `dev-server.mjs` | Windows 로컬 개발 서버 |
