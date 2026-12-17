import SplitterLogo from '@/components/ui/SplitterLogo';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '@/components/ui/theme-provider';
import '../styles/Public.css';

export function PublicHeader({onNavigate, isAuthenticated}) {
  const {theme, toggleTheme} = useTheme();
  return (
    <header className="public-wrap public-bar">
      <button className="public-brand" aria-label="Splitter home" onClick={()=>onNavigate(isAuthenticated ? 'home' : 'landing')}>
        <SplitterLogo/>
      </button>
      <button className="public-servers" onClick={()=>onNavigate('instances')}>Servers</button>
      <button className="public-icon" aria-label="Toggle color theme" onClick={toggleTheme}>
        {theme === 'dark' ? <Sun size={18}/> : <Moon size={18}/>}
      </button>
      {isAuthenticated ? <button className="public-outline" onClick={()=>onNavigate('home')}>My feed</button> : <>
        <button onClick={()=>onNavigate('login')}>Sign in</button>
        <button className="public-outline" onClick={()=>onNavigate('signup')}>Get Started</button>
      </>}
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="public-wrap public-footer">
      <span>Splitter</span>
      <a href="?page=instances">Servers</a>
      <a href="https://github.com/EliteGamer007/splitter/blob/main/README.md">Docs</a>
      <a href="https://github.com/EliteGamer007/splitter/blob/main/PRIVACY.md">Privacy</a>
      <a href="https://github.com/EliteGamer007/Splitter-frontend">GitHub</a>
    </footer>
  );
}
