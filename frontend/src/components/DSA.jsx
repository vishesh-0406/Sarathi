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
import { COMPANY_NAMES } from '../constants/companies';
import { interleaveByCompany } from '../utils/interleave';
import { useFetchJson } from '../hooks/useFetchJson';
import { DSA_TOPICS } from '../constants/topics';
import { hasLeetCodeMatch, hasTestCases } from '../utils/questions';
import './DSA.css';
import './RealData.css';

const COMPANIES_LIST = ['All', ...COMPANY_NAMES];

const TOPIC_PILLS = ['All', ...DSA_TOPICS];

const EMPTY_LIST = [];

function DSA({ onBack, onOpenIDE }) {
    const [selectedCompany, setSelectedCompany] = useState('All');
    const [selectedDifficulty, setSelectedDifficulty] = useState('All');
    const [selectedTopic, setSelectedTopic] = useState('All');
    const [searchQuery, setSearchQuery] = useState('');
    const [page, setPage] = useState(1);
    const pageSize = 12;

    const params = new URLSearchParams({ category: 'DSA' });
    if (selectedCompany !== 'All') params.set('company', selectedCompany);
    if (selectedDifficulty !== 'All') params.set('difficulty', selectedDifficulty);
    const { data, loading, error } = useFetchJson(`${API_BASE_URL}/questions?${params.toString()}`);
    const questions = Array.isArray(data) ? data : EMPTY_LIST;

    const filteredQuestions = useMemo(() => {
        const filtered = questions.filter(q => {
            // Search query filter
            if (searchQuery.trim()) {
                const query = searchQuery.toLowerCase();
                const matchesText =
                    q.title?.toLowerCase().includes(query) ||
                    q.problemStatement?.toLowerCase().includes(query) ||
                    q.company?.toLowerCase().includes(query) ||
                    q.matchedProblems?.some(m => m.problemName?.toLowerCase().includes(query));
                if (!matchesText) return false;
            }

            // Every reviewed question carries one topic from the pipeline's fixed list
            if (selectedTopic !== 'All' && q.topic !== selectedTopic) return false;

            return true;
        });

        // When All Companies is selected, ensure balanced interleaving across companies
        if (selectedCompany === 'All') {
            return interleaveByCompany(filtered);
        }
        return filtered;
    }, [questions, searchQuery, selectedTopic, selectedCompany]);

    const topicCounts = useMemo(() => {
        const counts = {};
        for (const q of questions) {
            if (q.topic) counts[q.topic] = (counts[q.topic] || 0) + 1;
        }
        return counts;
    }, [questions]);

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
                                setSelectedCompany(e.target.value);
                                setPage(1);
                            }}
                            className="filter-select"
                        >
                            {COMPANIES_LIST.map(c => (
                                <option key={c} value={c}>{c === 'All' ? 'All companies' : c}</option>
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
                    {TOPIC_PILLS.map(topic => (
                        <button
                            key={topic}
                            type="button"
                            className={`topic-pill-btn ${selectedTopic === topic ? 'active' : ''}`}
                            aria-pressed={selectedTopic === topic}
                            onClick={() => {
                                setSelectedTopic(topic);
                                setPage(1);
                            }}
                        >
                            {topic}
                            {topic !== 'All' && topicCounts[topic] ? <span className="topic-pill-count">{topicCounts[topic]}</span> : null}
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

            {!loading && !error && questions.length === 0 && (
                <EmptyState company={selectedCompany} what="real DSA questions" />
            )}

            {!loading && !error && questions.length > 0 && filteredQuestions.length === 0 && (
                <div className="no-results-box">No reported DSA questions match the selected filters.</div>
            )}

            {/* Question cards */}
            <div className="dsa-cards-grid">
                {paginatedQuestions.map((q) => {
                    const matched = hasLeetCodeMatch(q) ? q.matchedProblems[0] : null;
                    return (
                        <article key={q._id} className="dsa-card">
                            <div className="card-top-row">
                                <span className="company-tag">
                                    <CompanyLogo name={q.company} size={16} /> {q.company}
                                </span>
                                <span className={`difficulty-badge ${q.difficulty?.toLowerCase()}`}>
                                    {q.difficulty}
                                </span>
                                {q.round && <span className="round-tag">{q.round}</span>}
                                {q.topic && <span className="round-tag">{q.topic}</span>}
                                {q.year && <span className="round-tag">{q.year}</span>}
                                {matched?.isPremium && (
                                    <span className="premium-top-badge" title="This problem requires a LeetCode Premium subscription">
                                        <LockIcon size={12} /> Premium
                                    </span>
                                )}
                                {!hasTestCases(q) && (
                                    <span className="no-leetcode-tag" title="No official test cases: you can run your code with a custom input, but submissions can't be graded">
                                        Run only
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

                                {matched && matched.problemUrl ? (
                                    <a
                                        href={matched.problemUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className={`solve-leetcode-btn ${matched.isPremium ? 'premium-leetcode-btn' : ''}`}
                                        title={matched.isPremium ? `${matched.problemName} (Requires LeetCode Premium)` : matched.problemName}
                                    >
                                        {matched.isPremium ? <><LockIcon size={13} /> LeetCode Premium</> : <><LeetCodeIcon size={14} /> LeetCode</>} ({Math.round(matched.similarityScore * 100)}%) <ExternalLinkIcon size={11} />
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
                                <span>Source: <strong>{q.source || 'Reddit'}</strong></span>
                                <SourceList question={q} className="source-link" withPlatformClass />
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
