import React, { useState } from 'react';
import { MessageSquare, Radio, Image as ImageIcon, Cpu } from 'lucide-react';
import { AppMode } from './types';
import ChatInterface from './components/ChatInterface';
import LiveInterface from './components/LiveInterface';
import MediaInterface from './components/MediaInterface';

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<AppMode>(AppMode.LIVE);

  return (
    <div className="h-screen w-screen bg-slate-950 text-slate-100 flex flex-col md:flex-row overflow-hidden">
      {/* Sidebar Navigation */}
      <nav className="md:w-20 w-full bg-slate-900 border-b md:border-b-0 md:border-r border-slate-800 flex md:flex-col items-center justify-between md:justify-start p-2 md:py-6 gap-2 md:gap-6 z-10 flex-shrink-0">
        <div className="p-2 bg-gradient-to-br from-cyan-500 to-blue-600 rounded-xl shadow-lg shadow-cyan-500/20 mb-0 md:mb-6">
            <Cpu size={24} className="text-white" />
        </div>
        
        <div className="flex md:flex-col gap-2 w-full justify-evenly md:justify-start">
            <NavButton 
                active={activeTab === AppMode.CHAT} 
                onClick={() => setActiveTab(AppMode.CHAT)} 
                icon={<MessageSquare size={20} />} 
                label="Chat" 
            />
            <NavButton 
                active={activeTab === AppMode.LIVE} 
                onClick={() => setActiveTab(AppMode.LIVE)} 
                icon={<Radio size={20} />} 
                label="Live" 
            />
            <NavButton 
                active={activeTab === AppMode.MEDIA} 
                onClick={() => setActiveTab(AppMode.MEDIA)} 
                icon={<ImageIcon size={20} />} 
                label="Media" 
            />
        </div>
      </nav>

      {/* Main Content Area */}
      <main className="flex-1 relative overflow-hidden bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-900 via-slate-950 to-slate-950">
        <div className="absolute inset-0 flex flex-col p-4 md:p-6">
            {activeTab === AppMode.CHAT && <ChatInterface />}
            {activeTab === AppMode.LIVE && <LiveInterface />}
            {activeTab === AppMode.MEDIA && <MediaInterface />}
        </div>
      </main>
    </div>
  );
};

interface NavButtonProps {
    active: boolean;
    onClick: () => void;
    icon: React.ReactNode;
    label: string;
}

const NavButton: React.FC<NavButtonProps> = ({ active, onClick, icon, label }) => (
    <button
        onClick={onClick}
        className={`p-3 rounded-xl transition-all duration-300 group relative flex items-center justify-center ${
            active 
            ? 'bg-slate-800 text-cyan-400 shadow-inner' 
            : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
        }`}
        title={label}
    >
        {icon}
        {active && (
            <span className="absolute -right-1 top-1 w-2 h-2 bg-cyan-400 rounded-full animate-pulse shadow-[0_0_8px_rgba(34,211,238,0.5)]" />
        )}
    </button>
);

export default App;