import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { NestedNavItem, Page } from '../types';

interface NavMenuProps {
  item: NestedNavItem;
  currentPage: Page;
  onNavigate: (page: Page) => void;
  onIntent?: (page: Page) => void;
  depth?: number;
}

const NavMenu: React.FC<NavMenuProps> = ({ item, currentPage, onNavigate, onIntent, depth = 0 }) => {
  const [isOpen, setIsOpen] = useState(false);
  const hasChildren = item.children && item.children.length > 0;
  const isMain = depth === 0;

  // Since some parent items like "Events" might not have a dedicated page,
  // we check if page exists before navigating, or if it has a page, we navigate.
  // Actually, all items in the user's list have pages as per our navConfig.
  const handleItemClick = (e: React.MouseEvent) => {
    if (item.page) {
      onNavigate(item.page);
    } else if (item.url && /^https?:\/\//i.test(item.url)) {
      window.location.assign(item.url);
    }
  };

  const isActive = item.page && currentPage === item.page;

  return (
    <div
      className={`relative group ${isMain ? 'flex items-center' : ''}`}
      onMouseEnter={hasChildren ? () => setIsOpen(current => (current ? current : true)) : undefined}
      onMouseLeave={hasChildren ? () => setIsOpen(current => (current ? false : current)) : undefined}
    >
      <button
        onClick={handleItemClick}
        onPointerEnter={() => item.page && onIntent?.(item.page)}
        onFocus={() => item.page && onIntent?.(item.page)}
        onTouchStart={() => item.page && onIntent?.(item.page)}
        className={`relative flex items-center justify-between w-full transition-all duration-300 border-none outline-none ${
          isMain
            ? `px-3 py-2 text-[13px] xl:text-[14px] font-heading font-medium rounded-full whitespace-nowrap ${
                isActive
                  ? 'bg-[#f26522] text-white shadow-md shadow-[#f26522]/30'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-brand-600'
              }`
            : `px-4 py-2.5 text-[13px] font-heading font-medium text-left hover:bg-brand-50 hover:text-brand-600 ${
                isActive ? 'text-brand-600 bg-brand-50/50' : 'text-slate-600'
              }`
        }`}
      >
        {item.label}
        {hasChildren && (
          <span className="ml-1 opacity-70">
            {isMain ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </span>
        )}
      </button>

      {hasChildren && (
        <div
          className={`absolute z-[100] transition-all duration-200 ease-out min-w-[220px] bg-white rounded-xl shadow-xl border border-slate-100 py-2 ${
            isOpen ? 'opacity-100 visible translate-y-0 translate-x-0' : 'opacity-0 invisible'
          } ${
            isMain
              ? 'top-full left-0 mt-2 origin-top-left group-hover:-translate-y-0 -translate-y-2'
              : 'top-0 left-full ml-1 origin-top-left group-hover:-translate-x-0 -translate-x-2'
          }`}
        >
          {item.children!.map((child, idx) => (
            <NavMenu
              key={idx}
              item={child}
              currentPage={currentPage}
              onNavigate={onNavigate}
              onIntent={onIntent}
              depth={depth + 1}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default NavMenu;
