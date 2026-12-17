'use client';

import { useState } from 'react';
import { ArrowLeft, ArrowRight, RotateCcw, ArrowUpRight } from 'lucide-react';
import { PublicHeader, PublicFooter } from '@/components/ui/PublicLayout';

const steps = [
  ['Bob follows Alice', 'Bob finds @alice@alpha.test from his own server, Bravo. Alpha accepts the signed follow request.', 'Send post'],
  ['Alice shares a post', 'Alpha sends a signed copy to Bravo. Bravo checks the signature before showing the post in Bob’s feed.', 'Reply as Bob'],
  ['Bob replies from Bravo', 'His reply links back to Alice’s original post on Alpha. Both servers know which thread it belongs to.', 'Deliver again'],
  ['Two deliveries, one reply', 'The reply reaches two inboxes on Alpha. The note ID is the same, so Alice sees it just once.', 'Replay'],
];

function FederationExample() {
  const [step,setStep] = useState(0);
  const [title, text, action] = steps[step];
  return (
    <section className="example" aria-label="Sample ActivityPub conversation">
      <div className="example-post">
        <div className="example-author"><b>A</b><strong>Alice</strong><span>@alpha.test</span><small>Sample thread</small></div>
        <p>Sunrise ride on Saturday?</p>
        <img src="/sunrise.svg" width="500" height="112" alt="Sunrise over a bridge between two hills"/>
        <div className="example-author bob" key={step}>
          <b>B</b><div><strong>Bob</strong> <span>@bravo.test</span>
            <p>{step === 0 ? 'Following Alice' : step === 1 ? 'Received Alice’s post' : 'Count me in. Meet at the bridge?'}</p>
          </div>
        </div>
      </div>
      <div className="example-step">
        <div aria-live="polite" aria-atomic="true">
          <h2>{title}</h2><p>{text}</p>
        </div>
        <div className="example-controls">
          <div className="step-marks" aria-label="Demo steps">
            {steps.map(([name],index)=><button key={name} aria-label={'Step '+(index+1)+' of 4, '+name}
              title={name} aria-current={step===index ? 'step' : undefined} onClick={()=>setStep(index)}/>)}
          </div>
          <button className="public-icon" disabled={!step} onClick={()=>setStep(step-1)} aria-label="Previous step"><ArrowLeft size={16}/></button>
          <button className="public-outline" onClick={()=>setStep((step+1)%steps.length)}>
            {action} {step === 3 ? <RotateCcw size={15}/> : <ArrowRight size={16}/>}
          </button>
        </div>
      </div>
    </section>
  );
}

export default function LandingPage(props) {
  const {onNavigate} = props;
  return (
    <div className="public-shell">
      <PublicHeader {...props}/>
      <main className="public-wrap">
        <div className="welcome-grid">
          <div className="welcome-intro">
            <h1>Two servers.<br/><em>One thread.</em></h1>
            <p>Choose a home server. Follow friends on other servers, share a photo and keep the whole conversation in one place.</p>
            <a className="public-action" href="?page=explore" onClick={e=>{
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                e.preventDefault();
                onNavigate('explore');
              }
            }}>Explore public posts <ArrowRight size={19}/></a>
            <small>No account needed to browse.</small>
          </div>
          <FederationExample/>
        </div>
        <section className="welcome-guide" aria-label="About Splitter">
          <div><h2>Using Splitter</h2>
            <a href="https://github.com/EliteGamer007/splitter/blob/main/docs/TWO_PEERS.md" target="_blank" rel="noopener noreferrer">
              Two-server test <ArrowUpRight size={14}/>
            </a>
          </div>
          <div>
            <details><summary>What’s public?</summary>
              <p>Anyone can read public posts, open a thread or browse a topic. Sign in to reply, follow someone or choose a smaller audience for your own posts.</p>
            </details>
            <details><summary>How do servers connect?</summary>
              <p>Each server is independently run. With ActivityPub, your server can send posts and replies to another community. Each instance sets its own moderation policy while exchanging content with its configured network.</p>
              <button onClick={()=>onNavigate('instances')}>Browse servers <ArrowRight size={14}/></button>
            </details>
            <details><summary>How do private messages work?</summary>
              <p>Your private identity keys stay in your browser. Both people need encryption keys to send end-to-end encrypted messages. Export a passphrase-encrypted recovery file and restore your verified identity keys on another device.</p>
            </details>
          </div>
        </section>
      </main>
      <PublicFooter/>
    </div>
  );
}
