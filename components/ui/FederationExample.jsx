'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCheck, Mail, Pause, Play, RotateCcw, Send } from 'lucide-react';

const steps = [
  ['Bob follows Alice', 'Bob finds @alice@alpha.test from Bravo. His server sends a follow request to Alpha.', 'Send post'],
  ['Alice shares a post', 'Bravo checks Alpha’s signature and shows the post. Write a reply or use Bob’s example.', 'Reply as Bob'],
  ['Bob replies from Bravo', 'Bravo links the reply to the original post. Alice can now read it on Alpha.', 'Deliver again'],
  ['Two deliveries, one reply', 'Alpha receives the reply twice. It checks the message ID and keeps just one copy.', 'Replay'],
];
const sampleReply = 'Count me in. Meet at the bridge?';

export default function FederationExample() {
  const next = useRef(null);
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState('');
  const [playId, setPlayId] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [title, text, action] = steps[step];
  const last = step === steps.length - 1;

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      if (step + 1 === steps.length - 1) setPlaying(false);
      setStep(step + 1);
    }, 5400);
    return () => clearTimeout(timer);
  }, [playing, step]);

  function jump(index) {
    setPlaying(false);
    setStep(index);
  }

  function togglePlayback() {
    if (last) setStep(0);
    if (!playing) setPlayId(id=>id+1);
    setPlaying(!playing);
  }

  return (
    <section className="example" aria-label="Sample ActivityPub conversation">
      <div className="example-post">
        <div className="example-author"><b>A</b><strong>Alice</strong><span>@alpha.test</span><small>Offline demo</small></div>
        <p>Sunrise ride on Saturday?</p>
        <div className="demo-bridge">
          <img src="/sunrise.svg" width="500" height="112" alt="Sunrise over a bridge between two hills"/>
          <div key={step + '-' + playId} className="demo-route" data-direction={step === 1 ? 'right' : 'left'} aria-hidden="true">
            <span>Alpha</span>
            <div className="demo-wire">
              <i><Mail size={15}/></i>
              {last && <i><Mail size={15}/></i>}
            </div>
            <span>Bravo</span>
          </div>
        </div>
        <div className="example-author bob">
          <b>B</b>
          <div className="demo-bob">
            <strong>Bob</strong> <span>@bravo.test</span>
            {step === 1 ? (
              <input aria-label="Bob’s sample reply" maxLength={60} autoComplete="off"
                placeholder="Write a reply…" value={draft} onFocus={()=>setPlaying(false)}
                onChange={event=>{setPlaying(false);setDraft(event.target.value);}}
                onKeyDown={event=>{
                  if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
                  // Moving focus must not also activate the next delivery button.
                  event.preventDefault();
                  jump(2);
                  next.current?.focus();
                }}/>
            ) : (
              <p key={step === 0 ? 'follow' : 'reply'} className="demo-note">
                {step === 0 ? 'Following Alice' : draft.trim() || sampleReply}
                {last && <CheckCheck aria-label="Delivered once" size={17}/>}
              </p>
            )}
          </div>
        </div>
      </div>
      <div className="example-step">
        {playing && <div key={step} className="demo-progress" aria-hidden="true"/>}
        <div aria-live="polite" aria-atomic="true">
          <div key={step} className="demo-copy"><h2>{title}</h2><p>{text}</p></div>
        </div>
        <div className="example-controls">
          <button className="demo-play" aria-label={playing ? 'Pause demo' : 'Play demo'} onClick={togglePlayback}>
            {playing ? <Pause size={15}/> : <Play size={15}/>}
            <span>{playing ? 'Pause' : 'Play'}</span>
          </button>
          <div className="step-marks" role="group" aria-label="Demo steps">
            {steps.map(([name],index)=><button key={name} aria-label={'Step '+(index+1)+' of 4, '+name}
              title={name} aria-current={step===index ? 'step' : undefined} onClick={()=>jump(index)}/>)}
          </div>
          <button className="public-icon" disabled={!step} onClick={()=>jump(step-1)} aria-label="Previous step"><ArrowLeft size={16}/></button>
          <button ref={next} className="public-outline" onClick={()=>{
            if (last) setDraft('');
            jump(last ? 0 : step+1);
          }}>
            {action} {last ? <RotateCcw size={15}/> : step < 2 ? <Send size={15}/> : <ArrowRight size={16}/>}
          </button>
        </div>
      </div>
    </section>
  );
}
