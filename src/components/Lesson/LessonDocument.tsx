'use client';

import { useEffect, useRef, useState } from 'react';

const HEADER_OFFSET = 90;

interface LessonDocumentViewProps {
  html: string;
  css: string;
  /** Version avec scripts, servie dans un cadre isolé. */
  interactiveSrc?: string;
  title?: string;
}

export default function LessonDocumentView({ html, css, interactiveSrc, title }: LessonDocumentViewProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [mounted, setMounted] = useState(false);
  const [frameHeight, setFrameHeight] = useState(0);

  // Le texte reste rendu côté serveur (SEO, sans JS) ; le cadre ne le remplace
  // qu'une fois qu'il a répondu.
  useEffect(() => {
    setFrameHeight(0);
    if (!interactiveSrc) return;

    const onMessage = (event: MessageEvent) => {
      const frame = frameRef.current;
      if (!frame || event.source !== frame.contentWindow) return;
      const data = event.data;
      if (!data || data.source !== 'lesson-frame') return;

      if (data.type === 'height' && Number.isFinite(data.height) && data.height > 0) {
        setFrameHeight(Math.min(data.height, 50000));
      } else if (data.type === 'scroll' && Number.isFinite(data.top)) {
        const top = frame.getBoundingClientRect().top + window.scrollY + data.top - HEADER_OFFSET;
        window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
      }
    };

    window.addEventListener('message', onMessage);
    setMounted(true);
    return () => window.removeEventListener('message', onMessage);
  }, [interactiveSrc]);

  const interactive = Boolean(interactiveSrc) && frameHeight > 0;

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const onClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const button = target.closest('.option-btn');
      if (!(button instanceof HTMLButtonElement) || button.disabled) return;

      const problem = button.closest('.problem');
      if (!problem) return;

      problem.querySelectorAll('.option-btn').forEach((item) => {
        if (item instanceof HTMLButtonElement) item.disabled = true;
      });

      const correct = button.getAttribute('data-correct') === 'true';
      button.classList.add(correct ? 'correct' : 'incorrect');
      if (!correct) {
        problem.querySelector('.option-btn[data-correct="true"]')?.classList.add('correct');
      }
      problem.querySelector('.explanation')?.classList.add('show');
    };

    root.addEventListener('click', onClick);
    return () => root.removeEventListener('click', onClick);
  }, [html]);

  return (
    <div className="lesson-document">
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      <div ref={rootRef} hidden={interactive} dangerouslySetInnerHTML={{ __html: html }} />
      {interactiveSrc && mounted ? (
        <iframe
          ref={frameRef}
          src={interactiveSrc}
          title={title ? `${title} (interactive lesson)` : 'Interactive lesson'}
          sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation"
          scrolling="no"
          tabIndex={interactive ? undefined : -1}
          aria-hidden={!interactive}
          style={{ display: 'block', width: '100%', height: frameHeight, border: 0 }}
        />
      ) : null}
    </div>
  );
}
