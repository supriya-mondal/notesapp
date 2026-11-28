import React, { useEffect, useRef, useState } from 'react';
import {
  CheckSquare,
  Database,
  Image as ImageIcon,
  LayoutGrid,
  List,
  Lock,
  Menu,
  Moon,
  RefreshCw,
  Search,
  Shield,
  Sun,
  X,
} from 'lucide-react';
import { KEEP_COLORS } from '../constants/colors';
import SlabLogo from './SlabLogo';

export default function Header({
  viewTitle,
  onToggleSidebar,
  searchQuery,
  onSearchChange,
  filters,
  onFiltersChange,
  labels,
  viewMode,
  onToggleViewMode,
  theme,
  onToggleTheme,
  onRefreshFromDisk,
  onOpenSecurityModal,
  onLockApp,
  onOpenDbModal,
}) {
  const [searchFocused, setSearchFocused] = useState(false);
  const searchWrapRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        inputRef.current?.focus();
        setSearchFocused(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const onDocClick = (e) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const hasFilters =
    Boolean(searchQuery) ||
    filters.onlyChecklists ||
    filters.onlyImages ||
    Boolean(filters.color) ||
    Boolean(filters.labelId);

  const clearAll = () => {
    onSearchChange('');
    onFiltersChange({
      onlyChecklists: false,
      onlyImages: false,
      color: null,
      labelId: null,
    });
  };

  return (
    <header className="app-header">
      <div className="header-left">
        <button
          type="button"
          className="icon-btn"
          title="Menu"
          aria-label="Toggle sidebar"
          onClick={onToggleSidebar}
        >
          <Menu size={20} />
        </button>
        <div className="brand-mark">
          <SlabLogo size={36} />
          <span className="brand-title">{viewTitle}</span>
        </div>
      </div>

      <div className="header-search-wrap" ref={searchWrapRef}>
        <div className={`search-bar ${searchFocused ? 'focused' : ''}`}>
          <Search size={18} style={{ color: 'var(--text-secondary)', flexShrink: 0 }} />
          <input
            ref={inputRef}
            type="text"
            className="search-input"
            placeholder="Search notes"
            value={searchQuery}
            onFocus={() => setSearchFocused(true)}
            onChange={(e) => onSearchChange(e.target.value)}
          />
          {hasFilters && (
            <button
              type="button"
              className="icon-btn small"
              title="Clear"
              onClick={clearAll}
            >
              <X size={16} />
            </button>
          )}
        </div>

        {searchFocused && (
          <div className="search-filters-dropdown">
            <div className="filter-row">
              <span className="filter-label">Types</span>
              <button
                type="button"
                className={`filter-chip ${filters.onlyChecklists ? 'active' : ''}`}
                onClick={() =>
                  onFiltersChange({ ...filters, onlyChecklists: !filters.onlyChecklists })
                }
              >
                <CheckSquare size={13} /> Lists
              </button>
              <button
                type="button"
                className={`filter-chip ${filters.onlyImages ? 'active' : ''}`}
                onClick={() => onFiltersChange({ ...filters, onlyImages: !filters.onlyImages })}
              >
                <ImageIcon size={13} /> Images
              </button>
            </div>

            {labels.length > 0 && (
              <div className="filter-row">
                <span className="filter-label">Labels</span>
                {labels.slice(0, 8).map((label) => (
                  <button
                    key={label.id}
                    type="button"
                    className={`filter-chip ${filters.labelId === label.id ? 'active' : ''}`}
                    onClick={() =>
                      onFiltersChange({
                        ...filters,
                        labelId: filters.labelId === label.id ? null : label.id,
                      })
                    }
                  >
                    {label.name}
                  </button>
                ))}
              </div>
            )}

            <div className="filter-row">
              <span className="filter-label">Colors</span>
              {KEEP_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  title={c.label}
                  className={`color-swatch ${filters.color === c.id ? 'selected' : ''}`}
                  style={{
                    width: 22,
                    height: 22,
                    backgroundColor: theme === 'dark' ? c.dark : c.light,
                    borderColor: theme === 'dark' ? c.darkBorder : c.lightBorder,
                  }}
                  onClick={() =>
                    onFiltersChange({
                      ...filters,
                      color: filters.color === c.id ? null : c.id,
                    })
                  }
                />
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="header-actions">
        <button
          type="button"
          className="icon-btn"
          title="Refresh"
          onClick={onRefreshFromDisk}
        >
          <RefreshCw size={18} />
        </button>
        <button
          type="button"
          className="icon-btn"
          title={viewMode === 'grid' ? 'List view' : 'Grid view'}
          onClick={onToggleViewMode}
        >
          {viewMode === 'grid' ? <List size={19} /> : <LayoutGrid size={19} />}
        </button>
        <button
          type="button"
          className="icon-btn"
          title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
          onClick={onToggleTheme}
        >
          {theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
        </button>
        <button
          type="button"
          className="icon-btn"
          title="Security"
          onClick={onOpenSecurityModal}
        >
          <Shield size={18} />
        </button>
        <button
          type="button"
          className="icon-btn"
          title="Lock (Ctrl+L)"
          onClick={onLockApp}
        >
          <Lock size={18} />
        </button>
        <button
          type="button"
          className="icon-btn"
          title="Data settings"
          onClick={onOpenDbModal}
        >
          <Database size={18} />
        </button>
      </div>
    </header>
  );
}
