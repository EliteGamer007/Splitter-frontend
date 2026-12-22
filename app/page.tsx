'use client';

import { useState, useEffect, useRef } from 'react';
import { SplitterLoading } from '@/components/ui/SplitterLoading';
import ExplorePage from '@/components/pages/ExplorePage';
import LandingPage from '@/components/pages/LandingPage';
import InstancePage from '@/components/pages/InstancePage';
import SignupPage from '@/components/pages/SignupPage';
import LoginPage from '@/components/pages/LoginPage';
import HomePage from '@/components/pages/HomePage';
import ProfilePage from '@/components/pages/ProfilePage';
import ThreadPage from '@/components/pages/ThreadPage';
import DMPage from '@/components/pages/DMPage';
import SecurityPage from '@/components/pages/SecurityPage';
import ModerationPage from '@/components/pages/ModerationPage';
import FederationPage from '@/components/pages/FederationPage';
import AdminPage from '@/components/pages/AdminPage';
import TrendingPage from '@/components/pages/TrendingPage';
import HashtagPage from '@/components/pages/HashtagPage';
import AppBottomNav from '@/components/ui/AppBottomNav';
import { clearSessionData } from '@/lib/browserState';
import { userApi, cancelPendingRequests, messageApi } from '@/lib/api';

export default function App() {
  const returnDestination = useRef<any>(null);
  const [homeTab,setHomeTab] = useState('home');
  const [explore, setExplore] = useState<Record<string,string>>({});
  const [currentPage, setCurrentPage] = useState('landing');
  // Theme is handled by ThemeProvider
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [restoreFailed, setRestoreFailed] = useState(false);
  const [userData, setUserData] = useState({
    id: '',
    username: '',
    displayName: '',
    bio: '',
    avatar: '👤',
    email: '',
    server: 'splitter-1',
    did: '',
    role: 'user',
    moderation_requested: false,
    followers: 0,
    following: 0,
    postsCount: 0
  });
  const [viewingUserId, setViewingUserId] = useState(null);
  const [viewingRemoteUser, setViewingRemoteUser] = useState<any>(null);
  const [selectedDMUser, setSelectedDMUser] = useState(null);
  const [selectedThreadPostId, setSelectedThreadPostId] = useState(null);
  const [selectedThreadPostData, setSelectedThreadPostData] = useState(null);
  const [selectedHashtag, setSelectedHashtag] = useState(null);
  const [hasUnreadMessages, setHasUnreadMessages] = useState(false);

  // Restore URL navigation and validate the session without waking the API for guests.
  useEffect(() => {
    const initializeApp = async () => {
      try {
        // Check if user has valid token
        const token = localStorage.getItem('jwt_token');
        if (token) {
          try {
            const user = await userApi.getCurrentUser();
            localStorage.setItem('user', JSON.stringify(user));
            setUserData({
              id: user.id || '',
              username: user.username || '',
              displayName: user.display_name || user.username || '',
              bio: user.bio || '',
              ...{default_visibility:user.default_visibility, message_privacy:user.message_privacy, account_locked:user.is_locked ?? user.account_locked,public_key:user.public_key,encryption_public_key:user.encryption_public_key},
              avatar: user.avatar_url || '👤',
              email: `${user.username}@${user.instance_domain || 'splitter-1'}`,
              server: user.instance_domain || 'splitter-1',
              did: user.did || '',
              role: user.role || 'user',
              moderation_requested: user.moderation_requested || false,
              followers: user.followers_count || 0,
              following: user.following_count || 0,
              postsCount: user.posts_count || 0
            });
            setIsAuthenticated(true);
            // Redirect admin users to admin dashboard, regular users to home
            const requested = new URLSearchParams(location.search).get('page');
            if (!requested || requested === 'landing') setCurrentPage(user.role === 'admin' ? 'admin' : 'home');
          } catch (authError) {
            // The API clears expired credentials on 401. A rejected token
            // means the server responded, so don't show a connection failure.
            const status = (authError as { status?: number })?.status;
            setRestoreFailed(status !== 401 && status !== 403);
            setIsAuthenticated(false);
          }
        }
      } catch (error) {
        console.warn('Session restore failed:', error);
        setRestoreFailed(true);
      } finally {
        setIsLoading(false);
      }
    };

    initializeApp();
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !userData.id) return;
    setRestoreFailed(false);
    let controller: AbortController | null = null;
    let stopped = false; let lastAttempt = 0;
    const check = async () => {
      if (stopped || document.visibilityState !== 'visible' || !navigator.onLine || !localStorage.getItem('jwt_token') || controller || Date.now() - lastAttempt < 60000) return;
      lastAttempt = Date.now(); controller = new AbortController();
      try { const data = await messageApi.getThreads(controller.signal); if (!stopped) setHasUnreadMessages((data.threads || []).some((t:any) => t.unread_count > 0)); } catch {} finally {controller = null;}
    };
    const visibility = () => { if (document.visibilityState !== 'visible' || !navigator.onLine) controller?.abort(); else void check(); };
    const interval = setInterval(check, 65000 + Math.floor(Math.random()*5000));
    document.addEventListener('visibilitychange', visibility); window.addEventListener('online', visibility); window.addEventListener('offline', visibility);
    void check();
    return () => { stopped = true; controller?.abort(); clearInterval(interval); document.removeEventListener('visibilitychange',visibility); window.removeEventListener('online',visibility); window.removeEventListener('offline',visibility); };
  }, [isAuthenticated,userData.id]);

  useEffect(() => {
    const restore = () => {
      const q = new URLSearchParams(location.search); const page = q.get('page') || 'landing';
      const allowed = ['landing','explore','instances','signup','login','home','profile','thread','dm','security','moderation','federation','admin','trending','hashtag'];
      const tab=q.get('tab');setHomeTab(tab && ['home','local','federated'].includes(tab) ? tab : 'home');
      setCurrentPage(allowed.includes(page) ? page : 'not-found');
      if (!localStorage.getItem('jwt_token') && !['landing','login','signup','instances','explore'].includes(page) && allowed.includes(page)) returnDestination.current = {page,params:Object.fromEntries(q.entries())};
      setExplore(Object.fromEntries(q.entries()));
      setSelectedThreadPostData(null);
      setViewingRemoteUser(null);
      setSelectedDMUser(null);
      setViewingUserId(q.get('userId') as any); setSelectedThreadPostId(q.get('postId') as any); setSelectedHashtag(q.get('hashtag') as any);
    };
    const logout = () => {setIsAuthenticated(false);setHasUnreadMessages(false);setCurrentPage('login');};
    restore(); window.addEventListener('popstate',restore); window.addEventListener('splitter:logout',logout);
    return () => {window.removeEventListener('popstate',restore);window.removeEventListener('splitter:logout',logout);};
  }, []);

  const navigateTo = (page: string, params?: any) => {
    if (page === 'home' && returnDestination.current) {params = returnDestination.current.params;page = returnDestination.current.page;returnDestination.current = null;}
    if (page === '/') page = 'landing';
    const url = new URL(location.href); url.search = '';
    if (page !== 'landing') url.searchParams.set('page',page);
    if (page === 'home') {setHomeTab(params?.tab || 'home');if(params?.tab) url.searchParams.set('tab',params.tab);}
    for (const key of ['userId','postId','hashtag']) if (params?.[key]) url.searchParams.set(key,String(params[key]));
    history.pushState({},'',url);
    if (page === 'explore') setExplore(Object.fromEntries(url.searchParams.entries()));
    window.scrollTo(0,0);
    // Redirect to login if trying to access protected pages without auth
    const protectedPages = ['home', 'profile', 'dm', 'security', 'moderation', 'federation', 'thread', 'admin', 'trending', 'hashtag'];
    const hasToken = typeof window !== 'undefined' && localStorage.getItem('jwt_token');

    if (page === 'admin' && userData.role !== 'admin') { setCurrentPage('forbidden'); return; }
    if (page === 'moderation' && !['admin','moderator'].includes(userData.role)) { setCurrentPage('forbidden'); return; }
    if (protectedPages.includes(page) && !isAuthenticated && !hasToken) {
      returnDestination.current = {page,params};
      setCurrentPage('login');
      return;
    }

    // Handle DM navigation with selected user
    if (page === 'dm' && params?.selectedUser) {
      setSelectedDMUser(params.selectedUser);
      setViewingUserId(null);
      setViewingRemoteUser(null);
    } else if (page === 'profile' && params?.userId) {
      // Handle profile navigation with userId
      setViewingUserId(params.userId);
      setViewingRemoteUser(params?.remoteUser || null);
      setSelectedDMUser(null);
    } else if (page === 'profile' && params?.remoteUser) {
      setViewingUserId(params.remoteUser?.id || null);
      setViewingRemoteUser(params.remoteUser);
      setSelectedDMUser(null);
    } else if (page === 'thread' && params?.postId) {
      setSelectedThreadPostId(params.postId);
      setSelectedThreadPostData(params.postData || null);
      setSelectedDMUser(null);
      setViewingUserId(null);
      setViewingRemoteUser(null);
      setSelectedHashtag(null);
    } else if (page === 'hashtag' && params?.hashtag) {
      setSelectedHashtag(params.hashtag);
      setSelectedDMUser(null);
      setViewingUserId(null);
      setViewingRemoteUser(null);
    } else if (page === 'trending') {
      setSelectedDMUser(null);
      setViewingUserId(null);
      setViewingRemoteUser(null);
      setSelectedHashtag(null);
    } else {
      setSelectedDMUser(null);
      setViewingUserId(null);
      setViewingRemoteUser(null);
    }

    setCurrentPage(page);
  };

  const updateUserData = (newData: any) => {
    setUserData(prev => ({ ...prev, ...newData }));
    if (newData.token) {
      setIsAuthenticated(true);
    }
  };

  const handleLogout = () => {
    clearSessionData();
    history.pushState({},'',location.pathname);
    setIsAuthenticated(false);
    setUserData({
      id: '',
      username: '',
      displayName: '',
      bio: '',
      avatar: '👤',
      email: '',
      server: 'splitter-1',
      did: '',
      role: 'user',
      moderation_requested: false,
      followers: 0,
      following: 0,
      postsCount: 0
    });
    setSelectedDMUser(null);
    setCurrentPage('landing');
  };

  const protectedPages = ['home','profile','thread','dm','security','moderation','federation','admin','trending','hashtag'];
  const displayPage = protectedPages.includes(currentPage) && !isAuthenticated ? 'login' : currentPage === 'admin' && userData.role !== 'admin' || currentPage === 'moderation' && !['admin','moderator'].includes(userData.role) ? 'forbidden' : currentPage;

  const sharedProps = {
    onNavigate: navigateTo,
    userData,
    updateUserData,
    isAuthenticated,
    setIsAuthenticated,
    handleLogout,
    hasUnreadMessages
  };

  if (isLoading) return <SplitterLoading onCancel={() => {
    cancelPendingRequests();
    setIsLoading(false);
    setCurrentPage('login');
  }}/>;

  return (
    <div className={`min-h-screen bg-background text-foreground ${isAuthenticated && !['dm','explore','landing'].includes(displayPage) ? 'pb-[70px] md:pb-0' : ''}`}>
      {restoreFailed && !isAuthenticated && displayPage === 'login' && (
        <div style={{
          background: '#ff4444',
          color: 'white',
          padding: '8px 16px',
          textAlign: 'center',
          fontSize: '14px'
        }}>
          Could not restore your session. Try refreshing or sign in again.
        </div>
      )}
      {(displayPage === 'not-found' || displayPage === 'forbidden') && (
        <main className="split-section section-notice">
          <img src="/sunrise.svg" width="500" height="112" alt=""/>
          <h1>{displayPage === 'forbidden' ? 'Permission required' : 'Page not found'}</h1>
          <p>{displayPage === 'forbidden' ? 'Your account doesn’t have access to this page.' : 'Check the address or return to Splitter to find a conversation.'}</p>
          <button onClick={()=>navigateTo(isAuthenticated ? 'home' : 'landing')}>
            {isAuthenticated ? 'Return home' : 'Return to Splitter'}
          </button>
        </main>
      )}
      {displayPage === 'explore' && <ExplorePage key={JSON.stringify(explore)} {...sharedProps} query={explore}/> }
      {displayPage === 'landing' && <LandingPage {...sharedProps} />}
      {displayPage === 'instances' && <InstancePage {...sharedProps} />}
      {displayPage === 'signup' && <SignupPage {...sharedProps} />}
      {displayPage === 'login' && <LoginPage {...sharedProps} />}
      {displayPage === 'home' && <HomePage {...sharedProps} initialTab={homeTab} />}
      {displayPage === 'profile' && <ProfilePage key={viewingUserId || viewingRemoteUser?.username || 'own'} {...sharedProps} viewingUserId={viewingUserId} viewingRemoteUser={viewingRemoteUser} />}
      {displayPage === 'thread' && <ThreadPage {...sharedProps} postId={selectedThreadPostId} postData={selectedThreadPostData} />}
      {displayPage === 'dm' && <DMPage {...sharedProps} userData={userData} selectedUser={selectedDMUser} />}
      {displayPage === 'security' && <SecurityPage {...sharedProps} />}
      {displayPage === 'moderation' && ['moderator','admin'].includes(userData.role) && <ModerationPage {...sharedProps} />}
      {displayPage === 'federation' && <FederationPage {...sharedProps} />}
      {displayPage === 'admin' && userData.role === 'admin' && <AdminPage {...sharedProps} />}
      {displayPage === 'trending' && <TrendingPage {...sharedProps} />}
      {displayPage === 'hashtag' && <HashtagPage {...sharedProps} hashtag={selectedHashtag} />}

      {isAuthenticated && (
        <AppBottomNav currentPage={currentPage} onNavigate={navigateTo} hasUnread={hasUnreadMessages} />
      )}
    </div>
  );
}
