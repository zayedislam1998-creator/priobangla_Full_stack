import React, { useMemo } from 'react';
import { useNavigation } from '../lib/NavigationContext';
import { findActiveMenuContext } from '../lib/navConfig';
import { useSiteData } from '../hooks/useSiteData';
import { Folder, FileText, Settings, Users, BookOpen, Star, Camera, Zap, Music, Calendar, MapPin, Heart, List, HelpCircle, Trophy } from 'lucide-react';

// A simple helper to pick an icon based on label
const getSidebarIcon = (label: string) => {
  const l = label.toLowerCase();
  if (l.includes('event')) return <Calendar size={18} />;
  if (l.includes('gallery') || l.includes('photo')) return <Camera size={18} />;
  if (l.includes('team') || l.includes('volunteer')) return <Users size={18} />;
  if (l.includes('sponsor')) return <Star size={18} />;
  if (l.includes('vendor')) return <Zap size={18} />;
  if (l.includes('performance')) return <Music size={18} />;
  if (l.includes('project') || l.includes('publication')) return <BookOpen size={18} />;
  if (l.includes('medical')) return <Heart size={18} />;
  if (l.includes('award')) return <Trophy size={18} />;
  if (l.includes('faq')) return <HelpCircle size={18} />;
  return <FileText size={18} />;
};

export const Sidebar: React.FC = () => {
  const { currentPage, onNavigate } = useNavigation();
  const { menus } = useSiteData();
  const activeHeaderMenu = menus.menusList.find(menu => menu.menuId === menus.activeHeaderMenu) || menus.menusList[0];
  const menuContext = useMemo(() => findActiveMenuContext(activeHeaderMenu?.items || [], currentPage), [activeHeaderMenu, currentPage]);

  let sidebarItems = null;

  if (menuContext) {
    if (menuContext.activeItem?.children && menuContext.activeItem.children.length > 0) {
      sidebarItems = menuContext.activeItem.children;
    } else if (menuContext.parent && menuContext.parent.children) {
      sidebarItems = menuContext.parent.children;
    }
  }

  // Hide if there are no submenus
  if (!sidebarItems || sidebarItems.length === 0) return null;

  return (
    <aside className="w-full lg:w-64 shrink-0 mt-4 md:mt-0">
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-2 sticky top-24">
        <ul className="space-y-1">
          {sidebarItems.map((item, idx) => {
            const isActive = currentPage === item.page;
            return (
              <li key={idx}>
                <button
                  onClick={() => item.page && onNavigate(item.page)}
                  className={`w-full text-left px-4 py-3 rounded-xl flex items-center transition-all duration-200 outline-none ${
                    isActive
                      ? 'bg-slate-50 text-slate-800 font-bold shadow-sm'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-semibold'
                  }`}
                >
                  <span className={`mr-3 ${isActive ? 'text-slate-800' : 'text-slate-500'}`}>
                    {getSidebarIcon(item.label)}
                  </span>
                  <span className="text-[14px] leading-tight">{item.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </aside>
  );
};
