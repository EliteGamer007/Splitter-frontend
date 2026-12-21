'use client';

import { useEffect, useState } from 'react';
import { adminApi } from '@/lib/api';
import styles from './DeliveryMonitor.module.css';

const clock = ms => new Date(ms).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});

export default function DeliveryMonitor() {
  const [sample, setSample] = useState(null);
  const [status, setStatus] = useState('Connecting');
  const [session, setSession] = useState(0);
  const [hour, setHour] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    const stop = () => { controller.abort(); setStatus('Paused'); };
    const hide = () => { if (document.hidden) stop(); };
    document.addEventListener('visibilitychange', hide);
    const timeout = setTimeout(stop, 185000);
    async function watch() {
      if (document.hidden) return stop();
      setStatus('Connecting');
      try {
        await adminApi.watchDelivery(controller.signal, value => {
          if (controller.signal.aborted) return;
          setSample(value);
          setStatus('Live');
        });
        if (!controller.signal.aborted) setStatus('Paused');
      } catch {
        if (!controller.signal.aborted) setStatus('Disconnected');
      }
    }
    watch();
    return () => {
      clearTimeout(timeout);
      document.removeEventListener('visibilitychange', hide);
      controller.abort();
    };
  }, [session]);

  const hours = sample?.hours ?? [];
  const peak = Math.max(1,...hours.map(h => (h.sent || 0) + (h.failed || 0)));
  const selected = hours.find(h => h.start === hour) ?? hours.at(-1);
  return <section className={styles.panel} aria-label="Public delivery monitor">
    <header>
      <div><h2>Public deliveries</h2>
        <small>{sample ? 'Updated ' + clock(sample.at) + ' · ' : ''}Live for 3 minutes per session</small>
      </div>
      <span aria-live="polite" data-live={status === 'Live'}>{status}</span>
      {['Paused','Disconnected'].includes(status) &&
        <button className="advanced-btn" onClick={() => setSession(n => n + 1)}>Reconnect</button>}
    </header>
    {sample && <>
      <dl>{[
        ['Sent / min',sample.sent_minute || 0],
        ['Avg. send time',sample.delivered ? (sample.latency_ms || 0) + ' ms' : '—'],
        ['Backlog',sample.backlog || 0],
        ['Retrying',sample.retrying || 0],
        ['Exhausted',sample.exhausted || 0],
        ['Stopped',sample.stopped || 0]
      ].map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <div className={styles.legend}>
        <strong>Delivery attempts · 24h</strong>
        {selected && <span>{clock(selected.start*1000)} · <b>{selected.sent || 0} sent</b> · <em>{selected.failed || 0} failed</em></span>}
      </div>
      <div className={styles.chart}>{hours.map(h =>
        <button key={h.start} type="button" aria-pressed={selected === h}
          aria-label={clock(h.start*1000) + ', ' + (h.sent || 0) + ' sent, ' + (h.failed || 0) + ' failed'}
          onFocus={() => setHour(h.start)} onMouseEnter={() => setHour(h.start)} onClick={() => setHour(h.start)}>
          <i style={{height: (h.failed || 0)/peak*100+'%'}}/>
          <i style={{height: (h.sent || 0)/peak*100+'%'}}/>
        </button>)}</div>
      <div className={styles.legend}><small>23 hours ago</small><small>Current hour</small></div>
      {sample.limited && <small>Showing the latest 8,192 attempts. Earlier hours may be incomplete.</small>}
      <div className={styles.columns}>
        <div><h3>Peer health</h3>
          <small>Based on deliveries. Stale after 15 min.</small>
          {!sample.peers?.length && <p>No recent peer responses.</p>}
          {sample.peers?.map(p => <p key={p.host}><span>{p.host}</span>
            <strong data-ok={p.state === 'Healthy'}>{p.state}</strong><time>{clock(p.at)}</time></p>)}
        </div>
        <div><h3>Incident timeline</h3>
          <small>Two connection or server failures in 5 min suggest an outage.</small>
          {!sample.incidents?.length && <p>No incidents recorded.</p>}
          {sample.incidents?.map((e,i) => <p key={i}><span>{e.host}</span>
            <strong data-ok={e.kind === 'Recovered'}>{e.kind}</strong><time>{clock(e.at)}</time></p>)}
        </div>
      </div>
      <small>Send time averages successful attempts in the chart, excluding queue wait. Backlog includes retries. Stopped deliveries ended without exhausting retries.</small>
    </>}
  </section>;
}
