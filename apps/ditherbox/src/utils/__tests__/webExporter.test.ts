import { describe, expect, it } from 'vitest';
import { buildExportHtmlDocument, ENGINE_CDN_URL } from '../webExporter';

describe('webExporter', () => {
  it('embeds inline JSON string and escapes closing script tags when inlineJson is true', () => {
    const html = buildExportHtmlDocument({
      title: 'Test <Poster>',
      width: 1080,
      height: 1350,
      backgroundColor: '#111111',
      projectJson: '{"name":"Evil </script><script>alert(1)</script>"}',
      inlineJson: true,
      inlineEngineCode: 'window.DitherboxEngine = { createEngine() {} }; /* </script> */',
    });

    expect(html).toContain('<title>Test &lt;Poster&gt; — DITHERBOX</title>');
    expect(html).toContain('const PROJECT_JSON = "{\\"name\\":\\"Evil \\u003c/script>\\u003cscript>alert(1)\\u003c/script>\\"}";');
    expect(html).not.toContain('/* </script> */');
    expect(html).toContain('/* <\\/script> */');
    expect(html).toContain('engine.load(PROJECT_JSON)');
  });

  it('references external script and JSON fetch when inlineJson is false', () => {
    const html = buildExportHtmlDocument({
      title: 'External Demo',
      width: 800,
      height: 600,
      backgroundColor: '#ECE6D8',
      projectJson: '{"name":"External"}',
      inlineJson: false,
      engineScriptSrc: './ditherbox-engine.min.js',
      jsonFilename: 'project.ditherbox.json',
    });

    expect(html).toContain('<script src="./ditherbox-engine.min.js"></script>');
    expect(html).toContain('fetch("./project.ditherbox.json")');
    expect(html).toContain('const PROJECT_JSON = await res.text();');
    expect(html).not.toContain('{\\"name\\":\\"External\\"}');
  });

  it('references jsDelivr CDN bundle when ENGINE_CDN_URL is passed', () => {
    const html = buildExportHtmlDocument({
      title: 'CDN Demo',
      width: 1080,
      height: 1080,
      backgroundColor: '#111111',
      projectJson: '{"name":"CDN Demo"}',
      inlineJson: true,
      engineScriptSrc: ENGINE_CDN_URL,
    });

    expect(html).toContain(
      `<script src="https://cdn.jsdelivr.net/npm/@anaspect/ditherbox-engine@0.1.1/dist/ditherbox-engine.iife.min.js"></script>`
    );
    expect(html).toContain('const PROJECT_JSON = "{\\"name\\":\\"CDN Demo\\"}";');
  });
});
