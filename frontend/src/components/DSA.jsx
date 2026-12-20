import { useState, useMemo } from 'react';
import { CompanyLogo } from './CompanyLogos';
import SourceList from './SourceList';
import EmptyState from './EmptyState';
import {
    ArrowLeftIcon,
    ArrowRightIcon,
    CalendarIcon,
    SearchIcon,
    SpinnerIcon,
    LockIcon,
    LeetCodeIcon,
    ExternalLinkIcon
} from './Icons';
import { API_BASE_URL } from '../config';
import { COMPANY_NAMES, countQuestionsByCompany, formatCompanyOption, isActiveCompany } from '../constants/companies';
import { interleaveByCompany } from '../utils/interleave';
import { useFetchJson } from '../hooks/useFetchJson';
import { DSA_TOPICS } from '../constants/topics';
import { ROUND_BUCKETS, getRoundBucket, hasLeetCodeMatch, hasTestCases, partitionGradableFirst } from '../utils/questions';
import { getLeetCodeUrl } from '../utils/source';
import './DSA.css';
import './RealData.css';

const COMPANIES_LIST = ['All', ...COMPANY_NAMES];

const TOPIC_PILLS = ['All', ...DSA_TOPICS];

const EMPTY_LIST = [];

function DSA({ onBack, onOpenIDE }) {
    const [selectedCompany, setSelectedCompany] = useState('All');
    const [selectedDifficulty, setSelectedDifficulty] = useState('All');
    const [selectedRound, setSelectedRound] = useState('All');
    const [selectedTopic, setSelectedTopic] = useState('All');
    const [searchQuery, setSearchQuery] = useState('');
    const [page, setPage] = useState(1);
    const pageSize = 12;

    const { data, loading, error } = useFetchJson(`${API_BASE_URL}/questions?category=DSA`);
    const activeQuestions = useMemo(
        () => (Array.isArray(data) ? data.filter(q => isActiveCompany(q.company)) : EMPTY_LIST),
        [data]
    );
    const countsLoaded = !loading && !error && Array.isArray(data);
    const countsByCompany = useMemo(() => countQuestionsByCompany(activeQuestions), [activeQuestions]);

    const baseFilteredQuestions = useMemo(() => {
        return activeQuestions.filter(q => {
            if (selectedCompany !== 'All' && String(q.company || '').toLowerCase() !== selectedCompany.toLowerCase()) {
                return false;
            }
            if (selectedDifficulty !== 'All' && String(q.difficulty || '').toLowerCase() !== selectedDifficulty.toLowerCase()) {
                return false;
            }
            if (selectedRound !== 'All' && getRoundBucket(q) !== selectedRound) {
                return false;
            }
            // Search query filter
            if (searchQuery.trim()) {
                const query = searchQuery.toLowerCase();
                const roundBucket = getRoundBucket(q).toLowerCase();
                const matchesText =
                    q.title?.toLowerCase().includes(query) ||
                    q.problemStatement?.toLowerCase().includes(query) ||
                    q.company?.toLowerCase().includes(query) ||
                    q.round?.toLowerCase().includes(query) ||
                    roundBucket.includes(query) ||
                    q.matchedProblems?.some(m => m.problemName?.toLowerCase().includes(query));
                if (!matchesText) return false;
            }
            return true;
        });
    }, [activeQuestions, searchQuery, selectedCompany, selectedDifficulty, selectedRound]);

    const topicCounts = useMemo(() => {
        const counts = {};
        for (const q of baseFilteredQuestions) {
            if (q.topic) counts[q.topic] = (counts[q.topic] || 0) + 1;
        }
        return counts;
    }, [baseFilteredQuestions]);

    const effectiveTopic = (selectedTopic !== 'All' && (topicCounts[selectedTopic] || 0) === 0 && !loading)
        ? 'All'
        : selectedTopic;

    const filteredQuestions = useMemo(() => {
        const filtered = effectiveTopic === 'All'
            ? baseFilteredQuestions
            : baseFilteredQuestions.filter(q => q.topic === effectiveTopic);

        // Sort IDE-gradable questions to the top (and live sources before archived_removed within each group)
        const { gradable, reportedOnly } = partitionGradableFirst(filtered);
        if (selectedCompany === 'All') {
            return [...interleaveByCompany(gradable), ...interleaveByCompany(reportedOnly)];
        }
        return [...gradable, ...reportedOnly];
    }, [baseFilteredQuestions, effectiveTopic, selectedCompany]);

    const totalPages = Math.ceil(filteredQuestions.length / pageSize) || 1;
    const paginatedQuestions = filteredQuestions.slice((page - 1) * pageSize, page * pageSize);

    return (
        <section id="dsa-section" className="dsa-section">
            <div className="section-header-row">
                {onBack && (
                    <button type="button" className="list-back-btn" onClick={onBack}>
                        <ArrowLeftIcon size={14} /> Back to home
                    </button>
                )}
                <div>
                    <h2>DSA questions</h2>
                    <p className="section-intro">
                        Coding questions that candidates reported in <strong>real interview experiences on Reddit</strong>,
                        reviewed and linked to the original post. Where a close <strong>LeetCode</strong> problem exists, it is linked too.
                    </p>
                </div>
            </div>

            {/* Toolbar: search, company, difficulty, then topics */}
            <div className="dsa-filter-panel">
                <div className="filters-container dsa-filters">
                    <div className="filter-group search-group">
                        <label htmlFor="dsa-search" className="list-sr-only">Search problems</label>
                        <div className="list-search-field">
                            <SearchIcon size={15} />
                            <input
                                id="dsa-search"
                                type="text"
                                placeholder="Search by title, keyword or company"
                                value={searchQuery}
                                onChange={(e) => {
                                    setSearchQuery(e.target.value);
                                    setPage(1);
                                }}
                                className="search-input"
                            />
                        </div>
                    </div>

                    <div className="filter-group">
                        <label htmlFor="dsa-company" className="list-sr-only">Company</label>
                        <select
                            id="dsa-company"
                            value={selectedCompany}
                            onChange={(e) => {
                                const nextCompany = e.target.value;
                                setSelectedCompany(nextCompany);
                                if (selectedTopic !== 'All') {
                                    const hasTopicInCompany = activeQuestions.some(q =>
                                        (nextCompany === 'All' || String(q.company || '').toLowerCase() === nextCompany.toLowerCase()) &&
                                        q.topic === selectedTopic
                                    );
                                    if (!hasTopicInCompany) setSelectedTopic('All');
                                }
                                setPage(1);
                            }}
                            className="filter-select"
                        >
                            {COMPANIES_LIST.map(c => (
                                <option key={c} value={c}>
                                    {c === 'All'
                                        ? (countsLoaded ? `All companies (${activeQuestions.length})` : 'All companies')
                                        : formatCompanyOption(c, countsByCompany, countsLoaded)}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="filter-group">
                        <label htmlFor="dsa-round" className="list-sr-only">Round</label>
                        <select
                            id="dsa-round"
                            value={selectedRound}
                            onChange={(e) => {
                                setSelectedRound(e.target.value);
                                setPage(1);
                            }}
                            className="filter-select"
                        >
                            <option value="All">All rounds</option>
                            {ROUND_BUCKETS.map(bucket => (
                                <option key={bucket} value={bucket}>{bucket}</option>
                            ))}
                        </select>
                    </div>

                    <div className="filter-group">
                        <label htmlFor="dsa-difficulty" className="list-sr-only">Difficulty</label>
                        <select
                            id="dsa-difficulty"
                            value={selectedDifficulty}
                            onChange={(e) => {
                                setSelectedDifficulty(e.target.value);
                                setPage(1);
                            }}
                            className="filter-select"
                        >
                            <option value="All">All difficulties</option>
                            <option value="Easy">Easy</option>
                            <option value="Medium">Medium</option>
                            <option value="Hard">Hard</option>
                        </select>
                    </div>
                </div>

                <div className="topic-pills-bar" role="group" aria-label="Topic">
                    {TOPIC_PILLS
                        .filter(topic => topic === 'All' || (topicCounts[topic] || 0) > 0)
                        .map(topic => (
                            <button
                                key={topic}
                                type="button"
                                className={`topic-pill-btn ${effectiveTopic === topic ? 'active' : ''}`}
                                aria-pressed={effectiveTopic === topic}
                                onClick={() => {
                                    setSelectedTopic(topic);
                                    setPage(1);
                                }}
                            >
                                {topic}
                                {topic === 'All'
                                    ? (countsLoaded ? <span className="topic-pill-count">{baseFilteredQuestions.length}</span> : null)
                                    : <span className="topic-pill-count">{topicCounts[topic]}</span>}
                            </button>
                        ))}
                </div>
            </div>

            {/* Result count */}
            <div className="meta-results-row">
                <span>Showing <strong>{filteredQuestions.length}</strong> matching DSA questions</span>
                <span className="recency-pill"><CalendarIcon size={13} /> From reviewed Reddit reports</span>
            </div>

            {/* Loading & Error */}
            {loading && <div className="loading-spinner"><SpinnerIcon size={16} /> Loading DSA problems...</div>}
            {error && <div className="error-box">{error}</div>}

            {!loading && !error && activeQuestions.length === 0 && (
                <EmptyState company={selectedCompany} what="real DSA questions" />
            )}

            {!loading && !error && activeQuestions.length > 0 && filteredQuestions.length === 0 && (
                <div className="no-results-box">No reported DSA questions match the selected filters.</div>
            )}

            {/* Question cards */}
            <div className="dsa-cards-grid">
                {paginatedQuestions.map((q) => {
                    const matched = hasLeetCodeMatch(q) ? q.matchedProblems[0] : null;
                    const matchedUrl = getLeetCodeUrl(matched);
                    const gradable = hasTestCases(q);
                    const roundBucket = getRoundBucket(q);
                    const hasDistinctRawRound = Boolean(
                        q.round && q.round.trim().toLowerCase() !== roundBucket.toLowerCase()
                    );
                    return (
                        <article key={q._id} className="dsa-card">
                            <div className="card-top-row">
                                <span className="company-tag">
                                    <CompanyLogo name={q.company} size={16} /> {q.company}
                                </span>
                                <span className={`difficulty-badge ${q.difficulty?.toLowerCase()}`}>
                                    {q.difficulty}
                                </span>
                                <span className="round-tag">{roundBucket}</span>
                                {hasDistinctRawRound && (
                                    <span className="round-tag" title="Exact round reported in the source post">
                                        {q.round}
                                    </span>
                                )}
                                {q.topic && <span className="round-tag">{q.topic}</span>}
                                {q.year && <span className="round-tag">{q.year}</span>}
                                {matched?.isPremium && (
                                    <span className="premium-top-badge" title="This problem requires a LeetCode Premium subscription">
                                        <LockIcon size={12} /> Premium
                                    </span>
                                )}
                                {gradable ? (
                                    <span className="gradable-badge" title="Includes official test cases for automated IDE grading">
                                        IDE Gradable
                                    </span>
                                ) : (
                                    <span className="no-leetcode-tag" title="No official test cases: practise in IDE with custom Run + self-review checklist">
                                        Reported · Self-Review Mode
                                    </span>
                                )}
                            </div>

                            <h3 className="dsa-title">{q.title}</h3>

                            <div className="dsa-problem-text">
                                <p>{q.problemStatement}</p>
                            </div>

                            {q.constraints && q.constraints.length > 0 && (
                                <div className="dsa-constraints">
                                    <strong>Constraints</strong>
                                    <ul>
                                        {q.constraints.slice(0, 3).map((c, i) => (
                                            <li key={i}>{c}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                            {/* Code runner and LeetCode link */}
                            <div className="card-action-row">
                                {onOpenIDE && (
                                    <button
                                        type="button"
                                        className="solve-ide-btn dsa-solve-btn"
                                        onClick={() => onOpenIDE(q)}
                                    >
                                        Solve in IDE
                                    </button>
                                )}

                                {matched && matchedUrl ? (
                                    <a
                                        href={matchedUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className={`solve-leetcode-btn ${matched.isPremium ? 'premium-leetcode-btn' : ''}`}
                                        title={matched.isPremium ? `${matched.problemName} (Requires LeetCode Premium)` : matched.problemName}
                                    >
                                        {matched.isPremium ? <><LockIcon size={13} /> LeetCode Premium</> : <><LeetCodeIcon size={14} /> LeetCode: {matched.problemName}</>} ({Math.round((matched.similarityScore || 1) * 100)}%) <ExternalLinkIcon size={11} />
                                    </a>
                                ) : (
                                    <span
                                        className="no-leetcode-tag"
                                        title="No close LeetCode equivalent was found for this question"
                                    >
                                        No LeetCode equivalent
                                    </span>
                                )}
                            </div>

                            {/* Source post */}
                            <div className="dsa-card-footer">
                                <SourceList question={q} className="source-link" withPlatformClass fallbackLabel={q.source || 'Reddit'} />
                            </div>
                        </article>
                    );
                })}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
                <div className="pagination-bar">
                    <button
                        type="button"
                        className="page-btn"
                        onClick={() => setPage(prev => Math.max(1, prev - 1))}
                        disabled={page === 1}
                    >
                        <ArrowLeftIcon size={13} /> Previous
                    </button>
                    <span className="page-indicator">
                        Page {page} of {totalPages}
                    </span>
                    <button
                        type="button"
                        className="page-btn"
                        onClick={() => setPage(prev => Math.min(totalPages, prev + 1))}
                        disabled={page === totalPages}
                    >
                        Next <ArrowRightIcon size={13} />
                    </button>
                </div>
            )}
        </section>
    );
}

export default DSA;
