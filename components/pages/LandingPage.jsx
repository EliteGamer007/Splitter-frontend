'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { PlayCircle, ArrowDown, ArrowRight, ArrowUpRight, Code2, Globe2, HardDrive, KeyRound, LockKeyhole, Server, ShieldCheck } from 'lucide-react';
import { PublicHeader, PublicFooter } from '@/components/ui/PublicLayout';
import FederationExample from '@/components/ui/FederationExample';
import '../styles/LandingStory.css';

const features = [
  [Server, 'Community hosting', 'Pick a home server when you sign up. It hosts your profile and gives you an address like @alice@alpha.test.'],
  [Globe2, 'Federation', 'Paste a friend’s full address into search. When your servers connect, ActivityPub carries follows, posts and replies between them.'],
  [ShieldCheck, 'Community moderation', 'Each server sets its own rules. You can report a post to the moderators who look after your community.'],
  [KeyRound, 'Your identity', 'Your browser keeps your private identity keys. Your server uses the public keys to check your identity.'],
  [HardDrive, 'Account recovery', 'Export an encrypted recovery file from Security. Keep the file and its passphrase somewhere safe for your next device.'],
  [Code2, 'Open source', 'Read the code, trace how a post travels between servers or run your own copy of Splitter.'],
];

const feeds = [
  ['Following', 'Posts from people you follow, including friends on connected servers.', 'Bob', 'bravo.test', 'I’ll bring the coffee. Anyone have a spare light?'],
  ['Local', 'Public posts from people on your home server, even if you haven’t followed them yet.', 'Maya', 'alpha.test', 'The bike repair stand is open by the lake until noon.'],
  ['Federated', 'Explore public posts your server has received from other communities.', 'Nico', 'delta.test', 'We mapped a quieter route along the river for the ride home.'],
];

function FeedExample() {
  const [index, setIndex] = useState(0);
  const [label, description, name, domain, post] = feeds[index];
  return (
    <section className="story-pair" aria-labelledby="feed-heading">
      <div data-reveal="">
        <h2 id="feed-heading">What’s in <em>your feed?</em></h2>
        <p>Follow a few people, see what’s happening on your server or look beyond your community. Switch feeds whenever you like.</p>
        <p>When you post, choose who can read it. Share publicly, with your followers or with your close circle.</p>
      </div>
      <div className="story-feed" data-reveal="">
        <div className="story-options" role="group" aria-label="Sample feeds">
          {feeds.map(([title], i)=><button key={title} aria-pressed={i === index} onClick={()=>setIndex(i)}>{title}</button>)}
        </div>
        <div aria-live="polite" aria-atomic="true">
          <div key={label} className="story-sample">
            <div className="example-author"><b>{name[0]}</b><strong>{name}</strong><span>@{domain}</span></div>
            <p>{post}</p>
            <small>{description}</small>
          </div>
        </div>
      </div>
    </section>
  );
}

function SplitterStory() {
  return (
    <>
      <section id="how-it-works" tabIndex={-1} className="story-overview" aria-labelledby="story-heading">
        <div className="story-heading" data-reveal="">
          <h2 id="story-heading">How <em>Splitter</em> works</h2>
          <p>Think of email. Your friends can use different providers and still reach you. On Splitter, your address works across connected communities too.</p>
        </div>
        <Link href="/outage" prefetch={false} className="outage-link">
          <PlayCircle size={18}/> What if a server goes offline? <span>1:12</span>
        </Link>
        <div className="story-features">
          {features.map(([Icon, title, detail])=>(
            <article data-reveal="" key={title}>
              <Icon aria-hidden="true" size={25} strokeWidth={1.7}/>
              <h3>{title}</h3>
              <p>{detail}</p>
            </article>
          ))}
        </div>
      </section>
      <FeedExample/>
      <section className="story-pair story-private" aria-labelledby="private-heading">
        <div data-reveal="">
          <h2 id="private-heading">A conversation <em>for two</em></h2>
          <p>Open a profile and choose Message to take a conversation out of the public thread. Check the encryption status before you send.</p>
          <p>Both people need encryption keys for end-to-end encryption. If a key is missing, Splitter shows a warning. Legacy plaintext messages can be read by the server.</p>
        </div>
        <div className="story-chat" data-reveal="" role="group" aria-label="Example encrypted conversation">
          <small><LockKeyhole size={14}/> End-to-end encrypted</small>
          <p>Meet on the east side of the bridge?</p>
          <p>Yes, by the little coffee stand.</p>
          <p>See you at six!</p>
        </div>
      </section>
    </>
  );
}

// Start a single entrance animation when a section arrives. Content stays
// readable before hydration, without an observer, and with motion disabled.
function useStoryEntrance() {
  const main = useRef(null);
  useEffect(()=>{
    if (typeof IntersectionObserver === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const observer = new IntersectionObserver(entries=>{
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.dataset.reveal = 'shown';
        observer.unobserve(entry.target);
      }
    }, {rootMargin:'0px 0px -5% 0px'});
    main.current.querySelectorAll('[data-reveal]').forEach(node=>observer.observe(node));
    return ()=>observer.disconnect();
  }, []);
  return main;
}

export default function LandingPage(props) {
  const {onNavigate} = props;
  const main = useStoryEntrance();
  return (
    <div className="public-shell landing-story">
      <PublicHeader {...props}/>
      <main ref={main} className="public-wrap">
        <div className="welcome-grid">
          <div className="welcome-intro">
            <h1>Welcome to <em>Splitter</em></h1>
            <p>Splitter is a social network where you can follow people, share posts and reply across independently run servers.</p>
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
        <a className="story-scroll" href="#how-it-works" onClick={event=>{
          if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          const target = document.getElementById('how-it-works');
          target.focus({preventScroll:true});
          target.scrollIntoView({behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
        }}><ArrowDown size={17}/> How it works</a>
        <SplitterStory/>
        <section data-reveal="" className="welcome-guide" aria-label="About Splitter">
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
        <section className="story-start" data-reveal="" aria-labelledby="join-title">
          <h2 id="join-title">Join <em>Splitter</em></h2>
          <p>Pick a server and claim your address. You can browse public posts before you sign up.</p>
          <div>
            <button className="public-action" onClick={()=>onNavigate('signup')}>Create an account <ArrowRight size={17}/></button>
            <button onClick={()=>onNavigate('instances')}>See the servers <ArrowUpRight size={15}/></button>
          </div>
          <img src="/neighborhood.svg" alt="" width="1100" height="132"/>
        </section>
      </main>
      <PublicFooter/>
    </div>
  );
}
