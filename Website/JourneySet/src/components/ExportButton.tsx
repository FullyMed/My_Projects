import React, { useState, useEffect, useRef, useId } from 'react';
import { Download, ChevronDown, Printer, FileText } from 'lucide-react';

interface ExportButtonProps {
  onPrint: () => void;
  /** Planner only: downloads the week as a plain-text file. */
  onDownloadText?: () => void;
  label?: string;
}

/**
 * The page-level Export menu. A real menu button: Escape closes it and puts
 * focus back on the button, arrow keys move between items, and a click
 * outside closes it.
 */
const ExportButton: React.FC<ExportButtonProps> = ({ onPrint, onDownloadText, label = 'Export' }) => {
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const items = [
    { key: 'print', label: 'Print or save as PDF', icon: Printer, onSelect: onPrint },
    ...(onDownloadText ? [{ key: 'text', label: 'Download as text (.txt)', icon: FileText, onSelect: onDownloadText }] : []),
  ];

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    // Move focus into the menu so arrow keys work straight away.
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const close = () => {
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  const onMenuKeyDown = (e: React.KeyboardEvent) => {
    const menuItems = [...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    const index = menuItems.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      menuItems[(index + 1) % menuItems.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      menuItems[(index - 1 + menuItems.length) % menuItems.length]?.focus();
    } else if (e.key === 'Tab') {
      setIsOpen(false);
    }
  };

  return (
    <div className="relative" ref={ref}>
      <button
        ref={triggerRef}
        onClick={() => setIsOpen(!isOpen)}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={isOpen ? menuId : undefined}
        className="btn btn-soft"
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        {/* On phones the page title needs the room. */}
        <span className="max-xs:sr-only">{label}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={label}
          onKeyDown={onMenuKeyDown}
          className="menu-enter sheet absolute right-0 mt-2 w-64 p-1.5 rounded-[1.25rem] shadow-2xl z-20"
        >
          {items.map(item => (
            <button
              key={item.key}
              role="menuitem"
              onClick={() => {
                close();
                item.onSelect();
              }}
              className="w-full flex items-center gap-3 text-left px-3.5 min-h-[44px] text-[0.9375rem] font-semibold rounded-full hover:bg-fg/10 focus-visible:bg-fg/10 transition-colors cursor-pointer"
            >
              <item.icon className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default ExportButton;
