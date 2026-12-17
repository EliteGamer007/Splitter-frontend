'use client';
import SplitterLogo from '@/components/ui/SplitterLogo';
import TopReply from '@/components/ui/TopReply';
import { FeedLoading } from '@/components/ui/SplitterLoading';
import { Sun, Moon, Pencil, Trash2, House, Compass, UserRound, Mail, ShieldCheck, LogOut, Search, RefreshCw, Hash, ArrowUpRight, MessageCircle, Repeat2, Heart, Ellipsis, ImagePlus, Link2, Check } from 'lucide-react';
import ProtectedImage from '@/components/ui/ProtectedImage';
import { scopedStorageKey } from '@/lib/browserState';


import React, { useState, useEffect } from 'react';
import '../styles/HomePage.css';
import HomePageWalkthrough from '@/components/ui/HomePageWalkthrough';
import StoriesBar from '@/components/ui/StoriesBar';
import SafeHTMLDisplay from '@/components/ui/SafeHTMLDisplay';
import LockIcon from '@/components/ui/LockIcon';
import { interactionApi, adminApi, postApi, authApi, userApi, healthApi, messageApi, federationApi, hashtagApi, followApi, searchApi, getCurrentInstance } from '@/lib/api';

// Sample posts for demo when no backend posts available
const SAMPLE_POSTS = [
  {
    id: 'sample-1',
    author: 'alice@federate.tech',
    avatar: '👩',
    displayName: 'Alice Chen',
    handle: '@alice',
    timestamp: '2h ago',
    content: 'Just deployed a new federated instance! The decentralization is working beautifully. 🚀',
    replies: 12,
    boosts: 45,
    likes: 128,
    local: true,
    visibility: 'public'
  },
  {
    id: 'sample-2',
    author: 'bob@community.social',
    avatar: '👨',
    displayName: 'Bob Smith',
    handle: '@bob',
    timestamp: '4h ago',
    content: 'Love the transparency in this federated model. No hidden algorithms, just real human connections. 💙',
    replies: 8,
    boosts: 32,
    likes: 95,
    local: false,
    visibility: 'public'
  },
  {
    id: 'sample-3',
    author: 'charlie@tech-minds.io',
    avatar: '👨‍💻',
    displayName: 'Charlie Dev',
    handle: '@charlie',
    timestamp: '6h ago',
    content: 'Implemented end-to-end encryption for DMs. Your messages are truly private now. 🔐',
    replies: 24,
    boosts: 67,
    likes: 234,
    local: false,
    visibility: 'public'
  }
];

import { useTheme } from '@/components/ui/theme-provider';

