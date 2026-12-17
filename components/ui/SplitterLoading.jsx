'use client';
import SplitterLogo from '@/components/ui/SplitterLogo';
import { useEffect, useState } from 'react';
import '../styles/SplitterLoading.css';

function Crossing() {
  return <div className="crossing" aria-hidden="true"><i/><i/><i/></div>;
}

export function SplitterLoading({onCancel}) {
  const [slow,setSlow] = useState(false);
  useEffect(()=>{
    const timer = setTimeout(()=>setSlow(true),4000);
    return ()=>clearTimeout(timer);
  },[]);
  return <main className="split-loading">
    <div className="split-wait">
      <div className="split-sign" role="img" aria-label="Splitter"><SplitterLogo/></div>
      <div className="split-crossing"><img src="/sunrise.svg" alt="" width="500" height="112"/><Crossing/></div>
      <p role="status">{slow ? 'Your server is waking up. This can take a minute.' : 'Connecting to your server…'}</p>
      <button onClick={onCancel}>Cancel</button>
    </div>
  </main>;
}

export function FeedLoading({text='Loading your feed…', compact=false}) {
  return <div className="feed-wait" role="status">
    <div className="feed-wait-label"><Crossing/>{text}</div>
    {!compact && [0,1].map(i=><div key={i} className="post-outline" aria-hidden="true">
      <i/><div><i/><i/><i/></div>
    </div>)}
  </div>;
}
