'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight, Check, CheckCheck, CircleAlert, Database, Inbox, Mail,
  MessageCircle, Moon, Pause, Play, RotateCcw, SkipBack, SkipForward, Sun,
} from 'lucide-react';
import SplitterLogo from '@/components/ui/SplitterLogo';
import { useTheme } from '@/components/ui/theme-provider';
import '@/components/styles/Public.css';
import './outage.css';

// The same public conversation as the landing example. This player is fully
// local so a reviewer can step through it even when the hosted API is asleep.
const scenes = [
  {
    title: 'Can a reply', emphasis: 'survive a crash?',
    caption: 'Alice posts a public invitation on Alpha. Bob replies from Bravo. The servers use separate databases, so saving his reply on Bravo is only half the trip.',
    bravo: 'Reply drafted', alpha: 'Awaiting reply', route: 'draft',
    event: 'Bob is replying to Alice’s post',
  },
  {
    title: 'A gap between', emphasis: 'two writes',
    caption: 'Originally Bravo saved the reply, then queued delivery in the background. A crash between those writes could leave Bob reading a reply Alice would never see.',
    bravo: 'Crashed', alpha: 'No reply', route: 'gap',
    event: 'Server stopped between writes', queue: 'Missing',
  },
  {
    title: 'One transaction', emphasis: 'for both writes',
    caption: 'Now Bravo saves the reply and a delivery request in its PostgreSQL outbox together. If either write fails, PostgreSQL rolls back both.',
    bravo: 'Saved', alpha: 'Awaiting reply', route: 'commit',
    event: 'One PostgreSQL transaction', queue: 'Saved together',
  },
  {
    title: 'What if Alpha', emphasis: 'goes offline?',
    caption: 'A worker claims the request, releases its database connection and sends a signed ActivityPub message. Alpha is down, so Bravo schedules another attempt.',
    bravo: 'Retry pending', alpha: 'Unavailable', route: 'outage',
    event: 'HTTP 503 · Service unavailable', queue: 'Retry scheduled',
  },
  {
    title: 'Bravo', emphasis: 'restarts',
    caption: 'The delivery request survived in PostgreSQL. After restart, a worker can claim it when due. A temporary claim expires if a worker stops mid-delivery.',
    bravo: 'Back online', alpha: 'Recovering', route: 'restart',
    event: 'Reading the outbox on startup', queue: 'Ready to retry',
  },
  {
    title: 'The reply', emphasis: 'reaches Alice',
    caption: 'Alpha is back. Bravo retries with the same activity ID. Alpha verifies the signature and uses the original post address to put the reply in the right thread.',
    bravo: 'Retry sent', alpha: 'Reply saved', route: 'retry',
    event: 'Signature checked · 1 reply',
  },
  {
    title: 'The response', emphasis: 'gets lost',
    caption: 'Alpha stores the reply, but its confirmation never reaches Bravo. Bravo can’t tell whether the request succeeded, so it tries again after a delay.',
    bravo: 'No confirmation', alpha: 'Reply saved', route: 'lost',
    event: 'Response lost · 1 reply',
  },
  {
    title: 'Another request,', emphasis: 'still one reply',
    caption: 'Alpha recognizes the activity ID and acknowledges the repeat. The original note address also guards against duplicate inserts. Alice sees Bob’s reply once.',
    bravo: 'Delivered', alpha: 'Already received', route: 'duplicate',
    event: 'Duplicate acknowledged · 1 reply',
  },
  {
    title: 'What delivery', emphasis: 'can promise',
    caption: 'Retries can send the same reply more than once. Splitter limits attempts and surfaces failures for review. A sleeping host delays the next attempt until it wakes.',
    bravo: 'Delivered', alpha: '1 reply', route: 'done',
    event: 'Thread on Alpha · 1 reply',
  },
];

const secondsPerScene = 8;
const duration = scenes.length * secondsPerScene;
const clock = seconds => Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');

