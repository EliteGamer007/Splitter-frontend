'use client';
import { Search, ArrowUpRight } from 'lucide-react';
import SectionHeader from '@/components/ui/SectionHeader';
import { FeedLoading } from '@/components/ui/SplitterLoading';

import React, { useState, useEffect } from 'react';
import { hashtagApi } from '@/lib/api';
import '../styles/TrendingPage.css';

export default function TrendingPage({ onNavigate }) {
  const [trending, setTrending] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchTrending();
  }, []);

  const fetchTrending = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await hashtagApi.getTrending(20);
      setTrending(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to fetch trending:', err);
      setError('Failed to load trending hashtags');
    } finally {
      setLoading(false);
    }
  };

  const [searchQuery, setSearchQuery] = useState('');

  const formatCount = (count) => {
    if (count >= 1000) return (count / 1000).toFixed(1) + 'K';
    return count.toString();
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchQuery.trim().replace(/^#/, '')) {
      onNavigate('hashtag', { hashtag: searchQuery.trim().replace(/^#/, '') });
    }
  };

  return (
    <div className="trending-page split-section">
      <SectionHeader title="Trending" onNavigate={onNavigate}/>
      <main className="topic-body">
        <h2>Explore topics</h2>
        <form className="topic-search" onSubmit={handleSearchSubmit}>
          <Search size={18}/>
          <input type="search" aria-label="Search hashtags" placeholder="Search hashtags" value={searchQuery}
            onChange={e=>setSearchQuery(e.target.value)}/>
          <button disabled={!searchQuery.trim()} type="submit">Search</button>
        </form>

      {loading && (
        <FeedLoading text="Loading topics…"/>
      )}

      {error && (
        <div className="trending-error">
          <p>{error}</p>
          <button onClick={fetchTrending}>Try Again</button>
        </div>
      )}

      {!loading && !error && trending.length === 0 && (
        <div className="trending-empty">
          <p>No trending hashtags right now.</p>
          <p className="trending-empty-sub">Start posting with #hashtags to see them here!</p>
        </div>
      )}

      {!loading && !error && trending.length > 0 && (
        <div className="trending-list">
          {trending.map((item, index) => (
            <button
              key={item.tag}
              className="trending-item"
              onClick={() => onNavigate('hashtag', { hashtag: item.tag })}
            >
              <div className="trending-rank">#{index + 1}</div>
              <div className="trending-info">
                <span className="trending-tag">#{item.tag}</span>
                <span className="trending-count">{formatCount(item.count)} posts</span>
              </div>
              <ArrowUpRight size={18}/>
            </button>
          ))}
        </div>
      )}
      </main>
    </div>
  );
}
