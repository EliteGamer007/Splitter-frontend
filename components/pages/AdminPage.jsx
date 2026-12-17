'use client';
import ProtectedImage from '@/components/ui/ProtectedImage';


import { useState, useEffect } from 'react';
import SectionHeader from '@/components/ui/SectionHeader';
import '../styles/AdminPage.css';
import { LogOut } from 'lucide-react';
import { adminApi, postApi, searchApi } from '@/lib/api';

export default function AdminPage(props) {
  const {userData} = props;
  if (userData?.role !== 'admin') {
    return (
      <div style={{
        minHeight: '100vh',
        background: 'var(--bg-primary)',
        color: 'var(--text-primary)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
      }}>
        <h2>⛔ Access Denied</h2>
      </div>
    );
  }
  return <AdminPageContent {...props} />;
}

function AdminPageContent({ onNavigate, userData, handleLogout }) {
  /* ================= THEME (from your branch) ================= */

  /* ================= STATE (from main branch – unchanged) ================= */
  const [activeTab, setActiveTab] = useState('home');
  const [posts, setPosts] = useState([]);
  const [users, setUsers] = useState([]);
  const [moderationRequests, setModerationRequests] = useState([]);
  const [suspendedUsers, setSuspendedUsers] = useState([]);
  const [adminActions, setAdminActions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [totalUsers, setTotalUsers] = useState(0);
  const [page, setPage] = useState(0);
  const [actionLoading, setActionLoading] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);

  const [showBanModal, setShowBanModal] = useState(false);

  // Federation state
  const [blockedDomains, setBlockedDomains] = useState([]);
  const [federationActivities, setFederationActivities] = useState([]);
  const [trafficMetrics, setTrafficMetrics] = useState({
    totalInbound: 0,
    totalOutbound: 0,
    successRate: 0,
    avgLatency: 0,
    activeDomains: 0
  });
  const [federationLoading, setFederationLoading] = useState(false);
  const [newBlockDomain, setNewBlockDomain] = useState('');
  const [newBlockReason, setNewBlockReason] = useState('');
  const [banTarget, setBanTarget] = useState(null);
  const [banReason, setBanReason] = useState('');
  const USERS_PAGE_SIZE = 10;

  /* ================= ACCESS CHECK ================= */


  /* ================= EFFECTS ================= */
  useEffect(() => {
    loadTabData();
  }, [activeTab, page]);

  useEffect(() => {
    if (searchQuery.length >= 2) {
      const delaySearch = setTimeout(() => {
        handleSearchUsers();
      }, 400); // Debounce search
      return () => clearTimeout(delaySearch);
    } else {
      setSearchResults([]);
      setShowSearchResults(false);
    }
  }, [searchQuery]);

  // Close search results when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (showSearchResults && !e.target.closest('.nav-search') && !e.target.closest('input')) {
        setShowSearchResults(false);
      }
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, [showSearchResults]);

  /* ================= DATA LOADERS ================= */

  const loadTabData = async () => {
    setIsLoading(true);
    try {
      // Load stats for all tabs (sidebar always visible)
      fetchModerationRequests();
      fetchSuspendedUsers();
      if (activeTab !== 'users') {
        fetchUserCount(); // Get total user count for sidebar
      }
      if (activeTab === 'home') fetchPosts();
      if (activeTab === 'requests') {
        // Already loaded above
      }
      if (activeTab === 'bans') {
        fetchAdminActions();
      }
      if (activeTab === 'users') fetchAllUsers();
      if (activeTab === 'federation') fetchFederationData();
    } finally {
      setIsLoading(false);
    }
  };

  const fetchFederationData = async () => {
    setFederationLoading(true);
    try {
      const [inspector, blocked] = await Promise.all([
        adminApi.getFederationInspector(),
        adminApi.getBlockedDomains(),
      ]);

      const incoming = inspector?.recent_incoming || [];
      const outgoing = inspector?.recent_outgoing || [];
      const merged = [
        ...incoming.map((item, index) => ({
          id: `in-${index}`,
          type: 'inbox',
          domain: item.actor_uri || 'unknown',
          activity_type: item.type || 'unknown',
          status: item.status || 'received',
          timestamp: item.time,
        })),
        ...outgoing.map((item, index) => ({
          id: `out-${index}`,
          type: 'outbox',
          domain: item.target_inbox || 'unknown',
          activity_type: item.type || 'unknown',
          status: item.status || 'pending',
          timestamp: item.time,
        })),
      ].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

      const sigRateRaw = String(inspector?.metrics?.signature_validation || '0').replace('%', '');
      const sigRate = Number.parseFloat(sigRateRaw) || 0;

      setFederationActivities(merged.slice(0, 50));
      setBlockedDomains(blocked?.domains || []);
      setTrafficMetrics({
        totalInbound: incoming.length,
        totalOutbound: outgoing.length,
        successRate: sigRate,
        avgLatency: 0,
        activeDomains: (inspector?.servers || []).length,
      });
    } catch (error) {
      console.error('Failed to fetch federation data:', error);
    } finally {
      setFederationLoading(false);
    }
  };

  const fetchPosts = async () => {
    const feedPosts = await postApi.getPublicFeed(40, 0, false);
    // Deduplicate: same post may appear as local + cached-remote copy
    const seen = new Set();
    const unique = (feedPosts || []).filter(p => {
      const key = p.id;
      if (seen.has(key)) return false;
      seen.add(key);
      // Also dedup by content+author fingerprint for cross-server copies
      const fp = `${(p.content || '').slice(0, 80)}|${p.author_username || p.author_did || ''}`;
      if (seen.has(fp)) return false;
      seen.add(fp);
      return true;
    });
    setPosts(unique);
  };

  const fetchModerationRequests = async () => {
    const result = await adminApi.getModerationRequests();
    setModerationRequests(result.requests || []);
  };

  const fetchSuspendedUsers = async () => {
    const result = await adminApi.getSuspendedUsers(100, 0);
    setSuspendedUsers(result.users || []);
  };

  const fetchAdminActions = async () => {
    const result = await adminApi.getAdminActions();
    setAdminActions(result.actions || []);
  };

  const fetchAllUsers = async () => {
    const result = await adminApi.getAllUsers(USERS_PAGE_SIZE, page * USERS_PAGE_SIZE);
    setUsers(result.users || []);
    setTotalUsers(result.total || 0);
  };

  const fetchUserCount = async () => {
    try {
      const result = await adminApi.getAllUsers(1, 0); // Just fetch 1 user to get total count
      setTotalUsers(result.total || 0);
    } catch (error) {
      console.error('Failed to fetch user count:', error);
    }
  };

  const handleSearchUsers = async () => {
    if (searchQuery.length < 2) return;
    setIsSearching(true);
    try {
      const result = await searchApi.searchUsers(searchQuery, 10, 0);
      setSearchResults(result.users || []);
      setShowSearchResults(true);
    } catch (error) {
      console.error('Failed to search users:', error);
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  /* ================= HANDLERS ================= */

  const handleDeletePost = async (postId) => {
    await postApi.deletePost(postId);
    setPosts(posts.filter(p => p.id !== postId));
  };

  const handleApproveModeration = async (userId) => {
    setActionLoading(userId);
    try {
      await adminApi.approveModerationRequest(userId);
      setModerationRequests(moderationRequests.filter(u => u.id !== userId));
    } catch (error) {
      console.error('Failed to approve moderation:', error);
      alert('Failed to approve moderation request');
    } finally {
      setActionLoading(null);
    }
  };

  const handleRejectModeration = async (userId) => {
    setActionLoading(userId);
    try {
      await adminApi.rejectModerationRequest(userId);
      setModerationRequests(moderationRequests.filter(u => u.id !== userId));
    } catch (error) {
      console.error('Failed to reject moderation:', error);
      alert('Failed to reject moderation request');
    } finally {
      setActionLoading(null);
    }
  };

  const openBanModal = (user) => {
    setBanTarget(user);
    setShowBanModal(true);
  };

  const handleSuspendUser = async () => {
    if (!banTarget) return;
    setActionLoading(banTarget.id);
    try {
      if (banReason.trim()) {
        await adminApi.suspendUserWithReason(banTarget.id, banReason);
      } else {
        await adminApi.suspendUser(banTarget.id);
      }

      // Update lists
      setUsers(users.map(u => u.id === banTarget.id ? { ...u, is_suspended: true } : u));
      setSuspendedUsers([...suspendedUsers, { ...banTarget, is_suspended: true }]);
      if (searchResults.length > 0) {
        setSearchResults(searchResults.map(u => u.id === banTarget.id ? { ...u, is_suspended: true } : u));
      }

      // Close modal
      setShowBanModal(false);
      setBanTarget(null);
      setBanReason('');

      // Refresh admin actions
      fetchAdminActions();
    } catch (error) {
      console.error('Failed to suspend user:', error);
      alert('Failed to suspend user');
    } finally {
      setActionLoading(null);
    }
  };

  const handleUnsuspendUser = async (userId, username) => {
    if (!confirm(`Unsuspend @${username}?`)) return;
    setActionLoading(userId);
    try {
      await adminApi.unsuspendUser(userId);

      // Update lists
      setUsers(users.map(u => u.id === userId ? { ...u, is_suspended: false } : u));
      setSuspendedUsers(suspendedUsers.filter(u => u.id !== userId));
      if (searchResults.length > 0) {
        setSearchResults(searchResults.map(u => u.id === userId ? { ...u, is_suspended: false } : u));
      }

      // Refresh admin actions
      fetchAdminActions();
    } catch (error) {
      console.error('Failed to unsuspend user:', error);
      alert('Failed to unsuspend user');
    } finally {
      setActionLoading(null);
    }
  };

  const handleUpdateRole = async (userId, newRole) => {
    setActionLoading(userId);
    try {
      await adminApi.updateUserRole(userId, newRole);

      // Update lists
      setUsers(users.map(u => u.id === userId ? { ...u, role: newRole } : u));
      if (searchResults.length > 0) {
        setSearchResults(searchResults.map(u => u.id === userId ? { ...u, role: newRole } : u));
      }
    } catch (error) {
      console.error('Failed to update role:', error);
      alert('Failed to update user role');
    } finally {
      setActionLoading(null);
    }
  };

  const formatTimestamp = (iso) => {
    if (!iso) return '';
    const diff = Date.now() - new Date(iso);
    const mins = Math.floor(diff / 60000);
    if (mins < 60) return `${mins}m ago`;
    return new Date(iso).toLocaleDateString();
  };

  const formatDate = (dateString) => {
    if (!dateString) return '';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  /* ================= UI (UNCHANGED FROM MAIN) ================= */

  return (
    <div className="admin-container split-section">
      <SectionHeader title="Admin" pages={['moderation','federation','profile']} onNavigate={onNavigate}>
        {handleLogout && <button onClick={handleLogout} title="Logout" aria-label="Log out"><LogOut size={17}/></button>}
      </SectionHeader>
      <nav className="admin-controls" aria-label="Admin tools">
        <div className="nav-center">
          <button
            className={`nav-item ${activeTab === 'home' ? 'active' : ''}`}
            onClick={() => setActiveTab('home')}
          >
            Feed
          </button>
          <button
            className={`nav-item ${activeTab === 'requests' ? 'active' : ''}`}
            onClick={() => setActiveTab('requests')}
            style={{ position: 'relative' }}
          >
            Requests
            {moderationRequests.length > 0 && (
              <span className="request-count">{moderationRequests.length}</span>
            )}
          </button>
          <button
            className={`nav-item ${activeTab === 'bans' ? 'active' : ''}`}
            onClick={() => setActiveTab('bans')}
          >
            Bans
          </button>
          <button
            className={`nav-item ${activeTab === 'users' ? 'active' : ''}`}
            onClick={() => setActiveTab('users')}
          >
            Users
          </button>
          <button
            className={`nav-item ${activeTab === 'federation' ? 'active' : ''}`}
            onClick={() => setActiveTab('federation')}
          >
            Federation
          </button>
        </div>

        <div className="nav-right">
          <div className="nav-search-wrap" style={{ position: 'relative' }}>
            <input
              type="text"
              placeholder="Search users…" aria-label="Search users"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => searchQuery.length >= 2 && setShowSearchResults(true)}
              className="nav-search"
              style={{
                minWidth: showSearchResults ? '400px' : '300px',
                width: showSearchResults ? '450px' : '300px',
                transition: 'all 0.3s ease'
              }}
            />
            {/* Search Results Dropdown */}
            {showSearchResults && (
              <div style={{
                position: 'absolute',
                top: '100%',
                left: 0,
                right: 0,
                background: 'var(--paper)',
                border: '1px solid var(--line)',
                borderRadius: '8px',
                marginTop: '4px',
                maxHeight: '300px',
                overflowY: 'auto',
                zIndex: 1000,
                boxShadow: '0 4px 20px rgba(0,0,0,0.5)'
              }}>
                {isSearching ? (
                  <div style={{ padding: '16px', textAlign: 'center', color: 'var(--muted)' }}>
                    Searching...
                  </div>
                ) : searchResults.length === 0 ? (
                  <div style={{ padding: '16px', textAlign: 'center', color: 'var(--muted)' }}>
                    No users found
                  </div>
                ) : (
                  searchResults.map(user => (
                    <div
                      key={user.id}
                      style={{
                        padding: '12px 16px',
                        borderBottom: '1px solid var(--line)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '12px'
                      }}
                    >
                      <ProtectedImage className="admin-face" src={user.avatar_url} avatarName={user.username} alt=""/>
                      <div style={{ flex: 1 }}>
                        <div style={{ color: 'var(--ink)', fontWeight: '600' }}>
                          {user.display_name || user.username}
                        </div>
                        <div style={{ color: 'var(--muted)', fontSize: '12px' }}>
                          @{user.username} · {user.role}
                          {user.is_suspended && <span style={{ color: 'var(--danger)', marginLeft: '8px' }}>Suspended</span>}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        {!user.is_suspended ? (
                          <button
                            onClick={() => {
                              setShowSearchResults(false);
                              openBanModal(user);
                            }}
                            style={{
                              padding: '6px 12px',
                              background: 'rgba(255,68,68,0.2)',
                              border: '1px solid var(--danger)',
                              color: 'var(--danger)',
                              borderRadius: '4px',
                              cursor: 'pointer',
                              fontSize: '12px'
                            }}
                          >
                            Ban
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              setShowSearchResults(false);
                              handleUnsuspendUser(user.id, user.username);
                            }}
                            style={{
                              padding: '6px 12px',
                              background: 'rgba(0,255,136,0.2)',
                              border: '1px solid var(--link)',
                              color: 'var(--link)',
                              borderRadius: '4px',
                              cursor: 'pointer',
                              fontSize: '12px'
                            }}
                          >
                            Unban
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      </nav>

      {/* Main Layout */}
      <div className="admin-layout">
        <main key={activeTab}>
        {/* TAB: Feed/Home */}
        {activeTab === 'home' && (
          <>
            <div className="feed-header">
              <h2>Feed Monitoring</h2>
              <p style={{ color: 'var(--muted)', fontSize: '14px' }}>
                Recent public posts from all users
              </p>
            </div>

            {isLoading ? (
              <div style={{ textAlign: 'center', padding: '40px', color: 'var(--muted)' }}>Loading posts...</div>
            ) : posts.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '60px', background: 'rgba(255,255,255,0.02)', border: '1px solid var(--line)', borderRadius: '12px' }}>
                <p style={{ color: 'var(--muted)' }}>No posts yet</p>
              </div>
            ) : (
              posts.map(post => (
                <article key={post.id} style={{
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '8px',
                  padding: '12px 16px',
                  marginBottom: '12px',
                  maxWidth: '100%'
                }}>
                  <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                    <ProtectedImage src={post.author_avatar || post.avatar_url} avatarName={post.author_username} className="admin-face" alt=""/>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '6px' }}>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontWeight: '600', fontSize: '14px', color: 'var(--text-primary)', marginBottom: '2px' }}>
                            {post.author_display_name || post.author_username}
                          </div>
                          <div style={{ color: 'var(--text-secondary)', fontSize: '12px' }}>
                            @{post.author_username} · {formatDate(post.created_at)}
                          </div>
                        </div>
                        <button
                          onClick={() => handleDeletePost(post.id)}
                          style={{
                            padding: '4px 10px',
                            background: 'rgba(255,68,68,0.2)',
                            border: '1px solid var(--danger)',
                            color: 'var(--danger)',
                            borderRadius: '4px',
                            cursor: 'pointer',
                            fontSize: '11px',
                            flexShrink: 0,
                            marginLeft: '8px'
                          }}
                        >
                          Delete
                        </button>
                      </div>
                      <p style={{ margin: '0', lineHeight: '1.4', color: 'var(--text-primary)', fontSize: '13px', wordBreak: 'break-word' }}>
                        {post.content}
                      </p>
                    </div>
                  </div>
                </article>
              ))
            )}
          </>
        )}

          {/* TAB: Moderation Requests */}
          {activeTab === 'requests' && (
            <>
              <div className="feed-header">
                <h2 style={{ color: 'var(--text-primary)' }}>Moderation Requests</h2>
                <p style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>
                  Users requesting moderator privileges ({moderationRequests.length} pending)
                </p>
              </div>

              {isLoading ? (
                <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-secondary)' }}>
                  Loading requests...
                </div>
              ) : moderationRequests.length === 0 ? (
                <div style={{
                  textAlign: 'center',
                  padding: '60px',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '12px'
                }}>
                  <h3 style={{ marginBottom: '8px', color: 'var(--text-primary)' }}>No pending requests</h3>
                  <p style={{ color: 'var(--text-secondary)' }}>All moderation requests have been processed.</p>
                </div>
              ) : (
                <div style={{ display: 'grid', gap: '16px' }}>
                  {moderationRequests.map(user => (
                    <div
                      key={user.id}
                      style={{
                        background: 'rgba(255,255,255,0.02)',
                        border: '1px solid var(--line)',
                        borderRadius: '12px',
                        padding: '20px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                        <ProtectedImage className="admin-face" src={user.avatar_url} avatarName={user.username} alt=""/>
                        <div>
                          <div style={{ fontWeight: '600', fontSize: '18px' }}>
                            {user.display_name || user.username}
                          </div>
                          <div style={{ color: 'var(--link)' }}>@{user.username}</div>
                          <div style={{ color: 'var(--muted)', fontSize: '12px', marginTop: '4px' }}>
                            Member since {formatDate(user.created_at)}
                          </div>
                          {user.bio && (
                            <div style={{ color: 'var(--muted)', fontSize: '13px', marginTop: '8px', maxWidth: '400px' }}>
                              "{user.bio}"
                            </div>
                          )}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '12px' }}>
                        <button
                          onClick={() => handleApproveModeration(user.id)}
                          disabled={actionLoading === user.id}
                          style={{
                            padding: '12px 24px',
                            background: 'rgba(0,255,136,0.2)',
                            border: '1px solid var(--link)',
                            color: 'var(--link)',
                            borderRadius: '8px',
                            cursor: 'pointer',
                            fontWeight: '600',
                            fontSize: '14px'
                          }}
                        >
                          {actionLoading === user.id ? '...' : '✓ Approve'}
                        </button>
                        <button
                          onClick={() => handleRejectModeration(user.id)}
                          disabled={actionLoading === user.id}
                          style={{
                            padding: '12px 24px',
                            background: 'rgba(255,68,68,0.2)',
                            border: '1px solid var(--danger)',
                            color: 'var(--danger)',
                            borderRadius: '8px',
                            cursor: 'pointer',
                            fontWeight: '600',
                            fontSize: '14px'
                          }}
                        >
                          {actionLoading === user.id ? '...' : '✕ Reject'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {/* TAB: Bans */}
          {activeTab === 'bans' && (
            <>
              <div className="feed-header">
                <h2>Ban Management</h2>
                <p style={{ color: 'var(--muted)', fontSize: '14px' }}>
                  View suspended users and admin action history
                </p>
              </div>

              {/* Currently Suspended Users */}
              <div style={{ marginBottom: '32px' }}>
                <h3 style={{ marginBottom: '16px', color: 'var(--danger)' }}>
                  🔴 Currently Suspended ({suspendedUsers.length})
                </h3>
                {isLoading ? (
                  <div style={{ textAlign: 'center', padding: '20px', color: 'var(--muted)' }}>Loading...</div>
                ) : suspendedUsers.length === 0 ? (
                  <div style={{
                    padding: '30px',
                    background: 'rgba(0,255,136,0.05)',
                    border: '1px solid var(--line)',
                    borderRadius: '12px',
                    textAlign: 'center'
                  }}>
                    <span style={{ fontSize: '32px' }}>✅</span>
                    <p style={{ color: 'var(--link)', marginTop: '8px' }}>No users are currently suspended</p>
                  </div>
                ) : (
                  <div style={{ display: 'grid', gap: '12px' }}>
                    {suspendedUsers.map(user => (
                      <div
                        key={user.id}
                        style={{
                          background: 'rgba(255,68,68,0.05)',
                          border: '1px solid rgba(255,68,68,0.3)',
                          borderRadius: '12px',
                          padding: '16px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <ProtectedImage className="admin-face" src={user.avatar_url} avatarName={user.username} alt=""/>
                          <div>
                            <div style={{ fontWeight: '600', color: 'var(--danger)' }}>
                              {user.display_name || user.username}
                            </div>
                            <div style={{ color: 'var(--muted)', fontSize: '13px' }}>
                              @{user.username} · Suspended
                            </div>
                          </div>
                        </div>
                        <button
                          onClick={() => handleUnsuspendUser(user.id, user.username)}
                          disabled={actionLoading === user.id}
                          style={{
                            padding: '10px 20px',
                            background: 'rgba(0,255,136,0.2)',
                            border: '1px solid var(--link)',
                            color: 'var(--link)',
                            borderRadius: '6px',
                            cursor: 'pointer',
                            fontWeight: '600'
                          }}
                        >
                          {actionLoading === user.id ? '...' : '✓ Unsuspend'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Admin Action History */}
              <div>
                <h3 style={{ marginBottom: '16px', color: 'var(--primary-cyan)' }}>
                  📜 Recent Admin Actions
                </h3>
                {adminActions.length === 0 ? (
                  <div style={{
                    padding: '30px',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '12px',
                    textAlign: 'center'
                  }}>
                    <p style={{ color: 'var(--text-secondary)' }}>No admin actions recorded yet.</p>
                  </div>
                ) : (
                  <div style={{
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '12px',
                    overflow: 'hidden'
                  }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr style={{ background: 'var(--secondary-navy)' }}>
                          <th style={{ padding: '12px 16px', textAlign: 'left', color: 'var(--text-secondary)' }}>Action</th>
                          <th style={{ padding: '12px 16px', textAlign: 'left', color: 'var(--text-secondary)' }}>Target</th>
                          <th style={{ padding: '12px 16px', textAlign: 'left', color: 'var(--text-secondary)' }}>Reason</th>
                          <th style={{ padding: '12px 16px', textAlign: 'left', color: 'var(--text-secondary)' }}>Date</th>
                        </tr>
                      </thead>
                      <tbody>
                        {adminActions.map((action, idx) => (
                          <tr key={idx} style={{ borderTop: '1px solid var(--border-color)' }}>
                            <td data-label="Action" style={{ padding: '12px 16px' }}>
                              <span style={{
                                padding: '4px 8px',
                                borderRadius: '4px',
                                fontSize: '12px',
                                background: action.action_type === 'suspend' ? 'rgba(255,68,68,0.2)' : 'rgba(0,255,136,0.2)',
                                color: action.action_type === 'suspend' ? 'var(--danger)' : 'var(--link)'
                              }}>
                                {action.action_type}
                              </span>
                            </td>
                            <td data-label="Target" style={{ padding: '12px 16px', color: 'var(--text-primary)' }}>{action.target || 'N/A'}</td>
                            <td data-label="Reason" style={{ padding: '12px 16px', color: 'var(--text-secondary)' }}>{action.reason || '—'}</td>
                            <td data-label="Date" style={{ padding: '12px 16px', color: 'var(--text-secondary)' }}>{formatDate(action.created_at)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}

          {/* TAB: All Users */}
          {activeTab === 'users' && (
            <>
              <div className="feed-header">
                <h2>All Users</h2>
                <p style={{ color: 'var(--muted)', fontSize: '14px' }}>
                  {totalUsers} total users on this instance
                </p>
              </div>

              {isLoading ? (
                <div style={{ textAlign: 'center', padding: '40px', color: 'var(--muted)' }}>Loading users...</div>
              ) : (
                <>
                  <div style={{
                    background: 'rgba(255,255,255,0.02)',
                    border: '1px solid var(--line)',
                    borderRadius: '12px',
                    overflow: 'hidden'
                  }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr style={{ background: 'rgba(0,0,0,0.3)' }}>
                          <th style={{ padding: '16px', textAlign: 'left', color: 'var(--muted)' }}>User</th>
                          <th style={{ padding: '16px', textAlign: 'left', color: 'var(--muted)' }}>Role</th>
                          <th style={{ padding: '16px', textAlign: 'left', color: 'var(--muted)' }}>Status</th>
                          <th style={{ padding: '16px', textAlign: 'left', color: 'var(--muted)' }}>Joined</th>
                          <th style={{ padding: '16px', textAlign: 'right', color: 'var(--muted)' }}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {users.map(user => (
                          <tr key={user.id} style={{ borderTop: '1px solid var(--line)' }}>
                            <td data-label="User" style={{ padding: '16px' }}>
                              <div>
                                <div style={{ fontWeight: '600' }}>{user.display_name || user.username}</div>
                                <div style={{ color: 'var(--muted)', fontSize: '12px' }}>@{user.username}</div>
                              </div>
                            </td>
                            <td data-label="Role" style={{ padding: '16px' }}>
                              <span
                                title={user.role === 'admin' ? 'Admin - Full system access' : user.role === 'moderator' ? 'Moderator - Can moderate content' : 'User - Regular user account'}
                                style={{
                                padding: '4px 8px',
                                borderRadius: '4px',
                                fontSize: '12px',
                                fontWeight: '600',
                                background: user.role === 'admin' ? 'rgba(255,68,68,0.2)' :
                                           user.role === 'moderator' ? 'rgba(0,217,255,0.2)' : 'rgba(0,255,136,0.2)',
                                color: user.role === 'admin' ? 'var(--danger)' :
                                       user.role === 'moderator' ? 'var(--link)' : 'var(--link)',
                                cursor: 'help'
                              }}>
                                {user.role}
                              </span>
                            </td>
                            <td data-label="Status" style={{ padding: '16px' }}>
                              {user.is_suspended ? (
                                <span style={{ color: 'var(--danger)' }} title="This user is currently suspended">Suspended</span>
                              ) : (
                                <span style={{ color: 'var(--link)' }} title="This user account is active">✓ Active</span>
                              )}
                            </td>
                            <td data-label="Joined" style={{ padding: '16px', color: 'var(--muted)' }}>{formatDate(user.created_at)}</td>
                            <td data-label="Actions" style={{ padding: '16px', textAlign: 'right' }}>
                              {user.role !== 'admin' && (
                                <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                                  {user.is_suspended ? (
                                    <button
                                      onClick={() => handleUnsuspendUser(user.id, user.username)}
                                      disabled={actionLoading === user.id}
                                      style={{
                                        padding: '6px 12px',
                                        background: 'rgba(0,255,136,0.2)',
                                        border: '1px solid var(--link)',
                                        color: 'var(--link)',
                                        borderRadius: '4px',
                                        cursor: 'pointer',
                                        fontSize: '12px'
                                      }}
                                    >
                                      Unban
                                    </button>
                                  ) : (
                                    <button
                                      onClick={() => openBanModal(user)}
                                      disabled={actionLoading === user.id}
                                      style={{
                                        padding: '6px 12px',
                                        background: 'rgba(255,68,68,0.2)',
                                        border: '1px solid var(--danger)',
                                        color: 'var(--danger)',
                                        borderRadius: '4px',
                                        cursor: 'pointer',
                                        fontSize: '12px'
                                      }}
                                    >
                                      Ban
                                    </button>
                                  )}
                                  <select
                                    value={user.role}
                                    onChange={(e) => handleUpdateRole(user.id, e.target.value)}
                                    disabled={actionLoading === user.id}
                                    style={{
                                      padding: '6px 8px',
                                      background: 'var(--paper)',
                                      border: '1px solid var(--line)',
                                      color: 'var(--ink)',
                                      borderRadius: '4px',
                                      cursor: 'pointer',
                                      fontSize: '12px'
                                    }}
                                  >
                                    <option value="user">User</option>
                                    <option value="moderator">Moderator</option>
                                    <option value="admin">Admin</option>
                                  </select>
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Pagination */}
                  {totalUsers > USERS_PAGE_SIZE && (
                    <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', marginTop: '24px' }}>
                      <button
                        onClick={() => setPage(p => Math.max(0, p - 1))}
                        disabled={page === 0}
                        style={{
                          padding: '8px 16px',
                          background: 'var(--wash)',
                          border: '1px solid var(--link)',
                          color: 'var(--link)',
                          borderRadius: '6px',
                          cursor: page === 0 ? 'not-allowed' : 'pointer',
                          opacity: page === 0 ? 0.5 : 1
                        }}
                      >
                        ← Previous
                      </button>
                      <span style={{ padding: '8px 16px', color: 'var(--muted)' }}>
                        Page {page + 1} of {Math.ceil(totalUsers / USERS_PAGE_SIZE)}
                      </span>
                      <button
                        onClick={() => setPage(p => p + 1)}
                        disabled={(page + 1) * USERS_PAGE_SIZE >= totalUsers}
                        style={{
                          padding: '8px 16px',
                          background: 'var(--wash)',
                          border: '1px solid var(--link)',
                          color: 'var(--link)',
                          borderRadius: '6px',
                          cursor: (page + 1) * USERS_PAGE_SIZE >= totalUsers ? 'not-allowed' : 'pointer',
                          opacity: (page + 1) * USERS_PAGE_SIZE >= totalUsers ? 0.5 : 1
                        }}
                      >
                        Next →
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          )}

          {/* Federation Tab */}
          {activeTab === 'federation' && (
            <>
              <h2 style={{ margin: '0 0 24px 0', color: 'var(--text-primary)', fontSize: '24px', fontWeight: '700' }}>
                🌐 Federation Management
              </h2>

              {/* Traffic Metrics */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginBottom: '32px' }}>
                <div style={{ background: 'var(--wash)', border: '1px solid var(--link)', borderRadius: '12px', padding: '20px' }}>
                  <div style={{ fontSize: '12px', color: 'var(--muted)', marginBottom: '8px' }}>Total Inbound</div>
                  <div style={{ fontSize: '28px', fontWeight: '700', color: 'var(--link)' }}>{trafficMetrics.totalInbound}</div>
                </div>
                <div style={{ background: 'var(--wash)', border: '1px solid var(--link)', borderRadius: '12px', padding: '20px' }}>
                  <div style={{ fontSize: '12px', color: 'var(--muted)', marginBottom: '8px' }}>Total Outbound</div>
                  <div style={{ fontSize: '28px', fontWeight: '700', color: 'var(--link)' }}>{trafficMetrics.totalOutbound}</div>
                </div>
                <div style={{ background: 'rgba(255,106,236,0.1)', border: '1px solid #ff6aec', borderRadius: '12px', padding: '20px' }}>
                  <div style={{ fontSize: '12px', color: 'var(--muted)', marginBottom: '8px' }}>Success Rate</div>
                  <div style={{ fontSize: '28px', fontWeight: '700', color: '#ff6aec' }}>{trafficMetrics.successRate}%</div>
                </div>
                <div style={{ background: 'rgba(255,170,0,0.1)', border: '1px solid #ffaa00', borderRadius: '12px', padding: '20px' }}>
                  <div style={{ fontSize: '12px', color: 'var(--muted)', marginBottom: '8px' }}>Avg Latency</div>
                  <div style={{ fontSize: '28px', fontWeight: '700', color: '#ffaa00' }}>{trafficMetrics.avgLatency}ms</div>
                </div>
                <div style={{ background: 'rgba(138,43,226,0.1)', border: '1px solid #8a2be2', borderRadius: '12px', padding: '20px' }}>
                  <div style={{ fontSize: '12px', color: 'var(--muted)', marginBottom: '8px' }}>Active Domains</div>
                  <div style={{ fontSize: '28px', fontWeight: '700', color: '#8a2be2' }}>{trafficMetrics.activeDomains}</div>
                </div>
              </div>

              {/* Block Domain Form */}
              <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '24px', marginBottom: '32px' }}>
                <h3 style={{ margin: '0 0 16px 0', fontSize: '18px', fontWeight: '600' }}>Block Domain</h3>
                <div style={{ display: 'grid', gap: '12px' }}>
                  <input
                    type="text"
                    placeholder="Domain (e.g., spam.example.com)"
                    value={newBlockDomain}
                    onChange={(e) => setNewBlockDomain(e.target.value)}
                    style={{
                      padding: '12px',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '8px',
                      color: 'var(--text-primary)'
                    }}
                  />
                  <input
                    type="text"
                    placeholder="Reason for blocking"
                    value={newBlockReason}
                    onChange={(e) => setNewBlockReason(e.target.value)}
                    style={{
                      padding: '12px',
                      background: 'var(--bg-primary)',
                      border: '1px solid var(--border-color)',
                      borderRadius: '8px',
                      color: 'var(--text-primary)'
                    }}
                  />
                  <button
                    onClick={async () => {
                      if (!newBlockDomain || !newBlockReason) return;
                      try {
                        await adminApi.blockDomainWithReason(newBlockDomain, newBlockReason);
                        setNewBlockDomain('');
                        setNewBlockReason('');
                        await fetchFederationData();
                      } catch (error) {
                        console.error('Failed to block domain:', error);
                        alert(`Failed to block domain: ${error.message}`);
                      }
                    }}
                    disabled={!newBlockDomain || !newBlockReason}
                    style={{
                      padding: '12px',
                      background: 'rgba(255,68,68,0.2)',
                      border: '1px solid var(--danger)',
                      borderRadius: '8px',
                      color: 'var(--danger)',
                      cursor: (!newBlockDomain || !newBlockReason) ? 'not-allowed' : 'pointer',
                      opacity: (!newBlockDomain || !newBlockReason) ? 0.5 : 1
                    }}
                  >
                    🚫 Block Domain
                  </button>
                </div>
              </div>

              {/* Blocked Domains */}
              <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '24px', marginBottom: '32px' }}>
                <h3 style={{ margin: '0 0 16px 0', fontSize: '18px', fontWeight: '600' }}>Blocked Domains ({blockedDomains.length})</h3>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <th style={{ textAlign: 'left', padding: '12px', color: 'var(--muted)', fontSize: '12px', fontWeight: '600' }}>DOMAIN</th>
                        <th style={{ textAlign: 'left', padding: '12px', color: 'var(--muted)', fontSize: '12px', fontWeight: '600' }}>REASON</th>
                        <th style={{ textAlign: 'left', padding: '12px', color: 'var(--muted)', fontSize: '12px', fontWeight: '600' }}>BLOCKED AT</th>
                        <th style={{ textAlign: 'left', padding: '12px', color: 'var(--muted)', fontSize: '12px', fontWeight: '600' }}>BLOCKED BY</th>
                        <th style={{ textAlign: 'center', padding: '12px', color: 'var(--muted)', fontSize: '12px', fontWeight: '600' }}>ACTION</th>
                      </tr>
                    </thead>
                    <tbody>
                      {blockedDomains.map((domain, idx) => (
                        <tr key={`${domain.domain}-${idx}`} style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td data-label="DOMAIN" style={{ padding: '12px', fontSize: '14px' }}>
                            <code style={{ background: 'rgba(255,68,68,0.1)', padding: '4px 8px', borderRadius: '4px', color: 'var(--danger)' }}>
                              {domain.domain}
                            </code>
                          </td>
                          <td data-label="REASON" style={{ padding: '12px', fontSize: '13px', color: 'var(--muted)' }}>{domain.reason}</td>
                          <td data-label="BLOCKED AT" style={{ padding: '12px', fontSize: '12px', color: 'var(--muted)' }}>{formatDate(domain.blocked_at)}</td>
                          <td data-label="BLOCKED BY" style={{ padding: '12px', fontSize: '13px' }}>@{domain.blocked_by}</td>
                          <td data-label="ACTION" style={{ padding: '12px', textAlign: 'center' }}>
                            <button
                              onClick={async () => {
                                try {
                                  await adminApi.unblockDomain(domain.domain);
                                  await fetchFederationData();
                                } catch (error) {
                                  console.error('Failed to unblock domain:', error);
                                  alert(`Failed to unblock domain: ${error.message}`);
                                }
                              }}
                              style={{
                                padding: '6px 12px',
                                background: 'var(--wash)',
                                border: '1px solid var(--link)',
                                borderRadius: '6px',
                                color: 'var(--link)',
                                cursor: 'pointer',
                                fontSize: '12px'
                              }}
                            >
                              Unblock
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Federation Activities */}
              <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '24px' }}>
                <h3 style={{ margin: '0 0 16px 0', fontSize: '18px', fontWeight: '600' }}>Recent Federation Activities</h3>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <th style={{ textAlign: 'left', padding: '12px', color: 'var(--muted)', fontSize: '12px', fontWeight: '600' }}>TYPE</th>
                        <th style={{ textAlign: 'left', padding: '12px', color: 'var(--muted)', fontSize: '12px', fontWeight: '600' }}>DOMAIN</th>
                        <th style={{ textAlign: 'left', padding: '12px', color: 'var(--muted)', fontSize: '12px', fontWeight: '600' }}>ACTIVITY</th>
                        <th style={{ textAlign: 'left', padding: '12px', color: 'var(--muted)', fontSize: '12px', fontWeight: '600' }}>STATUS</th>
                        <th style={{ textAlign: 'left', padding: '12px', color: 'var(--muted)', fontSize: '12px', fontWeight: '600' }}>TIMESTAMP</th>
                      </tr>
                    </thead>
                    <tbody>
                      {federationLoading ? (
                        <tr>
                          <td colSpan={5} style={{ padding: '16px', color: 'var(--muted)' }}>Loading federation activity...</td>
                        </tr>
                      ) : federationActivities.length === 0 ? (
                        <tr>
                          <td colSpan={5} style={{ padding: '16px', color: 'var(--muted)' }}>No federation activity recorded yet.</td>
                        </tr>
                      ) : federationActivities.map((activity) => (
                        <tr key={activity.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td data-label="TYPE" style={{ padding: '12px' }}>
                            <span style={{
                              padding: '4px 8px',
                              borderRadius: '4px',
                              fontSize: '11px',
                              fontWeight: '600',
                              background: activity.type === 'inbox' ? 'var(--wash)' : 'var(--wash)',
                              color: activity.type === 'inbox' ? 'var(--link)' : 'var(--link)'
                            }}>
                              {activity.type === 'inbox' ? '📥 IN' : '📤 OUT'}
                            </span>
                          </td>
                          <td data-label="DOMAIN" style={{ padding: '12px', fontSize: '13px' }}>
                            <code style={{ background: 'rgba(255,255,255,0.05)', padding: '4px 8px', borderRadius: '4px' }}>
                              {activity.domain}
                            </code>
                          </td>
                          <td data-label="ACTIVITY" style={{ padding: '12px', fontSize: '13px', color: 'var(--muted)' }}>{activity.activity_type}</td>
                          <td data-label="STATUS" style={{ padding: '12px' }}>
                            <span style={{
                              padding: '4px 8px',
                              borderRadius: '4px',
                              fontSize: '11px',
                              background: activity.status === 'success' ? 'var(--wash)' : 'rgba(255,170,0,0.1)',
                              color: activity.status === 'success' ? 'var(--link)' : '#ffaa00'
                            }}>
                              {activity.status === 'success' ? '✓' : '⏳'} {activity.status}
                            </span>
                          </td>
                          <td data-label="TIMESTAMP" style={{ padding: '12px', fontSize: '12px', color: 'var(--muted)' }}>{formatTimestamp(activity.timestamp)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </main>

        {/* Right Sidebar - Admin Quick Stats */}
        <aside className="admin-sidebar">
          <div>
            <h3>Instance Stats</h3>
            <div>
              <div>
                <span>Total Users</span>
                <span>{totalUsers}</span>
              </div>
              <div>
                <span>Pending Requests</span>
                <span>{moderationRequests.length}</span>
              </div>
              <div>
                <span>Suspended Users</span>
                <span>{suspendedUsers.length}</span>
              </div>
            </div>
          </div>

          <div>
            <h3>Quick Actions</h3>
            <div>
              <button
                onClick={() => onNavigate('moderation')}
              >
                Content Moderation
              </button>
              <button
                onClick={() => onNavigate('federation')}
              >
                Federation Settings
              </button>
              <button
                onClick={() => setActiveTab('requests')}
              >
                Review Requests {moderationRequests.length > 0 && `(${moderationRequests.length})`}
              </button>
            </div>
          </div>

          <div>
            <h3>Admin Info</h3>
            <div>
              <p>Signed in as</p>
              <p>@{userData?.username}</p>
              <p>
                Full admin privileges enabled
              </p>
            </div>
          </div>
        </aside>
      </div>

      {/* Ban Modal */}
      {showBanModal && banTarget && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.8)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 2000
        }}>
          <div style={{
            background: 'var(--paper)',
            border: '1px solid var(--danger)',
            borderRadius: '16px',
            padding: '24px',
            width: '400px',
            maxWidth: '90%'
          }}>
            <h2 style={{ color: 'var(--danger)', marginBottom: '16px' }}>Ban User</h2>
            <div style={{ marginBottom: '16px' }}>
              <p style={{ color: 'var(--muted)', marginBottom: '8px' }}>You are about to suspend:</p>
              <p style={{ color: 'var(--ink)', fontWeight: '600', fontSize: '18px' }}>
                @{banTarget.username}
              </p>
            </div>
            <div style={{ marginBottom: '16px' }}>
              <label style={{ color: 'var(--muted)', display: 'block', marginBottom: '8px' }}>
                Reason for ban (optional):
              </label>
              <textarea
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                placeholder="Violation of community guidelines, spam, harassment, etc."
                style={{
                  width: '100%',
                  padding: '12px',
                  background: 'rgba(0,0,0,0.3)',
                  border: '1px solid var(--line)',
                  borderRadius: '8px',
                  color: 'var(--ink)',
                  resize: 'vertical',
                  minHeight: '80px'
                }}
              />
            </div>
            <div style={{ display: 'flex', gap: '12px' }}>
              <button
                onClick={() => {
                  setShowBanModal(false);
                  setBanTarget(null);
                  setBanReason('');
                }}
                style={{
                  flex: 1,
                  padding: '12px',
                  background: 'rgba(255,255,255,0.05)',
                  border: '1px solid var(--line)',
                  color: 'var(--muted)',
                  borderRadius: '8px',
                  cursor: 'pointer'
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleSuspendUser}
                disabled={actionLoading === banTarget.id}
                style={{
                  flex: 1,
                  padding: '12px',
                  background: 'rgba(255,68,68,0.2)',
                  border: '1px solid var(--danger)',
                  color: 'var(--danger)',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  fontWeight: '600'
                }}
              >
                {actionLoading === banTarget.id ? 'Banning...' : 'Confirm Ban'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
