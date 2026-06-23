import { useMemo } from 'react';
import { useTheme } from '../context/ThemeContext';
import { useFilters } from '../context/FilterContext';
import { useData } from '../context/DataContext';
import { filterTweets } from '../lib/data';
import KPISummary from './KPISummary';
import TweetVolumeChart from './TweetVolumeChart';
import KeywordBreakdown from './KeywordBreakdown';
import TopLocations from './TopLocations';
import ReplyNetworkMap from './ReplyNetworkMap';
import InfluencerLeaderboard from './InfluencerLeaderboard';
import TweetFeed from './TweetFeed';

export default function MetricsView() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { searchQuery, keywordFilter, dateFrom, dateTo } = useFilters();
  const { tweets } = useData();

  const filteredTweets = useMemo(
    () => filterTweets(tweets, searchQuery, keywordFilter, dateFrom, dateTo),
    [tweets, searchQuery, keywordFilter, dateFrom, dateTo]
  );

  return (
    <div className={`transition-colors duration-300 ${isDark ? 'bg-[#0B0F19]' : 'bg-[#F9FAFB]'}`}>
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 lg:gap-5 auto-rows-auto">
          <div className="lg:row-span-2"><KPISummary tweets={filteredTweets} /></div>
          <div className="lg:col-span-3"><TweetVolumeChart tweets={filteredTweets} /></div>
          <div><KeywordBreakdown tweets={filteredTweets} /></div>
          <div><TopLocations tweets={filteredTweets} /></div>
          <div><ReplyNetworkMap tweets={filteredTweets} /></div>
          <div className="lg:col-span-4 max-h-[520px]">
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 lg:gap-5 h-full">
              <div className="lg:col-span-2 min-h-0"><InfluencerLeaderboard tweets={filteredTweets} /></div>
              <div className="lg:col-span-3 min-h-0"><TweetFeed tweets={filteredTweets} /></div>
            </div>
          </div>
        </div>
        <div className={`text-center mt-8 pb-4 text-xs ${isDark ? 'text-[#4B5563]' : 'text-[#9CA3AF]'}`}>
          {filteredTweets.length} tweets loaded
        </div>
      </div>
    </div>
  );
}
