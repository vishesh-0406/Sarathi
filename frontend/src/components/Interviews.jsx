import { useState, useMemo } from 'react';
import CompanyLogo from './CompanyLogos';
import SourceList from './SourceList';
import EmptyState from './EmptyState';
import {
    ArrowLeftIcon,
    ArrowRightIcon,
    ChevronDownIcon,
    CalendarIcon,
    SearchIcon,
    SpinnerIcon
} from './Icons';
import { API_BASE_URL } from '../config';
import { COMPANY_NAMES, countQuestionsByCompany, formatCompanyOption, isActiveCompany } from '../constants/companies';
import { INTERVIEW_TOPICS } from '../constants/topics';
import { interleaveByCompany } from '../utils/interleave';
import { ROUND_BUCKETS, getHiringTypeLabel, getRoundBucket, sortBySourceStatus } from '../utils/questions';
import { useFetchJson } from '../hooks/useFetchJson';
import './DSA.css'; // shared list-page header, toolbar and states
import './Interviews.css';
import './RealData.css';

const COMPANIES_LIST = ['All', ...COMPANY_NAMES];

const EMPTY_LIST = [];

// Exact topic names from the pipeline's fixed list (the API matches them exactly, case-insensitively)
const TOPICS_LIST = ['All', ...INTERVIEW_TOPICS];

const hasTips = (q) => Boolean(String(q?.answerTips || '').trim());

/** Round bucket, raw round provenance, year, topic and role / hiring type chips for an interview question. */
function InterviewChips({ question }) {
    const roleLine = [question.provenance?.role, getHiringTypeLabel(question.provenance?.hiringType)].filter(Boolean).join(' · ');
    const roundBucket = getRoundBucket(question);
    const hasDistinctRawRound = Boolean(
        question.round && question.round.trim().toLowerCase() !== roundBucket.toLowerCase()
    );
    return (
        <>
            <span className="round-tag">{roundBucket}</span>
            {hasDistinctRawRound && (
                <span className="round-tag" title="Exact round reported in the source post">
                    {question.round}
                </span>
            )}
            {question.topic && <span className="round-tag">{question.topic}</span>}
            {question.year && <span className="round-tag">{question.year}</span>}
            {roleLine && <span className="round-tag">{roleLine}</span>}
        </>
    );
}

const PAGE_SIZE = 12;

