'use client';

import { useEffect, useRef, useState } from 'react';
import { Heart, ChevronRight } from 'lucide-react';
import { postApi } from '@/lib/api';
import ProtectedImage from './ProtectedImage';
import SafeHTMLDisplay from './SafeHTMLDisplay';
import '../styles/TopReply.css';

export default function TopReply({postId,count,...props}) {
  if (!postId || !(count > 0)) return null;
  return <VisibleReply key={postId + ':' + count + ':' + !!props.anonymous} postId={postId} count={count} {...props}/>;
}

function VisibleReply({postId,count,anonymous=false,onNavigate,postData}) {
  const element = useRef(null);
  const [reply,setReply] = useState(undefined);
  useEffect(()=>{
    const controller = new AbortController();
    async function load() {
      try {
        const result = await postApi.getTopReply(postId,anonymous,controller.signal);
        if (!controller.signal.aborted) setReply(result || null);
      } catch {
        // Preview failures leave the original thread link available.
        if (!controller.signal.aborted) setReply(null);
      }
    }
    if (typeof IntersectionObserver === 'undefined') {
      load();
    } else {
      const observer = new IntersectionObserver(entries=>{
        if (!entries.some(entry=>entry.isIntersecting)) return;
        observer.disconnect();
        load();
      }, {rootMargin:'160px 0px'});
      observer.observe(element.current);
      return ()=>{observer.disconnect();controller.abort();};
    }
    return ()=>controller.abort();
  },[postId,anonymous]);

  if (reply === null) return null;
  if (!reply) return <div ref={element} className="reply-placeholder" aria-hidden="true"/>;
  const name = reply.username || reply.author_did?.split('/').pop() || 'unknown';
  const open = ()=>onNavigate(anonymous ? 'explore' : 'thread', postData ? {postId,postData} : {postId});
  return (
    <section className="top-reply" aria-label="Top reply" onClick={event=>{event.stopPropagation();open();}}>
      <ProtectedImage src={reply.avatar_url} anonymous={anonymous} alt="" className="top-face" avatarName={name}/>
      <div className="top-body">
        <div className="top-by">
          <strong>@{name}</strong>
          <span>{reply.parent_id ? 'Nested reply' : count > 1 ? 'Top reply' : 'Reply'}</span>
          {reply.likes_count > 0 && <small><Heart size={13}/>{reply.likes_count}</small>}
        </div>
        <SafeHTMLDisplay html={reply.content}/>
        <button type="button" onClick={e=>{e.stopPropagation();open();}}>
          {count > 1 ? 'View all ' + count + ' replies' : 'Open conversation'} <ChevronRight size={14}/>
        </button>
      </div>
    </section>
  );
}
