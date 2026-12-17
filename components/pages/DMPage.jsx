'use client';
import PageMore from '@/components/ui/PageMore';
import ProtectedImage from '@/components/ui/ProtectedImage';
import { scopedStorageKey } from '@/lib/browserState';
import { encryptedPayload } from '@/lib/encryptedMessages';


import { useState, useEffect, useRef } from 'react';
import SectionHeader from '@/components/ui/SectionHeader';
import '../styles/DMPage.css';
import { messageApi, searchApi, userApi, federationApi, getCurrentInstance, resolveMediaUrl } from '@/lib/api';
import {
  ensureEncryptionKeys,
  deriveSharedSecret,
  importEncryptionPublicKey,
  encryptMessage,
  decryptMessage
} from '@/lib/crypto';
import { Search, Lock, PenSquare, Send, MessagesSquare, Globe, ChevronLeft } from 'lucide-react';


export default function DMPage({ onNavigate, userData, selectedUser }) {
  const currentInstance = getCurrentInstance();
  const [filter,setFilter] = useState('');
  const [threads, setThreads] = useState([]);
  const [selectedThread, setSelectedThread] = useState(null);
  const [messages, setMessages] = useState([]);
  const [messageText, setMessageText] = useState('');
  const [loadError,setLoadError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showNewChat, setShowNewChat] = useState(false);
  const [isOffline, setIsOffline] = useState(typeof navigator !== 'undefined' ? !navigator.onLine : false);

  // E2EE State
  const [myKeyPair, setMyKeyPair] = useState(null);
  const [legacyPlaintext,setLegacyPlaintext] = useState(false);
  const [editingEncrypted,setEditingEncrypted] = useState(true);
  const [readyThreadId,setReadyThreadId] = useState(null);
  const [sharedSecret, setSharedSecret] = useState(null);
  const [isEncryptionReady, setIsEncryptionReady] = useState(false);
  const [showInbox, setShowInbox] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [messageError, setMessageError] = useState('');
  const activeThread = useRef(null);
  const requestId = useRef(0);
  const drafts = useRef(new Map());
  const [keyError, setKeyError] = useState('');
  const [encryptionStatus, setEncryptionStatus] = useState('loading'); // loading, ready, missing_keys, recipient_missing_keys
  const [decryptedPreviews, setDecryptedPreviews] = useState({}); // Store decrypted previews by thread ID
  const [editingMessageId, setEditingMessageId] = useState(null);
  const [editMessage, setEditMessage] = useState('');

  const messagesEndRef = useRef(null);
  const sharedSecretsRef = useRef({});

  const getOfflineQueueKey = () => {

    return scopedStorageKey('dm-offline-queue',userData?.id);
  };

  const loadOfflineQueue = () => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(getOfflineQueueKey());
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const saveOfflineQueue = (queue) => {
    if (typeof window === 'undefined') return;
    localStorage.setItem(getOfflineQueueKey(), JSON.stringify(queue));
  };

  const queueOfflineMessage = (queuedMessage) => {
    const queue = loadOfflineQueue();
    queue.push(queuedMessage);
    saveOfflineQueue(queue);
  };

  const syncQueuedMessages = async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    if (!localStorage.getItem('jwt_token') || document.visibilityState === 'hidden') return;

    const queue = loadOfflineQueue();
    if (queue.length === 0) return;

    try {
      const result = await messageApi.syncQueuedMessages(queue);
      const successful = (result.results || []).filter((entry) => !entry.error);
      const successIds = new Set(successful.map((entry) => entry.client_message_id));
      const remaining = queue.filter((entry) => !successIds.has(entry.client_message_id));
      saveOfflineQueue(remaining);

      if (selectedThread && activeThread.current === selectedThread.id) await loadMessages(selectedThread.id);
      await fetchThreads();
    } catch (err) {
      console.warn('Offline DM sync failed; will retry later:', err?.message || err);
    }
  };

  const renderAvatar = (user, className) => (
    <ProtectedImage avatarName={user?.username || ''} src={resolveMediaUrl(user?.avatar_url || user?.avatar)}
      className={className || 'dm-face'} alt={(user?.username || 'User') + ' avatar'} />
  );

  const resolveRemoteRecipientKey = async (user) => {
    try {
      const domain = user?.domain || user?.instance_domain;
      if (!user?.username || !domain) return '';

      const query = `@${user.username}@${domain}`;
      const result = await federationApi.searchUsers(query);
      const candidates = result?.users || [];
      const exact = candidates.find((u) =>
        String(u.username || '').toLowerCase() === String(user.username || '').toLowerCase() &&
        String(u.domain || u.instance_domain || '').toLowerCase() === String(domain || '').toLowerCase()
      );

      return exact?.encryption_public_key || '';
    } catch {
      return '';
    }
  };

  // Load my keys on mount — always ensure keys exist and are synced to backend
  useEffect(() => {
    async function loadKeys() {
      try {
        // ensureEncryptionKeys: loads from localStorage if present, generates if not
        const currentUser = await userApi.getCurrentUser();
        const encKeys = await ensureEncryptionKeys(currentUser);

        // Always upload to backend to ensure backend key matches our private key
        if (!currentUser.encryption_public_key) await userApi.updateEncryptionKey(encKeys.encryptionPublicKeyBase64);
        console.log('Encryption keys ready and synced to backend');

        setMyKeyPair({
          publicKey: null,
          privateKey: null,
          publicKeyBase64: '',
          privateKeyBase64: '',
          did: '',
          encryptionPrivateKey: encKeys.encryptionPrivateKey,
          encryptionPublicKey: encKeys.encryptionPublicKey,
          encryptionPrivateKeyBase64: encKeys.encryptionPrivateKeyBase64,
          encryptionPublicKeyBase64: encKeys.encryptionPublicKeyBase64,
        });
      } catch (err) {
        console.error('Failed to load/generate encryption keys:', err);
        setEncryptionStatus('missing_keys');
        setKeyError(err.message);
      }
    }
    loadKeys();
  }, []);

  // Fetch threads on mount
  useEffect(() => {
    fetchThreads();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleOnline = () => {
      setIsOffline(false);
      syncQueuedMessages();
    };

    const handleOffline = () => {
      setIsOffline(true);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    if (navigator.onLine) {
      syncQueuedMessages();
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [selectedThread, userData?.id]);

  // Handle selectedUser from navigation (New Chat)
  useEffect(() => {
    if (selectedUser) {
      startConversationWithUser(selectedUser);
    }
  }, [selectedUser]);

  // Derive Shared Secret when Thread Changes
  useEffect(() => {
    let cancelled = false;
    async function setupEncryption() {
      setSharedSecret(null);
      setReadyThreadId(null);setLegacyPlaintext(false);
      setIsEncryptionReady(false);

      if (!selectedThread || !myKeyPair) return;

      setEncryptionStatus('loading');
      const otherUser = getOtherUser(selectedThread);
      let otherUserPublicKey = otherUser.encryption_public_key;

      if (!otherUserPublicKey) {
        try {
          const profile = await userApi.getUserProfile(otherUser.id);
          otherUserPublicKey = profile?.encryption_public_key;
        } catch { }
      }

      if (!otherUserPublicKey && otherUser?.is_remote) {
        const resolvedKey = await resolveRemoteRecipientKey(otherUser);
        if (resolvedKey && !cancelled) {
          otherUserPublicKey = resolvedKey;
          setSelectedThread((prev) => prev?.id === selectedThread.id ? {
            ...prev,
            other_user: {
              ...prev.other_user,
              encryption_public_key: resolvedKey,
            },
          } : prev);
        }
      }

      if (cancelled) return;
      if (!otherUserPublicKey) {
        setEncryptionStatus('recipient_missing_keys');
        return;
      }

      if (cancelled) return;
      const cacheKey = `${otherUser.id}:${otherUserPublicKey}:${myKeyPair.encryptionPublicKeyBase64}`;
      if (sharedSecretsRef.current[cacheKey]) {
        setReadyThreadId(selectedThread.id);
        setSharedSecret(sharedSecretsRef.current[cacheKey]);
        setIsEncryptionReady(true);
        setEncryptionStatus('ready');
        return;
      }

      try {
        const importedPublicKey = await importEncryptionPublicKey(otherUserPublicKey);
        const secret = await deriveSharedSecret(myKeyPair.encryptionPrivateKey, importedPublicKey);
        if (cancelled) return;
        setReadyThreadId(selectedThread.id);
        sharedSecretsRef.current[cacheKey] = secret;
        setSharedSecret(secret);
        setIsEncryptionReady(true);
        setEncryptionStatus('ready');
      } catch (err) {
        if (cancelled) return;
        console.error('Failed to setup encryption:', err);
        setEncryptionStatus('error');
      }
    }

    setupEncryption();
    return () => {cancelled = true;};
  }, [selectedThread, myKeyPair]);

  // Decrypt Messages when Messages or SharedSecret changes
  useEffect(() => {
    let cancelled = false;
    async function decryptAll() {
      if (!sharedSecret || readyThreadId !== selectedThread?.id || messages.length === 0) return;

      const decryptedMessages = await Promise.all(messages.map(async (msg) => {
        // Skip already decrypted messages
        if (msg.decrypted) return msg;

        // Skip plaintext messages (no ciphertext present)
        if (!msg.ciphertext) {
          return { ...msg, decrypted: true };
        }

        try {
          let iv, content;
          try {
            const parsed = JSON.parse(msg.ciphertext);
            iv = parsed.iv;
            content = parsed.c;
            
            if (!iv || !content) {
               throw new Error('Missing fields in ciphertext');
            }
          } catch (e) {
            console.error("Malformed ciphertext JSON", e, msg.id);
            return { ...msg, content: 'This encrypted message could not be read', decrypted: true, error: true };
          }

          const decryptedText = await decryptMessage(content, iv, sharedSecret);
          return { ...msg, content: decryptedText, decrypted: true };
        } catch (err) {
          // If it's a known decryption failure, don't spam console with full error
          return { ...msg, content: 'Encrypted message · original key needed', decrypted: true, error: true };
        }
      }));

      const needsUpdate = decryptedMessages.some((msg, i) =>
        msg.content !== messages[i]?.content || msg.decrypted !== messages[i]?.decrypted
      );
      if (needsUpdate && !cancelled) {
        setMessages(decryptedMessages);
      }
    }

    decryptAll();
    return () => { cancelled = true; };
  }, [messages, sharedSecret, readyThreadId, selectedThread?.id]);


  // Auto-scroll to bottom of messages
  useEffect(() => {
    const area = messagesEndRef.current?.parentElement;
    if (area) area.scrollTop = area.scrollHeight;
  }, [messages]);

  // Decrypt last message preview for conversation list
  useEffect(() => {
    let cancelled = false;
    async function decryptPreviews() {
      if (!myKeyPair || threads.length === 0) return;

      const newPreviews = {};

      for (const thread of threads) {
        if (!thread.last_message?.ciphertext) continue;

        const otherUser = getOtherUser(thread);
        if (!otherUser.encryption_public_key) continue;

        try {
          const parsed = JSON.parse(thread.last_message.ciphertext);
          if (parsed.c && parsed.iv) {
            const importedPublicKey = await importEncryptionPublicKey(otherUser.encryption_public_key);
            const secret = await deriveSharedSecret(myKeyPair.encryptionPrivateKey, importedPublicKey);

            const decryptedText = await decryptMessage(parsed.c, parsed.iv, secret);
            newPreviews[thread.id] = decryptedText.substring(0, 30) + (decryptedText.length > 30 ? '...' : '');
          } else {
            newPreviews[thread.id] = 'Encrypted message';
          }
        } catch (err) {
          newPreviews[thread.id] = 'Encrypted message';
        }
      }

      if (!cancelled) setDecryptedPreviews(newPreviews);
    }

    decryptPreviews();
    return () => { cancelled = true; };
  }, [threads, myKeyPair]);

  // Check if message is deletable/editable (within 3 hours)
  const canModifyMessage = (createdAt) => {
    const now = new Date();
    const messageTime = new Date(createdAt);
    const hoursSince = (now - messageTime) / (1000 * 60 * 60);
    return hoursSince < 3;
  };

  const handleDeleteMessage = async (messageId) => {
    if (!confirm('Delete this message? This cannot be undone.')) return;

    try {
      await messageApi.deleteMessage(messageId);
      // Refresh messages
      if (selectedThread && activeThread.current === selectedThread.id) await loadMessages(selectedThread.id);
      // Refresh thread list to update preview
      await fetchThreads();
    } catch (err) {
      console.error('Failed to delete message:', err);
      alert('Failed to delete message: ' + (err.response?.data?.error || err.message));
    }
  };

  const handleEditMessage = async (messageId, originalMessage) => {
    setEditingEncrypted(!!originalMessage.ciphertext);
    setEditingMessageId(messageId);
    setEditMessage(originalMessage.content || '');
  };

  const submitEdit = async (messageId) => {
    if (!editMessage.trim()) return;

    try {
      const payload = editingEncrypted ? await encryptedPayload(editMessage, encryptionStatus === 'ready' && readyThreadId === selectedThread?.id ? sharedSecret : null) : {content:editMessage,ciphertext:''};
      await messageApi.editMessage(messageId, payload.content, payload.ciphertext);
      setEditingMessageId(null);
      setEditMessage('');

      // Refresh messages
      if (selectedThread && activeThread.current === selectedThread.id) await loadMessages(selectedThread.id);
      // Refresh thread list to update preview
      await fetchThreads();
    } catch (err) {
      console.error('Failed to edit message:', err);
      alert('Failed to edit message: ' + (err.response?.data?.error || err.message));
    }
  };

  const fetchThreads = async () => {
    setLoadError('');setIsLoading(true);
    try {
      const result = await messageApi.getThreads();
      setThreads(result.threads || []);

      // If we have threads and none selected, select the first one
      if (result.threads?.length > 0 && !activeThread.current && !selectedUser) {
        openThread(result.threads[0]);
      }
    } catch (err) {
      setLoadError(err.message || 'Could not load conversations.');
    } finally {
      setIsLoading(false);
    }
  };

  // A late response must never replace the conversation currently on screen.
  const loadMessages = async (id) => {
    const request = ++requestId.current;
    setLoadingMessages(true);
    setMessageError('');
    try {
      const result = await messageApi.getMessages(id);
      if (request === requestId.current) setMessages(result.messages || []);
    } catch (err) {
      if (request === requestId.current) setMessageError(err.message || 'Could not load messages.');
    } finally {
      if (request === requestId.current) setLoadingMessages(false);
    }
  };

  const openThread = (thread) => {
    setShowInbox(false);
    if (activeThread.current === thread.id) return;
    activeThread.current = thread.id;
    setMessageText(drafts.current.get(thread.id) || '');
    setEditingMessageId(null);
    setEditMessage('');
    setLegacyPlaintext(false);
    setMessages([]);
    setSelectedThread(thread);
    loadMessages(thread.id);
  };

  const showSentMessage = (message) => {
    drafts.current.delete(selectedThread.id);
    if (activeThread.current !== selectedThread.id) return;
    setMessages(prev => [...prev, message]);
    setMessageText('');
  };

  const handleSendMessage = async () => {
    if (!messageText.trim() || !selectedThread) return;
    if (isSending) return;

    setIsSending(true);
    try {
      // Determine recipient ID
      const recipientId = selectedThread.participant_a_id === userData?.id
        ? selectedThread.participant_b_id
        : selectedThread.participant_a_id;

      const payload = legacyPlaintext ? {content:messageText,ciphertext:''} : await encryptedPayload(messageText, isEncryptionReady && readyThreadId === selectedThread.id ? sharedSecret : null);

      const clientMessageId = (typeof crypto !== 'undefined' && crypto.randomUUID)
        ? crypto.randomUUID()
        : `offline-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const clientCreatedAt = new Date().toISOString();

      if (isOffline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        queueOfflineMessage({
          client_message_id: clientMessageId,
          recipient_id: recipientId,
          content: payload.content,
          ciphertext: payload.ciphertext || '',
          client_created_at: clientCreatedAt,
        });

        const queuedLocalMessage = {
          id: `queued-${clientMessageId}`,
          thread_id: selectedThread.id,
          sender_id: userData?.id,
          recipient_id: recipientId,
          client_message_id: clientMessageId,
          content: messageText,
          ciphertext: payload.ciphertext || '',
          is_read: false,
          created_at: clientCreatedAt,
          decrypted: true,
          queued_offline: true,
        };

        showSentMessage(queuedLocalMessage);
        return;
      }

      const result = await messageApi.sendMessage(recipientId, payload.content, payload.ciphertext);

      // Add message to local state
      // Optimistically add? Or use result. 
      // Result message has the same content/ciphertext.
      // We need to set it as decrypted immediately to show to user.
      const newMsg = {
        ...result.message,
        content: messageText, // Show original text immediately
        decrypted: true
      };

      showSentMessage(newMsg);

      // Refresh threads to update last message
      fetchThreads();
    } catch (err) {
      const errorMessage = err?.message || '';
      const likelyNetworkError =
        errorMessage.includes('Failed to fetch') ||
        errorMessage.includes('NetworkError') ||
        errorMessage.includes('Network request failed');

      if (likelyNetworkError) {
        try {
          const recipientId = selectedThread.participant_a_id === userData?.id
            ? selectedThread.participant_b_id
            : selectedThread.participant_a_id;

          const clientMessageId = (typeof crypto !== 'undefined' && crypto.randomUUID)
            ? crypto.randomUUID()
            : `offline-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
          const clientCreatedAt = new Date().toISOString();

          const fallbackPayload = {recipient_id: recipientId, ...(legacyPlaintext ? {content:messageText,ciphertext:''} : await encryptedPayload(messageText, isEncryptionReady && readyThreadId === selectedThread.id ? sharedSecret : null))};

          queueOfflineMessage({
            client_message_id: clientMessageId,
            recipient_id: fallbackPayload.recipient_id,
            content: fallbackPayload.content,
            ciphertext: fallbackPayload.ciphertext,
            client_created_at: clientCreatedAt,
          });

          showSentMessage({
            id: `queued-${clientMessageId}`,
            thread_id: selectedThread.id,
            sender_id: userData?.id,
            recipient_id: fallbackPayload.recipient_id,
            client_message_id: clientMessageId,
            content: messageText,
            ciphertext: fallbackPayload.ciphertext,
            is_read: false,
            created_at: clientCreatedAt,
            decrypted: true,
            queued_offline: true,
          });
          setIsOffline(true);
          return;
        } catch (queueErr) {
          console.error('Failed to queue message after network failure:', queueErr);
        }
      }

      console.error('Failed to send message:', err);
      alert('Failed to send message: ' + err.message);
    } finally {
      setIsSending(false);
    }
  };

  // Search for users to start new conversation
  const handleSearch = async () => {
    if (searchQuery.length < 2) return;

    setIsSearching(true);
    try {
      const current = getCurrentInstance();

      // Search local users
      const localResult = await searchApi.searchUsers(searchQuery);
      const localUsers = (localResult.users || [])
        .filter(u => u.id !== userData?.id)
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
        federatedUsers = (fedResult.users || []).filter(u => u.is_remote && u.id !== userData?.id).map(u => ({
          ...u,
          is_remote: true,
        }));
      } catch (fedErr) {
        console.log('Federation user search unavailable:', fedErr);
      }

      // Merge and deduplicate
      const seen = new Set();
      const merged = [];
      for (const u of localUsers) {
        const key = `${u.username}@${u.domain || u.instance_domain || 'local'}`;
        if (!seen.has(key)) { seen.add(key); merged.push(u); }
      }
      for (const u of federatedUsers) {
        const key = `${u.username}@${u.domain || 'remote'}`;
        if (!seen.has(key)) { seen.add(key); merged.push(u); }
      }

      setSearchResults(merged);
    } catch (err) {
      console.error('Search failed:', err);
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  useEffect(() => {
    if (searchQuery.length >= 2) {
      const timer = setTimeout(handleSearch, 400);
      return () => clearTimeout(timer);
    } else {
      setSearchResults([]);
    }
  }, [searchQuery]);

  const startConversationWithUser = async (user) => {
    try {
      const result = await messageApi.startConversation(user.id);
      setShowNewChat(false);
      setSearchQuery('');
      setSearchResults([]);

      // Refresh threads and select the new one
      await fetchThreads();
      openThread(result.thread);
    } catch (err) {
      console.error('Failed to start conversation:', err);
      alert('Failed to start conversation: ' + err.message);
    }
  };

  const formatTimestamp = (isoString) => {
    if (!isoString) return '';
    const date = new Date(isoString);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const getOtherUser = (thread) => {
    return thread.other_user || { username: 'Unknown', display_name: 'Unknown User' };
  };

  const peer = selectedThread && getOtherUser(selectedThread);
  const domainOf = (user) => user.domain || user.instance_domain;
  const remote = (user) => user.is_remote || (domainOf(user) && !['localhost',currentInstance.domain].includes(domainOf(user)));
  const query = filter.trim().toLowerCase();
  const visibleThreads = query ? threads.filter(thread=>{
    const user = getOtherUser(thread);
    return [user.display_name, user.username, domainOf(user)].some(value=>value?.toLowerCase().includes(query));
  }) : threads;
  const encrypted = !legacyPlaintext && isEncryptionReady && readyThreadId === selectedThread?.id;
  const status = legacyPlaintext ? 'Plaintext on · the server can read new messages'
    : encrypted ? 'End-to-end encrypted'
    : keyError || ({
      recipient_missing_keys: 'Waiting for the recipient to set up encryption',
      missing_keys: 'Encryption keys unavailable on this device',
      error: 'Unable to verify encryption keys',
    }[encryptionStatus] || 'Checking encryption keys…');

  return (
    <div className="dm-container split-section">
      <SectionHeader title="Messages" pages={['home','profile','security']} onNavigate={onNavigate}/>

      <div className="dm-content" data-view={showInbox || !peer ? 'list' : 'chat'}>
        <aside className="dm-sidebar">
          <div className="dm-toolbar">
            <h2>Inbox</h2>
            <button aria-expanded={showNewChat} onClick={() => setShowNewChat(!showNewChat)}>
              <PenSquare size={15}/>{showNewChat ? 'Cancel' : 'New message'}
            </button>
          </div>
          {!showNewChat && threads.length > 0 && (
            <label className="dm-filter"><Search size={16}/>
              <input type="search" aria-label="Filter inbox" placeholder="Filter by name or server"
                value={filter} onChange={event=>setFilter(event.target.value)}/>
            </label>
          )}
          {showNewChat && (
            <div className="dm-search">
              <input autoFocus type="search" placeholder="Search by username" aria-label="Search users to message"
                value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
              {isSearching && <p role="status">Searching…</p>}
              {searchResults.map(user => (
                <button className="dm-row" key={user.id + domainOf(user)} onClick={() => startConversationWithUser(user)}>
                  {renderAvatar(user)}
                  <span><strong>{user.display_name || user.username}</strong><small>@{user.username}@{domainOf(user) || 'local'}</small></span>
                </button>
              ))}
            </div>
          )}
          {loadError && <p className="dm-note" role="alert">{loadError} <button onClick={fetchThreads}>Retry conversations</button></p>}
          <div className="dm-list">
            {isLoading && !threads.length ? <p className="dm-note">Loading conversations…</p>
              : !threads.length && !loadError ? <p className="dm-note">Your inbox is empty. Choose New message to find someone.</p>
              : !visibleThreads.length && threads.length > 0 ?
                <p className="dm-note">No matching conversations. <button onClick={()=>setFilter('')}>Clear filter</button></p>
              : visibleThreads.map(thread => {
                const user = getOtherUser(thread);
                const last = thread.last_message;
                const time = last?.created_at ? new Date(last.created_at) : null;
                return (
                  <button key={thread.id} className="dm-row" aria-current={selectedThread?.id === thread.id}
                    onClick={() => openThread(thread)}>
                    {renderAvatar(user, 'conversation-avatar-image')}
                    <span>
                      <strong>@{user.username} {remote(user) && <Globe size={13} aria-label={domainOf(user) || 'Remote'}/>}</strong>
                      <small>{last?.deleted_at ? 'Message deleted' : last?.ciphertext ?
                        decryptedPreviews[thread.id] || 'Encrypted message' : last?.content || 'No messages yet'}</small>
                    </span>
                    <span className="dm-row-meta">
                      {time && !isNaN(time.getTime()) && <time dateTime={time.toISOString()}>
                        {time.toDateString() === new Date().toDateString()
                          ? time.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})
                          : time.toLocaleDateString(undefined,{month:'short',day:'numeric'})}
                      </time>}
                      {thread.unread_count > 0 ? <b>{thread.unread_count}</b> : last?.ciphertext ? <Lock size={13}/> : null}
                    </span>
                  </button>
                );
              })}
            <PageMore items={threads} limit={30} loadPage={async (limit,offset)=>(await messageApi.getThreads(undefined,limit,offset)).threads || []} onPage={rows=>setThreads(prev=>[...prev,...rows])}/>
          </div>
        </aside>

        <section className="dm-chat-window" aria-label="Conversation">
          {!peer ? (
            <div className="dm-empty"><img src="/sunrise.svg" alt=""/><MessagesSquare size={30}/><h2>Select a conversation</h2>
              <p>Choose someone from your inbox or start a new message.</p></div>
          ) : (
            <>
              <header className="dm-peer">
                <button className="dm-back" aria-label="Back to inbox" onClick={() => setShowInbox(true)}><ChevronLeft/></button>
                {renderAvatar(peer, 'chat-avatar-image')}
                <div>
                  <h2>@{peer.username}{remote(peer) && <small> @{domainOf(peer) || 'remote'}</small>}</h2>
                  <p role={keyError ? 'alert' : 'status'} data-ready={encrypted}>
                    {encrypted && <Lock size={12}/>} {status}
                    {keyError && <> <button onClick={() => onNavigate('security')}>Recover keys</button></>}
                  </p>
                </div>
              </header>
              {isOffline && <p className="dm-note">Offline. Queued messages will sync when you reconnect.</p>}

              <div className="messages-area" key={selectedThread.id}>
                {messageError && <p className="dm-note" role="alert">{messageError} <button onClick={() => loadMessages(selectedThread.id)}>Retry</button></p>}
                {!messages.length && !messageError && <p className="dm-note">{loadingMessages ? 'Loading messages…' : 'No messages yet. Start the conversation.'}</p>}
                {messages.map((msg,index) => {
                  const isSent = msg.sender_id === userData?.id;
                  const unreadable = msg.ciphertext && (!msg.decrypted || msg.error);
                  const canModify = isSent && !msg.queued_offline && canModifyMessage(msg.created_at);
                  const date = new Date(msg.created_at);
                  const newDay = index === 0 || date.toDateString() !== new Date(messages[index-1].created_at).toDateString();
                  return (
                    <div key={msg.id} className="dm-entry">
                      {newDay && <p className="dm-day">{date.toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'})}</p>}
                      <div className={'message-bubble ' + (isSent ? 'sent' : 'received')}>
                        {msg.deleted_at ? <em>{isSent ? 'You deleted this message' : 'This message was deleted'}</em>
                          : editingMessageId === msg.id ? (
                            <>
                              <textarea aria-label="Edit message" value={editMessage} onChange={e => setEditMessage(e.target.value)}/>
                              <div className="dm-meta">
                                <button onClick={() => submitEdit(msg.id)}>Save</button>
                                <button onClick={() => {setEditingMessageId(null); setEditMessage('');}}>Cancel</button>
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="message-content">{unreadable ?
                                <em>{msg.error ? msg.content : 'Encrypted message · key needed'}</em> : msg.content}</div>
                              <div className="dm-meta">
                                {msg.queued_offline && 'Queued'} {msg.edited_at && 'Edited'}
                                <time dateTime={msg.created_at}>{formatTimestamp(msg.created_at)}</time>
                                {msg.ciphertext && <Lock size={11} aria-label="Encrypted"/>}
                                {canModify && <>
                                  {!unreadable && <button title="Edit (within 3 hours)" onClick={() => handleEditMessage(msg.id, msg)}>Edit</button>}
                                  <button title="Delete (within 3 hours)" onClick={() => handleDeleteMessage(msg.id)}>Delete</button>
                                </>}
                              </div>
                            </>
                          )}
                      </div>
                    </div>
                  );
                })}
                <PageMore key={selectedThread.id} limit={30} items={messages} label="Load newer messages"
                  loadPage={async(limit,offset)=>(await messageApi.getMessages(selectedThread.id,limit,offset)).messages || []}
                  onPage={rows=>{ if (activeThread.current === selectedThread.id) setMessages(prev=>[...prev,...rows]); }}/>
                <div ref={messagesEndRef}/>
              </div>

              <div className="dm-compose" data-plaintext={legacyPlaintext}>
                <label><input type="checkbox" checked={legacyPlaintext} onChange={e => setLegacyPlaintext(e.target.checked)}/>
                  Use legacy plaintext for this chat (server can read messages)</label>
                <div>
                  <textarea className="message-input" rows={1} aria-label="Message"
                    placeholder={encrypted ? 'Type an encrypted message...' : 'Type a message...'}
                    value={messageText} onChange={e => {
                      setMessageText(e.target.value);
                      drafts.current.set(selectedThread.id,e.target.value);
                    }} onKeyDown={e => {
                      if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        if (!loadingMessages) handleSendMessage();
                      }
                    }} disabled={isSending}/>
                  <button onClick={handleSendMessage} disabled={!messageText.trim() || isSending || loadingMessages}
                    title={encrypted ? 'Send encrypted' : 'Send'}>
                    <Send size={16} aria-hidden="true"/>{isSending ? 'Sending…' : 'Send'}
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
