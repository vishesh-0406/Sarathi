import './RealData.css';

const TREND_TEXT = {
    rising: { symbol: '↑', label: 'Rising', title: 'Mentioned in a larger share of reports in the last 12 months than the 12 months before' },
    falling: { symbol: '↓', label: 'Falling', title: 'Mentioned in a smaller share of reports in the last 12 months than the 12 months before' },
    new: { symbol: '★', label: 'New', title: 'Only reported in the last 12 months' },
    steady: { symbol: '→', label: 'Steady', title: 'Mentioned in a similar share of reports in both years' }
};

/** Text badge for a topic trend ('rising' | 'falling' | 'new' | 'steady'); renders nothing for null. */
export function TrendBadge({ trend }) {
    const info = TREND_TEXT[trend];
    if (!info) return null;
    return (
        <span className={`trend-badge trend-${trend}`} title={info.title}>
            <span aria-hidden="true">{info.symbol}</span> {info.label}
        </span>
    );
}

/**
 * Horizontal share bars for topics from the trends endpoint:
 * topic, bar, "40%", "in 4 of 10 reports" and a trend badge. Values are always shown as text.
 */
export function TopicShareBars({ topics, totalReports, limit = 8, emptyText = 'No topics reported yet.' }) {
    const rows = (topics || []).slice(0, limit);
    if (rows.length === 0) {
        return <p className="topic-share-empty">{emptyText}</p>;
    }
    return (
        <ul className="topic-share-list">
            {rows.map(t => {
                const share = Math.max(0, Math.min(100, Number(t.share) || 0));
                return (
                    <li key={`${t.category}-${t.topic}`} className="topic-share-row">
                        <div className="topic-share-head">
                            <span className="topic-share-name">{t.topic}</span>
                            <TrendBadge trend={t.trend} />
                        </div>
                        <div className="topic-share-bar-row">
                            <div className="topic-share-track" aria-hidden="true">
                                <div className="topic-share-fill" style={{ width: `${share}%` }} />
                            </div>
                            <span className="topic-share-pct">{share}%</span>
                        </div>
                        <span className="topic-share-count">
                            in {t.reports} of {totalReports} report{totalReports === 1 ? '' : 's'}
                        </span>
                    </li>
                );
            })}
        </ul>
    );
}