export default function HomePage({ onNavigate, userData, updateUserData, handleLogout, isAuthenticated, backendConnected, hasUnreadMessages, initialTab = 'home' }) {
  const { theme, toggleTheme } = useTheme();



  const isDarkMode = theme === 'dark';
  const [activeTab, setActiveTab] = useState(initialTab);
  const [newPostText, setNewPostText] = useState('');
  const [newPostVisibility, setNewPostVisibility] = useState(userData?.default_visibility || 'public');
  const [newPostExpiryMinutes, setNewPostExpiryMinutes] = useState('0');
  const [feedOffset,setFeedOffset] = useState(0);
  const [refreshCount,setRefreshCount] = useState(0);
  const [hasMoreFeed,setHasMoreFeed] = useState(false);
  const [posts, setPosts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isPosting, setIsPosting] = useState(false);
  const [error, setError] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [copied,setCopied] = useState('');
  const copyLink = async (post) => {
    const url = new URL(location.pathname,location.origin);
    url.searchParams.set('page', post.visibility === 'public' ? 'explore' : 'thread');
    url.searchParams.set('postId', post.id);
    try {
      await navigator.clipboard.writeText(url.href);
      setCopied(post.id);
      setTimeout(()=>setCopied(prev=>prev===post.id ? '' : prev),2000);
    } catch {
      window.prompt('Copy this post link', url.href);
    }
  };
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [externalHandleSuggestion, setExternalHandleSuggestion] = useState('');

  const [hashtagSearchResults, setHashtagSearchResults] = useState([]);
  const [trendingHashtags, setTrendingHashtags] = useState([]);
  const [followingUsers, setFollowingUsers] = useState(new Set());
  const [followLoading, setFollowLoading] = useState(new Set());
  const [followingData, setFollowingData] = useState([]); // Store fuller user objects for tagging
  const [tagSuggestions, setTagSuggestions] = useState([]);
  const [showTagSuggestions, setShowTagSuggestions] = useState(false);
  const [cursorPosition, setCursorPosition] = useState(0);

  // Helper: check if a user is followed (supports both local ID and remote username@domain)
  const isUserFollowed = (user) => {
    if (!user) return false;
    if (followingUsers.has(user.id)) return true;
    if (user.is_remote && user.username && user.domain) {
      return followingUsers.has(`${user.username}@${user.domain}`);
    }
    return false;
  };
  const [isOffline, setIsOffline] = useState(false);

  // Edit/Delete state
  const [editingPostId, setEditingPostId] = useState(null);
  const [editText, setEditText] = useState('');
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);

  // Report / appeal state
  const [reportMenuPostId, setReportMenuPostId] = useState(null);
  const [reportModalPostId, setReportModalPostId] = useState(null);
  const [reportReason, setReportReason] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportSuccess, setReportSuccess] = useState('');


  const getOriginForDomain = (domain) => {
    const current = getCurrentInstance();
    if (domain === 'splitter-2' && current.domain !== domain) {
      if (!process.env.NEXT_PUBLIC_INSTANCE_2_URL) return '';
      return new URL(process.env.NEXT_PUBLIC_INSTANCE_2_URL).origin;
    }
    return new URL(current.url).origin;
  };

  const resolveAssetURL = (assetPath, domain) => {
    if (!assetPath) return '';
    if (/^https?:\/\//.test(assetPath)) return assetPath;
    if (!/^\/?(?:api|uploads|media)\//.test(assetPath)) return '';
    const origin = getOriginForDomain(domain);
    if (!origin) return '';
    return origin + '/' + assetPath.replace(/^\//, '');
  };

  const dedupePosts = (list) => {
    if (!list || list.length === 0) return [];
    // Build a content fingerprint map; when both local and remote copies exist, keep the local one
    const contentMap = new Map(); // contentKey -> post
    for (const post of list) {
      const contentKey = `${(post.content || '').trim().substring(0, 200)}||${(post.displayName || post.author || '').toLowerCase()}||${post.createdAt || ''}`;
      const existing = contentMap.get(contentKey);
      if (!existing) {
        contentMap.set(contentKey, post);
      } else if (existing.isRemote && !post.isRemote) {
        // Prefer local copy over remote copy
        contentMap.set(contentKey, post);
      }
      // If existing is local and new is remote, skip the remote copy
    }
    // Also dedup by exact ID
    const seenIds = new Set();
    return Array.from(contentMap.values()).filter(post => {
      if (seenIds.has(post.id)) return false;
      seenIds.add(post.id);
      return true;
    });
  };

  const parseRemoteIdentity = (post, fallbackDomain) => {
    let username = post.username || '';
    let domain = post.domain || fallbackDomain;

    const authorDid = typeof post.author_did === 'string' ? post.author_did : '';
    if (authorDid.startsWith('http://') || authorDid.startsWith('https://')) {
      try {
        const parsed = new URL(authorDid);
        const pathParts = parsed.pathname.split('/').filter(Boolean);
        if (!username && pathParts.length > 0) {
          username = pathParts[pathParts.length - 1] || '';
        }
        if (parsed.host.includes('localhost:8001') || parsed.host.includes('splitter-2.onrender.com')) {
          domain = 'splitter-2';
        } else if (parsed.host.includes('localhost:8000') || parsed.host.includes('splitter-m0kv.onrender.com')) {
          domain = 'splitter-1';
        } else if (!post.domain) {
          domain = parsed.hostname || domain;
        }
      } catch {
      }
    }

    return { username, domain };
  };

  const parseExternalHandle = (raw) => {
    const trimmed = (raw || '').trim();
    const match = trimmed.match(/^@?([a-z0-9_.-]{1,64})@([a-z0-9.-]+\.[a-z]{2,})$/i);
    if (!match) return null;
    return {
      username: match[1],
      domain: match[2].toLowerCase(),
      handle: `@${match[1]}@${match[2].toLowerCase()}`,
    };
  };

  useEffect(() => {setActiveTab(initialTab);}, [initialTab]);

  // Fetch posts on mount and when tab changes
  useEffect(() => {
    setPosts([]);
    setHasMoreFeed(false);
    fetchPosts();
  }, [activeTab]);

  // Fetch trending hashtags
  useEffect(() => {
    const fetchTrending = async () => {
      try {
        const data = await hashtagApi.getTrending(5);
        setTrendingHashtags(Array.isArray(data) ? data : []);
      } catch (err) {
        console.log('Failed to fetch trending hashtags:', err);
      }
    };
    fetchTrending();
  }, []);

  useEffect(() => {
    const updateStatus = () => {
      setIsOffline(!navigator.onLine);
    };

    updateStatus();

    window.addEventListener("online", updateStatus);
    window.addEventListener("offline", updateStatus);

    return () => {
      window.removeEventListener("online", updateStatus);
      window.removeEventListener("offline", updateStatus);
    };
  }, []);

  // Fetch current user's following list and update counts on mount
  useEffect(() => {
    const loadFollowingListAndCounts = async () => {
      if (!userData?.id) return;

      try {
        const following = await followApi.getFollowing(userData.id);

        // Create a Set of user IDs and username@domain keys for following
        // This handles both local users (by ID) and remote ghost users (by username@domain)
        const followingIds = new Set();
        (following || []).forEach(user => {
          followingIds.add(user.id);
          if (user.username && user.instance_domain) {
            followingIds.add(`${user.username}@${user.instance_domain}`);
          }
        });
        setFollowingUsers(followingIds);
        setFollowingData(following || []);
        console.log('Loaded following list:', followingIds);

        // Fetch and update follower/following counts
        try {
          const stats = await followApi.getFollowStats(userData.id);
          if (updateUserData && Number.isInteger(stats?.followers) && Number.isInteger(stats?.following)) {
            updateUserData({followers: stats.followers, following: stats.following});
          }
        } catch (statsErr) {
          console.error('Failed to load follow stats:', statsErr);
        }
      } catch (err) {
        console.error('Failed to load following list:', err);
      }
    };

    loadFollowingListAndCounts();
  }, [userData?.id]);

  const handleComposerChange = (e) => {
    const text = e.target.value;
    const pos = e.target.selectionStart;
    setNewPostText(text);
    setCursorPosition(pos);

    // Tag detection logic
    const lastAt = text.lastIndexOf('@', pos - 1);
    if (lastAt !== -1 && (lastAt === 0 || /\s/.test(text[lastAt - 1]))) {
      const query = text.substring(lastAt + 1, pos);
      if (!/\s/.test(query)) {
        const filtered = followingData.filter(user => 
            user.username.toLowerCase().startsWith(query.toLowerCase()) ||
            user.display_name?.toLowerCase().startsWith(query.toLowerCase())
        );
        setTagSuggestions(filtered);
        setShowTagSuggestions(filtered.length > 0);
      } else {
        setShowTagSuggestions(false);
      }
    } else {
      setShowTagSuggestions(false);
    }
  };

  const selectTag = (user) => {
    const text = newPostText;
    const pos = cursorPosition;
    const lastAt = text.lastIndexOf('@', pos - 1);
    const beforeAt = text.substring(0, lastAt);
    const afterPos = text.substring(pos);
    const handle = `@${user.username}@${user.instance_domain || user.domain || 'local'} `;
    setNewPostText(beforeAt + handle + afterPos);
    setShowTagSuggestions(false);
  };

  // Search users and hashtags
  const handleSearch = async () => {
    if (searchQuery.length < 2) return;

    setIsSearching(true);
    try {
      const current = getCurrentInstance();

      // Search local users first
      const localResult = await searchApi.searchUsers(searchQuery);
      const localUsers = (localResult.users || [])
        .map(u => {
          const instanceDomain = u.instance_domain || '';
          const isGhostRemote = instanceDomain && instanceDomain !== 'localhost' && instanceDomain !== current.domain;
          return {
            ...u,
            is_remote: isGhostRemote,
            domain: instanceDomain || current.domain,
          };
        })
        .filter(u => !u.is_remote);

      // Also search federated users
      let federatedUsers = [];
      try {
        const fedResult = await federationApi.searchUsers(searchQuery);
        federatedUsers = (fedResult.users || []).filter(u => u.is_remote).map(u => ({
          ...u,
          is_remote: true,
        }));
      } catch (fedErr) {
        console.log('Federation search unavailable:', fedErr);
      }

      // Also search hashtags
      const cleanQuery = searchQuery.startsWith('#') ? searchQuery.slice(1) : searchQuery;
      let hashtagResults = [];
      try {
        hashtagResults = await hashtagApi.searchHashtags(cleanQuery, 5);
        if (!Array.isArray(hashtagResults)) hashtagResults = [];
      } catch (htErr) {
        console.log('Hashtag search unavailable:', htErr);
      }
      setHashtagSearchResults(hashtagResults);

      // Merge local + federated, deduplicate by id+domain
      const seenUsernames = new Set();
      const merged = [];
      for (const u of localUsers) {
        const key = `${u.id || ''}|${u.username}@${u.domain || u.instance_domain || 'local'}`;
        if (!seenUsernames.has(key)) {
          seenUsernames.add(key);
          merged.push(u);
        }
      }
      for (const u of federatedUsers) {
        const key = `${u.id || ''}|${u.username}@${u.domain || 'remote'}`;
        if (!seenUsernames.has(key)) {
          seenUsernames.add(key);
          merged.push(u);
        }
      }

      console.log('Search results (merged):', merged);
      setSearchResults(merged);
      if (merged.length > 0) {
        console.log('First user object:', merged[0]);
      }
      setShowSearchResults(true);
    } catch (err) {
      console.error('Search failed:', err);
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  const handleExternalHandleSearch = async (handle) => {
    if (!handle) return;

    setIsSearching(true);
    try {
      const result = await federationApi.searchExternalHandle(handle);
      const remoteUsers = (result.users || []).filter((u) => u.is_remote);
      setSearchResults(remoteUsers);
      setHashtagSearchResults([]);
      setShowSearchResults(true);
    } catch (err) {
      console.error('External handle search failed:', err);
      setSearchResults([]);
      setHashtagSearchResults([]);
      setShowSearchResults(true);
    } finally {
      setIsSearching(false);
    }
  };

  // Debounced search
  useEffect(() => {
    if (searchQuery.length >= 2) {
      const parsed = parseExternalHandle(searchQuery);
      setExternalHandleSuggestion(parsed?.handle || '');
      if (parsed) {
        setShowSearchResults(true);
      }
      const timer = setTimeout(handleSearch, 400);
      return () => clearTimeout(timer);
    } else {
      setExternalHandleSuggestion('');
      setShowSearchResults(false);
      setSearchResults([]);
    }
  }, [searchQuery]);

  // Start DM with user
  const startDMWithUser = async (user) => {
    try {
      await messageApi.startConversation(user.id);
      setShowSearchResults(false);
      setSearchQuery('');
      onNavigate('dm', { selectedUser: user });
    } catch (err) {
      console.error('Failed to start conversation:', err);
      alert('Failed to start conversation: ' + err.message);
    }
  };

  // Follow/Unfollow user (handles both local and remote users)
  const handleFollowToggle = async (userId, user = null) => {
    console.log('Follow toggle called for userId:', userId, 'user:', user);
    const isFollowing = isUserFollowed(user || { id: userId });
    const remoteKey = user?.is_remote && user?.username && user?.domain
      ? `${user.username}@${user.domain}` : null;

    // Add to loading set
    setFollowLoading(prev => new Set(prev).add(userId));

    try {
      if (isFollowing) {
        console.log('Unfollowing user:', userId);
        await followApi.unfollowUser(userId);
        setFollowingUsers(prev => {
          const next = new Set(prev);
          next.delete(userId);
          if (remoteKey) next.delete(remoteKey);
          return next;
        });
      } else {
        // For remote users, use federation follow
        if (user && user.is_remote && user.username && user.domain) {
          console.log('Federation following remote user:', `@${user.username}@${user.domain}`);
          await federationApi.followRemoteUser(`${user.username}@${user.domain}`);
        } else {
          console.log('Following local user:', userId);
          await followApi.followUser(userId);
        }
        setFollowingUsers(prev => {
          const next = new Set(prev).add(userId);
          if (remoteKey) next.add(remoteKey);
          return next;
        });
      }
      console.log('Follow operation successful');
      // Refresh feed so newly followed user's posts appear in Home tab
      fetchPosts();
    } catch (err) {
      console.error('Follow operation failed:', err);
      alert(`Failed to ${isFollowing ? 'unfollow' : 'follow'} user: ${err.message}`);
    } finally {
      // Remove from loading set
      setFollowLoading(prev => {
        const next = new Set(prev);
        next.delete(userId);
        return next;
      });
    }
  };

  const feedRequest = React.useRef(0);
  const fetchPosts = async (loadMore = false) => {
    const request = ++feedRequest.current;
    const append = loadMore === true;
    const offset = append ? feedOffset : 0;
    if (!navigator.onLine) {
      const cached = localStorage.getItem(scopedStorageKey(`timeline-${activeTab}`, userData?.id));
      if (cached) {
        try {
          setPosts(JSON.parse(cached));
        } catch (e) {
          console.error("Failed to parse cached timeline:", e);
        }
      }
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      let feedPosts;
      let pageSize = 0;
      const token = typeof window !== 'undefined' ? localStorage.getItem('jwt_token') : null;

      if (activeTab === 'home') {
        // Home tab: use authenticated feed endpoint (backend JOINs on follows table)
        if (token) {
          try {
            feedPosts = await postApi.getFeed(20, offset);

            // Also merge remote followed user posts from federated timeline
            try {
              const following = await followApi.getFollowing(userData?.id, 50, 0);
              const followedHandles = new Set(
                (following || [])
                  .filter(u => {
                    const domain = u.instance_domain || u.domain || '';
                    return domain && domain !== 'localhost' && domain !== getCurrentInstance().domain;
                  })
                  .map(u => `${u.username}@${u.instance_domain || u.domain}`.toLowerCase())
              );

              if (followedHandles.size > 0) {
                const fedResult = await federationApi.getTimeline(20,offset);
                const followedRemotePosts = (fedResult.posts || []).filter(p => {
                  if (!p.is_remote) return false;
                  const identity = parseRemoteIdentity(p, getCurrentInstance().domain);
                  const handle = `${identity.username || p.username || ''}@${identity.domain || p.domain || ''}`.toLowerCase();
                  return followedHandles.has(handle);
                });
                feedPosts = [...(feedPosts || []), ...followedRemotePosts];
              }
            } catch (mergeErr) {
              console.log('Followed remote merge skipped:', mergeErr);
            }
          } catch (authErr) {
            feedPosts = await postApi.getPublicFeed(20, offset, false);
          }
        } else {
          feedPosts = await postApi.getPublicFeed(20, offset, false);
        }
      } else if (activeTab === 'local') {
        // Local tab: local_only = true
        feedPosts = await postApi.getPublicFeed(20, offset, true);
      } else if (activeTab === 'federated') {
        // Federated tab: fetch from federation timeline (includes remote posts)
        try {
          const fedResult = await federationApi.getTimeline(20,offset);
          feedPosts = fedResult.posts || [];
        } catch (fedErr) {
          console.error('Federation timeline failed, falling back:', fedErr);
          feedPosts = await postApi.getPublicFeed(20, offset, false);
        }
      }

      if (request !== feedRequest.current) return;
      pageSize = Math.min(20,(feedPosts || []).length);setHasMoreFeed(pageSize >= 20);setFeedOffset(offset + pageSize);
      if (feedPosts && feedPosts.length > 0) {
        const instanceInfo = getCurrentInstance();
        const transformedPosts = feedPosts.map(post => {
          const identity = parseRemoteIdentity(post, instanceInfo.domain);
          let derivedDomain = identity.domain || instanceInfo.domain;
          // For remote posts with a plain UUID author_did, don't use it as username
          const didLooksLikeUrl = post.author_did?.startsWith('http');
          const derivedUsername = identity.username ||
            (didLooksLikeUrl ? post.author_did?.split('/').pop() : null) ||
            post.display_name?.toLowerCase().replace(/\s+/g, '_') ||
            'user';

          // Hide domain if it's the exact same as username (UUID bug) or if it's the current instance
          const isActuallyRemote = post.is_remote && derivedDomain && derivedDomain !== instanceInfo.domain && derivedDomain !== derivedUsername;
          const authorFull = isActuallyRemote ? `${derivedUsername}@${derivedDomain}` : `${derivedUsername}`;

          return {
            id: post.id,
            author: authorFull,
            authorId: post.author_id || post.user_id,
            avatar: post.avatar_url || '👤',
            displayName: post.display_name || derivedUsername || 'Unknown',
            handle: `@${derivedUsername}`,
            timestamp: formatTimestamp(post.created_at),
            createdAt: post.created_at,
            updatedAt: post.updated_at,
            content: post.content,
            replies: post.total_reply_count ?? post.direct_reply_count ?? 0,
            boosts: post.repost_count || 0,
            likes: post.like_count || 0,
            local: post.is_remote !== undefined ? !post.is_remote : (post.is_local !== undefined ? post.is_local : true),
            isRemote: post.is_remote || false,
            domain: derivedDomain,
            showDomain: isActuallyRemote,
            instanceUrl: post.instance_url || null,
            visibility: post.visibility || 'public',
            expiresAt: post.expires_at || null,
            liked: post.liked || false,
            reposted: post.reposted || false,
            bookmarked: post.bookmarked || false,
            imageUrl: post.media?.[0]?.media_url || null
          };
        });
        const currentDomain = instanceInfo.domain;
        let filteredPosts = dedupePosts(transformedPosts);

        if (activeTab === 'local') {
          filteredPosts = filteredPosts.filter((item) => !item.isRemote);
        } else if (activeTab === 'federated') {
          filteredPosts = filteredPosts.filter((item) => item.isRemote);
        }

        const nextPosts = append ? dedupePosts([...posts,...filteredPosts]) : filteredPosts;
        setPosts(nextPosts);
        localStorage.setItem(
          scopedStorageKey(`timeline-${activeTab}`, userData?.id),
          JSON.stringify(nextPosts)
        );
      } else {
        if (!append) setPosts([]);
      }
    } catch (err) {
      if (request !== feedRequest.current) return;
      setError(err.message || 'Could not load posts. Please retry.');
      if (!append) setPosts([]);
    } finally {
      if (request === feedRequest.current) setIsLoading(false);
    }
  };

  const formatTimestamp = (isoString) => {
    if (!isoString) return 'unknown';
    const date = new Date(isoString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString(undefined, {day:"numeric",month:"short",year:"numeric"});
  };

  const formatRemainingLifetime = (expiresAt) => {
    if (!expiresAt) return '';
    const expiryDate = new Date(expiresAt);
    const diffMs = expiryDate.getTime() - Date.now();
    if (Number.isNaN(expiryDate.getTime()) || diffMs <= 0) {
      return 'Expired';
    }
    const minutes = Math.floor(diffMs / 60000);
    if (minutes < 60) return `${minutes}m left`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h left`;
    const days = Math.floor(hours / 24);
    return `${days}d left`;
  };

  const handlePostCreate = async () => {
    if (isOffline) {
      alert("You're offline. This action is disabled.");
      return;
    }
    // allow text OR image OR both
    if (!newPostText.trim() && !selectedFile) return;

    setIsPosting(true);

    try {
      const newPost = await postApi.createPost(
        newPostText.trim(),          // always send content
        newPostVisibility,
        selectedFile || undefined,   // always send file if exists
        newPostExpiryMinutes === '0' ? null : Number(newPostExpiryMinutes)
      );

      const transformedPost = {
        id: newPost.id,
        author: `${userData.username}@${userData.server}`,
        authorId: userData.id,
        avatar: userData.avatar,
        displayName: userData.displayName,
        handle: `@${userData.username}`,
        timestamp: 'now',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        content: newPost.content,
        expiresAt: newPost.expires_at || null,
        replies: 0,
        boosts: 0,
        likes: 0,
        local: true,
        visibility: newPostVisibility,
        imageUrl: newPost.media?.[0]?.media_url || null
      };

      setPosts(prev => dedupePosts([transformedPost, ...prev]));

      // Refresh trending hashtags after posting (in case new hashtags were used)
      try {
        const freshTrending = await hashtagApi.getTrending(5);
        setTrendingHashtags(Array.isArray(freshTrending) ? freshTrending : []);
      } catch (_) {}

      // reset composer
      setNewPostText('');
      setSelectedFile(null);
      setPreviewUrl(null);
      setNewPostExpiryMinutes('0');

    } catch (err) {
      setError('Failed to create post: ' + err.message);
    } finally {
      setIsPosting(false);
    }
  };

  // Edit post
  const handleEditStart = (post) => {
    setEditingPostId(post.id);
    setEditText(post.content);
  };

  const handleEditCancel = () => {
    setEditingPostId(null);
    setEditText('');
  };

  const handleEditSave = async (postId) => {
    if (isOffline) {
      alert("You're offline. This action is disabled.");
      return;
    }
    if (!editText.trim()) return;

    try {
      await postApi.updatePost(postId, editText);
      setPosts(prev => prev.map(p =>
        p.id === postId
          ? { ...p, content: editText, updatedAt: new Date().toISOString() }
          : p
      ));
      setEditingPostId(null);
      setEditText('');
    } catch (err) {
      alert('Failed to update post: ' + err.message);
    }
  };

  // Delete post
  const handleDeleteConfirm = async (postId) => {
    if (isOffline) {
      alert("You're offline. This action is disabled.");
      return;
    }
    try {
      await postApi.deletePost(postId);
      setPosts(prev => prev.filter(p => p.id !== postId));
      setDeleteConfirmId(null);
    } catch (err) {
      alert('Failed to delete post: ' + err.message);
    }
  };

  const handleLike = async (postId) => {
    if (isOffline) {
      alert("You're offline. This action is disabled.");
      return;
    }
    try {
      const post = posts.find(p => p.id === postId);
      if (post?.liked) {
        await interactionApi.unlikePost(postId);
        setPosts(prev => prev.map(p =>
          p.id === postId ? { ...p, liked: false, likes: p.likes - 1 } : p
        ));
      } else {
        await interactionApi.likePost(postId);
        setPosts(prev => prev.map(p =>
          p.id === postId ? { ...p, liked: true, likes: p.likes + 1 } : p
        ));
      }
    } catch (err) {
      console.error('Like failed:', err);
    }
  };

  const handleRepost = async (postId) => {
    if (isOffline) {
      alert("You're offline. This action is disabled.");
      return;
    }
    try {
      const post = posts.find(p => p.id === postId);
      if (post?.reposted) {
        await interactionApi.unrepostPost(postId);
        setPosts(prev => prev.map(p =>
          p.id === postId ? { ...p, reposted: false, boosts: p.boosts - 1 } : p
        ));
      } else {
        await interactionApi.repostPost(postId);
        setPosts(prev => prev.map(p =>
          p.id === postId ? { ...p, reposted: true, boosts: p.boosts + 1 } : p
        ));
      }
    } catch (err) {
      console.error('Repost failed:', err);
    }
  };

  // Check if post was edited
  const isEdited = (post) => {
    if (!post.createdAt || !post.updatedAt) return false;
    return new Date(post.updatedAt).getTime() - new Date(post.createdAt).getTime() > 1000;
  };

  // Check if current user owns the post
  const isOwnPost = (post) => {
    if (post.isRemote) return false;
    if (post.authorId) return post.authorId === userData?.id;
    return !!userData?.username && post.handle === '@' + userData.username;
  };

  const handleReportSubmit = async () => {
    if (!reportModalPostId || !reportReason) return;
    setReportSubmitting(true);
    try {
      await postApi.reportPost(reportModalPostId, reportReason);
      setReportSuccess('Report submitted. Our AI moderation system will review it shortly.');
      setTimeout(() => { setReportModalPostId(null); setReportSuccess(''); }, 3000);
    } catch (err) {
      setReportSuccess('Failed to submit report: ' + (err.message || 'Unknown error'));
    } finally {
      setReportSubmitting(false);
    }
  };

  const getVisibilityIcon = (visibility) => {
    switch (visibility) {
      case 'followers': return '(followers)';
      case 'circle': return '(circle)';
      default: return '(public)';
    }
  };

  const topics = trendingHashtags.length ? trendingHashtags :
    [...new Set(posts.flatMap(p=>p.content?.match(/#[\p{L}\p{N}_]+/gu) || []))].slice(0,5).map(t=>({tag:t.slice(1)}));

  return (
    <div className="home-container" onClick={() => setReportMenuPostId(null)}>

      {/* Top Navigation */}
      <nav className="home-nav">
        <button className="feed-brand" aria-label="Splitter home" onClick={()=>onNavigate('home')}>
          <SplitterLogo/>
        </button>
          <div className="nav-search-wrap" onKeyDown={e=>{if (e.key === "Escape") setShowSearchResults(false);}} onBlur={event=>{if (!event.currentTarget.contains(event.relatedTarget)) setShowSearchResults(false);}}>
            <Search size={17} aria-hidden="true"/>
            <input
              type="text"
              aria-label="Search users or hashtags" placeholder="Search users or #hashtags..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={()=>{if (searchQuery.length >= 2) setShowSearchResults(true);}}
              className="nav-search"
            />
            {showSearchResults && (
              <section className="feed-search" aria-label="Search results">
                {externalHandleSuggestion && <button onClick={()=>handleExternalHandleSearch(externalHandleSuggestion)}>
                  Search other servers for {externalHandleSuggestion}
                </button>}
                {isSearching ? <p role="status">Searching…</p> : <>
                  {!searchResults.length && !hashtagSearchResults.length && <p>No people or topics found.</p>}
                  {hashtagSearchResults.map(ht=><button className="feed-topic" key={ht.tag} onClick={()=>onNavigate('hashtag',{hashtag:ht.tag})}>
                    <Hash size={16}/><span>{ht.tag}</span><small>{ht.count} posts</small>
                  </button>)}
                  {searchResults.map((user,idx)=>(
                    <div className="feed-match" key={user.did || user.actor_uri || user.id || idx}>
                      <button className="feed-identity" onClick={()=>{
                        onNavigate('profile', {
                          userId: user.id || null,
                          remoteUser: user.is_remote ? {
                            id: user.id || null,
                            username: user.username,
                            display_name: user.display_name,
                            avatar_url: user.avatar_url,
                            domain: user.domain || user.instance_domain,
                            did: user.did || user.actor_uri || '',
                            actor_uri: user.actor_uri || '',
                            is_remote: true,
                          } : null,
                        });
                      }}>
                        <ProtectedImage avatarName={user.username} src={resolveAssetURL(user.avatar_url,user.domain || user.instance_domain)} alt="" className="account-face"/>
                        <span><strong>{user.display_name || user.username}</strong>
                          <small>@{user.username}@{user.domain || user.instance_domain || 'local'}</small>
                        </span>
                      </button>
                      {user.id !== userData.id && <>
                        <button disabled={followLoading.has(user.id)} onClick={()=>handleFollowToggle(user.id,user)}>
                          {followLoading.has(user.id) ? '…' : isUserFollowed(user) ? 'Following' : 'Follow'}
                        </button>
                        <button aria-label={'Message @'+user.username} onClick={()=>startDMWithUser(user)}><Mail size={16}/></button>
                      </>}
                    </div>
                  ))}
                </>}
                <button onClick={()=>setShowSearchResults(false)}>Close</button>
              </section>
            )}
          </div>
        <div className="feed-tools">
          <button aria-label="Toggle color theme" title="Toggle color theme" onClick={toggleTheme}>
            {isDarkMode ? <Sun size={18}/> : <Moon size={18}/>}
          </button>
          <button className="nav-btn-profile" onClick={()=>onNavigate('profile')} aria-label="My profile">
            <ProtectedImage avatarName={userData.username} src={resolveAssetURL(userData.avatar,userData.server)} alt="" className="account-face"/>
          </button>
          {handleLogout && <button onClick={handleLogout} title="Logout" aria-label="Log out"><LogOut size={17}/></button>}
        </div>
      </nav>

      <div className="home-layout">
        <aside className="home-sidebar">
          <nav aria-label="Account" className="sidebar-links">
            <button className="sidebar-link active" onClick={()=>onNavigate('home')}><House/>Home</button>
            <button className="sidebar-link" onClick={()=>onNavigate('explore')}><Compass/>Explore</button>
            <button className="sidebar-link messages-btn" onClick={()=>onNavigate('dm')}>
              <Mail/>Messages{hasUnreadMessages && <i aria-label="Unread messages"/>}
            </button>
            <button className="sidebar-link" onClick={()=>onNavigate('profile')}><UserRound/>Profile</button>
            <button className="sidebar-link security-btn" onClick={()=>onNavigate('security')}><ShieldCheck/>Security</button>
          </nav>
          <section className="feed-person" aria-label="Your profile">
            <button className="feed-profile" onClick={()=>onNavigate('profile')}>
              <ProtectedImage avatarName={userData.username} src={resolveAssetURL(userData.avatar,userData.server)}
                alt="Your avatar" className="feed-portrait"/>
              <strong>{userData.displayName || userData.username}</strong>
              <small>@{userData.username}@{userData.server}</small>
            </button>
            <div className="feed-counts">
              <span><b>{userData.following || 0}</b> Following</span>
              <span><b>{userData.followers || 0}</b> Followers</span>
            </div>
            <button className="feed-settings" onClick={()=>onNavigate('security')}>Settings</button>
          </section>
        </aside>
        <main className="home-feed">
        <div className="nav-center">
          <button
            className={`nav-item ${activeTab === 'home' ? 'active' : ''}`}
            onClick={() => onNavigate('home',{tab:'home'})}
            title="Posts from people you follow"
          >
            Following
          </button>
          <button
            className={`nav-item ${activeTab === 'local' ? 'active' : ''}`}
            onClick={() => onNavigate('home',{tab:'local'})}
            title="Show only posts from your local instance"
          >
            Local
          </button>
          <button
            className={`nav-item ${activeTab === 'federated' ? 'active' : ''}`}
            onClick={() => onNavigate('home',{tab:'federated'})}
            title="Show only posts from remote federated instances"
          >
            Federated
          </button>
          <button className="feed-refresh" aria-label="Refresh feed" title="Refresh feed" disabled={isLoading || isOffline} onClick={()=>{setRefreshCount(n=>n+1);fetchPosts();}}><RefreshCw size={16}/></button>
        </div>
          {/* Stories Bar */}
          <StoriesBar currentUser={userData} />
          {isOffline && (
            <div
              style={{
                background: "rgba(255,170,0,0.15)",
                border: "1px solid #ffaa00",
                color: "#ffaa00",
                padding: "10px",
                borderRadius: "8px",
                marginBottom: "16px",
                textAlign: "center"
              }}
            >
              ⚠️ You are offline. Viewing cached posts (read-only mode).
            </div>
          )}
          {/* Error display */}
          {error && (
            <div style={{
              background: 'rgba(255, 68, 68, 0.1)',
              border: '1px solid #ff4444',
              color: '#ff4444',
              padding: '12px',
              borderRadius: '8px',
              marginBottom: '16px'
            }}>
              ⚠️ {error}
            </div>
          )}

          {/* Composer */}
          <div className="feed-composer post-create" data-draft={!!newPostText || !!selectedFile}>
            <div className="composer-header">
              <ProtectedImage avatarName={userData.username} src={resolveAssetURL(userData.avatar,userData.server)} alt="" className="account-face"/>
              <h2>What's happening, {userData.displayName?.split(' ')[0] || userData.username}?</h2>
              <HomePageWalkthrough />
            </div>
            <div className="composer-body" style={{ position: 'relative' }}>
              {showTagSuggestions && (
                <div style={{
                  position: 'absolute',
                  bottom: '100%',
                  left: 0,
                  right: 0,
                  background: 'var(--paper)',
                  border: '1px solid var(--link)',
                  borderRadius: '8px',
                  marginBottom: '8px',
                  maxHeight: '200px',
                  overflowY: 'auto',
                  zIndex: 1000,
                  boxShadow: '0 0 20px rgba(0, 217, 255, 0.2)'
                }}>
                  {tagSuggestions.map(user => (
                    <div
                      key={user.id}
                      onClick={() => selectTag(user)}
                      style={{
                        padding: '10px 16px',
                        borderBottom: '1px solid #333',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '12px',
                        cursor: 'pointer',
                        transition: 'background 0.2s'
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.background = 'var(--wash)'}
                      onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                    >
                      <div style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '50%',
                        background: 'var(--wash)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '14px'
                      }}>
                        <ProtectedImage avatarName={user.username} src={resolveAssetURL(user.avatar_url, user.instance_domain)} alt="" className="avatar-image-fill" />
                      </div>
                      <div>
                        <div style={{ color: 'var(--ink)', fontWeight: '600', fontSize: '14px' }}>{user.display_name || user.username}</div>
                        <div style={{ color: 'var(--muted)', fontSize: '12px' }}>@{user.username}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <textarea
                className="composer-textarea" rows={2} aria-label="Write a post"
                placeholder="Share your thoughts with the federated network..."
                value={newPostText}
                onChange={handleComposerChange}
                maxLength="500"
                disabled={isPosting || isOffline}
              />

              {/* Media Preview */}
              {previewUrl && (
                <div style={{ position: 'relative', margin: '10px 0', maxWidth: '100%' }}>
                  <ProtectedImage
                    src={previewUrl}
                    alt="Preview"
                    style={{
                      maxHeight: '300px',
                      maxWidth: '100%',
                      borderRadius: '8px',
                      objectFit: 'cover'
                    }}
                  />
                  <button
                    onClick={() => {
                      setSelectedFile(null);
                      setPreviewUrl(null);
                      // Reset file input
                      const fileInput = document.getElementById('post-media-input');
                      if (fileInput) fileInput.value = '';
                    }}
                    style={{
                      position: 'absolute',
                      top: '8px',
                      right: '8px',
                      background: 'rgba(0,0,0,0.6)',
                      color: 'white',
                      border: 'none',
                      borderRadius: '50%',
                      width: '28px',
                      height: '28px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '16px'
                    }}
                  >
                    ×
                  </button>
                </div>
              )}

              <div className="composer-footer">
                <div className="composer-info">
                  <span className="char-count">
                    {newPostText.length}/500
                  </span>
                  {/* Visibility Selector */}
                  <select
                    value={newPostVisibility}
                    onChange={(e) => setNewPostVisibility(e.target.value)}
                    title="Choose who can see this post"
                  >
                    <option value="public">Public</option>
                    <option value="followers">Followers</option>
                    <option value="circle">Circle</option>
                  </select>
                  <select
                    value={newPostExpiryMinutes}
                    onChange={(e) => setNewPostExpiryMinutes(e.target.value)}
                    title="Optional auto-expiration"
                  >
                    <option value="0">No expiry</option>
                    <option value="60">1 Hour</option>
                    <option value="360">6 Hours</option>
                    <option value="1440">24 Hours</option>
                    <option value="4320">3 Days</option>
                  </select>
                </div>
                <div className="composer-actions">
                  <input
                    type="file"
                    id="post-media-input"
                    accept="image/png, image/jpeg, image/gif"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        const file = e.target.files[0];

                        // Validate size
                        if (file.size > 5 * 1024 * 1024) {
                          alert('File size exceeds 5MB limit.');
                          return;
                        }

                        setSelectedFile(file);
                        const url = URL.createObjectURL(file);
                        setPreviewUrl(url);
                      }
                    }}
                  />
                  <button
                    className="composer-btn-media"
                    onClick={() => document.getElementById('post-media-input').click()}
                    title="Attach media (max 5MB)" aria-label="Attach media"
                    disabled={isPosting || isOffline}
                  >
                    <ImagePlus size={18}/> <span>Media</span>
                  </button>
                  <button
                    className={`composer-btn-post ${(!newPostText.trim() && !selectedFile) || isPosting || isOffline ? 'disabled' : ''}`}
                    onClick={handlePostCreate}
                    disabled={(!newPostText.trim() && !selectedFile) || isPosting || isOffline}
                  >
                    {isPosting ? 'Posting...' : 'Post'}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Feed Divider */}
          <div className="feed-divider" />

          {!isLoading && !error && !posts.length && (
            <div className="feed-empty">
              <h2>{activeTab === 'home' ? 'Your feed starts with a follow' : 'No posts here yet'}</h2>
              <p>{activeTab === 'home' ? 'Find someone on your server or search for a username above.' :
                activeTab === 'federated' ? 'Posts received from other servers will appear here.' : 'Share the first post on this server.'}</p>
              {activeTab !== 'local' && <button onClick={() => onNavigate('home',{tab:'local'})}>Browse local posts →</button>}
            </div>
          )}

          {/* Posts */}
          <div className="feed-posts posts-list">
            {dedupePosts(posts).map((post, idx) => (
              <article key={`${post.id}-${post.authorId || post.author_did || 'author'}-${post.createdAt || idx}-${idx}`} className={`post ${post.local ? 'local' : 'remote'}`}>
                <div className="post-header">
                  <div className="post-author" style={{ cursor: 'pointer' }} onClick={() => onNavigate('thread', { postId: post.id, postData: post.instanceUrl ? post : undefined })}>
                    <span className="post-avatar">
                      <ProtectedImage avatarName={post.handle || post.displayName} src={resolveAssetURL(post.avatar, post.domain)} alt="Post author avatar" className="avatar-image-fill" />
                    </span>
                    <div className="post-meta">
                      <div className="post-name-line">
                        <strong className="post-display-name">{post.displayName}</strong>
                      </div>
                      <div className="post-meta-line">
                        <span className="post-handle">{post.handle}{post.showDomain ? `@${post.domain}` : ''}</span>
                        <span className="post-meta-dot">·</span>
                        <span className="post-time">{post.timestamp}</span>
                        {!post.isRemote && <><span className="post-meta-dot">·</span><span className="post-badge local" title="This post is from your local instance">Local</span></>}
                        {post.isRemote && <><span className="post-meta-dot">·</span><span className="post-badge remote" title={`This post is from ${post.domain || 'a remote instance'}`}>{post.domain || 'Remote'}</span></>}
                        {isEdited(post) && (
                          <><span className="post-meta-dot">·</span><span
                            className="post-badge"
                            style={{ background: 'rgba(255,170,0,0.2)', color: '#ffaa00' }}
                            title={`Edited: ${new Date(post.updatedAt).toLocaleString()}`}
                          >
                            Edited
                          </span></>
                        )}
                      </div>
                      {post.expiresAt && (
                        <span className="post-time" title={`Expires at ${new Date(post.expiresAt).toLocaleString()}`}>
                          ⏳ {formatRemainingLifetime(post.expiresAt)}
                        </span>
                      )}
                    </div>
                  </div>
                  {post.visibility && post.visibility !== 'public' && (
                    <span
                      className="post-visibility"
                      style={{ color: '#888', fontSize: '12px', cursor: 'help' }}
                      title={post.visibility === 'followers' ? 'Only followers can see this post' : 'Only close circle can see this post'}
                    >
                      {getVisibilityIcon(post.visibility)} {post.visibility === 'followers' ? 'Followers Only' : 'Circle Only'}
                    </span>
                  )}
                </div>

                {/* Post Content or Edit Form */}
                {editingPostId === post.id ? (
                  <div style={{ margin: '12px 0' }}>
                    <textarea
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      maxLength="500"
                      style={{
                        width: '100%',
                        minHeight: '80px',
                        padding: '12px',
                        background: 'var(--paper)',
                        border: '1px solid var(--link)',
                        borderRadius: '8px',
                        color: 'var(--ink)',
                        resize: 'vertical'
                      }}
                    />
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '8px' }}>
                      <span style={{ color: 'var(--muted)', fontSize: '12px' }}>{editText.length}/500</span>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button
                          onClick={handleEditCancel}
                          style={{
                            padding: '6px 12px',
                            background: 'rgba(255,68,68,0.1)',
                            border: '1px solid #ff4444',
                            color: '#ff4444',
                            borderRadius: '4px',
                            cursor: 'pointer'
                          }}
                        >
                          Cancel
                        </button>
                        <button
                          onClick={() => handleEditSave(post.id)}
                          disabled={isOffline}
                          style={{
                            padding: '6px 12px',
                            background: 'rgba(0,255,136,0.2)',
                            border: '1px solid var(--link)',
                            color: 'var(--link)',
                            borderRadius: '4px',
                            cursor: isOffline ? 'not-allowed' : 'pointer',
                            opacity: isOffline ? 0.5 : 1
                          }}
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div
                    className="post-content"
                    style={{ cursor: 'pointer' }}
                    onClick={() => onNavigate('thread', { postId: post.id, postData: post.instanceUrl ? post : undefined })}
                  >
                    <SafeHTMLDisplay html={post.content} onHashtagClick={(tag) => onNavigate('hashtag', { hashtag: tag })} />
                    {post.imageUrl && (
                      <div style={{ marginTop: '10px' }}>
                        <ProtectedImage
                          src={resolveAssetURL(post.imageUrl, post.domain)}
                          alt="Post attachment"
                          style={{
                            maxWidth: '100%',
                            maxHeight: '400px',
                            borderRadius: '8px',
                            objectFit: 'cover'
                          }}
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Delete Confirmation */}
                {deleteConfirmId === post.id && (
                  <div style={{
                    background: 'rgba(255,68,68,0.1)',
                    border: '1px solid #ff4444',
                    borderRadius: '8px',
                    padding: '12px',
                    margin: '12px 0',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center'
                  }}>
                    <span style={{ color: '#ff4444' }}>⚠️ Delete this post?</span>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        onClick={() => setDeleteConfirmId(null)}
                        style={{
                          padding: '6px 12px',
                          background: 'transparent',
                          border: '1px solid #666',
                          color: 'var(--muted)',
                          borderRadius: '4px',
                          cursor: 'pointer'
                        }}
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => handleDeleteConfirm(post.id)}
                        disabled={isOffline}
                        style={{
                          padding: '6px 12px',
                          background: '#ff4444',
                          border: 'none',
                          color: 'var(--ink)',
                          borderRadius: '4px',
                          cursor: isOffline ? 'not-allowed' : 'pointer',
                          opacity: isOffline ? 0.5 : 1
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                )}

                <div className="post-actions">
                  <button
                    className="post-action"
                    onClick={() => onNavigate('thread', { postId: post.id, postData: post.instanceUrl ? post : undefined })}
                    title="Reply to this post"
                  >
                    <MessageCircle size={17}/>
                    <span className="action-count">{post.replies}</span>
                  </button>
                  <button
                    className={`post-action ${post.reposted ? 'active' : ''}`}
                    onClick={() => handleRepost(post.id)}
                    disabled={isOffline}
                    aria-pressed={post.reposted}
                    title={post.reposted ? 'Undo repost' : 'Repost to your followers'}
                  >
                    <Repeat2 size={18}/>
                    <span className="action-count">{post.boosts}</span>
                  </button>
                  <button
                    className={`post-action ${post.liked ? 'active' : ''}`}
                    onClick={() => handleLike(post.id)}
                    disabled={isOffline}
                    aria-pressed={post.liked}
                    title={post.liked ? 'Unlike' : 'Like this post'}
                  >
                    <Heart size={17} fill={post.liked ? "currentColor" : "none"}/>
                    <span className="action-count">{post.likes}</span>
                  </button>

                  <button className="post-action" title={copied === post.id ? 'Link copied' : 'Copy post link'} onClick={()=>copyLink(post)}>
                    {copied === post.id ? <><Check size={16}/> Copied</> : <Link2 size={17}/>}
                  </button>
                  {/* Edit/Delete buttons for own posts */}
                  {isOwnPost(post) && !editingPostId && !deleteConfirmId && (
                    <>
                      <button
                        className="post-action"
                        onClick={() => handleEditStart(post)}
                        disabled={isOffline}
                        title="Edit post"
                        style={{ marginLeft: 'auto' }}
                      >
                        <Pencil size={16}/>
                      </button>
                      <button
                        className="post-action"
                        onClick={() => setDeleteConfirmId(post.id)}
                        disabled={isOffline}
                        title="Delete post"
                        style={{ color: '#ff4444' }}
                      >
                        <Trash2 size={16}/>
                      </button>
                    </>
                  )}

                  {!isOwnPost(post) && (
                    <div style={{ position: 'relative', marginLeft: 'auto' }}>
                      <button
                        className="post-action"
                        title="More options"
                        onClick={(e) => { e.stopPropagation(); setReportMenuPostId(reportMenuPostId === post.id ? null : post.id); }}
                        style={{ padding: '4px 8px', fontSize: '18px', letterSpacing: '2px' }}
                      >
                        <Ellipsis size={18}/>
                      </button>
                      {reportMenuPostId === post.id && (
                        <div onClick={(e) => e.stopPropagation()} style={{
                          position: 'absolute', right: 0, top: '100%', zIndex: 100,
                          background: 'var(--bg-secondary, #1a1a2e)',
                          border: '1px solid var(--border-color, #333)',
                          borderRadius: '8px', minWidth: '160px',
                          boxShadow: '0 4px 16px rgba(0,0,0,0.4)'
                        }}>
                          <button
                            onClick={() => { setReportModalPostId(post.id); setReportMenuPostId(null); setReportReason(''); setReportSuccess(''); }}
                            style={{
                              display: 'block', width: '100%', padding: '10px 16px',
                              textAlign: 'left', background: 'none', border: 'none',
                              color: '#ff8080', cursor: 'pointer', fontSize: '14px'
                            }}
                          >
                            Flag this post
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
                <TopReply key={refreshCount} postId={post.id} count={post.replies} onNavigate={onNavigate} postData={post.instanceUrl ? post : undefined}/>
              </article>
            ))}
          </div>
          {isLoading && <FeedLoading compact={posts.length > 0}/>}
          {hasMoreFeed && !isLoading && <button className="nav-item" onClick={() => fetchPosts(true)} disabled={isLoading || isOffline}>{isLoading ? 'Loading…' : 'Load more posts'}</button>}
        </main>

        {/* Right Sidebar */}
        <aside className="home-trends">
          <section className="feed-server">
            <img src="/sunrise.svg" width="500" height="112" alt=""/>
            <div>
              <small>Your server</small>
              <h2>{userData.server || 'splitter-1'}</h2>
              <button onClick={()=>onNavigate('home',{tab:'local'})}>Browse local posts <ArrowUpRight size={15}/></button>
            </div>
          </section>
          <section className="trends-section">
            <h3>{trendingHashtags.length ? 'Trending now' : 'Topics in your feed'}</h3>
            {topics.map(({tag,count})=>(
              <button key={tag} className="feed-topic" onClick={()=>onNavigate('hashtag',{hashtag:tag})}>
                <Hash size={16}/><span>{tag}</span>{count > 0 && <small>{count} {count===1 ? 'post' : 'posts'}</small>}
              </button>
            ))}
            {!topics.length && <p>Hashtags from posts will appear here.</p>}
            <button className="feed-link" onClick={()=>onNavigate('trending')}>Explore topics <ArrowUpRight size={15}/></button>
          </section>

          {/* Admin Panel - Only for admins/moderators */}
          {(userData.role === 'admin' || userData.role === 'moderator') && (
            <div className="trends-section">
              <h3 className="trends-title">Admin Panel</h3>
              <button
                onClick={() => onNavigate('moderation')}
                style={{
                  width: '100%',
                  padding: '10px',
                  background: 'rgba(0, 217, 255, 0.1)',
                  border: '1px solid var(--link)',
                  color: 'var(--link)',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  marginBottom: '8px',
                  fontWeight: '600',
                  transition: 'color .14s'
                }}
                className="trend-item"
              >
                Moderation Queue
              </button>
              <button
                onClick={() => onNavigate('federation')}
                style={{
                  width: '100%',
                  padding: '10px',
                  background: 'rgba(0, 217, 255, 0.1)',
                  border: '1px solid var(--link)',
                  color: 'var(--link)',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontWeight: '600',
                  transition: 'color .14s'
                }}
                className="trend-item"
              >
                Federation Inspector
              </button>
              {userData.role === 'admin' && (
                <button
                  onClick={() => onNavigate('admin')}
                  style={{
                    width: '100%',
                    padding: '10px',
                    marginTop: '8px',
                    background: 'rgba(255, 68, 68, 0.1)',
                    border: '1px solid #ff4444',
                    color: '#ff4444',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    fontWeight: '600',
                    transition: 'color .14s'
                  }}
                  className="trend-item"
                >
                  👑 Admin Dashboard
                </button>
              )}
            </div>
          )}

          {/* Request Moderation - Only for regular users */}
          {userData.role === 'user' && (
            <details className="trends-section">
              <summary>Community moderation</summary>
              {userData.moderation_requested ? (
                <div style={{
                  padding: '12px',
                  background: 'rgba(255, 170, 0, 0.1)',
                  border: '1px solid #ffaa00',
                  borderRadius: '6px',
                  color: '#ffaa00',
                  fontSize: '14px',
                  textAlign: 'center'
                }}>
                  ⏳ Moderation request pending approval
                </div>
              ) : (
                <button
                  onClick={async () => {
                    try {
                      await adminApi.requestModeration();
                      if (updateUserData) {
                        updateUserData({ ...userData, moderation_requested: true });
                      }
                      alert('Moderation request submitted! An admin will review it.');
                    } catch (err) {
                      alert('Failed to submit request: ' + err.message);
                    }
                  }}
                  style={{
                    width: '100%',
                    padding: '10px',
                    background: 'rgba(0, 255, 136, 0.1)',
                    border: '1px solid var(--link)',
                    color: 'var(--link)',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    fontWeight: '600',
                    transition: 'color .14s'
                  }}
                  className="trend-item"
                >
                  Request Moderation Access
                </button>
              )}
              <p style={{
                fontSize: '12px',
                color: 'var(--muted)',
                marginTop: '8px',
                lineHeight: '1.4'
              }}>
                Want to help moderate this server? Request access and an admin will review your application.
              </p>
            </details>
          )}

        </aside>
      </div>

      {/* Report Post Modal */}
      {reportModalPostId && (
        <div
          style={{
            position: 'fixed', inset: 0, zIndex: 2000,
            background: 'rgba(0,0,0,0.6)',
            display: 'flex', alignItems: 'center', justifyContent: 'center'
          }}
          onClick={() => !reportSubmitting && setReportModalPostId(null)}
        >
          <div
            style={{
              background: 'var(--bg-secondary, #1a1a2e)',
              border: '1px solid var(--border-color, #333)',
              borderRadius: '12px', padding: '28px 32px',
              maxWidth: '400px', width: '90%',
              boxShadow: '0 8px 32px rgba(0,0,0,0.5)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ margin: '0 0 8px', color: 'var(--text-primary, #fff)', fontSize: '18px' }}>
              Flag this post
            </h3>
            <p style={{ margin: '0 0 20px', color: '#888', fontSize: '13px' }}>
              Select a reason. Moderators will review your report; automated assistance depends on instance configuration.
            </p>

            {reportSuccess ? (
              <p style={{ color: reportSuccess.startsWith('Failed') ? '#ff8080' : 'var(--link)', fontSize: '14px', textAlign: 'center', padding: '12px 0' }}>
                {reportSuccess}
              </p>
            ) : (
              <>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '20px' }}>
                  {['spam', 'harassment', 'inappropriate', 'hate_speech', 'misinformation'].map((r) => (
                    <label key={r} style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', padding: '8px 12px', borderRadius: '6px', border: `1px solid ${reportReason === r ? 'var(--link)' : 'transparent'}`, background: reportReason === r ? 'rgba(0,217,255,0.08)' : 'transparent', color: 'var(--text-primary, #ccc)', fontSize: '14px' }}>
                      <input
                        type="radio"
                        name="reportReason"
                        value={r}
                        checked={reportReason === r}
                        onChange={() => setReportReason(r)}
                        style={{ accentColor: 'var(--link)' }}
                      />
                      {r.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase())}
                    </label>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                  <button
                    onClick={() => setReportModalPostId(null)}
                    style={{ padding: '8px 18px', background: 'transparent', border: '1px solid #555', color: '#aaa', borderRadius: '6px', cursor: 'pointer', fontSize: '14px' }}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleReportSubmit}
                    disabled={!reportReason || reportSubmitting}
                    style={{ padding: '8px 18px', background: reportReason && !reportSubmitting ? 'rgba(255,68,68,0.2)' : '#333', border: '1px solid #ff4444', color: '#ff8080', borderRadius: '6px', cursor: reportReason && !reportSubmitting ? 'pointer' : 'not-allowed', fontSize: '14px', fontWeight: '600' }}
                  >
                    {reportSubmitting ? 'Submitting...' : 'Submit Report'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-bottom-nav" aria-label="Account">
        <button className="mobile-nav-btn active" onClick={()=>onNavigate('home')}><House size={21}/>Home</button>
        <button className="mobile-nav-btn" onClick={()=>onNavigate('explore')}><Compass size={21}/>Explore</button>
        <button className="mobile-nav-btn messages-btn" onClick={()=>onNavigate('dm')}><Mail size={21}/>Messages
          {hasUnreadMessages && <span className="mobile-nav-unread" aria-label="Unread messages"/>}
        </button>
        <button className="mobile-nav-btn security-btn" onClick={()=>onNavigate('security')}><ShieldCheck size={21}/>Security</button>
        <button className="mobile-nav-btn" onClick={()=>onNavigate('profile')}><UserRound size={21}/>Profile</button>
      </nav>
    </div>
  );
}
