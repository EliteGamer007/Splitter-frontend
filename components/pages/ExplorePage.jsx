'use client';
import TopReply from '@/components/ui/TopReply';
import { FeedLoading } from '@/components/ui/SplitterLoading';

import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Heart, MessageCircle, Repeat2, Search } from 'lucide-react';
import { getCurrentInstance, readPublicPage } from '@/lib/api';
import { PublicHeader, PublicFooter } from '@/components/ui/PublicLayout';
import ProtectedImage from '@/components/ui/ProtectedImage';
import SafeHTMLDisplay from '@/components/ui/SafeHTMLDisplay';
import '../styles/Explore.css';

const pageSize = 20;

function ExploreLink({to, navigate, children, ...props}) {
  return <a href={'?' + new URLSearchParams({page:'explore',...to})} {...props} onClick={e=>{
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    e.preventDefault();
    navigate('explore',to);
  }}>{children}</a>;
}

function PublicPost({post, navigate, inThread, parentName}) {
  const name = post.username || post.author_username || post.author_did?.split('/').pop() || 'Unknown';
  const date = new Date(post.created_at);
  const author = <>
    <ProtectedImage src={post.avatar_url} avatarName={name} alt="" className="public-avatar" anonymous/>
    <strong>@{name}</strong>
  </>;
  const count = post.total_reply_count ?? post.direct_reply_count ?? 0;
  return (
    <article className={'public-post' + (parentName ? ' nested' : '')}>
      <header>
        {post.author_did?.startsWith('did:') ?
          <ExploreLink to={{userId:post.author_did}} navigate={navigate}>{author}</ExploreLink>
          : <span>{author}</span>}
        {post.is_remote && <small>Remote</small>}
        {Number.isFinite(+date) && <time dateTime={post.created_at} title={date.toLocaleString()}>
          {date.toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'})}
        </time>}
      </header>
      {parentName && <small>Reply to @{parentName}</small>}
      <SafeHTMLDisplay html={post.content} onHashtagClick={hashtag=>navigate('explore',{hashtag})}/>
      {post.media?.map((file,i)=><ProtectedImage key={i} anonymous loading="lazy" src={file.media_url}
        className="public-media" alt={file.alt_text || 'Post attachment'}/>)}
      {!inThread && <footer>
        <span><Heart size={15}/>{post.like_count || 0} <span className="sr-only">likes</span></span>
        <span><Repeat2 size={16}/>{post.repost_count || 0} <span className="sr-only">reposts</span></span>
        <ExploreLink to={{postId:post.id}} navigate={navigate}>
          <MessageCircle size={15}/>{count ? count + (count === 1 ? ' reply' : ' replies') : 'View thread'}<ArrowRight size={14}/>
        </ExploreLink>
      </footer>}
      {!inThread && <TopReply postId={post.id} count={count} anonymous onNavigate={navigate}/>}
    </article>
  );
}

export default function ExplorePage(props) {
  const {query,onNavigate,isAuthenticated} = props;
  const {postId,userId,hashtag} = query;
  const [rows,setRows] = useState([]);
  const [profile,setProfile] = useState(null);
  const [post,setPost] = useState(null);
  const [offset,setOffset] = useState(0);
  const [more,setMore] = useState(false);
  const [loading,setLoading] = useState(true);
  const [slow,setSlow] = useState(false);
  const [error,setError] = useState('');
  const [attempt,setAttempt] = useState(0);
  const [search,setSearch] = useState('');
  const instance = getCurrentInstance();
  const detail = Boolean(postId || userId || hashtag);

  useEffect(()=>{
    const controller = new AbortController();
    const timer = setTimeout(()=>setSlow(true),4200);
    setLoading(true);
    setError('');
    readPublicPage(query,offset,pageSize,controller.signal).then(result=>{
      if (controller.signal.aborted) return;
      if (result.profile) setProfile(result.profile);
      if (result.post) setPost(result.post);
      const visible = result.rows.filter(row=>row.visibility === 'public' || (postId && !row.visibility));
      setRows(previous=>[...new Map([...previous,...visible].map(row=>[row.id,row])).values()]);
      setMore(result.rows.length === pageSize);
    }).catch(err=>{
      if (!controller.signal.aborted) setError(err.message === 'Failed to fetch' ? 'Could not reach this server.' : err.message);
    }).finally(()=>{
      clearTimeout(timer);
      if (!controller.signal.aborted) { setLoading(false); setSlow(false); }
    });
    return ()=>{clearTimeout(timer); controller.abort();};
  },[query,offset,attempt,postId]);

  const topics = [...new Set(rows.flatMap(row=>row.content?.match(/#[\p{L}\p{N}_]+/gu) || []))].slice(0,7);
  const title = postId ? 'Conversation' : userId ? 'Public profile' : hashtag ? '#' + hashtag : 'Public posts';
  const tag = search.trim().replace(/^#/,'');
  return (
    <div className="public-shell">
      <PublicHeader {...props}/>
      <main className="public-wrap explore">
        <div className="explore-stream">
          <div className="explore-heading">
            {detail && <ExploreLink to={{}} navigate={onNavigate}><ArrowLeft size={15}/> All public posts</ExploreLink>}
            <h1>{title}</h1>
            {!detail && <p>From {instance.domain} · Newest first</p>}
          </div>
          {profile && <section className="explore-profile">
            <ProtectedImage anonymous src={profile.avatar_url} avatarName={profile.username} alt="" className="public-avatar"/>
            <div><h2>{profile.display_name || profile.username}</h2>
              <small>@{profile.username}@{profile.instance_domain || instance.domain}</small>
              {profile.bio && <SafeHTMLDisplay html={profile.bio}/>}
            </div>
          </section>}
          {post && <>
            <PublicPost post={post} navigate={onNavigate} inThread/>
            <h2 className="explore-replies">Replies</h2>
          </>}
          {rows.map(row=><PublicPost key={row.id} post={row} navigate={onNavigate} inThread={!!postId}
            parentName={row.parent_id && rows.find(r=>r.id === row.parent_id)?.username}/>)}
          {loading ? <FeedLoading compact={offset > 0} text={slow ? 'This server is waking up. It may take about a minute.' : postId ? 'Loading conversation…' : 'Loading public posts…'}/> : error ? <div className="explore-state" role="alert">{error}
            <button className="public-outline" onClick={()=>setAttempt(attempt+1)}>Try again</button>
          </div> : <>
            {!rows.length && <p className="explore-state">{postId ? 'No replies yet.' : 'No public posts here yet.'}</p>}
            {more && <button className="public-outline explore-more" onClick={()=>setOffset(offset+pageSize)}>Load more {postId ? 'replies' : 'posts'}</button>}
          </>}
          {post && <button className="public-action explore-more" onClick={()=>onNavigate('thread',{postId})}>
            {isAuthenticated ? 'Open in my feed' : 'Sign in to reply'} <ArrowRight size={16}/>
          </button>}
        </div>
        <aside className="explore-aside">
          <form onSubmit={e=>{e.preventDefault();if(tag) onNavigate('explore',{hashtag:tag});}}>
            <input aria-label="Find a topic" type="search" value={search} placeholder="Find a #topic"
              maxLength={64} pattern="#?[\p{L}\p{N}_]+" onChange={e=>setSearch(e.target.value)}/>
            <button disabled={!tag} aria-label="Search topics"><Search size={18}/></button>
          </form>
          {topics.length > 0 && <section>
            <h2>In these posts</h2>
            <div className="explore-tags">
              {topics.map(topic=><ExploreLink key={topic} navigate={onNavigate} to={{hashtag:topic.slice(1)}}>{topic}</ExploreLink>)}
            </div>
          </section>}
          <section>
            <h2>Browsing {instance.domain}</h2>
            <p>Open a name to see someone’s public posts. Select a hashtag to browse that topic.</p>
            {isAuthenticated && <button onClick={()=>onNavigate('trending')}>Trending topics <ArrowRight size={15}/></button>}
            <button onClick={()=>onNavigate(isAuthenticated ? 'home' : 'landing')}>{isAuthenticated ? 'My feed' : 'How Splitter works'} <ArrowRight size={15}/></button>
          </section>
        </aside>
      </main>
      <PublicFooter/>
    </div>
  );
}
