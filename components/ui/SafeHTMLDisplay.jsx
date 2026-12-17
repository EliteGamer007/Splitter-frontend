'use client';

import DOMPurify from 'dompurify';
import { useMemo } from 'react';

const allowed = ['b','i','em','strong','a','p','br','ul','ol','li','h1','h2','h3',
  'h4','h5','h6','blockquote','code','pre','span','div'];

function cleanPost(html, linkTopics) {
  if (typeof document === 'undefined' || !DOMPurify.isSupported) return null;
  const body = DOMPurify.sanitize(html, {
    RETURN_DOM: true, ALLOWED_TAGS: allowed, ALLOWED_ATTR: ['href'], ALLOW_DATA_ATTR: false
  });
  for (const link of body.querySelectorAll('a')) {
    if (!/^https?:/i.test(link.protocol)) link.removeAttribute('href');
    link.rel = 'noopener noreferrer nofollow';
    link.target = '_blank';
  }
  if (linkTopics) {
    // Work only on text nodes. Leave the contents of links and code samples alone.
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      if (!node.data.includes('#') || node.parentElement.closest('a,pre,code')) continue;
      const parts = node.data.split(/(?<![\p{L}\p{N}_])(#[\p{L}\p{N}_]+)/gu);
      if (parts.length < 2) continue;
      node.replaceWith(...parts.map((part,index)=>{
        if (!(index % 2)) return part;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'post-topic';
        button.textContent = part;
        return button;
      }));
    }
  }
  return body.innerHTML;
}

export default function SafeHTMLDisplay({html, className = '', onHashtagClick}) {
  const hasTopics = Boolean(onHashtagClick);
  const clean = useMemo(()=>html ? cleanPost(html,hasTopics) : null,[html,hasTopics]);
  if (!html) return null;
  const classes = 'safe-html-content ' + className;
  if (clean === null) return <div className={classes}>{html}</div>;
  return <div className={classes} dangerouslySetInnerHTML={{__html:clean}} onClick={event=>{
    const button = event.target.closest('button.post-topic');
    if (event.target.closest('a') || button) event.stopPropagation();
    if (button) onHashtagClick?.(button.textContent.slice(1));
  }}/>;
}
