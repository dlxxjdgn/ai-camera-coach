import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const port = Number(process.argv[2] || 8000);
const contentTypes = {
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  wasm: 'application/wasm',
  task: 'application/octet-stream',
  tflite: 'application/octet-stream',
};

createServer(async (request, response) => {
  const pathname = (request.url || '').split('?')[0];
  const path = pathname === '/' ? '/index.html' : pathname;
  const isSource = /^\/src\/[a-z-]+\.js$/.test(path);
  const isVisionAsset = /^\/vendor\/mediapipe\/(vision_bundle\.mjs|pose_landmarker_lite\.task|blaze_face_short_range\.tflite|wasm\/vision_wasm_(nosimd_)?internal\.(js|wasm))$/.test(path);
  if (path !== '/index.html' && path !== '/styles.css' && !isSource && !isVisionAsset) {
    response.writeHead(404).end('Not found');
    return;
  }
  try {
    const file = await readFile(new URL(`.${path}`, import.meta.url));
    response.writeHead(200, {
      'Content-Type': contentTypes[path.split('.').pop()],
      'Cache-Control': isVisionAsset ? 'no-cache' : 'no-store',
    }).end(file);
  } catch (error) {
    response.writeHead(error.code === 'ENOENT' ? 404 : 500).end();
  }
}).listen(port, 'localhost', () => {
  console.log(`AI Camera Coach · http://localhost:${port}/`);
});
