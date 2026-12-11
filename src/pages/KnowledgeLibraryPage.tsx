import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Bookmark,
  Search,
  Volume2,
  VolumeX,
  ExternalLink,
  ShieldCheck,
  Clock,
  ArrowLeft,
  WifiOff,
} from 'lucide-react';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { db, timestampToIso } from '../lib/firebase';
import { DEFAULT_KNOWLEDGE_ARTICLES } from '../data/knowledgeBase';
import { speakText } from '../lib/i18n';
import { useApp } from '../contexts/AppContext';
import type { KnowledgeArticle } from '../types/app';

export default function KnowledgeLibraryPage() {
  const { language, bookmarkedArticles, toggleBookmarkArticle, isOnline, setActiveModule } = useApp();
  const [articles, setArticles] = useState<KnowledgeArticle[]>(DEFAULT_KNOWLEDGE_ARTICLES);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [showBookmarksOnly, setShowBookmarksOnly] = useState(false);
  const [activeArticle, setActiveArticle] = useState<KnowledgeArticle | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadRemoteArticles = async () => {
      try {
        const snap = await getDocs(
          query(collection(db, 'knowledgeArticles'), orderBy('updatedAt', 'desc'), limit(30))
        );
        if (!active || snap.empty) return;
        const remote: KnowledgeArticle[] = snap.docs.map((d) => {
          const x = d.data();
          const content = String(x.content || '');
          return {
            id: d.id,
            title: String(x.title || ''),
            category: String(x.category || 'General Safety'),
            summary: String(x.summary || ''),
            content,
            sourceReference: String(x.sourceReference || 'AgroShield Safety Reference'),
            readMinutes: Math.max(2, Math.ceil(content.split(/\s+/).length / 180)),
            updatedAt: timestampToIso(x.updatedAt),
          };
        });
        const merged = [...remote, ...DEFAULT_KNOWLEDGE_ARTICLES.filter((a) => !remote.some((r) => r.id === a.id))];
        setArticles(merged);
      } catch {
        // Offline or default curated library remains available
      }
    };
    loadRemoteArticles();
    return () => {
      active = false;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const categories = useMemo(() => {
    const set = new Set<string>(articles.map((a) => a.category));
    return ['All', ...Array.from(set)];
  }, [articles]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return articles.filter((a) => {
      if (showBookmarksOnly && !bookmarkedArticles.includes(a.id)) return false;
      if (selectedCategory !== 'All' && a.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.summary.toLowerCase().includes(q) ||
        a.content.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q)
      );
    });
  }, [articles, searchQuery, selectedCategory, showBookmarksOnly, bookmarkedArticles]);

  const handleToggleSpeech = (article: KnowledgeArticle) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speakingId === article.id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    setSpeakingId(article.id);
    speakText(`${article.title}. ${article.summary}. ${article.content}`, language);
  };

  if (activeArticle) {
    const isBookmarked = bookmarkedArticles.includes(activeArticle.id);
    const isSpeaking = speakingId === activeArticle.id;
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                window.speechSynthesis.cancel();
              }
              setSpeakingId(null);
              setActiveArticle(null);
            }}
            className="inline-flex items-center gap-2 text-sm font-medium text-emerald-800 dark:text-emerald-300 hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Knowledge Library
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleToggleSpeech(activeArticle)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {isSpeaking ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              {isSpeaking ? 'Stop Audio' : 'Read Aloud'}
            </button>
            <button
              type="button"
              onClick={() => toggleBookmarkArticle(activeArticle.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                isBookmarked
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50'
              }`}
            >
              <Bookmark className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
              {isBookmarked ? 'Saved' : 'Bookmark'}
            </button>
          </div>
        </div>

        <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 shadow-sm space-y-6">
          <div className="space-y-2 border-b border-slate-200 dark:border-slate-800 pb-5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">{activeArticle.category}</span>
              <span>·</span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Clock className="w-3.5 h-3.5" />
                {activeArticle.readMinutes} min read
              </span>
              <span>·</span>
              <span>Updated {new Date(activeArticle.updatedAt).toLocaleDateString()}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
              {activeArticle.title}
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              {activeArticle.summary}
            </p>
          </div>

          <div className="space-y-4 text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
            {activeArticle.content}
          </div>

          <div className="pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-slate-700 dark:text-slate-200">Reference Source: </span>
              {activeArticle.sourceReference}
            </div>
            <button
              type="button"
              onClick={() => setActiveModule('emergency')}
              className="text-xs font-semibold text-red-700 dark:text-red-400 hover:underline"
            >
              Need immediate poisoning first aid? Open Emergency Assistance
            </button>
          </div>
        </article>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Pesticide Safety Knowledge Library
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Evidence-based agricultural chemical handling, PPE discipline, and early toxicity awareness aligned with WHO, FAO, and ICMR references.
          </p>
        </div>
        {!isOnline && (
          <div className="inline-flex items-center gap-2 text-xs font-medium text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-3 py-2 rounded-lg">
            <WifiOff className="w-3.5 h-3.5" />
            Offline Library Ready
          </div>
        )}
      </div>

      {/* Visual Field Safety Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm">
        <div className="lg:col-span-1 h-48 lg:h-auto">
          <img
            src="/src/assets/images/safety_ppe_guide_1796467050163.jpg"
            alt="Agricultural worker wearing proper chemical-resistant PPE"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="lg:col-span-2 p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              Field Prevention Priority
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Over 85% of occupational pesticide absorption occurs through unprotected skin during mixing and spraying
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Standard nitrile gloves, indirect-vent splash goggles, organic-vapor respirators, and immediate post-spray soap washing dramatically reduce cholinergic risk before symptoms ever develop.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveArticle(articles.find((a) => a.id === 'kb_ppe_standards') || articles[0])}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0D3B2A] hover:bg-[#0B2E22] text-white transition-colors"
            >
              Read Complete PPE Guide
            </button>
            <button
              type="button"
              onClick={() => setActiveModule('ai_assistant')}
              className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Ask Multilingual Safety Assistant
            </button>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search chemical classes, PPE, storage, or symptoms..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            aria-label="Filter by topic category"
            className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setShowBookmarksOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors ${
              showBookmarksOnly
                ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 ${showBookmarksOnly ? 'fill-current' : ''}`} />
            Saved ({bookmarkedArticles.length})
          </button>
        </div>
      </div>

      {/* Articles Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <BookOpen className="w-8 h-8 text-slate-400 mx-auto mb-2" />
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">No safety guides match your filters</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Try clearing your search term or switching back to All categories.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((article) => {
            const isBookmarked = bookmarkedArticles.includes(article.id);
            return (
              <div
                key={article.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-emerald-500/60 transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">{article.category}</span>
                    <button
                      type="button"
                      onClick={() => toggleBookmarkArticle(article.id)}
                      aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark article'}
                      className="p-1 text-slate-400 hover:text-emerald-600 transition-colors"
                    >
                      <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-emerald-600 text-emerald-600' : ''}`} />
                    </button>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                    {article.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 line-clamp-3 leading-relaxed">
                    {article.summary}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                    {article.readMinutes} min read
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleToggleSpeech(article)}
                      className="text-slate-500 hover:text-emerald-700 dark:hover:text-emerald-400"
                      title="Read aloud"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveArticle(article)}
                      className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      Read Guide
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Trusted Clinical & Agricultural References */}
      <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div className="flex items-center gap-2 mb-3">
          <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Authoritative Toxicology & Safety References</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {[
            { name: 'WHO Recommended Classification of Pesticides by Hazard', url: 'https://www.who.int/publications/i/item/9789240005662' },
            { name: 'FAO International Code of Conduct on Pesticide Management', url: 'https://www.fao.org/pest-and-pesticide-management/en/' },
            { name: 'NIOSH / CDC Pesticide Illness & Injury Surveillance', url: 'https://www.cdc.gov/niosh/pesticides/' },
            { name: 'CIBRC India Registered Insecticides & Safety Labels', url: 'https://ppqs.gov.in/' },
          ].map((ref) => (
            <a
              key={ref.name}
              href={ref.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-start justify-between gap-2 p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-500 transition-colors text-slate-700 dark:text-slate-200"
            >
              <span>{ref.name}</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0 text-slate-400 mt-0.5" />
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}
