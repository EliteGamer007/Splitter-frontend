'use client';
import { FeedLoading } from '@/components/ui/SplitterLoading';
import { Sun, Moon, ArrowLeft, Heart } from 'lucide-react';
import ProtectedImage from '@/components/ui/ProtectedImage';


import { scopedStorageKey } from '@/lib/browserState';
import { useState, useEffect } from 'react';
import { useTheme } from '@/components/ui/theme-provider';
import { postApi } from '@/lib/api';
import SafeHTMLDisplay from '@/components/ui/SafeHTMLDisplay';
import '../styles/ThreadPage.css';

// Helper to format timestamp
const formatTimestamp = (isoString) => {
  if (!isoString) return 'unknown';
  const date = new Date(isoString);
  const now = new Date();
  const diffMs = now - date;
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'just now';
  if (diffMins < 60) return `${diffMins}m`;
  if (diffHours < 24) return `${diffHours}h`;
  if (diffDays < 7) return `${diffDays}d`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

// Get initials from username for avatar fallback
const getInitials = (username) => {
  if (!username) return '?';
  return username.charAt(0).toUpperCase();
};

function ServerBadge({ uri, fallback }) {
  let server = fallback;
  try {
    const parsed = new URL(uri);
    if (['https:', 'http:'].includes(parsed.protocol)) server = parsed.host;
  } catch { /* Older cached posts can have a domain only. */ }
  return <span className="thread-server" title="Remote server">{server || 'Remote'}</span>;
}

// Recursive Reply Component
const ReplyItem = ({
  reply,
  depth,
  replyingToId,
  setReplyingToId,
  onSubmitReply,
  isSubmitting,
  userData,
  isOffline
}) => {
  const [replyText, setReplyText] = useState('');
  const isReplying = replyingToId === reply.id;
  // Inbound Notes belong to the posts table, not the local parent_id tree.
  const showReplyButton = !reply.is_remote && depth < 2 && userData?.id;

  const handleSubmit = async () => {
    if (!replyText.trim()) return;
    if (!await onSubmitReply(reply.id, replyText)) return;
    setReplyText('');
    setReplyingToId(null);
  };

  return (
    <div className={`reply-item ${depth > 0 ? 'reply-nested' : ''}`}>
      {depth > 0 && <div className="reply-thread-line" />}
      <div className="reply-inner">
        <div className="reply-avatar-col">
          <div className="reply-avatar">
            {getInitials(reply.username)}
          </div>
          {reply.children?.length > 0 && <div className="reply-connector-line" />}
        </div>
        <div className="reply-main">
          <div className="reply-header">
            <span className="reply-author-name">
              {reply.username ? `@${reply.username}` : 'Unknown'}
            </span>
            {reply.is_remote && <ServerBadge uri={reply.author_did} />}
            <span className="reply-dot">·</span>
            <span className="reply-timestamp">
              {formatTimestamp(reply.created_at)}
            </span>
            {reply.likes_count > 0 && <small className="thread-likes"><Heart size={13}/>{reply.likes_count}</small>}
          </div>

          <div className="reply-body"><SafeHTMLDisplay html={reply.content}/></div>

          {showReplyButton && (
            <div className="reply-actions">
              <button
                className={`action-button ${isReplying ? 'active' : ''}`}
                onClick={() => setReplyingToId(isReplying ? null : reply.id)}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{width:'16px',height:'16px',verticalAlign:'middle',marginRight:'4px'}}><path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z"/></svg> {isReplying ? 'Cancel' : 'Reply'}
              </button>
            </div>
          )}

          {isReplying && (
            <div className="inline-reply-composer">
              <textarea
                className="reply-textarea small"
                placeholder={`Reply to @${reply.username || 'user'}...`}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                autoFocus
                disabled={isOffline}
                rows={2}
              />
              <div className="inline-composer-actions">
                <button
                  className="reply-btn-submit"
                  onClick={handleSubmit}
                  disabled={isOffline || !replyText.trim() || isSubmitting}
                >
                  {isSubmitting ? '...' : 'Reply'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {reply.children?.length > 0 && (
        <div className="reply-children">
          {reply.children.map((child) => (
            <ReplyItem
              key={child.id}
              reply={child}
              depth={depth + 1}
              replyingToId={replyingToId}
              setReplyingToId={setReplyingToId}
              onSubmitReply={onSubmitReply}
              isSubmitting={isSubmitting}
              userData={userData}
              isOffline={isOffline}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default function ThreadPage({ onNavigate, postId, postData, userData }) {
  const { theme, toggleTheme } = useTheme();
  const isDarkMode = theme === 'dark';

  const [post, setPost] = useState(null);
  const [flatReplies,setFlatReplies] = useState([]);
  const [hasMoreReplies,setHasMoreReplies] = useState(false);
  const [isLoadingReplies,setIsLoadingReplies] = useState(false);
  const [repliesTree, setRepliesTree] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const [mainReplyText, setMainReplyText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [replyingToId, setReplyingToId] = useState(null);
  const [isFetchingContext, setIsFetchingContext] = useState(false);
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (postId) loadThreadData();
    else {setIsLoading(false);setError('Choose a post to view its thread.');}
  }, [postId]);

  const loadThreadData = async () => {
    setError(null);
    setSubmitError('');
    if (!navigator.onLine) {
      const cached = localStorage.getItem(scopedStorageKey(`thread-${postId}`,userData?.id));
      if (!cached) setError('This thread is unavailable offline.');
      if (cached) {
        const parsed = JSON.parse(cached);
        setPost(parsed.post || null);
        replaceReplies(parsed.replies || []);
      }
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      // Read the local, audience-checked copy even when arriving from the
      // federation timeline. Its counters include visible remote Notes.
      const [current, replies] = await Promise.all([
        postApi.getPost(postId),
        postApi.getReplies(postId),
      ]);
      const source = postData?.id === postId ? postData : null;
      const postResult = {
        ...current,
        username: current.username || source?.handle?.replace('@', '') || source?.displayName,
        image_url: current.media?.[0]?.media_url || source?.imageUrl,
        domain: source?.domain,
        instance_url: source?.instanceUrl,
      };
      setPost(postResult);
      replaceReplies(replies);
      const cacheKey = scopedStorageKey(`thread-${postId}`, userData?.id);
      try {
        // A remote Note can have a narrower audience than its root.
        if (postResult.visibility === 'public' && !replies.some(r => r.is_remote)) {
          localStorage.setItem(cacheKey,
            JSON.stringify({ post: postResult, replies }));
        } else {
          localStorage.removeItem(cacheKey);
        }
      } catch { /* Full or disabled storage must not hide a loaded thread. */ }
    } catch (err) {
      setError('Failed to load thread');
    } finally {
      setIsLoading(false);
    }
  };

  const replaceReplies = (replies) => {
    setFlatReplies(replies || []);setRepliesTree(buildReplyTree(replies || []));setHasMoreReplies((replies || []).length >= 20);
  };
  const loadMoreReplies = async () => {
    if (isLoadingReplies) return;
    setIsLoadingReplies(true);
    try {const page = await postApi.getReplies(postId,20,flatReplies.length); const combined = [...flatReplies,...page].filter((r,i,list) => list.findIndex(x => x.id === r.id) === i);setFlatReplies(combined);setRepliesTree(buildReplyTree(combined));setHasMoreReplies(page.length >= 20);}
    catch(err){setError(err.message || 'Could not load more replies.');}finally{setIsLoadingReplies(false);}
  };

  const buildReplyTree = (flatReplies = []) => {
    if (!flatReplies || !Array.isArray(flatReplies)) {
      flatReplies = [];
    }
    const map = {};
    const roots = [];

    flatReplies.forEach(r => (map[r.id] = { ...r, children: [] }));
    flatReplies.forEach(r => {
      if (r.parent_id && map[r.parent_id]) {
        map[r.parent_id].children.push(map[r.id]);
      } else {
        roots.push(map[r.id]);
      }
    });

    return roots;
  };

  const handlePostReply = async (parentId, content) => {
    if (isOffline) {
      alert("You're offline. This action is disabled.");
      return;
    }
    if (!postId) {
      console.error('Cannot create reply: postId is missing');
      return;
    }

    setIsSubmitting(true);
    setSubmitError('');
    try {
      await postApi.createReply(postId, content, parentId);
      // A saved reply must not be submitted again if the refresh fails.
      await loadThreadData();
      return true;
    } catch {
      setSubmitError('Could not send the reply. Your draft is still here.');
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMainReplySubmit = async () => {
    if (isOffline) {
      alert("You're offline. This action is disabled.");
      return;
    }
    if (!mainReplyText.trim()) return;
    if (!await handlePostReply(null, mainReplyText)) return;
    setMainReplyText('');
  };

  const replyCount = Math.max(post?.total_reply_count || 0, flatReplies.length);

  const handleFetchFullThreadContext = async () => {
    if (!post?.id || isFetchingContext) return;

    setIsFetchingContext(true);
    try {
      const refreshed = await postApi.fetchThreadContext(post.id);
      if (refreshed?.post) {
        setPost(refreshed.post);
      }
      const replies = await postApi.getReplies(post.id);
      replaceReplies(replies);
    } catch (err) {
      console.error('Failed to fetch remote thread context:', err);
      setError('Failed to fetch full thread context from original instance.');
    } finally {
      setIsFetchingContext(false);
    }
  };

  return (
    <div className="thread-container">
      {/* Top Bar */}
      <div className="thread-navbar">
        <button className="nav-back-btn" onClick={() => onNavigate('home')}>
          ← Back
        </button>
        <span className="nav-title">Thread</span>
        <button className="nav-theme-btn" aria-label="Toggle color theme" onClick={toggleTheme}>
          {isDarkMode ? <Sun size={18}/> : <Moon size={18}/>}
        </button>
      </div>

      <div className="thread-content">

        {isOffline && (
          <div className="offline-banner">
            ⚠️ You are offline — viewing cached thread.
          </div>
        )}

        {isLoading && (
          <FeedLoading text="Loading conversation…"/>
        )}

        {error && !isLoading && (
          <div className="thread-error">
            {error}
            <button onClick={loadThreadData} className="retry-btn">Retry</button>
          </div>
        )}

        {/* Original Post */}
        {post && !isLoading && (
          <>
            <div className="root-post-card">
              {post.parent_context?.status === 'available' && post.parent_context?.post && (
                <div className="parent-context-card">
                  <span className="parent-context-label">
                    Replying to @{post.parent_context.post.username || 'remote-user'}
                  </span>
                  <div className="parent-context-content">
                    {post.parent_context.post.content ? (
                      <SafeHTMLDisplay html={post.parent_context.post.content} onHashtagClick={(tag) => onNavigate('hashtag', { hashtag: tag })} />
                    ) : '(No content)'}
                  </div>
                </div>
              )}

              {post.parent_context?.status === 'missing' && (
                <div className="parent-context-missing">
                  <div style={{ marginBottom: '8px' }}>
                    {post.parent_context?.message || 'Parent post is not cached yet.'}
                  </div>
                  <button
                    onClick={handleFetchFullThreadContext}
                    disabled={isFetchingContext || isOffline}
                    className="retry-btn"
                  >
                    {isFetchingContext ? 'Fetching...' : 'Fetch full thread from original instance'}
                  </button>
                </div>
              )}

              <div className="root-post-author">
                <div className="root-post-avatar">
                  {getInitials(post.username)}
                </div>
                <div className="root-post-meta">
                  <span className="root-post-name">@{post.username || 'unknown'}</span>
                  <span className="root-post-time">{formatTimestamp(post.created_at)}</span>
                </div>
              </div>

              <div className="root-post-body">
                <SafeHTMLDisplay html={post.content} onHashtagClick={(tag) => onNavigate('hashtag', { hashtag: tag })} />
              </div>

              {post.image_url && (
                <div className="root-post-image">
                  <ProtectedImage src={
                    post.image_url.startsWith('http') ? post.image_url
                      : post.instance_url ? `${post.instance_url}${post.image_url}`
                      : post.image_url
                  } alt="Post attachment" />
                </div>
              )}

              {post.is_remote && <ServerBadge uri={post.original_post_uri} fallback={post.domain} />}

              <div className="root-post-stats">
                <span className="stat-item"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{width:'16px',height:'16px',verticalAlign:'middle',marginRight:'4px'}}><path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z"/></svg> {replyCount} {replyCount === 1 ? 'Reply' : 'Replies'}</span>
              </div>
            </div>

            {/* Reply Composer - right under the post */}
            {userData?.id && (
              <div className="main-reply-composer">
                <div className="composer-avatar">
                  {getInitials(userData.username)}
                </div>
                <div className="composer-input-area">
                  <textarea
                    className="reply-textarea"
                    value={mainReplyText}
                    onChange={(e) => setMainReplyText(e.target.value)}
                    placeholder={`Reply to @${post.username || 'this post'}...`}
                    disabled={isOffline}
                    rows={2}
                    onFocus={(e) => { e.target.rows = 4; }}
                    onBlur={(e) => { if (!e.target.value) e.target.rows = 2; }}
                  />
                  {mainReplyText.trim() && (
                    <div className="composer-actions">
                      <span className="char-count">{mainReplyText.length}/500</span>
                      <button
                        className="reply-btn-submit"
                        onClick={handleMainReplySubmit}
                        disabled={isOffline || !mainReplyText.trim() || isSubmitting}
                      >
                        {isSubmitting ? 'Posting...' : 'Reply'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {submitError && <p role="alert">{submitError}</p>}
            {/* Replies Section */}
            <div className="replies-section">
              <div className="replies-header">
                {replyCount > 0 ? `${replyCount} ${replyCount === 1 ? 'Reply' : 'Replies'}` : 'Replies'}
              </div>

              {repliesTree.length === 0 ? (
                <div className="empty-replies">
                  <span className="empty-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{width:'32px',height:'32px'}}><path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z"/></svg></span>
                  <p>No replies yet. Be the first to reply!</p>
                </div>
              ) : (
                <div className="replies-list">
                  {repliesTree.map(reply => (
                    <ReplyItem
                      key={reply.id}
                      reply={reply}
                      depth={0}
                      replyingToId={replyingToId}
                      setReplyingToId={setReplyingToId}
                      onSubmitReply={handlePostReply}
                      isSubmitting={isSubmitting}
                      userData={userData}
                      isOffline={isOffline}
                    />
                  ))}
                </div>
              )}
              {hasMoreReplies && (
                <button className="retry-btn" onClick={loadMoreReplies} disabled={isLoadingReplies}>
                  {isLoadingReplies ? 'Loading replies…' : 'Load more replies'}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
