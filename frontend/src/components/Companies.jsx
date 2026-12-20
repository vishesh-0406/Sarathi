import { useState } from 'react';
import { CompanyLogo } from './CompanyLogos';
import SourceList from './SourceList';
import EmptyState from './EmptyState';
import { 
    ArrowLeftIcon, 
    ArrowRightIcon,
    SearchIcon,
    RoadmapIcon, 
    ShuffleIcon, 
    DSAIcon, 
    AptitudeIcon, 
    InterviewIcon, 
    CalendarIcon,
    LockIcon,
    ExternalLinkIcon,
    SpinnerIcon,
    CheckIcon,
    XIcon,
    ChevronDownIcon
} from './Icons';
import { API_BASE_URL } from '../config';
import { COMPANIES, SERVICE_COMPANIES, PRODUCT_COMPANIES, countQuestionsByCompany, sortCompaniesByCount } from '../constants/companies';
import { getOptions, isCorrectOption, normalizeOptionLetter } from '../utils/mcq';
import { getDetailLevelLabel, getRoundBucket, hasLeetCodeMatch, hasTestCases, isMcq, isReportedQuestion, sortGradableFirst } from '../utils/questions';
import { getLeetCodeUrl } from '../utils/source';
import { useFetchJson } from '../hooks/useFetchJson';
import { useAuth } from '../context/AuthContext';
import './Companies.css';
import './RealData.css';

const ALL_COMPANIES = COMPANIES.map(c => ({
    name: c.name,
    description: c.description,
    type: c.type,
    role: c.role,
    typeLabel: c.type === 'product' ? 'Product-Based' : 'Service-Based',
    track: c.type === 'product' ? 'Product & Cloud Systems Engineering' : 'IT Services & Enterprise Consulting',
    rounds: `${c.rounds} rounds (usual process)`
}));

const EMPTY_LIST = [];

const lacksLeetCodeMatch = (q) => q.category === 'DSA' && !hasLeetCodeMatch(q);

