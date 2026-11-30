import { serializeProject, type ProjectData } from '@anaspect/ditherbox-engine';
import { ENGINE_README_URL, REPO_URL } from './demos';
import { downloadBlob, slugifyName } from './exporter';
import { createZipBlob } from './zipBuilder';

export interface BuildExportHtmlOptions {
  title: string;
  width: number;
  height: number;
  backgroundColor: string;
  transparentBackground?: boolean;
  projectJson: string;
  inlineJson: boolean;
  inlineEngineCode?: string;
  engineScriptSrc?: string;
  jsonFilename?: string;
}

export const ENGINE_CDN_URL =
  'https://cdn.jsdelivr.net/npm/@anaspect/ditherbox-engine@0.1.1/dist/ditherbox-engine.iife.min.js';

export interface WebExportOptions {
  inlineJson: boolean;
  useCdn?: boolean;
}

let cachedEngineBundle: string | null = null;

async function loadEngineBundleSource(): Promise<string> {
  if (cachedEngineBundle) return cachedEngineBundle;
  const res = await fetch('/vendor/ditherbox-engine.iife.min.js');
  if (!res.ok) {
    throw new Error(
      `Failed to load standalone engine bundle (${res.status}). Run build:engine-bundle first.`
    );
  }
  const source = await res.text();
  if (!source.trim()) {
    throw new Error('Standalone engine bundle is empty.');
  }
  cachedEngineBundle = source;
  return source;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeScriptBody(code: string): string {
  return code.replace(/<\/script/gi, '<\\/script');
}

/**
 * Generates a standalone HTML5 runtime document backed by @anaspect/ditherbox-engine.
 */
export function buildExportHtmlDocument(opts: BuildExportHtmlOptions): string {
  const safeTitle = escapeHtml(opts.title || 'DITHERBOX Export');
  const safeBg = escapeHtml(opts.transparentBackground ? '#111111' : opts.backgroundColor || '#111111');
  const aspectW = Math.max(1, Math.round(opts.width));
  const aspectH = Math.max(1, Math.round(opts.height));
  const jsonFilename = opts.jsonFilename ?? 'project.ditherbox.json';

  const engineTag = opts.inlineEngineCode
    ? `<script>\n${escapeScriptBody(opts.inlineEngineCode)}\n    </script>`
    : `<script src="${escapeHtml(opts.engineScriptSrc ?? './ditherbox-engine.min.js')}"></script>`;

  const safeJsonLiteral = JSON.stringify(opts.projectJson).replace(/</g, '\\u003c');
  const projectLoaderBlock = opts.inlineJson
    ? `const PROJECT_JSON = ${safeJsonLiteral};`
    : `const res = await fetch(${JSON.stringify(`./${jsonFilename}`)});
          if (!res.ok) throw new Error('HTTP ' + res.status + ' loading ' + ${JSON.stringify(jsonFilename)});
          const PROJECT_JSON = await res.text();`;

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeTitle} — DITHERBOX</title>
    <style>
      *, *::before, *::after { box-sizing: border-box; }
      html, body {
        margin: 0;
        padding: 0;
        min-height: 100%;
        background: ${safeBg};
        color: #ECE6D8;
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      }
      body {
        display: grid;
        place-items: center;
        padding: 16px;
      }
      .stage {
        position: relative;
        width: min(100%, calc(92dvh * ${aspectW} / ${aspectH}));
        max-width: ${aspectW}px;
        aspect-ratio: ${aspectW} / ${aspectH};
        box-shadow: 0 20px 60px rgba(0, 0, 0, 0.45);
      }
      canvas {
        display: block;
        width: 100%;
        height: 100%;
      }
      .status-error {
        position: fixed;
        inset: auto 16px 16px 16px;
        max-width: 640px;
        margin: 0 auto;
        padding: 12px 14px;
        background: #141413;
        color: #FF86EB;
        border: 1.5px solid #FF86EB;
        font-size: 12px;
        line-height: 1.5;
        display: none;
      }
    </style>
  </head>
  <body>
    <main class="stage">
      <canvas id="ditherbox-canvas" aria-label="${safeTitle}"></canvas>
    </main>
    <div id="ditherbox-error" class="status-error" role="alert"></div>

    ${engineTag}
    <script>
      (async function () {
        const canvas = document.getElementById('ditherbox-canvas');
        const errBox = document.getElementById('ditherbox-error');
        function showError(err) {
          if (!errBox) return;
          const isFileProto = window.location && window.location.protocol === 'file:';
          const hint = !${String(opts.inlineJson)} && isFileProto
            ? ' Tip: Browsers block fetch() on file:// URLs. Serve this folder locally (e.g. "npx serve") or re-export with "Embed project JSON inside HTML" enabled.'
            : '';
          errBox.textContent = 'DITHERBOX failed to initialize: ' + (err && err.message ? err.message : String(err)) + hint;
          errBox.style.display = 'block';
        }

        try {
          const lib = window.DitherboxEngine;
          if (!lib || typeof lib.createEngine !== 'function') {
            throw new Error('window.DitherboxEngine is not loaded.');
          }

          ${projectLoaderBlock}

          const engine = lib.createEngine({
            canvas,
            assets: {
              createCanvas: function (w, h) {
                const c = document.createElement('canvas');
                c.width = w;
                c.height = h;
                return c;
              },
              loadImage: function (src) {
                return new Promise(function (resolve, reject) {
                  const img = new Image();
                  if (!src.startsWith('data:') && !src.startsWith('blob:')) {
                    img.crossOrigin = 'anonymous';
                  }
                  img.onload = function () { resolve(img); };
                  img.onerror = function () { reject(new Error('Image load failed')); };
                  img.src = src;
                });
              },
              ready: function () {
                return document.fonts && document.fonts.ready ? document.fonts.ready.then(function () {}) : Promise.resolve();
              },
            },
            onAsyncAssetLoaded: function () {
              engine.markDirty();
            },
          });

          engine.load(PROJECT_JSON);
          await engine.preload();
          engine.renderFrame();

          let last = performance.now();
          function tick(now) {
            requestAnimationFrame(tick);
            if (document.hidden) {
              last = now;
              return;
            }
            const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
            last = now;
            if (engine.advanceTime(dt) || engine.isDirty()) {
              engine.renderFrame();
            }
          }
          requestAnimationFrame(tick);
        } catch (err) {
          showError(err);
          console.error(err);
        }
      })();
    </script>
  </body>
</html>
`;
}

export async function exportWebHtml(
  project: ProjectData,
  options: WebExportOptions
): Promise<void> {
  const useCdn = options.useCdn === true;
  const engineCode = useCdn ? undefined : await loadEngineBundleSource();
  const projectJson = serializeProject(project);
  const html = buildExportHtmlDocument({
    title: project.name,
    width: project.width,
    height: project.height,
    backgroundColor: project.backgroundColor,
    transparentBackground: project.transparentBackground,
    projectJson,
    inlineJson: options.inlineJson,
    ...(useCdn
      ? { engineScriptSrc: ENGINE_CDN_URL }
      : { inlineEngineCode: engineCode }),
  });

  const slug = slugifyName(project.name);
  downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), `${slug}.html`);
}

export async function exportWebZip(
  project: ProjectData,
  options: WebExportOptions
): Promise<void> {
  const useCdn = options.useCdn === true;
  const engineCode = useCdn ? undefined : await loadEngineBundleSource();
  const projectJson = serializeProject(project);
  const html = buildExportHtmlDocument({
    title: project.name,
    width: project.width,
    height: project.height,
    backgroundColor: project.backgroundColor,
    transparentBackground: project.transparentBackground,
    projectJson,
    inlineJson: options.inlineJson,
    engineScriptSrc: useCdn ? ENGINE_CDN_URL : './ditherbox-engine.min.js',
    jsonFilename: 'project.ditherbox.json',
  });

  const filesList = [
    '- index.html              Standalone WebGL2 canvas runtime page',
    ...(useCdn
      ? [`- Engine loaded via CDN:  ${ENGINE_CDN_URL}`]
      : ['- ditherbox-engine.min.js Bundled @anaspect/ditherbox-engine browser runtime']),
    '- project.ditherbox.json  Portable DITHERBOX project file',
  ];

  const readme = [
    `${project.name} — DITHERBOX Web Export`,
    '======================================',
    '',
    'Files included:',
    ...filesList,
    '',
    'How to run:',
    options.inlineJson
      ? '- Project JSON is embedded inline inside index.html, so you can open index.html directly in any WebGL2 browser (including file://) or deploy this folder statically.'
      : '- External JSON mode is active: serve this folder over HTTP (e.g. "npx serve .") so fetch("./project.ditherbox.json") succeeds.',
    '',
    'Learn more & programmatic API:',
    `- @anaspect/ditherbox-engine README: ${ENGINE_README_URL}`,
    `- DITHERBOX Studio & Demos: ${REPO_URL}`,
    '',
  ].join('\n');

  const zipEntries = [
    { name: 'index.html', data: html },
    ...(engineCode ? [{ name: 'ditherbox-engine.min.js', data: engineCode }] : []),
    { name: 'project.ditherbox.json', data: projectJson },
    { name: 'README.txt', data: readme },
  ];

  const blob = createZipBlob(zipEntries);

  const slug = slugifyName(project.name);
  downloadBlob(blob, `${slug}-web.zip`);
}
