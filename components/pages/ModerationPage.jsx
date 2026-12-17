'use client';


import { useState, useEffect } from 'react';
import SectionHeader from '@/components/ui/SectionHeader';
import '../styles/ModerationPage.css';
import { adminApi } from '@/lib/api';

export default function ModerationPage(props) {
  const {userData,onNavigate} = props;
  if (userData?.role !== 'admin' && userData?.role !== 'moderator') {
    return (
      <div>
        <h1>Access Denied</h1>
        <p>You need moderator privileges to access this page.</p>
        <button onClick={() => onNavigate('home')}>
          Back to Home
        </button>
      </div>
    );
  }
  return <ModerationPageContent {...props} />;
}
function formatEvent(value) {
  return new Date(value).toLocaleString(undefined,{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
}

function ModerationPageContent({onNavigate,userData}) {

  const [activeTab, setActiveTab] = useState('reports');
  const [queue, setQueue] = useState([]);
  const [aiActions, setAIActions] = useState([]);
  const [appeals, setAppeals] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [error, setError] = useState('');
  const [filterType, setFilterType] = useState('all');



  useEffect(() => { fetchAll(); }, []);

  const fetchAll = async () => {
    setIsLoading(true);
    setError('');
    try {
      const [queueRes, aiRes, appealsRes] = await Promise.all([
        adminApi.getModerationQueue(),
        adminApi.getAIActions(),
        adminApi.getAppeals()
      ]);
      setQueue(queueRes.items || []);
      setAIActions(aiRes.items || []);
      setAppeals(appealsRes.appeals || []);
    } catch (err) {
      setError(err.message || 'Failed to load moderation data');
    } finally {
      setIsLoading(false);
    }
  };

  const handleAction = async (id, action, item) => {
    setActionLoading(id + action);
    try {
      if (action === 'remove') { await adminApi.removeContent(id); }
      else if (action === 'dismiss') { await adminApi.approveContent(id); }
      else if (action === 'warn') { await adminApi.warnUser(item.author_id, item.reason); }
      else if (action === 'suspend') { await adminApi.suspendUser(item.author_id); }
      else if (action === 'ban') { await adminApi.banUser(item.author_id, 'Banned via moderation panel'); }
      else if (action === 'block_domain') { await adminApi.blockDomain(item.server); }
      // Use functional update to avoid stale closure — always works with latest state
      setQueue(prev => prev.filter(q => q.id !== id));
    } catch (err) {
      setError('Action failed: ' + err.message);
    } finally {
      setActionLoading(null);
    }
  };

  const handleResolveAppeal = async (appealId, decision) => {
    setActionLoading(appealId + decision);
    try {
      await adminApi.resolveAppeal(appealId, decision);
      setAppeals(prev => prev.filter(a => a.id !== appealId));
    } catch (err) {
      setError('Failed to resolve appeal: ' + err.message);
    } finally {
      setActionLoading(null);
    }
  };

  const filteredQueue = queue.filter(item => {
    if (filterType === 'spam') return item.reason?.toLowerCase().includes('spam');
    if (filterType === 'harassment') return item.reason?.toLowerCase().includes('harassment');
    if (filterType === 'federated') return item.isFederated || item.is_federated;
    return true;
  });

  const mkBtn = (label, color, action) => ({label,color,action});

  return (
    <div className="moderation-container split-section">
      <SectionHeader title="Moderation" pages={['federation','profile']} onNavigate={onNavigate}/>
      <div className="moderation-content" data-tab={activeTab}>
        <div className="moderation-header">
          <div className="header-info">
            <h2>Review queue</h2>
            <p>
              {queue.length} pending reports &bull; {aiActions.length} AI actions &bull; {appeals.filter(a => a.status === 'pending').length} open appeals
            </p>
          </div>
          <button onClick={fetchAll} disabled={isLoading}>Refresh</button>
        </div>

        {error && <div role="alert">{error}</div>}

        <div className="review-tabs">
          <button aria-pressed={activeTab === 'reports'} onClick={() => setActiveTab('reports')}>
            Reports{queue.length > 0 && <span>{queue.length}</span>}
          </button>
          <button aria-pressed={activeTab === 'ai'} onClick={() => setActiveTab('ai')}>
            AI Actions{aiActions.length > 0 && <span>{aiActions.length}</span>}
          </button>
          <button aria-pressed={activeTab === 'appeals'} onClick={() => setActiveTab('appeals')}>
            Appeals{appeals.filter(a => a.status === 'pending').length > 0 && <span>{appeals.filter(a => a.status === 'pending').length}</span>}
          </button>
        </div>

        {isLoading ? (
          <div>Loading...</div>
        ) : (
          <>
            {/* Reports Tab */}
            {activeTab === 'reports' && (
              <>
                <div className="filter-chips">
                  {['all','spam','harassment','federated'].map(f => (
                    <button key={f} className={`chip ${filterType === f ? 'active' : ''}`} onClick={() => setFilterType(f)}>
                      {f === 'all' ? 'All' : f === 'federated' ? 'Federated' : f.charAt(0).toUpperCase() + f.slice(1)}
                    </button>
                  ))}
                </div>
                <div className="queue-table">
                  <div className="table-header">
                    <div className="col-preview">Preview</div>
                    <div className="col-user">User</div>
                    <div className="col-server">Server</div>
                    <div className="col-reason">Reason</div>
                    <div className="col-reason">Reported</div>
                    <div className="col-action">Actions</div>
                  </div>
                  {filteredQueue.length > 0 ? filteredQueue.map(item => (
                    <div key={item.id} className="table-row">
                      <div data-label="Preview" className="col-preview"><div className="preview-text">{item.preview || item.content}</div></div>
                      <div data-label="User" className="col-user">{item.author || '@unknown'}</div>
                      <div data-label="Server" className="col-server">{item.server || 'local'}</div>
                      <div data-label="Reason" className="col-reason"><span className={`reason-tag ${(item.reason||'reported').toLowerCase().replace(/ /g,'-')}`}>{item.reason||'Reported'}</span></div>
                      <div data-label="Reported" className="col-reason">{item.created_at ? formatEvent(item.created_at) : '—'}</div>
                      <div data-label="Actions" className="col-action">
                        <div className="action-buttons">
                          {[mkBtn('Remove','red','remove'), mkBtn('Warn','orange','warn'), mkBtn('Suspend','orange','suspend'), ...(userData?.role==='admin'?[mkBtn('Ban','red','ban')]:[]), mkBtn('Dismiss','blue','dismiss')].map(btn => (
                            <button key={btn.action} data-tone={btn.color} onClick={() => handleAction(item.id, btn.action, item)} disabled={actionLoading===item.id+btn.action}>
                              {actionLoading===item.id+btn.action ? '...' : btn.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )) : <div><p>{filterType === 'all' ? 'No pending reports' : 'No reports match this filter'}</p></div>}
                </div>
              </>
            )}

            {/* AI Actions Tab */}
            {activeTab === 'ai' && (
              <div className="queue-table">
                <div>
                  These posts were automatically removed by the AI moderator. Users can submit appeals from their profile.
                </div>
                <div className="table-header">
                  <div className="col-preview">Content</div>
                  <div className="col-user">Author</div>
                  <div className="col-reason">Report Reason</div>
                  <div className="col-reason">AI Reason</div>
                  <div className="col-reason">Removed At</div>
                  <div className="col-action">Appeal</div>
                </div>
                {aiActions.length > 0 ? aiActions.map(item => (
                  <div key={item.id} className="table-row">
                    <div data-label="Content" className="col-preview"><div className="preview-text">{item.preview||item.content}</div></div>
                    <div data-label="Author" className="col-user">{item.author||'@unknown'}</div>
                    <div data-label="Report Reason" className="col-reason"><span className={`reason-tag ${(item.reason||'reported').toLowerCase().replace(/ /g,'-')}`}>{item.reason||'reported'}</span></div>
                    <div data-label="AI Reason" className="col-reason">{item.ai_reason||'AI flagged content'}</div>
                    <div data-label="Removed At" className="col-reason">{item.ai_screened_at ? formatEvent(item.ai_screened_at) : '—'}</div>
                    <div data-label="Appeal" className="col-action">{item.has_appeal ? <span>Appeal Pending</span> : <span>None</span>}</div>
                  </div>
                )) : <div><p>No AI-actioned content</p></div>}
              </div>
            )}

            {/* Appeals Tab */}
            {activeTab === 'appeals' && (
              <div className="queue-table">
                <div>
                  Review the appeal before restoring the post or upholding its removal.
                </div>
                <div className="table-header">
                  <div className="col-preview">Content</div>
                  <div className="col-user">Author</div>
                  <div className="col-reason">AI Removed Because</div>
                  <div className="col-reason">User Appeal</div>
                  <div className="col-reason">Submitted</div>
                  <div className="col-action">Decision</div>
                </div>
                {appeals.length > 0 ? appeals.map(item => (
                  <div key={item.id} className="table-row">
                    <div data-label="Content" className="col-preview"><div className="preview-text">{item.preview}</div></div>
                    <div data-label="Author" className="col-user">{item.author||'@unknown'}</div>
                    <div data-label="AI Removed Because" className="col-reason">{item.ai_reason||'—'}</div>
                    <div data-label="User Appeal" className="col-reason">{item.appeal_reason}</div>
                    <div data-label="Submitted" className="col-reason">{item.created_at ? formatEvent(item.created_at) : '—'}</div>
                    <div data-label="Decision" className="col-action">
                      {item.status === 'pending' ? (
                        <div className="action-buttons">
                          <button onClick={() => handleResolveAppeal(item.id,'accept')} disabled={actionLoading===item.id+'accept'}>{actionLoading===item.id+'accept'?'...':'Restore'}</button>
                          <button onClick={() => handleResolveAppeal(item.id,'reject')} disabled={actionLoading===item.id+'reject'}>{actionLoading===item.id+'reject'?'...':'Uphold'}</button>
                        </div>
                      ) : <span>{item.status}</span>}
                    </div>
                  </div>
                )) : <div><p>No appeals submitted yet</p></div>}
              </div>
            )}
          </>
        )}

        <div className="moderation-notes">
          <h3>Moderation Flow</h3>
          <ul>
            <li><strong>User flags a post</strong> — the report enters the moderation queue</li>
            <li><strong>AI removes it</strong> — post hidden, appears in AI Actions tab</li>
            <li><strong>User contests</strong> — appeal appears in Appeals tab for human review</li>
            <li><strong>Restore</strong> — reinstates post; <strong>Uphold</strong> — confirms removal</li>
            <li><strong>Ban</strong> — permanently suspends user (admin only)</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