function Conversation({ scene }) {
  const { route } = scene;
  const failed = ['gap', 'outage', 'lost'].includes(route);
  const received = ['retry', 'lost', 'duplicate', 'done'].includes(route);
  const Icon = failed ? CircleAlert : received ? CheckCheck : route === 'draft' ? MessageCircle : Database;
  return (
    <div className="journey" data-route={route}>
      <div className="journey-peers">
        <div><b>bravo.test</b><span>{scene.bravo}</span></div>
        <div><b>alpha.test</b><span>{scene.alpha}</span></div>
      </div>
      <div className="journey-bridge" aria-hidden="true">
        <img src="/sunrise.svg" alt="" width="500" height="112"/>
        <div key={route} className="journey-mail">
          {route === 'lost' ? <Check/> : route === 'commit' || route === 'restart' ? <Inbox/> : <Mail/>}
        </div>
      </div>
      {scene.queue ? (
        <div className="journey-ledger" aria-label="Stored on Bravo">
          <div><Database size={20}/> Bravo’s database</div>
          <dl>
            <div><dt>Bob’s reply</dt><dd><Check size={15}/> Saved</dd></div>
            <div><dt>Delivery request</dt><dd key={route}>{scene.queue}</dd></div>
          </dl>
        </div>
      ) : (
        <div className="journey-thread">
          <div className="example-author"><b>A</b><strong>Alice</strong><span>@alpha.test</span></div>
          <p>Sunrise ride on Saturday?</p>
          <div className="example-author bob"><b>B</b><strong>Bob</strong><span>@bravo.test</span></div>
          <p>Count me in. Meet at the bridge?</p>
        </div>
      )}
      <div className="journey-event" data-error={failed}>
        <Icon size={18} aria-hidden="true"/>{scene.event}
      </div>
    </div>
  );
}

export default function OutageReplay() {
  const {theme, toggleTheme} = useTheme();
  const [elapsed, setElapsed] = useState(0);
  const [startedAt, setStartedAt] = useState(null);
  const playing = startedAt !== null;
  const index = Math.min(Math.floor(elapsed / secondsPerScene), scenes.length - 1);
  const scene = scenes[index];
  const ended = elapsed >= duration;
  const Control = ended ? RotateCcw : playing ? Pause : Play;

  useEffect(() => {
    if (startedAt === null) return;
    // Read the actual elapsed time rather than counting ticks on slow devices.
    function tick() {
      const time = (performance.now() - startedAt) / 1000;
      setElapsed(Math.min(time, duration));
      if (time >= duration) setStartedAt(null);
    }
    const timer = window.setInterval(tick, 100);
    function pauseHidden() {
      if (document.hidden) setStartedAt(null);
    }
    document.addEventListener('visibilitychange', pauseHidden);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', pauseHidden);
    };
  }, [startedAt]);

  function seek(seconds) {
    setStartedAt(null);
    setElapsed(seconds);
  }

  return (
    <main className="public-shell outage" data-playing={playing}>
      <header className="public-wrap public-bar">
        <Link className="public-brand" aria-label="Splitter home" href="/" prefetch={false}><SplitterLogo/></Link>
        <span>Offline illustration</span>
        <button className="public-icon" aria-label="Toggle color theme" onClick={toggleTheme}>
          {theme === 'dark' ? <Sun size={18}/> : <Moon size={18}/>}
        </button>
      </header>
      <section className="public-wrap outage-stage" aria-label="Public reply delivery">
        <div className="outage-copy" aria-live="polite" aria-atomic="true">
          <small>Public reply · {index + 1} of {scenes.length}</small>
          <div key={scene.route}>
            <h1>{scene.title} <em>{scene.emphasis}</em></h1>
            <p>{scene.caption}</p>
          </div>
        </div>
        <Conversation scene={scene}/>
      </section>
      <footer className="public-wrap">
        <div className="outage-controls">
          <button className="public-icon" aria-label="Previous scene" disabled={index === 0}
            onClick={()=>seek((index - 1) * secondsPerScene)}><SkipBack size={18}/></button>
          <button className="public-action" aria-label={ended ? 'Replay' : playing ? 'Pause' : 'Play'}
            onClick={()=>{
              if (ended) setElapsed(0);
              setStartedAt(playing ? null : performance.now() - (ended ? 0 : elapsed * 1000));
            }}>
            <Control size={19} fill={ended ? 'none' : 'currentColor'}/>
          </button>
          <button className="public-icon" aria-label="Next scene" disabled={index === scenes.length - 1}
            onClick={()=>seek((index + 1) * secondsPerScene)}><SkipForward size={18}/></button>
          <input type="range" aria-label="Playback position" aria-valuetext={clock(elapsed) + ' of ' + clock(duration)}
            min={0} max={duration} value={Math.floor(elapsed)}
            onChange={event=>seek(event.currentTarget.valueAsNumber)}/>
          <time>{clock(elapsed)} / {clock(duration)}</time>
        </div>
        <div className="outage-links">
          <a href="https://github.com/EliteGamer007/splitter/blob/main/docs/RECOVERY.md" target="_blank" rel="noopener noreferrer">
            Recovery results <ArrowUpRight size={15}/>
          </a>
          <a href="https://github.com/EliteGamer007/splitter/tree/main/tests/peers" target="_blank" rel="noopener noreferrer">
            Two-server tests <ArrowUpRight size={15}/>
          </a>
        </div>
      </footer>
    </main>
  );
}
