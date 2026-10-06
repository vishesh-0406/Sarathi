import { useState, useMemo } from 'react';
import CompanyLogo from './CompanyLogos';
import SourceList from './SourceList';
import EmptyState from './EmptyState';
import {
    ArrowLeftIcon,
    ArrowRightIcon,
    InterviewIcon,
    ChevronDownIcon,
    ChevronUpIcon,
    CalendarIcon,
    SparklesIcon
} from './Icons';
import { API_BASE_URL } from '../config';
import { COMPANY_NAMES } from '../constants/companies';
import { INTERVIEW_TOPICS } from '../constants/topics';
import { interleaveByCompany } from '../utils/interleave';
import { getHiringTypeLabel } from '../utils/questions';
import { useFetchJson } from '../hooks/useFetchJson';
import './Interviews.css';
import './RealData.css';

const COMPANIES_LIST = ['All', ...COMPANY_NAMES];

const EMPTY_LIST = [];

// Exact topic names from the pipeline's fixed list (the API matches them exactly, case-insensitively)
const TOPICS_LIST = ['All', ...INTERVIEW_TOPICS];

const hasTips = (q) => Boolean(String(q?.answerTips || '').trim());

/** Round, year, topic and role / hiring type chips for an interview question. */
function InterviewChips({ question }) {
    const roleLine = [question.provenance?.role, getHiringTypeLabel(question.provenance?.hiringType)].filter(Boolean).join(' · ');
    return (
        <>
            {question.round && <span className="round-tag">{question.round}</span>}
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
    const [searchQuery, setSearchQuery] = useState('');
    const [expandedIds, setExpandedIds] = useState({});
    const [viewMode, setViewMode] = useState('stream'); // 'stream' or 'compact'
    const [currentPage, setCurrentPage] = useState(1);

    const params = new URLSearchParams({ category: 'Interview' });
    if (selectedCompany !== 'All') params.set('company', selectedCompany);
    if (selectedTopic !== 'All') params.set('topic', selectedTopic);
    const { data, loading, error } = useFetchJson(`${API_BASE_URL}/questions?${params.toString()}`);
    const questions = Array.isArray(data) ? data : EMPTY_LIST;

    const toggleExpand = (id) => {
        setExpandedIds(prev => ({ ...prev, [id]: !prev[id] }));
    };

    const filteredQuestions = useMemo(() => {
        const filtered = questions.filter(q => {
            if (!searchQuery.trim()) return true;
            const qStr = searchQuery.toLowerCase();
            return (
                q.title?.toLowerCase().includes(qStr) ||
                q.problemStatement?.toLowerCase().includes(qStr) ||
                q.company?.toLowerCase().includes(qStr) ||
                q.round?.toLowerCase().includes(qStr)
            );
        });

        if (selectedCompany === 'All') {
            return interleaveByCompany(filtered);
        }
        return filtered;
    }, [questions, searchQuery, selectedCompany]);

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
                    <button className="back-btn" onClick={onBack} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', alignSelf: 'flex-start' }}>
                        <ArrowLeftIcon size={14} /> Back to Preparation
                    </button>
                )}
                <div>
                    <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                        <span style={{ color: 'var(--accent-purple)', display: 'inline-flex' }}><InterviewIcon size={26} /></span> HR & Technical Interview Prep
                    </h2>
                    <p className="section-intro">
                        HR, core CS and project questions that candidates reported in <strong>real interview experiences on Reddit</strong>.
                        Each one was reviewed and links back to the post it came from.
                    </p>
                </div>
            </div>

            {/* Filter Bar */}
            <div className="filters-container">
                <div className="filter-group">
                    <label>Filter by Company:</label>
                    <select
                        value={selectedCompany}
                        onChange={(e) => {
                            setSelectedCompany(e.target.value);
                            setCurrentPage(1);
                        }}
                        className="filter-select"
                    >
                        {COMPANIES_LIST.map(c => (
                            <option key={c} value={c}>{c === 'All' ? '🏢 All Companies' : c}</option>
                        ))}
                    </select>
                </div>

                <div className="filter-group">
                    <label>Filter by Focus Area:</label>
                    <select
                        value={selectedTopic}
                        onChange={(e) => {
                            setSelectedTopic(e.target.value);
                            setCurrentPage(1);
                        }}
                        className="filter-select"
                    >
                        {TOPICS_LIST.map(t => (
                            <option key={t} value={t}>{t === 'All' ? '🎯 All Focus Areas' : t}</option>
                        ))}
                    </select>
                </div>

                <div className="filter-group search-group">
                    <label>Search Questions:</label>
                    <input
                        type="text"
                        placeholder="Search by keyword, scenario, or competency..."
                        value={searchQuery}
                        onChange={(e) => {
                            setSearchQuery(e.target.value);
                            setCurrentPage(1);
                        }}
                        className="search-input"
                    />
                </div>
            </div>

            {/* Toolbar: Count Badge & View Controls */}
            <div className="interview-toolbar">
                <div className="meta-results-row">
                    <span>
                        Showing <strong>{filteredQuestions.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filteredQuestions.length)}</strong> of <strong>{filteredQuestions.length}</strong> questions
                    </span>
                    <span className="recency-pill" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                        <CalendarIcon size={13} /> From reviewed Reddit reports
                    </span>
                </div>

                <div className="toolbar-actions">
                    <div className="view-mode-toggle">
                        <button
                            type="button"
                            className={`toggle-mode-btn ${viewMode === 'stream' ? 'active' : ''}`}
                            onClick={() => setViewMode('stream')}
                        >
                            📋 Curriculum Stream
                        </button>
                        <button
                            type="button"
                            className={`toggle-mode-btn ${viewMode === 'compact' ? 'active' : ''}`}
                            onClick={() => setViewMode('compact')}
                        >
                            📊 Compact Sheet
                        </button>
                    </div>

                    {anyTipsOnPage && (
                        <>
                            <button type="button" className="bulk-toggle-btn" onClick={handleExpandAll}>
                                Expand All
                            </button>
                            <button type="button" className="bulk-toggle-btn" onClick={handleCollapseAll}>
                                Collapse All
                            </button>
                        </>
                    )}
                </div>
            </div>

            {/* Loading & Error States */}
            {loading && <div className="loading-spinner">Loading interview experiences...</div>}
            {error && <div className="error-box">{error}</div>}

            {/* Empty State */}
            {!loading && !error && questions.length === 0 && (
                <EmptyState
                    company={selectedCompany}
                    what={selectedTopic === 'All' ? 'real interview questions' : `real "${selectedTopic}" interview questions`}
                />
            )}

            {!loading && !error && questions.length > 0 && filteredQuestions.length === 0 && (
                <div className="no-results-box">No reported interview questions match your search.</div>
            )}

            {/* MAIN CONTENT: STREAM VIEW (NOT FLASHCARDS) */}
            {!loading && !error && viewMode === 'stream' && (
                <div className="interview-stream-container">
                    {paginatedQuestions.map((q, idx) => {
                        const isExpanded = !!expandedIds[q._id];
                        const globalIndex = (currentPage - 1) * PAGE_SIZE + idx + 1;
                        const indexStr = `#${globalIndex.toString().padStart(2, '0')}`;

                        return (
                            <div key={q._id} className={`interview-stream-item ${isExpanded ? 'is-expanded' : ''}`}>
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
                                    <h3 className="interview-title">{q.title}</h3>
                                    <div className="interview-scenario-box">
                                        <p className="interview-scenario-text">
                                            "{q.problemStatement}"
                                        </p>
                                    </div>
                                </div>

                                {/* Action Strip with STAR Model Toggle (only when answer tips exist) */}
                                <div className="stream-item-action-strip">
                                    {hasTips(q) && (
                                        <button
                                            type="button"
                                            className={`star-strategy-btn ${isExpanded ? 'active' : ''}`}
                                            onClick={() => toggleExpand(q._id)}
                                            aria-expanded={isExpanded}
                                        >
                                            <span>💡 Recommended STAR Strategy & Key Points</span>
                                            {isExpanded ? <ChevronUpIcon size={13} /> : <ChevronDownIcon size={13} />}
                                        </button>
                                    )}

                                    <div className="source-info">
                                        <span>Source: <strong>{q.source || 'Reddit'}</strong>{q.year ? ` (${q.year})` : ''}</span>
                                    </div>
                                </div>

                                {/* Full-Width STAR Strategy Preparation Center */}
                                {isExpanded && hasTips(q) && (
                                    <div className="star-workspace-drawer">
                                        <div className="star-workspace-header">
                                            <h4>
                                                <SparklesIcon size={15} color="#fbbf24" /> STAR Framework Response Blueprint
                                            </h4>
                                            {q.topic && (
                                                <span className="competency-tag">
                                                    Evaluated Competency: {q.topic}
                                                </span>
                                            )}
                                        </div>

                                        <div className="star-advice-content">
                                            <div className="star-point-box">
                                                <p>{q.answerTips}</p>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {/* Footer Provenance */}
                                <div className="stream-item-footer">
                                    <span>Candidate-reported interview question</span>
                                    <SourceList question={q} className="source-link" withPlatformClass />
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* COMPACT TABLE / SHEET VIEW */}
            {!loading && !error && viewMode === 'compact' && (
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
                                            {isExpanded ? 'Hide' : hasTips(q) ? 'STAR Guide' : 'Details'}
                                        </button>
                                    </span>
                                </div>

                                {isExpanded && (
                                    <div style={{ padding: '0 20px 16px 20px', background: 'var(--bg-surface)' }}>
                                        <div className="star-workspace-drawer">
                                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
                                                <InterviewChips question={q} />
                                            </div>
                                            <p style={{ margin: '0 0 10px 0', fontStyle: 'italic', color: 'var(--text-secondary)' }}>
                                                "{q.problemStatement}"
                                            </p>
                                            {hasTips(q) && (
                                                <div className="star-point-box">
                                                    <p><strong>💡 Recommended STAR Strategy:</strong> {q.answerTips}</p>
                                                </div>
                                            )}
                                            <div style={{ marginTop: '10px', display: 'flex', justifyContent: 'flex-end' }}>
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

            {/* Pagination Controls */}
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
