# MediaPipe 정적 자원

이 폴더에는 Apache-2.0으로 배포된 MediaPipe 런타임과 모델의 원본 파일을 보관합니다. 라이선스와 원본 고지는 [LICENSE](./LICENSE)에 있습니다.

- `vision_bundle.mjs`와 `wasm/`은 [@mediapipe/tasks-vision 0.10.35 npm 패키지](https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-0.10.35.tgz)의 브라우저용 파일입니다. 설치할 때 npm 레지스트리의 SHA-512 무결성 값을 대조했습니다. 현재 앱에 필요한 일반 로더와 SIMD·비SIMD 바이너리를 포함합니다.
- `pose_landmarker_lite.task`는 공식 Google MediaPipe Pose Landmarker Lite FP16 v1입니다. [모델 문서](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker) · [Google 저장소 원본](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task)
- `blaze_face_short_range.tflite`는 공식 Google MediaPipe BlazeFace Short Range FP16 v1입니다. [모델 문서](https://developers.google.com/edge/mediapipe/solutions/vision/face_detector) · [Google 저장소 원본](https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite)

| 파일 | SHA-256 |
| --- | --- |
| `vision_bundle.mjs` | `55d7ab624fbb70dcc5adc4ae6d7ea9cfcb569139d3dbfbf2b1deafcb966bc0fe` |
| `wasm/vision_wasm_internal.js` | `e7fd9858e8e8f221d9b96eddc11f8e077f263e0b7bbd79d3cbe882b134274f8c` |
| `wasm/vision_wasm_internal.wasm` | `6a5c64584c2ab61c763b6e204afbdbc7ce1caf7f5216187322bca8df94f646bc` |
| `wasm/vision_wasm_nosimd_internal.js` | `438d1fe8ff7f4d946025bc211c291543c037d8a3785ed4eee60f1f521b236296` |
| `wasm/vision_wasm_nosimd_internal.wasm` | `8a3092d34c79d3f57e6ba8592105e8a90f6b07c27891ffecd14cca428bfd3e31` |
| `pose_landmarker_lite.task` | `59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a` |
| `blaze_face_short_range.tflite` | `b4578f35940bf5a1a655214a1cce5cab13eba73c1297cd78e1a04c2380b0152f` |
