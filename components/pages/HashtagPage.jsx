'use client';
import SectionHeader from '@/components/ui/SectionHeader';
import TopReply from '@/components/ui/TopReply';
import { FeedLoading } from '@/components/ui/SplitterLoading';
import PageMore from '@/components/ui/PageMore';
import ProtectedImage from '@/components/ui/ProtectedImage';


import React, { useState, useEffect } from 'react';
import { hashtagApi } from '@/lib/api';
import SafeHTMLDisplay from '@/components/ui/SafeHTMLDisplay';
import '../styles/HashtagPage.css';

export default function HashtagPage({ hashtag, onNavigate }) {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [totalCount, setTotalCount] = useState(0);

  useEffect(() => {
    if (hashtag) fetchPosts();
    else {setLoading(false);setError('Choose a hashtag to view its posts.');}
  }, [hashtag]);

  const fetchPosts = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await hashtagApi.getPostsByHashtag(hashtag, 50, 0);
      setPosts(data.posts || []);
      setTotalCount(data.count ?? (data.posts || []).length);
    } catch (err) {
      console.error('Failed to fetch posts for hashtag:', err);
      setError('Failed to load posts');
    } finally {
      setLoading(false);
    }
  };

  const formatTime = (dateStr) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diff = (now - date) / 1000;
    if (diff < 60) return 'just now';
    if (diff < 3600) return Math.floor(diff / 60) + 'm ago';
    if (diff < 86400) return Math.floor(diff / 3600) + 'h ago';
    if (diff < 604800) return Math.floor(diff / 86400) + 'd ago';
    return date.toLocaleDateString();
  };

  // We no longer need the manual renderContent since SafeHTMLDisplay handles hashtags natively via event delegation

  return (
    <div className="hashtag-page split-section">
      <SectionHeader title="Topic" onNavigate={onNavigate}/>
      <main className="topic-body">
        <div className="hashtag-page-header">
          <div>
            <h2>#{hashtag}</h2>
            {!loading && <p>{totalCount} post{totalCount !== 1 ? 's' : ''}</p>}
          </div>
          <button onClick={()=>onNavigate('trending')}>All topics</button>
        </div>

      {loading && (
        <FeedLoading text="Loading posts…"/>
      )}

      {error && (
        <div className="hashtag-error">
          <p>{error}</p>
          <button onClick={fetchPosts}>Try Again</button>
        </div>
      )}

      {!loading && !error && posts.length === 0 && (
        <div className="hashtag-empty">
          <p>No posts found with #{hashtag}</p>
        </div>
      )}

      <PageMore key={hashtag} limit={50} items={posts} loadPage={async(limit,offset)=>(await hashtagApi.getPostsByHashtag(hashtag,limit,offset)).posts || []} onPage={rows=>setPosts(previous=>[...previous,...rows])} label="Load more hashtag posts" />
      {!loading && !error && posts.length > 0 && (
        <div className="hashtag-posts">
          {posts.map((post) => (
            <div
              key={post.id}
              className="hashtag-post-card"
              onClick={() => onNavigate('thread', { postId: post.id })}
            >
              <div className="hashtag-post-header">
                <div className="hashtag-post-avatar">
                  <ProtectedImage avatarName={post.username} src={post.avatar_url} alt="" className="avatar-img" />
                </div>
                <div className="hashtag-post-meta">
                  <strong className="hashtag-post-username">
                    {post.username || 'Unknown'}
                  </strong>
                  <button className="hashtag-post-time" aria-label="Open thread">{formatTime(post.created_at)}</button>
                </div>
              </div>
              <div className="hashtag-post-content">
                <SafeHTMLDisplay html={post.content} onHashtagClick={(tag) => onNavigate('hashtag', { hashtag: tag })} />
              </div>
              {post.media && post.media.length > 0 && (
                <div className="hashtag-post-media">
                  <ProtectedImage src={post.media[0].media_url} alt="" />
                </div>
              )}
              <div className="hashtag-post-stats">
                <span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{width:'14px',height:'14px',verticalAlign:'middle',marginRight:'4px'}}><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 1 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"/></svg>{post.like_count || 0}</span>
                <span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{width:'14px',height:'14px',verticalAlign:'middle',marginRight:'4px'}}><path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z"/></svg>{post.direct_reply_count || 0}</span>
                <span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{width:'14px',height:'14px',verticalAlign:'middle',marginRight:'4px'}}><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>{post.repost_count || 0}</span>
              </div>
              <TopReply postId={post.id} count={post.total_reply_count ?? post.direct_reply_count} onNavigate={onNavigate}/>
            </div>
          ))}
        </div>
      )}
      </main>
    </div>
  );
}