function Interviews({ onBack }) {
    const [selectedCompany, setSelectedCompany] = useState('All');
    const [selectedTopic, setSelectedTopic] = useState('All');
    const [selectedRound, setSelectedRound] = useState('All');
    const [searchQuery, setSearchQuery] = useState('');
    const [expandedIds, setExpandedIds] = useState({});
    const [viewMode, setViewMode] = useState('stream'); // 'stream' or 'compact'
    const [currentPage, setCurrentPage] = useState(1);

    const { data, loading, error } = useFetchJson(`${API_BASE_URL}/questions?category=Interview`);
    const activeQuestions = useMemo(
        () => (Array.isArray(data) ? data.filter(q => isActiveCompany(q.company)) : EMPTY_LIST),
        [data]
    );
    const countsLoaded = !loading && !error && Array.isArray(data);
    const countsByCompany = useMemo(() => countQuestionsByCompany(activeQuestions), [activeQuestions]);

    const toggleExpand = (id) => {
        setExpandedIds(prev => ({ ...prev, [id]: !prev[id] }));
    };

    const filteredQuestions = useMemo(() => {
        const filtered = activeQuestions.filter(q => {
            if (selectedCompany !== 'All' && String(q.company || '').toLowerCase() !== selectedCompany.toLowerCase()) {
                return false;
            }
            if (selectedTopic !== 'All' && q.topic !== selectedTopic) {
                return false;
            }
            if (selectedRound !== 'All' && getRoundBucket(q) !== selectedRound) {
                return false;
            }
            if (!searchQuery.trim()) return true;
            const qStr = searchQuery.toLowerCase();
            return (
                q.title?.toLowerCase().includes(qStr) ||
                q.problemStatement?.toLowerCase().includes(qStr) ||
                q.company?.toLowerCase().includes(qStr) ||
                q.round?.toLowerCase().includes(qStr) ||
                getRoundBucket(q).toLowerCase().includes(qStr)
            );
        });

        const sorted = sortBySourceStatus(filtered);
        if (selectedCompany === 'All') {
            return interleaveByCompany(sorted);
        }
        return sorted;
    }, [activeQuestions, searchQuery, selectedCompany, selectedTopic, selectedRound]);

    const totalPages = Math.ceil(filteredQuestions.length / PAGE_SIZE) || 1;
    const pageStart = (currentPage - 1) * PAGE_SIZE;
    const paginatedQuestions = filteredQuestions.slice(pageStart, pageStart + PAGE_SIZE);

    const anyTipsOnPage = paginatedQuestions.some(hasTips);

    const handleExpandAll = () => {
        const allExp = {};
        paginatedQuestions.filter(hasTips).forEach(q => { allExp[q._id] = true; });
        setExpandedIds(allExp);
    };

    const handleCollapseAll = () => {
        setExpandedIds({});
    };

    const handlePageChange = (newPage) => {
        if (newPage >= 1 && newPage <= totalPages) {
            setCurrentPage(newPage);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    };

    return (
        <section id="interviews-section" className="interviews-section">
            <div className="section-header-row">
                {onBack && (
                    <button type="button" className="list-back-btn" onClick={onBack}>
                        <ArrowLeftIcon size={14} /> Back to home
                    </button>
                )}
                <div>
                    <h2>Interview questions</h2>
                    <p className="section-intro">
                        HR, core CS and project questions that candidates reported in <strong>real interview experiences on Reddit</strong>.
                        Each one was reviewed and links back to the post it came from.
                    </p>
                </div>
            </div>

            {/* Toolbar: search, company, topic */}
            <div className="filters-container interview-filters">
                <div className="filter-group search-group">
                    <label htmlFor="interview-search" className="list-sr-only">Search questions</label>
                    <div className="list-search-field">
                        <SearchIcon size={15} />
                        <input
                            id="interview-search"
                            type="text"
                            placeholder="Search by keyword, company or round"
                            value={searchQuery}
                            onChange={(e) => {
                                setSearchQuery(e.target.value);
                                setCurrentPage(1);
                            }}
                            className="search-input"
                        />
                    </div>
                </div>

                <div className="filter-group">
                    <label htmlFor="interview-company" className="list-sr-only">Company</label>
                    <select
                        id="interview-company"
                        value={selectedCompany}
                        onChange={(e) => {
                            setSelectedCompany(e.target.value);
                            setCurrentPage(1);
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
                    <label htmlFor="interview-round" className="list-sr-only">Round</label>
                    <select
                        id="interview-round"
                        value={selectedRound}
                        onChange={(e) => {
                            setSelectedRound(e.target.value);
                            setCurrentPage(1);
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
                    <label htmlFor="interview-topic" className="list-sr-only">Topic</label>
                    <select
                        id="interview-topic"
                        value={selectedTopic}
                        onChange={(e) => {
                            setSelectedTopic(e.target.value);
                            setCurrentPage(1);
                        }}
                        className="filter-select"
                    >
                        {TOPICS_LIST.map(t => (
                            <option key={t} value={t}>{t === 'All' ? 'All topics' : t}</option>
                        ))}
                    </select>
                </div>
            </div>

            {/* Count and view controls */}
            <div className="interview-toolbar">
                <div className="meta-results-row">
                    <span>
                        Showing <strong>{filteredQuestions.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filteredQuestions.length)}</strong> of <strong>{filteredQuestions.length}</strong> questions
                    </span>
                    <span className="recency-pill">
                        <CalendarIcon size={13} /> From reviewed Reddit reports
                    </span>
                </div>

                <div className="toolbar-actions">
                    {anyTipsOnPage && (
                        <>
                            <button type="button" className="bulk-toggle-btn" onClick={handleExpandAll}>
                                Expand all
                            </button>
                            <button type="button" className="bulk-toggle-btn" onClick={handleCollapseAll}>
                                Collapse all
                            </button>
                        </>
                    )}

                    <div className="view-mode-toggle" role="group" aria-label="View">
                        <button
                            type="button"
                            className={`toggle-mode-btn ${viewMode === 'stream' ? 'active' : ''}`}
                            aria-pressed={viewMode === 'stream'}
                            onClick={() => setViewMode('stream')}
                        >
                            Detailed
                        </button>
                        <button
                            type="button"
                            className={`toggle-mode-btn ${viewMode === 'compact' ? 'active' : ''}`}
                            aria-pressed={viewMode === 'compact'}
                            onClick={() => setViewMode('compact')}
                        >
                            Compact
                        </button>
                    </div>
                </div>
            </div>

            {/* Loading & Error States */}
            {loading && <div className="loading-spinner"><SpinnerIcon size={16} /> Loading interview experiences...</div>}
            {error && <div className="error-box">{error}</div>}

            {/* Empty State */}
            {!loading && !error && activeQuestions.length === 0 && (
                <EmptyState
                    company={selectedCompany}
                    what={selectedTopic === 'All' ? 'real interview questions' : `real "${selectedTopic}" interview questions`}
                />
            )}

            {!loading && !error && activeQuestions.length > 0 && filteredQuestions.length === 0 && (
                <div className="no-results-box">No reported interview questions match your search.</div>
            )}

            {/* Detailed view: one card per question */}
            {!loading && !error && viewMode === 'stream' && (
                <div className="interview-stream-container">
                    {paginatedQuestions.map((q, idx) => {
                        const isExpanded = !!expandedIds[q._id];
                        const globalIndex = (currentPage - 1) * PAGE_SIZE + idx + 1;
                        const indexStr = `#${globalIndex.toString().padStart(2, '0')}`;

                        return (
                            <article key={q._id} className={`interview-stream-item ${isExpanded ? 'is-expanded' : ''}`}>
                                <div className="stream-item-top">
                                    <div className="stream-badges-left">
                                        <span className="item-index-tag">{indexStr}</span>
                                        <span className="company-tag">
                                            <CompanyLogo name={q.company} size={15} />
                                            <span>{q.company}</span>
                                        </span>
                                        <InterviewChips question={q} />
                                    </div>
                                    {q.difficulty && (
                                        <span className={`difficulty-badge ${q.difficulty.toLowerCase()}`}>
                                            {q.difficulty}
                                        </span>
                                    )}
                                </div>

                                <div className="stream-item-main">
                                    <h3 className="interview-stream-title">{q.title}</h3>
                                    <p className="interview-scenario-text">
                                        "{q.problemStatement}"
                                    </p>
                                </div>

                                {/* Answer tips toggle (only when tips exist) */}
                                {hasTips(q) && (
                                    <button
                                        type="button"
                                        className={`star-strategy-btn ${isExpanded ? 'active' : ''}`}
                                        onClick={() => toggleExpand(q._id)}
                                        aria-expanded={isExpanded}
                                    >
                                        <span>{isExpanded ? 'Hide answer tips' : 'Show answer tips'}</span>
                                        <ChevronDownIcon size={13} className="tips-chevron" />
                                    </button>
                                )}

                                {isExpanded && hasTips(q) && (
                                    <div className="star-workspace-drawer">
                                        <div className="star-workspace-header">
                                            <h4>Answer tips</h4>
                                            {q.topic && (
                                                <span className="competency-tag">
                                                    Topic: {q.topic}
                                                </span>
                                            )}
                                        </div>
                                        <div className="star-point-box">
                                            <p>{q.answerTips}</p>
                                        </div>
                                    </div>
                                )}

                                {/* Provenance */}
                                <div className="stream-item-footer">
                                    <span>Candidate-reported interview question</span>
                                    <SourceList question={q} className="source-link" withPlatformClass fallbackLabel={q.source || 'Reddit'} />
                                </div>
                            </article>
                        );
                    })}
                </div>
            )}

            {/* Compact view: table-like rows */}
            {!loading && !error && viewMode === 'compact' && paginatedQuestions.length > 0 && (
                <div className="compact-table-wrapper">
                    {paginatedQuestions.map((q, idx) => {
                        const isExpanded = !!expandedIds[q._id];
                        const globalIndex = (currentPage - 1) * PAGE_SIZE + idx + 1;
                        const indexStr = `#${globalIndex.toString().padStart(2, '0')}`;

                        return (
                            <div key={q._id}>
                                <div className="compact-row-item" onClick={() => toggleExpand(q._id)}>
                                    <span className="compact-col-index">{indexStr}</span>
                                    <span className="compact-col-company">
                                        <CompanyLogo name={q.company} size={15} />
                                        <span>{q.company}</span>
                                    </span>
                                    <span className="compact-col-title">{q.title}</span>
                                    <span className="compact-col-topic">{q.topic || q.round}</span>
                                    <span className="compact-col-diff">
                                        {q.difficulty && (
                                            <span className={`difficulty-badge ${q.difficulty.toLowerCase()}`}>
                                                {q.difficulty}
                                            </span>
                                        )}
                                    </span>
                                    <span className="compact-col-action">
                                        <button
                                            type="button"
                                            className="compact-action-btn"
                                            aria-expanded={isExpanded}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                toggleExpand(q._id);
                                            }}
                                        >
                                            {isExpanded ? 'Hide' : hasTips(q) ? 'Answer tips' : 'Details'}
                                            <ChevronDownIcon size={12} className="tips-chevron" />
                                        </button>
                                    </span>
                                </div>

                                {isExpanded && (
                                    <div className="compact-expanded">
                                        <div className="star-workspace-drawer">
                                            <div className="compact-expanded-chips">
                                                <InterviewChips question={q} />
                                            </div>
                                            <p className="compact-expanded-statement">
                                                "{q.problemStatement}"
                                            </p>
                                            {hasTips(q) && (
                                                <div className="star-point-box">
                                                    <p><strong>Answer tips:</strong> {q.answerTips}</p>
                                                </div>
                                            )}
                                            <div className="compact-expanded-source">
                                                <SourceList question={q} className="source-link" withPlatformClass />
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Pagination */}
            {!loading && !error && totalPages > 1 && (
                <div className="pagination-bar">
                    <button
                        type="button"
                        className="pagination-btn"
                        onClick={() => handlePageChange(currentPage - 1)}
                        disabled={currentPage === 1}
                    >
                        <ArrowLeftIcon size={14} /> Previous
                    </button>

                    <span className="pagination-info">
                        Page <strong>{currentPage}</strong> of <strong>{totalPages}</strong>
                    </span>

                    <button
                        type="button"
                        className="pagination-btn"
                        onClick={() => handlePageChange(currentPage + 1)}
                        disabled={currentPage === totalPages}
                    >
                        Next <ArrowRightIcon size={14} />
                    </button>
                </div>
            )}
        </section>
    );
}

export default Interviews;