function Companies({ onOpenIDE, onSelectRoadmap }) {
    const { isAuthenticated, recordQuizAttempt } = useAuth();
    const [typeFilter, setTypeFilter] = useState('all'); // 'all' | 'service' | 'product'
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedCompany, setSelectedCompany] = useState(null);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [categoryFilter, setCategoryFilter] = useState('ALL'); // 'ALL' | 'DSA' | 'Aptitude' | 'Interview'
    const [selectedOption, setSelectedOption] = useState(null);
    const [showAnswerTips, setShowAnswerTips] = useState(false);

    const questionsUrl = selectedCompany?.name
        ? `${API_BASE_URL}/questions?company=${encodeURIComponent(selectedCompany.name)}`
        : null;
    const { data, loading: loadingQuestion, error: fetchError, reload: reloadQuestions } = useFetchJson(questionsUrl);
    const questionsList = Array.isArray(data) ? data : EMPTY_LIST;
    const questionError = fetchError;

    // Per-company counts for the directory, computed from the real question list
    const { data: allData, loading: loadingCounts, error: countsError } = useFetchJson(selectedCompany ? null : `${API_BASE_URL}/questions`);
    const countsByCompany = countQuestionsByCompany(allData);
    const countLabel = (name) => {
        if (loadingCounts || countsError || !Array.isArray(allData)) return '— questions';
        const n = countsByCompany[name.toLowerCase()] || 0;
        if (n === 0) return 'No reports yet';
        return `${n} reported question${n === 1 ? '' : 's'}`;
    };

    const handleSelectCompany = (company) => {
        setSelectedCompany(company);
        setCurrentIndex(0);
        setCategoryFilter('ALL');
        setSelectedOption(null);
        setShowAnswerTips(false);
    };

    const handleBackToCompanies = () => {
        setSelectedCompany(null);
        setCurrentIndex(0);
        setSelectedOption(null);
        setShowAnswerTips(false);
    };

    const handleAnswerMCQ = (question, letter) => {
        if (selectedOption || !isMcq(question)) return; // one attempt per question view; MCQs only
        setSelectedOption(letter);
        if (isAuthenticated) {
            recordQuizAttempt(question._id, letter, isCorrectOption(letter, question.correctOption));
        }
    };

    const filteredQuestions = sortGradableFirst(
        questionsList.filter((q) => {
            if (categoryFilter === 'ALL') return true;
            if (categoryFilter === 'Novel') {
                return lacksLeetCodeMatch(q);
            }
            return q.category?.toLowerCase() === categoryFilter.toLowerCase();
        })
    );

    const handlePrevQuestion = () => {
        setCurrentIndex((prev) => Math.max(0, prev - 1));
        setSelectedOption(null);
        setShowAnswerTips(false);
    };

    const handleNextQuestion = () => {
        setCurrentIndex((prev) => Math.min(filteredQuestions.length - 1, prev + 1));
        setSelectedOption(null);
        setShowAnswerTips(false);
    };

    const handleRandomQuestion = () => {
        if (filteredQuestions.length <= 1) return;
        let nextIdx = currentIndex;
        while (nextIdx === currentIndex) {
            nextIdx = Math.floor(Math.random() * filteredQuestions.length);
        }
        setCurrentIndex(nextIdx);
        setSelectedOption(null);
        setShowAnswerTips(false);
    };

    const currentQuestion = filteredQuestions[currentIndex] || null;

    /* =========================
       COMPANY DETAILS SCREEN
       ========================= */

    if (selectedCompany) {
        return (
            <section id="companies" className="companies-section">
                <button
                    type="button"
                    className="back-button"
                    onClick={handleBackToCompanies}
                >
                    <ArrowLeftIcon size={14} /> All companies
                </button>

                <div className="company-details">
                    <div className="company-details-header">
                        <CompanyLogo name={selectedCompany.name} size={48} className="company-detail-logo" />
                        <div>
                            <div className="company-details-title-row">
                                <h2>{selectedCompany.name}</h2>
                                <span className={`company-category-badge ${selectedCompany.type || 'service'}`}>
                                    {selectedCompany.type === 'service' ? 'Service-based' : 'Product-based'}
                                </span>
                            </div>
                            <p>{selectedCompany.description}</p>
                        </div>
                    </div>

                    {/* =========================
                        QUESTION DELIVERER SECTION
                       ========================= */}
                    <div className="question-box-section">
                        <div className="question-box-header">
                            <div>
                                <div className="question-header-title-row">
                                    <h3>Reported questions</h3>
                                    {filteredQuestions.length > 0 && (
                                        <span className="question-count-badge">
                                            {filteredQuestions.length} {filteredQuestions.length === 1 ? 'question' : 'questions'}
                                        </span>
                                    )}
                                </div>
                                <p className="question-box-subtitle">
                                    Reported by candidates in recent campus & off-campus rounds
                                </p>
                            </div>

                            {filteredQuestions.length > 1 && (
                                <button
                                    className="random-question-btn"
                                    onClick={handleRandomQuestion}
                                    title="Jump to a random question"
                                >
                                    <ShuffleIcon size={14} /> Random question
                                </button>
                            )}
                        </div>

                        {/* CATEGORY FILTER TABS */}
                        {questionsList.length > 0 && (
                            <div className="company-category-filters">
                                <button
                                    type="button"
                                    className={`filter-pill ${categoryFilter === 'ALL' ? 'active' : ''}`}
                                    onClick={() => { setCategoryFilter('ALL'); setCurrentIndex(0); setSelectedOption(null); setShowAnswerTips(false); }}
                                >
                                    All ({questionsList.length})
                                </button>
                                <button
                                    type="button"
                                    className={`filter-pill ${categoryFilter === 'DSA' ? 'active' : ''}`}
                                    onClick={() => { setCategoryFilter('DSA'); setCurrentIndex(0); setSelectedOption(null); setShowAnswerTips(false); }}
                                >
                                    <DSAIcon size={14} /> Coding / DSA ({questionsList.filter((q) => q.category === 'DSA').length})
                                </button>
                                {questionsList.some((q) => q.category === 'Aptitude') && (
                                    <button
                                        type="button"
                                        className={`filter-pill ${categoryFilter === 'Aptitude' ? 'active' : ''}`}
                                        onClick={() => { setCategoryFilter('Aptitude'); setCurrentIndex(0); setSelectedOption(null); setShowAnswerTips(false); }}
                                    >
                                        <AptitudeIcon size={14} /> Aptitude & Verbal ({questionsList.filter((q) => q.category === 'Aptitude').length})
                                    </button>
                                )}
                                <button
                                    type="button"
                                    className={`filter-pill ${categoryFilter === 'Interview' ? 'active' : ''}`}
                                    onClick={() => { setCategoryFilter('Interview'); setCurrentIndex(0); setSelectedOption(null); setShowAnswerTips(false); }}
                                >
                                    <InterviewIcon size={14} /> HR & Interview ({questionsList.filter((q) => q.category === 'Interview').length})
                                </button>
                                {questionsList.some(lacksLeetCodeMatch) && (
                                    <button
                                        type="button"
                                        className={`filter-pill novel-filter-pill ${categoryFilter === 'Novel' ? 'active' : ''}`}
                                        onClick={() => { setCategoryFilter('Novel'); setCurrentIndex(0); setSelectedOption(null); setShowAnswerTips(false); }}
                                    >
                                        No LeetCode equivalent ({questionsList.filter(lacksLeetCodeMatch).length})
                                    </button>
                                )}
                            </div>
                        )}

                        {/* QUESTION DISPLAY CARD */}
                        {loadingQuestion && (
                            <div className="question-loading">
                                <SpinnerIcon size={16} />
                                <p>Loading interview questions for {selectedCompany.name}...</p>
                            </div>
                        )}

                        {questionError && !loadingQuestion && (
                            <div className="question-error-card" role="alert">
                                <p>{questionError}</p>
                                <small>Make sure the Sarathi backend server is running.</small>
                                <button
                                    type="button"
                                    className="retry-btn"
                                    onClick={reloadQuestions}
                                >
                                    Retry
                                </button>
                            </div>
                        )}

                        {!loadingQuestion && !questionError && currentQuestion && (
                            <div className="question-card-active">
                                {/* PROGRESS BAR & COUNTER */}
                                <div className="question-progress-bar-row">
                                    <span className="progress-counter-text">
                                        Question <strong>{currentIndex + 1}</strong> of <strong>{filteredQuestions.length}</strong>
                                    </span>
                                    <div className="progress-track">
                                        <div
                                            className="progress-fill"
                                            style={{ width: `${((currentIndex + 1) / filteredQuestions.length) * 100}%` }}
                                        />
                                    </div>
                                </div>

                                <div className="question-meta-row">
                                    {currentQuestion.difficulty && (
                                        <span className={`difficulty-tag difficulty-${currentQuestion.difficulty.toLowerCase()}`}>
                                            {currentQuestion.difficulty}
                                        </span>
                                    )}
                                    {currentQuestion.category && (
                                        <span className={`category-tag category-${currentQuestion.category.toLowerCase()}`}>
                                            {currentQuestion.category}
                                        </span>
                                    )}
                                    {(() => {
                                        const roundBucket = getRoundBucket(currentQuestion);
                                        const hasDistinctRaw = Boolean(
                                            currentQuestion.round && currentQuestion.round.trim().toLowerCase() !== roundBucket.toLowerCase()
                                        );
                                        return (
                                            <>
                                                <span className="round-tag">{roundBucket}</span>
                                                {hasDistinctRaw && (
                                                    <span className="round-tag" title="Exact round reported in the source post">
                                                        {currentQuestion.round}
                                                    </span>
                                                )}
                                            </>
                                        );
                                    })()}
                                    {currentQuestion.category === 'DSA' && (hasTestCases(currentQuestion) ? (
                                        <span className="gradable-badge">IDE Gradable</span>
                                    ) : (
                                        <span className="no-leetcode-tag">Reported · Self-Review Mode</span>
                                    ))}
                                    {currentQuestion.topic && (
                                        <span className="round-tag">{currentQuestion.topic}</span>
                                    )}
                                    {currentQuestion.year && (
                                        <span className="batch-tag" title="Year the candidate reported this question">
                                            <CalendarIcon size={13} /> {currentQuestion.year}
                                        </span>
                                    )}
                                    {getDetailLevelLabel(currentQuestion) && (
                                        <span className={`recollection-tag recollection-${currentQuestion.recollectionType || 'original'}`}>
                                            {getDetailLevelLabel(currentQuestion)}
                                        </span>
                                    )}
                                    {lacksLeetCodeMatch(currentQuestion) && (
                                        <span className="no-leetcode-tag" title="No close LeetCode equivalent was found for this question">
                                            No LeetCode equivalent
                                        </span>
                                    )}
                                </div>

                                <h4 className="question-title">{currentQuestion.title}</h4>

                                <div className="question-statement">
                                    <p>{currentQuestion.problemStatement}</p>
                                </div>

                                {/* CASE 0: APTITUDE QUESTION REPORTED WITHOUT OPTIONS (not a quiz) */}
                                {isReportedQuestion(currentQuestion) && (
                                    <p className="reported-note">
                                        <strong>Reported question. </strong>
                                        The candidate shared this question without answer options, so there is nothing to score —
                                        solve it on paper and compare with the discussion in the post.
                                    </p>
                                )}

                                {/* CASE 1: APTITUDE & VERBAL MCQ CARD */}
                                {currentQuestion.category === 'Aptitude' && isMcq(currentQuestion) && (
                                    <div className="company-mcq-section">
                                        <h5 className="mcq-prompt">Choose the correct answer</h5>
                                        <div className="options-grid">
                                            {(() => {
                                                const correctLetter = normalizeOptionLetter(currentQuestion.correctOption);
                                                return (
                                                    <>
                                                        {getOptions(currentQuestion).map(({ letter: optLetter, text: optText }, i) => {
                                                            const isSelected = selectedOption === optLetter;
                                                            const isCorrect = isCorrectOption(optLetter, currentQuestion.correctOption);
                                                            let btnClass = 'option-btn';
                                                            if (selectedOption) {
                                                                if (isCorrect) btnClass += ' correct option-correct';
                                                                else if (isSelected) btnClass += ' incorrect wrong option-wrong';
                                                                else btnClass += ' option-disabled';
                                                            }
                                                            return (
                                                                <button
                                                                    key={i}
                                                                    type="button"
                                                                    className={btnClass}
                                                                    onClick={() => handleAnswerMCQ(currentQuestion, optLetter)}
                                                                    disabled={Boolean(selectedOption)}
                                                                >
                                                                    <span className="option-indicator">{optLetter}</span>
                                                                    <span className="option-text">{optText}</span>
                                                                </button>
                                                            );
                                                        })}

                                                        {selectedOption && currentQuestion.explanation && (
                                                            <div className="explanation-card">
                                                                <div className={`explanation-status ${selectedOption === correctLetter ? 'is-correct' : 'is-wrong'}`}>
                                                                    {selectedOption === correctLetter
                                                                        ? <><CheckIcon size={14} color="currentColor" /> Correct</>
                                                                        : <><XIcon size={14} color="currentColor" /> Incorrect. The correct answer is option {correctLetter || currentQuestion.correctOption}.</>}
                                                                </div>
                                                                <p className="explanation-detail">{currentQuestion.explanation}</p>
                                                            </div>
                                                        )}
                                                    </>
                                                );
                                            })()}
                                        </div>
                                    </div>
                                )}

                                {/* CASE 2: HR & TECHNICAL INTERVIEW STAR METHOD GUIDE */}
                                {currentQuestion.category === 'Interview' && currentQuestion.answerTips && (
                                    <div className="company-interview-guide">
                                        <button
                                            type="button"
                                            className="accordion-toggle-btn"
                                            onClick={() => setShowAnswerTips(!showAnswerTips)}
                                            aria-expanded={showAnswerTips}
                                        >
                                            <span>Answer tips and key talking points</span>
                                            <span className="companies-accordion-state">
                                                {showAnswerTips ? 'Hide' : 'Show'}
                                                <ChevronDownIcon size={14} className={`companies-accordion-chevron ${showAnswerTips ? 'is-open' : ''}`} />
                                            </span>
                                        </button>
                                        {showAnswerTips && (
                                            <div className="accordion-content">
                                                <p className="answer-tips-text">{currentQuestion.answerTips}</p>
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* CASE 3: DSA CODING CONSTRAINTS, CANONICAL MATCH & IDE BUTTON */}
                                {currentQuestion.category === 'DSA' && (
                                    <>
                                        {currentQuestion.constraints && currentQuestion.constraints.length > 0 && (
                                            <div className="constraints-section">
                                                <h5>Constraints</h5>
                                                <ul>
                                                    {currentQuestion.constraints.map((c, i) => (
                                                        <li key={i}><code>{c}</code></li>
                                                    ))}
                                                </ul>
                                            </div>
                                        )}

                                        {/* CLOSEST CANONICAL LEETCODE MATCH OR "NO EQUIVALENT" NOTICE */}
                                        {hasLeetCodeMatch(currentQuestion) ? (() => {
                                            const matched = currentQuestion.matchedProblems[0];
                                            const matchedUrl = getLeetCodeUrl(matched);
                                            return (
                                                <div className="matched-problems-box">
                                                    <div className="matched-header">
                                                        <span>Closest match</span>
                                                        <div className="matched-header-badges">
                                                            {matched.isPremium && (
                                                                <span className="premium-lock-badge" title="LeetCode Premium subscription required">
                                                                    <LockIcon size={13} /> LeetCode Premium
                                                                </span>
                                                            )}
                                                            <span className="similarity-badge">
                                                                {Math.round((matched.similarityScore || 0.85) * 100)}% match
                                                            </span>
                                                        </div>
                                                    </div>
                                                    <p className="matched-problem-name">
                                                        <strong>{matched.platform}:</strong>{' '}
                                                        {matchedUrl ? (
                                                            <a
                                                                href={matchedUrl}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="canonical-link"
                                                            >
                                                                {matched.problemName} <ExternalLinkIcon size={12} />
                                                            </a>
                                                        ) : (
                                                            <span>{matched.problemName}</span>
                                                        )}
                                                    </p>
                                                    {matched.isPremium && (
                                                        <p className="premium-notice-text">
                                                            <LockIcon size={12} /> <span>This problem needs a LeetCode Premium subscription. You can practise it here in Sarathi for free.</span>
                                                        </p>
                                                    )}
                                                </div>
                                            );
                                        })() : (
                                            <div className="matched-problems-box novel-problem-box">
                                                <div className="matched-header">
                                                    <span className="novel-box-title">No LeetCode equivalent</span>
                                                </div>
                                                <p className="matched-problem-name novel-problem-text">
                                                    No close LeetCode problem was found for this candidate-reported question. You can still practise it in the Sarathi IDE.
                                                </p>
                                            </div>
                                        )}

                                        {/* SOLVE IN IDE ACTION ROW ONLY FOR DSA */}
                                        {!hasTestCases(currentQuestion) && (
                                            <p className="real-data-note">
                                                Reported question — Self-Review Mode: no official test cases exist, so you can run custom inputs in the IDE without submitting for grading.
                                            </p>
                                        )}

                                        {onOpenIDE && (
                                            <div className="company-ide-action-row">
                                                <button
                                                    type="button"
                                                    className="solve-ide-btn company-solve-ide-btn"
                                                    onClick={() => onOpenIDE(currentQuestion)}
                                                >
                                                    Open and solve in IDE
                                                </button>
                                            </div>
                                        )}
                                    </>
                                )}

                                {/* QUESTION FOOTER WITH VERIFIED SOURCE & PREV/NEXT NAV */}
                                <div className="question-card-footer">
                                    <div className="source-info-box">
                                        <SourceList question={currentQuestion} className="source-external-link" fallbackLabel={currentQuestion.source || 'Reddit'} />
                                    </div>

                                    {/* PREVIOUS & NEXT QUESTION CONTROLS */}
                                    <div className="question-nav-group">
                                        <button
                                            type="button"
                                            className="nav-btn prev-btn"
                                            onClick={handlePrevQuestion}
                                            disabled={currentIndex === 0}
                                            title="Go to previous question"
                                        >
                                            <ArrowLeftIcon size={13} /> Previous
                                        </button>

                                        <span className="nav-index-indicator">
                                            {currentIndex + 1} / {filteredQuestions.length}
                                        </span>

                                        <button
                                            type="button"
                                            className="nav-btn next-btn"
                                            onClick={handleNextQuestion}
                                            disabled={currentIndex === filteredQuestions.length - 1}
                                            title="Go to next question"
                                        >
                                            Next <ArrowRightIcon size={13} />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}

                        {!loadingQuestion && !questionError && Array.isArray(data) && questionsList.length === 0 && (
                            <EmptyState company={selectedCompany.name} />
                        )}
                    </div>

                    {/* COMPANY OVERVIEW INFORMATION */}
                    <div className="details-placeholder">
                        <h3>Usual hiring process</h3>
                        <p>
                            {selectedCompany.name} usually hires freshers for <strong>{selectedCompany.role}</strong> roles
                            through a process of about <strong>{selectedCompany.rounds}</strong>. Exact rounds and eligibility
                            vary by drive, so always check the official job post.
                        </p>

                        <h3>What candidates report</h3>
                        <p>
                            The roadmap shows each stage together with hiring trends computed from real interview
                            experiences on Reddit: which topics come up, which rounds candidates describe, and when they posted.
                        </p>
                        {onSelectRoadmap && (
                            <button
                                type="button"
                                className="company-roadmap-btn"
                                onClick={() => onSelectRoadmap(selectedCompany.name)}
                            >
                                <RoadmapIcon size={14} /> Open {selectedCompany.name} roadmap & hiring trends
                            </button>
                        )}
                    </div>
                </div>
            </section>
        );
    }


    /* ============================================================
       COMPANY DIRECTORY SCREEN (SIMPLE, NEAT & MODERN)
       ============================================================ */

    const displayedCompanies = sortCompaniesByCount(
        ALL_COMPANIES.filter(c => {
            const matchesType = typeFilter === 'all' || c.type === typeFilter;
            const query = searchTerm.trim().toLowerCase();
            const matchesSearch = !query || 
                c.name.toLowerCase().includes(query) || 
                c.description.toLowerCase().includes(query) ||
                c.track.toLowerCase().includes(query);
            return matchesType && matchesSearch;
        }),
        countsByCompany
    );

    return (
        <section id="companies" className="companies-section">
            <div className="companies-header">
                <h2>Companies</h2>
                <p className="companies-intro">
                    Questions candidates reported for each company in real interview experiences on Reddit, reviewed and linked to the original posts.
                    Companies without reports yet show an honest empty state instead of filler questions.
                </p>
            </div>

            {/* Toolbar: type filter and search */}
            <div className="companies-toolbar">
                <div className="companies-filter-group" role="group" aria-label="Company type">
                    <button
                        type="button"
                        className={`company-type-filter-btn ${typeFilter === 'all' ? 'active' : ''}`}
                        aria-pressed={typeFilter === 'all'}
                        onClick={() => setTypeFilter('all')}
                    >
                        All <span className="company-type-count">{ALL_COMPANIES.length}</span>
                    </button>
                    <button
                        type="button"
                        className={`company-type-filter-btn ${typeFilter === 'service' ? 'active' : ''}`}
                        aria-pressed={typeFilter === 'service'}
                        onClick={() => setTypeFilter('service')}
                    >
                        Service-based <span className="company-type-count">{SERVICE_COMPANIES.length}</span>
                    </button>
                    <button
                        type="button"
                        className={`company-type-filter-btn ${typeFilter === 'product' ? 'active' : ''}`}
                        aria-pressed={typeFilter === 'product'}
                        onClick={() => setTypeFilter('product')}
                    >
                        Product-based <span className="company-type-count">{PRODUCT_COMPANIES.length}</span>
                    </button>
                </div>

                <div className="companies-search-box">
                    <SearchIcon size={15} className="search-input-icon" />
                    <input
                        type="text"
                        className="companies-search-input"
                        placeholder="Search companies"
                        aria-label="Search companies"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>
            </div>

            {/* Company cards */}
            <div className="companies-grid">
                {displayedCompanies.map((company) => (
                    <article className="company-grid-card" key={company.name}>
                        <div className="company-card-header">
                            <div className="company-card-identity">
                                <CompanyLogo name={company.name} size={40} />
                                <div>
                                    <h3 className="company-card-name">{company.name}</h3>
                                    <span className="company-track-sub">{company.track}</span>
                                </div>
                            </div>
                            <span className={`company-category-badge ${company.type}`}>
                                {company.type === 'service' ? 'Service' : 'Product'}
                            </span>
                        </div>

                        <p className="company-card-desc">{company.description}</p>

                        <div className="company-card-meta-row">
                            <span className="company-meta-chip">
                                {loadingCounts ? <SpinnerIcon size={11} /> : null} {countLabel(company.name)}
                            </span>
                            <span className="company-meta-chip">{company.rounds}</span>
                        </div>

                        <div className="company-card-actions">
                            <button
                                type="button"
                                className="company-explore-btn"
                                onClick={() => handleSelectCompany(company)}
                            >
                                Explore questions
                            </button>
                            {onSelectRoadmap && (
                                <button
                                    type="button"
                                    className="company-roadmap-btn"
                                    onClick={() => onSelectRoadmap(company.name)}
                                    title={`View ${company.name} hiring roadmap`}
                                >
                                    <RoadmapIcon size={14} /> Roadmap
                                </button>
                            )}
                        </div>
                    </article>
                ))}

                {displayedCompanies.length === 0 && (
                    <div className="companies-empty-search">
                        <p>No companies found matching "<strong>{searchTerm}</strong>".</p>
                        <button
                            type="button"
                            className="companies-clear-btn"
                            onClick={() => { setSearchTerm(''); setTypeFilter('all'); }}
                        >
                            Clear filters
                        </button>
                    </div>
                )}
            </div>
        </section>
    );
}

export default Companies;