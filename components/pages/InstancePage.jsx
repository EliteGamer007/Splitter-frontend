'use client';

import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { PublicHeader, PublicFooter } from '@/components/ui/PublicLayout';
import { servers } from '@/lib/servers';
import { setApiBase } from '@/lib/api';
import '../styles/InstancePage.css';

export default function InstancePage(props) {
  const {onNavigate,isAuthenticated} = props;
  const [address,setAddress] = useState('');
  const [error,setError] = useState('');

  function select(name) {
    try {
      setApiBase(name);
      onNavigate('signup');
    } catch (err) {setError(err.message);}
  }

  return (
    <div className="public-shell">
      <PublicHeader {...props}/>
      <main className="public-wrap server-directory">
        <img className="directory-skyline" src="/neighborhood.svg" alt=""/>
        <h1>Choose a server</h1>
        <p>Your account lives on one server. You can still follow people and reply to public posts on connected servers.</p>
        {servers.map(server=><section key={server.name}>
          <div><small>{server.category}</small><h2>{server.name}</h2><p>{server.location}</p></div>
          {!isAuthenticated && <button className="public-outline" onClick={()=>select(server.name)}>Join server <ArrowRight size={16}/></button>}
        </section>)}
        {isAuthenticated ? <p>Sign out before switching servers.</p> : (
          <details>
            <summary>Use a custom server</summary>
            <p>Only connect to a Splitter server you trust. It will handle your account and sign-in.</p>
            <form onSubmit={e=>{
              e.preventDefault();
              const url = new URL(address);
              if (url.username || url.password || url.hash || url.search ||
                !(url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost','127.0.0.1'].includes(url.hostname)))) {
                setError('Enter an HTTPS server address without credentials, query or fragment.');
                return;
              }
              select(url.href.replace(/\/+$/,''));
            }}>
              <input required type="url" aria-label="Custom peer URL" placeholder="https://your-instance.example"
                value={address} onChange={e=>setAddress(e.target.value)}/>
              <button className="public-outline" type="submit">Connect to custom peer</button>
            </form>
            {error && <p role="alert">{error}</p>}
          </details>
        )}
        <a href="?page=explore">Browse public posts <ArrowRight size={15}/></a>
      </main>
      <PublicFooter/>
    </div>
  );
}
