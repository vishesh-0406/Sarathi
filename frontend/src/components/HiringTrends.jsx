import { useState } from 'react';
import EmptyState from './EmptyState';
import SourceLink from './SourceLink';
import { TopicShareBars } from './TopicTrends';
import { AptitudeIcon, DSAIcon, ExternalLinkIcon, InterviewIcon, SpinnerIcon, ZapIcon } from './Icons';
import { API_BASE_URL } from '../config';
import { useCompanyTrends } from '../hooks/useRealData';
import { formatPostDate, formatQuarter, getHiringTypeLabel, getRoundTypeLabel } from '../utils/questions';
import './RealData.css';

const CATEGORY_SECTIONS = [
    { key: 'DSA', label: 'DSA topics', Icon: DSAIcon },
    { key: 'Aptitude', label: 'Aptitude topics', Icon: AptitudeIcon },
    { key: 'Interview', label: 'Interview topics', Icon: InterviewIcon }
];

const CATEGORY_LABELS = { DSA: 'DSA', Aptitude: 'Aptitude', Interview: 'Interview' };

/** Quarterly report volume as simple columns (shows hiring seasons). */
function QuarterChart({ quarters }) {
    const max = Math.max(1, ...quarters.map(q => q.reports || 0));
    const total = quarters.reduce((sum, q) => sum + (q.reports || 0), 0);
    if (total === 0) {
        return <p className="topic-share-empty">No reports were posted in the last 24 months.</p>;
    }
    return (
        <ol className="quarter-chart" aria-label="Reports per quarter, oldest first">
            {quarters.map(q => {
                const label = formatQuarter(q.quarter);
                const [months, year] = label.split(' ');
                const height = q.reports ? Math.max(6, Math.round((q.reports / max) * 100)) : 0;
                return (
                    <li key={q.quarter} className="quarter-col" aria-label={`${label}: ${q.reports} report${q.reports === 1 ? '' : 's'}`}>
                        <span className="quarter-value">{q.reports}</span>
                        <div className="quarter-bar-slot" aria-hidden="true">
                            <div className={`quarter-bar ${q.reports ? '' : 'empty'}`} style={{ height: `${height}%` }} />
                        </div>
                        <span className="quarter-label" aria-hidden="true">{months}<br />{year}</span>
                    </li>
                );
            })}
        </ol>
    );
}

/** Round mix: share of reports that describe each kind of round. */
function RoundMix({ rounds, totalReports }) {
    if (!rounds.length) {
        return <p className="topic-share-empty">No round details in the reports yet.</p>;
    }
    return (
        <ul className="topic-share-list">
            {rounds.map(r => {
                const share = Math.max(0, Math.min(100, Number(r.share) || 0));
                return (
                    <li key={r.roundType} className="topic-share-row">
                        <div className="topic-share-head">
                            <span className="topic-share-name">{getRoundTypeLabel(r.roundType)}</span>
                        </div>
                        <div className="topic-share-bar-row">
                            <div className="topic-share-track" aria-hidden="true">
                                <div className="topic-share-fill round" style={{ width: `${share}%` }} />
                            </div>
                            <span className="topic-share-pct">{share}%</span>
                        </div>
                        <span className="topic-share-count">
                            in {r.reports} of {totalReports} report{totalReports === 1 ? '' : 's'}
                        </span>
                    </li>
                );
            })}
        </ul>
    );
}

/**
 * "Hiring trends" for a company over the last 24 months, built only from reviewed Reddit reports:
 * quarterly activity, round mix, topic shares per category, most-reported questions and latest posts.
 */
