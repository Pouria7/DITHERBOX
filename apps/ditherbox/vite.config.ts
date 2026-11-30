import { resolve } from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig, type HtmlTagDescriptor, type Plugin } from 'vite';

function escapeHtmlAttr(value: string): string {
  return value.replace(/[&"<>]/g, (ch) =>
    ch === '&' ? '&amp;' : ch === '"' ? '&quot;' : ch === '<' ? '&lt;' : '&gt;'
  );
}

function seoAndAnalyticsPlugin(): Plugin {
  return {
    name: 'ditherbox-seo-analytics',
    transformIndexHtml() {
      const tags: HtmlTagDescriptor[] = [];

      const gscToken = process.env.VITE_GSC_VERIFICATION?.trim();
      if (gscToken) {
        tags.push({
          tag: 'meta',
          attrs: {
            name: 'google-site-verification',
            content: escapeHtmlAttr(gscToken),
          },
          injectTo: 'head',
        });
      }

      const gtmId = (process.env.VITE_GTM_ID ?? 'GTM-NNBHNCQJ').trim();
      if (gtmId && /^GTM-[A-Z0-9]+$/i.test(gtmId)) {
        const gtmLiteral = JSON.stringify(gtmId);
        tags.push({
          tag: 'script',
          attrs: { type: 'text/javascript' },
          children: `
(function(w,d,s,l,i){
  var h=w.location&&w.location.hostname;
  if(h==='localhost'||h==='127.0.0.1'||h==='::1')return;
  w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});
  var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';
  j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+encodeURIComponent(i)+dl;
  f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer',${gtmLiteral});`,
          injectTo: 'head-prepend',
        });

        tags.push({
          tag: 'noscript',
          children: `<iframe src="https://www.googletagmanager.com/ns.html?id=${escapeHtmlAttr(gtmId)}" height="0" width="0" style="display:none;visibility:hidden"></iframe>`,
          injectTo: 'body-prepend',
        });
      }

      const gaId = process.env.VITE_GA_ID?.trim();
      if (gaId && /^[A-Za-z0-9-]+$/.test(gaId)) {
        const gaLiteral = JSON.stringify(gaId);
        tags.push({
          tag: 'script',
          attrs: { type: 'text/javascript' },
          children: `
(function () {
  var h = window.location && window.location.hostname;
  if (h === 'localhost' || h === '127.0.0.1' || h === '::1') return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', ${gaLiteral}, { anonymize_ip: true });
  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(${gaLiteral});
  document.head.appendChild(s);
})();`,
          injectTo: 'head',
        });
      }

      return tags;
    },
  };
}

export default defineConfig({
  plugins: [svelte(), seoAndAnalyticsPlugin()],
  resolve: {
    alias: {
      '@anaspect/ditherbox-engine': resolve(import.meta.dirname, '../../packages/engine/src/index.ts'),
    },
  },
  build: {
    target: 'es2022',
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        oneBitDossier: resolve(import.meta.dirname, 'demos/1bit-dossier.html'),
        detroitSynth: resolve(import.meta.dirname, 'demos/detroit-synth.html'),
        crtArchive: resolve(import.meta.dirname, 'demos/crt-archive.html'),
        htmlCanvasLab: resolve(import.meta.dirname, 'demos/html-canvas-lab.html'),
      },
    },
  },
});
