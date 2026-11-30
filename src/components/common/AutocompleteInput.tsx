import React, { useState, useRef, useEffect, useMemo, useId, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { filterSuggestions, type SuggestionItem } from '../../utils/suggestionUtils';

export type { SuggestionItem };

export interface AutocompleteInputProps {
  value: string;
  onChange: (value: string) => void;
  onSelect?: (item: SuggestionItem) => void;
  items: SuggestionItem[];
  placeholder?: string;
  className?: string;
  containerClassName?: string;
  dropdownClassName?: string;
  dropdownAlign?: 'left' | 'right';
  required?: boolean;
  autoComplete?: string;
  ariaLabel?: string;
  id?: string;
  name?: string;
  disabled?: boolean;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  onBlur?: () => void;
  onFocus?: () => void;
  autoFocus?: boolean;
  maxSuggestions?: number;
}

interface DropdownCoords {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
  minWidth: number;
  maxWidth: number;
  maxHeight: number;
}

export const AutocompleteInput: React.FC<AutocompleteInputProps> = ({
  value,
  onChange,
  onSelect,
  items,
  placeholder,
  className = '',
  containerClassName = '',
  dropdownClassName = '',
  dropdownAlign = 'left',
  required = false,
  autoComplete = 'off',
  ariaLabel,
  id,
  name,
  disabled = false,
  onKeyDown,
  onBlur,
  onFocus,
  autoFocus = false,
  maxSuggestions = 15,
}) => {
  const [isOpen, setIsOpen] = useState(true);
  const [isFocused, setIsFocused] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [coords, setCoords] = useState<DropdownCoords | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  const query = value.trimStart().toLowerCase();

  // Strict prefix filtering: only show items that START WITH the typed letters
  const matches = useMemo(
    () => filterSuggestions(items, value, maxSuggestions),
    [items, value, maxSuggestions]
  );

  const isDropdownOpen = isOpen && isFocused && query.length > 0 && matches.length > 0;

  const updateCoords = useCallback(() => {
    const el = inputRef.current;
    if (!el || typeof window === 'undefined') return;

    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;

    const spaceBelow = vh - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const openUpward = spaceBelow < 180 && spaceAbove > spaceBelow;
    const availableHeight = openUpward ? spaceAbove : spaceBelow;
    const maxHeight = Math.max(120, Math.min(240, availableHeight));

    const maxWidth = Math.min(440, vw - margin * 2);
    const minWidth = Math.min(maxWidth, Math.max(rect.width, 300));

    let left: number | undefined;
    let right: number | undefined;

    if (dropdownAlign === 'right') {
      const candidateRight = Math.max(margin, vw - rect.right);
      if (vw - candidateRight - minWidth >= margin) {
        right = candidateRight;
      } else {
        left = margin;
      }
    } else {
      left = Math.max(margin, Math.min(rect.left, vw - margin - minWidth));
    }

    setCoords({
      top: openUpward ? undefined : rect.bottom + 6,
      bottom: openUpward ? vh - rect.top + 6 : undefined,
      left,
      right,
      minWidth,
      maxWidth,
      maxHeight,
    });
  }, [dropdownAlign]);

  // Keep portal dropdown anchored to input on open, scroll, and resize
  useEffect(() => {
    if (!isDropdownOpen) return;

    const rafId = requestAnimationFrame(updateCoords);
    window.addEventListener('scroll', updateCoords, { capture: true, passive: true });
    window.addEventListener('resize', updateCoords);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', updateCoords, { capture: true });
      window.removeEventListener('resize', updateCoords);
    };
  }, [isDropdownOpen, updateCoords, matches.length]);

  // Handle outside click / touch dismiss
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!dropdownRef.current || !dropdownRef.current.contains(target))
      ) {
        setIsOpen(false);
        setHighlightedIndex(-1);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('touchstart', handleOutsideClick);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
    };
  }, []);

  const handleSelectItem = (item: SuggestionItem) => {
    onChange(item.name);
    if (onSelect) {
      onSelect(item);
    }
    setIsOpen(false);
    setHighlightedIndex(-1);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (isDropdownOpen) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightedIndex((prev) => (prev + 1) % matches.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightedIndex((prev) => (prev - 1 + matches.length) % matches.length);
        return;
      }
      if (e.key === 'Enter') {
        if (highlightedIndex >= 0 && highlightedIndex < matches.length) {
          e.preventDefault();
          handleSelectItem(matches[highlightedIndex]);
          return;
        }
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsOpen(false);
        setHighlightedIndex(-1);
        return;
      }
    }

    if (onKeyDown) {
      onKeyDown(e);
    }
  };

  const dropdownElement =
    isDropdownOpen && coords ? (
      <div
        ref={dropdownRef}
        id={listboxId}
        role="listbox"
        aria-label="Suggestions"
        style={{
          position: 'fixed',
          top: coords.top,
          bottom: coords.bottom,
          left: coords.left,
          right: coords.right,
          minWidth: coords.minWidth,
          maxWidth: coords.maxWidth,
          maxHeight: coords.maxHeight,
          zIndex: 9999,
        }}
        className={`w-max bg-white border border-[#F3E5D8] rounded-2xl shadow-cozy-lg overflow-y-auto overscroll-contain py-1 animate-in fade-in zoom-in-95 duration-100 ${dropdownClassName}`}
      >
        {matches.map((item, idx) => {
          const isHighlighted = idx === highlightedIndex;
          const matchLen = query.length;
          const prefix = item.name.slice(0, matchLen);
          const suffix = item.name.slice(matchLen);
          const fullLabel = `${item.name}${item.defaultUnit ? ` (${item.defaultUnit})` : ''}${
            item.category ? ` • ${item.category}` : ''
          }`;

          return (
            <div
              key={`${item.id || item.name}-${idx}`}
              role="option"
              aria-selected={isHighlighted}
              title={fullLabel}
              onMouseDown={(e) => {
                e.preventDefault(); // Prevents input blur before select
                handleSelectItem(item);
              }}
              onMouseEnter={() => setHighlightedIndex(idx)}
              className={`group w-full px-3.5 py-2 text-xs flex items-start justify-between gap-2 transition-colors cursor-pointer select-none ${
                isHighlighted
                  ? 'bg-[#FFF0F3] text-[#3D231D]'
                  : 'text-[#3D231D] hover:bg-[#FFF5F7]'
              }`}
            >
              <div className="flex items-start space-x-1.5 min-w-0 flex-1">
                <span
                  className={`leading-snug ${
                    isHighlighted
                      ? 'whitespace-normal break-words'
                      : 'truncate group-hover:whitespace-normal group-hover:overflow-visible group-hover:break-words'
                  }`}
                >
                  <span className="font-bold text-[#E85D75] underline decoration-[#E85D75]/40 decoration-2 underline-offset-2">
                    {prefix}
                  </span>
                  <span className="font-medium text-[#3D231D]">{suffix}</span>
                </span>
                {item.defaultUnit && (
                  <span className="text-[10px] text-[#8C726B] shrink-0 pt-0.5">
                    ({item.defaultUnit})
                  </span>
                )}
              </div>
              {item.category && (
                <span className="ml-1 text-[10px] font-semibold text-[#8C726B] bg-[#FFF8F6] border border-[#F3E5D8] px-2 py-0.5 rounded-full shrink-0">
                  {item.category}
                </span>
              )}
            </div>
          );
        })}
      </div>
    ) : null;

  return (
    <div ref={containerRef} className={`relative ${containerClassName}`}>
      <input
        ref={inputRef}
        type="text"
        id={id}
        name={name}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setIsOpen(true);
          updateCoords();
        }}
        onFocus={() => {
          setIsFocused(true);
          setIsOpen(true);
          updateCoords();
          if (onFocus) onFocus();
        }}
        onBlur={() => {
          setIsFocused(false);
          if (onBlur) onBlur();
        }}
        onKeyDown={handleInputKeyDown}
        placeholder={placeholder}
        className={className}
        required={required}
        autoComplete={autoComplete}
        aria-label={ariaLabel}
        aria-autocomplete="list"
        aria-expanded={isDropdownOpen}
        aria-controls={isDropdownOpen ? listboxId : undefined}
        role="combobox"
        disabled={disabled}
        autoFocus={autoFocus}
      />

      {typeof document !== 'undefined' && dropdownElement
        ? createPortal(dropdownElement, document.body)
        : dropdownElement}
    </div>
  );
};
