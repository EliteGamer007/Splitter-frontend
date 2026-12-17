'use client';
import { House, Mail, Sun, Moon, ShieldCheck, UserRound, Globe2, Flag, ArrowLeft, Compass } from 'lucide-react';
import SplitterLogo from './SplitterLogo';
import { useTheme } from './theme-provider';
import '../styles/Sections.css';

const links = {
  home: [House,'Home'], profile: [UserRound,'Profile'], dm: [Mail,'Messages'],
  security: [ShieldCheck,'Security'], federation: [Globe2,'Federation'],
  moderation: [Flag,'Moderation'], explore: [Compass,'Explore'],
};

export default function SectionHeader({title, onNavigate, pages=['dm','profile','security'], children}) {
  const {theme,toggleTheme} = useTheme();
  return (
    <header className="section-header">
      <div>
        <button className="section-logo" onClick={()=>onNavigate('home')} aria-label="Back to home">
          <SplitterLogo/><ArrowLeft size={20}/>
        </button>
        <h1>{title}</h1>
        <nav aria-label="Shortcuts">
          {pages.map(page=>{
            const [Icon,label] = links[page];
            return <button key={page} aria-label={label} onClick={()=>onNavigate(page)}>
              <Icon size={17}/><span>{label}</span>
            </button>;
          })}
          {children}
          <button onClick={toggleTheme} aria-label="Toggle color theme">
            {theme === 'dark' ? <Sun size={18}/> : <Moon size={18}/>}
          </button>
        </nav>
      </div>
    </header>
  );
}
