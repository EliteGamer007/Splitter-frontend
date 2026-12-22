'use client';

import DeliveryMonitor from '@/components/ui/DeliveryMonitor';
import SectionHeader from '@/components/ui/SectionHeader';
import { useEffect, useMemo, useState } from 'react';
import '../styles/FederationPage.css';
import { adminApi } from '@/lib/api';

export default function FederationPage(props) {
  const {userData} = props;
  if (userData?.role !== "admin" && userData?.role !== "moderator") {
    return (
      <div style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center"
      }}>
        <h2>Access Denied</h2>
      </div>
    );
  }
  return <FederationPageContent {...props} />;
}

function FederationPageContent({ onNavigate, userData }) {


  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [inspector, setInspector] = useState({
    metrics: {
      incoming_per_minute: 0,
      outgoing_per_minute: 0,
      delivery_percent: null,
      retry_queue: 0,
      failing_domains: 0
    },
    servers: [],
    failing_domains: [],
    recent_incoming: [],
    recent_outgoing: []
  });
  const [networkGraph, setNetworkGraph] = useState({ nodes: [], edges: [] });

  const loadInspector = async () => {
    setIsLoading(true);
    setError('');
    try {
      const data = await adminApi.getFederationInspector();
      setInspector(data);
      const networkData = await adminApi.getFederationNetwork();
      setNetworkGraph(networkData || { nodes: [], edges: [] });
    } catch (err) {
      setError(err.message || 'Failed to load federation inspector data');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadInspector();

  }, []);

  const mergedTraffic = useMemo(() => {
    const incoming = (inspector.recent_incoming || []).map((entry, idx) => ({
      ...entry,
      id: `in-${idx}`
    }));
    const outgoing = (inspector.recent_outgoing || []).map((entry, idx) => ({
      ...entry,
      id: `out-${idx}`
    }));
    return [...incoming, ...outgoing]
      .sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())
      .slice(0, 20);
  }, [inspector]);

  const getStatusColor = (status) => {
    switch (status) {
      case 'healthy':
        return '#00ff88';
      case 'degraded':
        return '#ffd700';
      case 'blocked':
        return '#ff4444';
      case 'circuit_open':
        return '#ff8844';
      default:
        return '#888';
    }
  };

  // Position connected servers on separate rows so labels never stack up.
  const graphLayout = useMemo(() => {
    const list = networkGraph.nodes || [];
    const origin = list.find(node=>node.type === 'local') || list[0];
    const peers = list.filter(node=>node !== origin);
    const nodes = [origin, ...peers].filter(Boolean).map((node,index)=>({
      ...node,
      x: !peers.length ? 50 : index ? 80 : 20,
      y: index ? (index - .5) * 100 / peers.length : 50
    }));
    const positions = new Map(nodes.map(n=>[n.id,n]));
    const edges = (networkGraph.edges || []).map(edge=>({
      ...edge, from:positions.get(edge.source), to:positions.get(edge.target)
    })).filter(edge=>edge.from && edge.to);
    return {nodes, edges, height:Math.max(180, peers.length * 72)};
  }, [networkGraph]);

  return (
    <div className="federation-container split-section">
      <SectionHeader title="Federation" pages={['moderation','profile']} onNavigate={onNavigate}/>
      <div className="federation-content">
        {error && (
          <div style={{
            marginBottom: '18px',
            padding: '12px',
            borderRadius: '8px',
            border: '1px solid rgba(255,68,68,0.45)',
            background: 'rgba(255,68,68,0.1)',
            color: '#ff8080'
          }}>
            {error}
          </div>
        )}

        <DeliveryMonitor />
        {/* Health Metrics */}
        <div className="health-section">
          <div className="network-heading">
            <h2 className="section-title">Network snapshot</h2>
            <button className="advanced-btn" onClick={loadInspector} disabled={isLoading}>
              {isLoading ? 'Refreshing…' : 'Refresh'}
            </button>
          </div>

          <div className="metrics-grid">
            <div className="metric-card">
              <div className="metric-info">
                <div className="metric-label">Incoming Activities</div>
                <div className="metric-value">{inspector.metrics?.incoming_per_minute || 0}/min</div>
              </div>
            </div>

            <div className="metric-card">
              <div className="metric-info">
                <div className="metric-label">Outgoing Activities</div>
                <div className="metric-value">{inspector.metrics?.outgoing_per_minute || 0}/min</div>
              </div>
            </div>

            <div className="metric-card">
              <div className="metric-info">
                <div className="metric-label">Public deliveries · 1h</div>
                <div className="metric-value">{inspector.metrics?.delivery_percent == null ? 'No activity' : Math.round(inspector.metrics.delivery_percent) + '%'}</div>
              </div>
            </div>

            <div className="metric-card">
              <div className="metric-info">
                <div className="metric-label">Retry Queue</div>
                <div className="metric-value">{inspector.metrics?.retry_queue || 0} pending</div>
              </div>
            </div>

            <div className="metric-card">
              <div className="metric-info">
                <div className="metric-label">Stopped deliveries</div>
                <div className="metric-value">{inspector.metrics?.stopped ?? '—'}</div>
              </div>
            </div>
          </div>
        </div>

        <div className="servers-section">
          <h2 className="section-title">Public delivery by server</h2>
          <div className="servers-table">
            <div className="table-header">
              <div className="col-domain">Domain</div>
              <div className="col-status">Queued</div>
              <div className="col-status">Max Retry</div>
              <div className="col-lastseen">Next Retry</div>
              <div className="col-lastseen">Stopped</div>
            </div>
            {(inspector.failing_domains || []).map((domain, idx) => (
              <div key={`${domain.domain || 'domain'}-${idx}`} className="table-row">
                <div data-label="Domain" className="col-domain">
                  <span className="domain-name">{domain.domain}</span>
                </div>
                <div data-label="Queued" className="col-status">{domain.queued || 0}</div>
                <div data-label="Max Retry" className="col-status">{domain.max_retry_count || 0}</div>
                <div data-label="Next Retry" className="col-lastseen">{domain.next_retry_at && domain.next_retry_at !== '—' ? new Date(domain.next_retry_at).toLocaleString() : '—'}</div>
                <div data-label="Stopped" className="col-lastseen">{domain.stopped ?? "—"}</div>
              </div>
            ))}
            {(inspector.failing_domains || []).length === 0 && !isLoading && (
              <div className="table-row">
                <div data-label="Domain" className="col-domain" style={{ padding: '12px', color: '#888' }}>No pending or stopped public deliveries.</div>
              </div>
            )}
          </div>
        </div>

        {/* Recent Federation Traffic */}
        <div className="activity-chart">
          <h3>Recent Federation Traffic</h3>
          <div className="servers-table">
            <div className="table-header">
              <div className="col-status">Direction</div>
              <div className="col-domain">Target / Actor</div>
              <div className="col-reputation">Type</div>
              <div className="col-status">Status</div>
              <div className="col-lastseen">Time</div>
            </div>
            {mergedTraffic.length > 0 ? mergedTraffic.map((entry) => (
              <div key={entry.id} className="table-row">
                <div data-label="Direction" className="col-status">{entry.direction === 'incoming' ? 'In' : 'Out'}</div>
                <div data-label="Target / Actor" className="col-domain">
                  <span className="domain-name">{entry.actor_uri || entry.target_inbox || '—'}</span>
                </div>
                <div data-label="Type" className="col-reputation">{entry.type || '—'}</div>
                <div data-label="Status" className="col-status">{entry.status || 'received'}</div>
                <div data-label="Time" className="col-lastseen">{entry.time ? new Date(entry.time).toLocaleString() : '—'}</div>
              </div>
            )) : (
              <div className="table-row">
                <div data-label="Direction" className="col-domain" style={{ padding: '12px', color: '#888' }}>No recent federation traffic</div>
              </div>
            )}
          </div>
        </div>

        {/* Connected Servers Table */}
        <div className="servers-section">
          <h2 className="section-title">Connected Servers</h2>

          <div className="servers-table">
            <div className="table-header">
              <div className="col-domain">Domain</div>
              <div className="col-status">Status</div>
              <div className="col-reputation">Reputation</div>
              <div className="col-lastseen">Last Seen</div>
              <div className="col-activities">Activities</div>
            </div>

            {(inspector.servers || []).map((server, idx) => (
              <div key={`${server.domain || 'domain'}-${idx}`} className="table-row">
                <div data-label="Domain" className="col-domain">
                  <span className="domain-name">{server.domain}</span>
                </div>
                <div data-label="Status" className="col-status">
                  <span
                    className={`status-badge ${server.status}`}
                    style={{
                      borderColor: getStatusColor(server.status),
                    }}
                  >
                    {server.status?.replaceAll('_',' ')}
                  </span>
                </div>
                <div data-label="Reputation" className="col-reputation">
                  <span className={`reputation-tag ${(server.reputation || 'unknown').toLowerCase().replace(/ /g, '-')}`}>
                    {server.reputation || 'Unknown'}
                  </span>
                </div>
                <div data-label="Last Seen" className="col-lastseen">{server.last_seen && server.last_seen !== '—' ? new Date(server.last_seen).toLocaleString() : '—'}</div>
                <div data-label="Activities" className="col-activities">{server.activities_m || 0}/min</div>
              </div>
            ))}
            {(inspector.servers || []).length === 0 && !isLoading && (
              <div className="table-row">
                <div data-label="Domain" className="col-domain" style={{ padding: '12px', color: '#888' }}>No federated domains observed yet.</div>
              </div>
            )}
          </div>
        </div>

        {/* Federation Network Map */}
        <div className="servers-section">
          <h2 className="section-title">Federation Network Map</h2>
          <div className="servers-table" style={{ padding: '12px' }}>
            {(graphLayout.nodes || []).length === 0 ? (
              <div style={{ color: '#888', padding: '8px 4px' }}>No network connections observed yet.</div>
            ) : (
              <div className="network-map" style={{height:graphLayout.height}} aria-label="Connections between servers">
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                  {graphLayout.edges.map(({from,to,weight},i)=>(
                    <path key={i} d={`M${from.x} ${from.y} C50 ${from.y} 50 ${to.y} ${to.x} ${to.y}`}
                      fill="none" stroke="currentColor" strokeWidth={weight > 3 ? 3 : 1.5}
                      vectorEffect="non-scaling-stroke"/>
                  ))}
                </svg>
                {graphLayout.nodes.map(node=>(
                  <div className="network-node" data-local={node.type==='local'} title={node.id}
                    key={node.id} style={{left:node.x+'%',top:node.y+'%'}}>
                    <span>{node.id}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Legend */}
        <div className="legend-section">
          <h3>Status Indicators</h3>
          <div className="legend-items">
            <div className="legend-item">
              <span className="legend-color healthy" />
              <span>Healthy - All systems operational</span>
            </div>
            <div className="legend-item">
              <span className="legend-color degraded" />
              <span>Degraded - Slow response or high errors</span>
            </div>
            <div className="legend-item">
              <span className="legend-color blocked" />
              <span>Blocked - No communication allowed</span>
            </div>
            <div className="legend-item">
              <span className="legend-color circuit_open" />
              <span>Circuit Open - Temporary cooldown after repeated failures</span>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