function HiringTrends({ company, onOpenIDE }) {
    const { trends, loading, error, reload } = useCompanyTrends(company);
    const [openingId, setOpeningId] = useState(null);
    const [openError, setOpenError] = useState(null);

    const handleOpenQuestion = async (item) => {
        if (!onOpenIDE || !item?._id || openingId) return;
        setOpeningId(item._id);
        setOpenError(null);
        try {
            const res = await fetch(`${API_BASE_URL}/questions/${encodeURIComponent(item._id)}`);
            const question = await res.json().catch(() => null);
            if (!res.ok || !question?._id) {
                throw new Error(question?.message || `HTTP ${res.status}`);
            }
            onOpenIDE(question);
        } catch (err) {
            setOpenError(`Could not open "${item.title}": ${err.message || 'network error'}`);
        } finally {
            setOpeningId(null);
        }
    };

    if (loading) {
        return (
            <section className="hiring-trends-card" aria-busy="true">
                <p className="hiring-trends-loading"><SpinnerIcon size={14} /> Loading {company} hiring trends...</p>
            </section>
        );
    }

    if (error) {
        return (
            <section className="hiring-trends-card">
                <div className="hiring-trends-error" role="alert">
                    <span>Could not load hiring trends: {error}</span>
                    <button type="button" onClick={reload}>Retry</button>
                </div>
            </section>
        );
    }

    if (!trends) return null;

    const totals = trends.totals || {};
    const totalReports = totals.reports || 0;
    const minReports = trends.minReportsForTrend || 3;
    const topicsByCategory = trends.topicsByCategory || {};
    const quarters = Array.isArray(trends.quarters) ? trends.quarters : [];
    const rounds = Array.isArray(trends.rounds) ? trends.rounds : [];
    const mostReported = Array.isArray(trends.mostReported) ? trends.mostReported : [];
    const latestReports = Array.isArray(trends.latestReports) ? trends.latestReports : [];

    return (
        <section className="hiring-trends-card" aria-labelledby="hiring-trends-heading">
            <header className="hiring-trends-header">
                <h3 id="hiring-trends-heading">
                    Hiring trends — last {trends.windowMonths || 24} months, based on {totalReports} real report{totalReports === 1 ? '' : 's'}
                </h3>
                <p>
                    Counted from interview experiences that {company} candidates posted on Reddit and that were reviewed by a person.
                    Each share is the percentage of reports that mention a topic.
                </p>
            </header>

            {!trends.hasData ? (
                <EmptyState company={company} compact />
            ) : (
                <>
                    {totalReports < minReports && (
                        <p className="hiring-trends-caution" role="note">
                            Only {totalReports} report{totalReports === 1 ? '' : 's'} so far — treat these patterns as anecdotes, not trends.
                            Rising / falling labels appear once there are at least {minReports} reports in each of the last two years.
                        </p>
                    )}

                    <div className="hiring-trends-grid two">
                        <div className="trends-panel">
                            <h4>Reports per quarter</h4>
                            <p className="trends-panel-sub">When candidates posted about {company} interviews (hiring seasons).</p>
                            <QuarterChart quarters={quarters} />
                        </div>
                        <div className="trends-panel">
                            <h4>Round mix</h4>
                            <p className="trends-panel-sub">Which rounds the reports describe.</p>
                            <RoundMix rounds={rounds} totalReports={totalReports} />
                        </div>
                    </div>

                    <div className="hiring-trends-grid three">
                        {CATEGORY_SECTIONS.map(({ key, label, Icon }) => (
                            <div key={key} className="trends-panel">
                                <h4><Icon size={15} /> {label}</h4>
                                <TopicShareBars
                                    topics={topicsByCategory[key]}
                                    totalReports={totalReports}
                                    limit={8}
                                    emptyText={`No ${CATEGORY_LABELS[key]} topics reported for ${company} yet.`}
                                />
                            </div>
                        ))}
                    </div>

                    <div className="hiring-trends-grid two">
                        <div className="trends-panel">
                            <h4>Most reported questions</h4>
                            {openError && <p className="hiring-trends-error inline" role="alert">{openError}</p>}
                            {mostReported.length === 0 ? (
                                <p className="topic-share-empty">No reviewed questions for {company} yet.</p>
                            ) : (
                                <ol className="trends-question-list">
                                    {mostReported.map(item => (
                                        <li key={item._id} className="trends-question-item">
                                            <div className="trends-question-main">
                                                <span className="trends-question-title">{item.title}</span>
                                                <span className="trends-question-meta">
                                                    {[CATEGORY_LABELS[item.category] || item.category, item.topic, item.round].filter(Boolean).join(' · ')}
                                                </span>
                                            </div>
                                            <div className="trends-question-actions">
                                                <span className="trends-report-count">
                                                    {item.reportCount} report{item.reportCount === 1 ? '' : 's'}
                                                </span>
                                                {item.category === 'DSA' && onOpenIDE ? (
                                                    <button
                                                        type="button"
                                                        className="trends-open-btn"
                                                        onClick={() => handleOpenQuestion(item)}
                                                        disabled={Boolean(openingId)}
                                                    >
                                                        {openingId === item._id ? <SpinnerIcon size={12} /> : <ZapIcon size={12} />}
                                                        {openingId === item._id ? 'Opening...' : 'Solve in IDE'}
                                                    </button>
                                                ) : (
                                                    <SourceLink url={item.sourceUrl} className="trends-source-link" />
                                                )}
                                            </div>
                                        </li>
                                    ))}
                                </ol>
                            )}
                        </div>

                        <div className="trends-panel">
                            <h4>Latest reports</h4>
                            {latestReports.length === 0 ? (
                                <p className="topic-share-empty">No reports posted in the last 24 months.</p>
                            ) : (
                                <ul className="trends-report-list">
                                    {latestReports.map((r, idx) => {
                                        const date = formatPostDate(r.postedAt);
                                        const meta = [date, r.role, getHiringTypeLabel(r.hiringType)].filter(Boolean).join(' · ');
                                        return (
                                            <li key={`${r.sourceUrl}-${idx}`}>
                                                <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer">
                                                    {r.postTitle || 'Interview experience on Reddit'} <ExternalLinkIcon size={11} />
                                                </a>
                                                {meta && <span className="trends-report-meta">{meta}</span>}
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </div>
                    </div>
                </>
            )}
        </section>
    );
}

export default HiringTrends;
