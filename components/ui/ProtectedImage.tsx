'use client';

import {useEffect, useState, type ImgHTMLAttributes} from 'react';
import {apiFetch, getCurrentInstance, resolveMediaUrl} from '@/lib/api';

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> & {
  src?: string;
  avatarName?: string;
  anonymous?: boolean;
};

export default function ProtectedImage({src, ...props}: Props) {
  const path = src?.trim() || '';
  const image = /^(?:\/?api\/v1\/|\/?uploads\/|\/media\/)/.test(path)
    ? resolveMediaUrl(path) : path;
  // Reset the load state before painting a different person's image.
  return <ImageSource key={image} src={image} {...props} />;
}

function ImageSource({src = '', alt = '', avatarName, anonymous, onError, ...props}: Props) {
  const [blob, setBlob] = useState('');
  const [failed, setFailed] = useState(false);
  const avatar = avatarName !== undefined || /avatar/i.test(alt + ' ' + props.className);
  const name = avatarName?.replace(/^@/, '').trim();
  let privateMedia = false;
  try {
    const url = new URL(src, typeof location === 'undefined' ? 'http://localhost' : location.href);
    privateMedia = url.origin === new URL(getCurrentInstance().url).origin &&
      /^\/(api\/v1\/(media\/|stories\/[^/]+\/media$)|uploads\/(posts|stories)\/)/.test(url.pathname);
  } catch { /* Invalid legacy paths use the same fallback as a missing image. */ }

  useEffect(() => {
    if (!privateMedia || !src) return;
    const controller = new AbortController();
    let objectURL = '';
    function release() {
      controller.abort();
      if (objectURL) URL.revokeObjectURL(objectURL);
      objectURL = '';
      setBlob('');
    }
    window.addEventListener('splitter:logout', release);
    const token = !anonymous && localStorage.getItem('jwt_token');
    apiFetch(src, {signal: controller.signal, credentials: 'omit', headers: token ? {Authorization: 'Bearer ' + token} : {}})
      .then(async response => {
        if (!response.ok) throw new Error('Media unavailable');
        const data = await response.blob();
        if (controller.signal.aborted) return;
        objectURL = URL.createObjectURL(data);
        setBlob(objectURL);
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => {
      window.removeEventListener('splitter:logout', release);
      release();
    };
  }, [src, privateMedia, anonymous]);

  const missing = failed || !src || src === '👤';
  if (missing || (privateMedia && !blob)) {
    const label = missing ? 'Attachment unavailable' : 'Loading attachment';
    return <span role="img" aria-label={avatar ? alt || 'Profile picture' : label}
      className={avatar ? 'avatar-fallback ' + (props.className || '') : 'media-fallback'}
      style={avatar ? props.style : undefined}>
      {avatar ? name ? Array.from(name)[0].toUpperCase() :
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
          <circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>
        </svg> : label}
    </span>;
  }
  return <img decoding="async" referrerPolicy="no-referrer" {...props}
    src={privateMedia ? blob : src} alt={alt}
    onError={event => { setFailed(true); onError?.(event); }} />;
}
