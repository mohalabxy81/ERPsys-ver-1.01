"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search, X } from "lucide-react";

interface SearchResult {
  type: string;
  typeLabel: string;
  id: string;
  title: string;
  subtitle: string;
  href: string;
}

export function GlobalSearchBar({ className }: { className?: string } = {}) {
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: controller.signal })
        .then((r) => r.json())
        .then((d) => {
          setResults(Array.isArray(d?.results) ? d.results : []);
          setOpen(true);
        })
        .catch((err) => {
          if (err?.name !== "AbortError") {
            setResults([]);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setLoading(false);
          }
        });
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      } else if (e.key === "Escape") {
        setOpen(false);
        inputRef.current?.blur();
      }
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  if (pathname === "/login") return null;

  return (
    <div ref={wrapperRef} data-slot="global-search" className={`relative print:hidden ${className ?? ""}`}>
      <div className="bg-[var(--surface-muted)] rounded-[var(--radius-control)] border border-[var(--border)] px-3 h-10 flex items-center gap-2.5 focus-within:bg-white focus-within:border-amber-400 focus-within:ring-2 focus-within:ring-amber-100 transition-all duration-[var(--duration-fast)]">
        <Search className="size-4 text-slate-400 shrink-0" strokeWidth={1.8} />
        <input
          ref={inputRef}
          type="text"
          aria-label="البحث الشامل في النظام"
          value={query}
          onFocus={() => {
            if (results.length > 0) setOpen(true);
          }}
          onChange={(e) => {
            const val = e.target.value;
            setQuery(val);
            if (val.trim().length < 2) {
              setResults([]);
            }
          }}
          placeholder="ابحث عن مشروع، WBS، نشاط CPM، بند BOQ، منتج، مورد، عقد، مستخلص، أو أمر شراء..."
          className="w-full text-xs sm:text-sm bg-transparent outline-none text-slate-800 placeholder:text-slate-400"
        />
        {loading && <span className="text-xs text-slate-400 shrink-0">جاري البحث...</span>}
        {!query && (
          <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded border border-slate-200 bg-slate-50 text-[10px] font-mono text-slate-500 shrink-0">
            Ctrl+K
          </kbd>
        )}
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setResults([]);
              setOpen(false);
            }}
            className="text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {open && query.trim().length >= 2 && (
        <div className="absolute left-0 right-0 mt-1.5 bg-white rounded-xl border border-slate-200 shadow-lg z-40 max-h-96 overflow-y-auto divide-y divide-slate-100">
          {results.length === 0 ? (
            <div className="p-4 text-center text-xs text-slate-500">
              {loading ? "جاري البحث..." : `لا توجد نتائج مطابقة لـ «${query}»`}
            </div>
          ) : (
            results.map((item) => (
              <Link
                key={`${item.type}-${item.id}`}
                href={item.href}
                onClick={() => setOpen(false)}
                className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-amber-50/60 transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 truncate">
                    {item.title}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate mt-0.5">
                    {item.subtitle}
                  </div>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 shrink-0">
                  {item.typeLabel}
                </span>
              </Link>
            ))
          )}
        </div>
      )}
    </div>
  );
}
