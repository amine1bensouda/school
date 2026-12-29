import { extractEmbeddedCss, sanitizeCss, sanitizeHtml } from '@/lib/sanitize-html';

export type LessonDocument = {
  html: string;
  css: string;
};

const SCOPE = '.lesson-document';

function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function hasEscapedHtmlTags(content: string): boolean {
  return /&lt;\/?[a-zA-Z!]/.test(content);
}

/** Le contenu collé dans l'éditeur est un document HTML, une ligne par paragraphe. */
function unwrapEditorDocument(content: string): string {
  if (!hasEscapedHtmlTags(content)) return content;

  const text = content
    .replace(/<\/p>\s*<p[^>]*>/gi, '\n')
    .replace(/<\/?p[^>]*>/gi, '')
    .replace(/<\/?span[^>]*>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n');
  return decodeEntities(text);
}

/** Transforme le texte décodé en HTML : lignes HTML gardées, texte brut en <p>. */
function linesToHtml(source: string): string {
  return source
    .split(/\n+/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return '';
      if (/^</.test(trimmed)) return trimmed;
      return `<p>${trimmed}</p>`;
    })
    .filter(Boolean)
    .join('\n');
}

function scopeCss(css: string): string {
  return css.replace(/([^{}]+)\{/g, (_match, rawSelectors: string) => {
    const scoped = rawSelectors
      .split(',')
      .map((selector) => {
        const trimmed = selector.trim();
        if (!trimmed || trimmed.startsWith('@')) return trimmed;
        const rewritten = trimmed
          .replace(/:root/g, SCOPE)
          .replace(/\bbody\b/g, SCOPE);
        if (rewritten === SCOPE || rewritten.startsWith(`${SCOPE} `) || rewritten.startsWith(`${SCOPE}.`) || rewritten.startsWith(`${SCOPE}:`) || rewritten.startsWith(`${SCOPE}#`)) {
          return rewritten;
        }
        return `${SCOPE} ${rewritten}`;
      })
      .filter(Boolean)
      .join(', ');
    return `${scoped} {`;
  });
}

function cleanLessonHtml(html: string): string {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s+(href|src)\s*=\s*(["'])\s*(?:javascript:|vbscript:|data:text\/html)[\s\S]*?\2/gi, '');
}

/**
 * Les leçons collées pointent vers un PDF voisin ("g2-…-worksheets.pdf") qui
 * n'existe pas sur le site. On vise le PDF de la leçon, sinon on retire le lien.
 */
export function rewriteWorksheetLinks(html: string, pdfUrl?: string | null): string {
  return html.replace(
    /<a\b([^>]*?)\shref\s*=\s*(["'])(?![a-z][a-z0-9+.-]*:|\/|#)[^"']*\.pdf\2([^>]*)>([\s\S]*?)<\/a\s*>/gi,
    (_match, before: string, _quote: string, after: string, label: string) => {
      if (!pdfUrl) return '';
      const attrs = `${before}${after}`.replace(/\s(?:target|rel|download)(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?/gi, '');
      const href = pdfUrl.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
      return `<a${attrs} href="${href}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    }
  );
}

/** Relie la leçon isolée à la page : hauteur du cadre et défilement. */
const FRAME_BRIDGE = `(function(){
function post(m){m.source='lesson-frame';parent.postMessage(m,'*')}
function size(){post({type:'height',height:Math.ceil(document.body.getBoundingClientRect().height)})}
function go(el){post({type:'scroll',top:el.getBoundingClientRect().top+window.scrollY})}
Element.prototype.scrollIntoView=function(){go(this)};
document.addEventListener('click',function(e){
var a=e.target&&e.target.closest?e.target.closest('a[href^="#"]'):null;if(!a)return;
e.preventDefault();var el=document.getElementById(a.getAttribute('href').slice(1));if(el)go(el)},true);
if(window.ResizeObserver)new ResizeObserver(size).observe(document.body);
window.addEventListener('load',size);size();
})();`;

/**
 * Document complet d'une leçon qui contient des scripts, à servir UNIQUEMENT
 * dans un cadre isolé (voir la route /quiz/lesson/[id]/interactive).
 * Retourne null si la leçon n'a pas de script.
 */
export function prepareInteractiveLesson(content: string, pdfUrl?: string | null): string | null {
  if (!content) return null;
  const source = unwrapEditorDocument(content).trim();
  const isDocument = /^<!DOCTYPE/i.test(source) || /^<html[\s>]/i.test(source);
  const end = source.search(/<\/body\s*>(?![\s\S]*<\/body\s*>)/i);
  if (!isDocument || end === -1 || !/<script\b[^>]*>[\s\S]*?\S[\s\S]*?<\/script\s*>/i.test(source)) return null;

  const withBridge = `${source.slice(0, end)}<script>${FRAME_BRIDGE}</script>${source.slice(end)}`;
  const withLinks = rewriteWorksheetLinks(withBridge, pdfUrl);
  // Les liens de la leçon s'ouvrent dans la page, pas dans le cadre.
  return withLinks.replace(/<head\b[^>]*>/i, (head) => `${head}<base target="_top">`);
}

/**
 * Décode le HTML éventuellement échappé par l'éditeur rich-text,
 * puis extrait CSS + corps (document complet ou fragment avec <style>).
 * Retourne null si le contenu est vide après nettoyage.
 */
export function prepareLessonDocument(content: string): LessonDocument | null {
  if (!content) return null;
  let source = unwrapEditorDocument(content).trim();
  if (!source) return null;

  const isDocument = /^<!DOCTYPE/i.test(source) || /^<html[\s>]/i.test(source);
  const hasStyle = /<style\b/i.test(source);
  const wasEscaped = hasEscapedHtmlTags(content);
  if (!isDocument && !hasStyle && !wasEscaped) {
    // Fragment HTML classique (sans CSS embarqué) : laisser le caller gérer.
    return null;
  }

  if (wasEscaped && !isDocument) {
    source = linesToHtml(source);
  }

  const css = scopeCss(sanitizeCss(extractEmbeddedCss(source)));
  const bodyMatch = source.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  const rawBody = bodyMatch?.[1] ?? source.replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, '');
  const body = cleanLessonHtml(rawBody).trim();
  if (!body && !css) return null;

  return { html: body, css };
}

/**
 * Prépare le HTML/CSS d'une explication quiz (éditeurs rich-text ou source HTML brute).
 * Décode les balises échappées (&lt;h1&gt;…) pour qu'elles s'affichent réellement.
 */
export function prepareExplanationContent(content: string): LessonDocument | null {
  if (!content?.trim()) return null;

  const fromDocument = prepareLessonDocument(content);
  if (fromDocument) {
    return {
      html: sanitizeHtml(fromDocument.html),
      css: fromDocument.css,
    };
  }

  const html = sanitizeHtml(content).trim();
  const css = sanitizeCss(extractEmbeddedCss(content));
  if (!html && !css) return null;
  return { html, css: css ? scopeCss(css) : '' };
}
