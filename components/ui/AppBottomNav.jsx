import { useEffect, useState } from 'react';
import { House, Compass, Mail, UserRound, PenLine, ShieldCheck } from 'lucide-react';

const items = [
  ['home', House, 'Home'], ['explore', Compass, 'Explore'],
  ['dm', Mail, 'Messages'], ['security', ShieldCheck, 'Security'], ['profile', UserRound, 'Profile'],
];

export default function AppBottomNav({ currentPage, onNavigate, hasUnread = false }) {
  const [composerVisible, setComposerVisible] = useState(true);
  useEffect(() => {
    const composer = document.querySelector('.composer-textarea');
    if (currentPage !== 'home' || !composer || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver(([entry]) => setComposerVisible(entry.isIntersecting));
    observer.observe(composer);
    return () => observer.disconnect();
  }, [currentPage]);

  if (['landing', 'login', 'signup', 'instances','explore'].includes(currentPage)) return null;
  if (currentPage === 'home') {
    if (composerVisible) return null;
    return <div className="app-compose-button md:hidden fixed right-4 z-50" style={{bottom:'calc(80px + env(safe-area-inset-bottom))'}}>
      <button aria-label="Compose post" className="rounded-full shadow-md flex items-center justify-center w-12 h-12"
        style={{background:'var(--accent-1)',color:'var(--btn-text)'}}
        onClick={() => document.querySelector('.composer-textarea, .compose-textarea, textarea')?.focus()}>
        <PenLine size={22}/>
      </button>
    </div>;
  }
  return (
    <nav aria-label="Main" className="md:hidden fixed bottom-0 left-0 right-0 flex justify-around items-center z-50 border-t"
      style={{background: 'var(--bg-primary)',borderColor:'var(--border-color)',
        height:'calc(64px + env(safe-area-inset-bottom))',paddingBottom:'env(safe-area-inset-bottom)'}}>
      {items.map(([id,Icon,label]) => (
        <button key={id} aria-current={currentPage === id ? 'page' : undefined} onClick={() => onNavigate(id)}
          className="relative flex flex-col items-center justify-center gap-1 w-full h-full text-[11px]"
          style={{color:currentPage === id ? 'var(--accent-1)' : 'var(--text-primary)'}}>
          <Icon size={20}/>{label}
          {id === 'dm' && hasUnread && <span aria-label="Unread messages" className="absolute top-2 ml-5 w-2 h-2 rounded-full bg-orange-400"/>}
        </button>
      ))}
    </nav>
  );
}
