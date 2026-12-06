import { useEffect, useRef } from 'react';
import { t } from '../../shared/i18n';

const framePolicy =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:";

export const escapeForwarder =
  "<script>addEventListener('keydown',function(e){if(e.key==='Escape')parent.postMessage('nod:close','*')},true)</script>";

export function sandboxedDocument(content: string, head = '') {
  return `<!doctype html><meta http-equiv="Content-Security-Policy" content="${framePolicy}"><meta name="referrer" content="no-referrer"><base target="_blank">${head}${content}`;
}

export function SandboxedFrame({
  html,
  title,
  scripts = false,
  onLeave,
}: {
  html: string;
  title: string;
  scripts?: boolean;
  onLeave(): void;
}) {
  const loads = useRef(0);
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const leave = (event: MessageEvent) => {
      if (event.source === frame.current?.contentWindow && event.data === 'nod:leave') onLeave();
    };
    window.addEventListener('message', leave);
    return () => window.removeEventListener('message', leave);
  }, [onLeave]);
  const permissions = scripts ? 'allow-scripts' : 'allow-popups allow-popups-to-escape-sandbox';
  const source = html.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
  const page = `<!doctype html><meta http-equiv="Content-Security-Policy" content="${framePolicy}; frame-src 'none'; base-uri 'none'; form-action 'none'"><meta name="referrer" content="no-referrer"><style>html,body{margin:0;width:100%;height:100%}iframe{display:block;width:100%;height:100%;border:0}</style><iframe title="${t('File content')}" sandbox="${permissions}" referrerpolicy="no-referrer" srcdoc="${source}" onload="if(this.dataset.loaded)parent.postMessage('nod:leave','*');this.dataset.loaded='yes'"></iframe><script>addEventListener('securitypolicyviolation',function(e){if(e.effectiveDirective==='frame-src')parent.postMessage('nod:leave','*')});addEventListener('message',function(e){if(e.source===document.querySelector('iframe').contentWindow&&e.data==='nod:close')parent.postMessage(e.data,'*')})</script>`;
  return (
    <iframe
      ref={frame}
      className="artifact-frame"
      title={title}
      sandbox={scripts ? permissions : `allow-scripts ${permissions}`}
      referrerPolicy="no-referrer"
      srcDoc={page}
      onLoad={() => {
        loads.current += 1;
        if (loads.current > 1) onLeave();
      }}
    />
  );
}

const rasterImage = /^data:image\/(?:png|jpeg|gif|webp|bmp);/i;

export async function documentHtml(buffer: ArrayBuffer) {
  const { convertToHtml } = await import('mammoth');
  const { value } = await convertToHtml(
    { arrayBuffer: buffer },
    {
      styleMap: [
        "p[style-name='Title'] => h1.title:fresh",
        "p[style-name='Subtitle'] => p.subtitle:fresh",
      ],
    },
  );
  const page = new DOMParser().parseFromString(value, 'text/html');
  for (const link of Array.from(page.querySelectorAll('a[href]'))) {
    const href = link.getAttribute('href') ?? '';
    if (/^https?:\/\//i.test(href)) {
      link.setAttribute('target', '_blank');
      link.setAttribute('rel', 'noopener noreferrer');
    } else if (!href.startsWith('#')) link.removeAttribute('href');
  }
  for (const image of Array.from(page.querySelectorAll('img')))
    if (!rasterImage.test(image.getAttribute('src') ?? '')) image.remove();
  return {
    html: page.body.innerHTML,
    words: (page.body.textContent ?? '').split(/\s+/).filter(Boolean).length,
  };
}

const brandFonts = [
  ['Archivo', '100 900', 'archivo-latin-wdth-normal.woff2'],
  ['Hanken Grotesk', '100 900', 'hanken-grotesk-latin-wght-normal.woff2'],
  ['IBM Plex Mono', '400', 'ibm-plex-mono-latin-400-normal.woff2'],
] as const;

let fontCss: Promise<string> | undefined;

/** The frame's CSP only allows data: fonts, so the brand fonts are inlined from the app's /fonts. Falls back to '' (system fonts). */
export function brandFontCss() {
  fontCss ??= Promise.all(
    brandFonts.map(async ([family, weight, file]) => {
      const response = await fetch(`/fonts/${file}`);
      if (!response.ok) throw new Error(file);
      const bytes = new Uint8Array(await response.arrayBuffer());
      let binary = '';
      for (let index = 0; index < bytes.length; index += 0x8000)
        binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
      return `@font-face { font-family: '${family}'; font-weight: ${weight}; font-display: swap; src: url(data:font/woff2;base64,${btoa(binary)}) format('woff2'); }`;
    }),
  )
    .then((faces) => faces.join('\n'))
    .catch(() => {
      fontCss = undefined;
      return '';
    });
  return fontCss;
}

export function documentFrame(body: string, stage: string, fonts = '') {
  return sandboxedDocument(
    `<main>${body}</main>`,
    `<style>
      ${fonts}
      :root { color-scheme: light; }
      html { background: ${stage}; }
      body { margin: 0; padding: 32px 24px 56px; color: #31263b; font: 15px/1.65 "Hanken Grotesk", system-ui, -apple-system, "Segoe UI", sans-serif; -webkit-font-smoothing: antialiased; }
      main { box-sizing: border-box; max-width: 816px; min-height: calc(100vh - 88px); margin: 0 auto; padding: 72px 80px; background: #fbf6f6; border: 1px solid #dbd7da; border-radius: 0; box-shadow: 3px 3px 0 0 #e89c9e; overflow-wrap: anywhere; }
      main > :first-child { margin-top: 0; }
      h1, h2, h3, h4, h5, h6 { font-family: "Archivo", "Hanken Grotesk", system-ui, sans-serif; font-weight: 700; line-height: 1.15; margin: 1.6em 0 0.5em; text-wrap: balance; }
      h1 { font-size: 30px; letter-spacing: -0.04em; } h1.title { font-size: 36px; letter-spacing: -0.045em; margin-bottom: 8px; } .subtitle { color: #6b5f69; font-size: 17px; } h2 { font-size: 24px; letter-spacing: -0.03em; } h3 { font-size: 19px; letter-spacing: -0.02em; } h4, h5, h6 { font-size: 15px; }
      p { margin: 0 0 12px; text-wrap: pretty; }
      ul, ol { margin: 0 0 12px; padding-left: 24px; }
      li { margin: 4px 0; }
      li::marker { color: #9e4a55; }
      a { color: #9e4a55; text-underline-offset: 3px; }
      code, pre { font-family: "IBM Plex Mono", ui-monospace, Consolas, monospace; font-size: 0.9em; }
      img { max-width: 100%; height: auto; }
      table { width: 100%; margin: 16px 0; border-collapse: collapse; font-size: 14px; }
      th, td { padding: 6px 10px; border: 1px solid #dbd7da; text-align: left; vertical-align: top; }
      th { background: #f4eded; font-family: "Archivo", "Hanken Grotesk", system-ui, sans-serif; font-weight: 700; }
      td p, th p { margin: 0; }
      blockquote { margin: 16px 0; padding: 4px 0 4px 16px; border-left: 3px solid #9e4a55; color: #43394c; }
      @media (max-width: 640px) { body { padding: 16px 12px 32px; } main { padding: 32px 24px; } }
    </style>`,
  );
}
