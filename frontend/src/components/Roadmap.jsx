import { useState } from 'react';
import { CompanyLogo } from './CompanyLogos';
import SourceList from './SourceList';
import HiringTrends from './HiringTrends';
import {
    RoadmapIcon,
    ArrowLeftIcon,
    ZapIcon,
    LinkIcon,
    LockIcon,
    SparklesIcon,
    AptitudeIcon,
    DocumentIcon,
    ChevronDownIcon,
    ChevronUpIcon,
    DSAIcon,
    InterviewIcon
} from './Icons';
import { API_BASE_URL } from '../config';
import { COMPANIES, PRODUCT_COMPANIES, SERVICE_COMPANIES } from '../constants/companies';
import { getOptions, isCorrectOption, normalizeOptionLetter } from '../utils/mcq';
import { getDetailLevelLabel, hasLeetCodeMatch, hasTestCases, isMcq, isReportedQuestion } from '../utils/questions';
import { onActivateKey } from '../utils/a11y';
import { useFetchJson } from '../hooks/useFetchJson';
import { useAuth } from '../context/AuthContext';
import './Roadmap.css';
import './RealData.css';

const hasInterviewGuidance = (q) => Boolean(String(q?.answer || q?.answerTips || '').trim());

const snippet = (text, max = 220) => {
    const s = String(text || '');
    return s.length > max ? `${s.slice(0, max).trimEnd()}...` : s;
};

const ALL_COMPANIES = COMPANIES;

function Roadmap({ initialCompany = 'Amazon', onBack, onOpenIDE }) {
    const { isAuthenticated, recordQuizAttempt } = useAuth();
    const [selectedCompany, setSelectedCompany] = useState(initialCompany);
    const [prevInitialCompany, setPrevInitialCompany] = useState(initialCompany);
    const [companyTypeFilter, setCompanyTypeFilter] = useState('all'); // 'all' | 'product' | 'service'
    const [collapsedRounds, setCollapsedRounds] = useState({}); // rounds are expanded unless collapsed here
    const [activeCategoryFilter, setActiveCategoryFilter] = useState('All'); // 'All' | 'DSA' | 'Aptitude' | 'Interview'
    const [expandedQuestionDetails, setExpandedQuestionDetails] = useState({});
    const [quizAnswers, setQuizAnswers] = useState({});

    // Choosing a company resets per-company view state (all rounds expanded, no open details / answers)
    const selectCompany = (companyName) => {
        setSelectedCompany(companyName);
        setCollapsedRounds({});
        setExpandedQuestionDetails({});
        setQuizAnswers({});
    };

    // Follow the company requested by the parent (e.g. after onboarding) without an effect
    if (initialCompany && initialCompany !== prevInitialCompany) {
        setPrevInitialCompany(initialCompany);
        selectCompany(initialCompany);
    }

    const { data: roadmapResponse, loading, error: fetchError, reload: reloadRoadmap } = useFetchJson(
        `${API_BASE_URL}/companies/${encodeURIComponent(selectedCompany)}/roadmap`
    );
    const roadmapData = roadmapResponse?.success ? roadmapResponse : null;
    const error = fetchError || (roadmapResponse && !roadmapResponse.success
        ? roadmapResponse.message || 'Error fetching roadmap'
        : null);

    const toggleRound = (roundNum) => {
        setCollapsedRounds(prev => ({
            ...prev,
            [roundNum]: !prev[roundNum]
        }));
    };

    const toggleQuestionDetail = (qId) => {
        setExpandedQuestionDetails(prev => ({
            ...prev,
            [qId]: !prev[qId]
        }));
    };

    const handleSelectOption = (question, option) => {
        if (!isMcq(question)) return; // reported questions without options are never scored
        setQuizAnswers(prev => ({
            ...prev,
            [question._id]: option
        }));
        if (option && isAuthenticated) {
            recordQuizAttempt(question._id, option, isCorrectOption(option, question.correctOption));
        }
    };

    const filteredCompanyList = ALL_COMPANIES.filter(c => {
        if (companyTypeFilter === 'all') return true;
        return c.type === companyTypeFilter;
    });

    const getDifficultyClass = (diff) => {
        switch ((diff || '').toLowerCase()) {
            case 'easy': return 'diff-easy';
            case 'medium': return 'diff-medium';
            case 'hard': return 'diff-hard';
            default: return 'diff-medium';
        }
    };

    const renderCategoryBadge = (cat) => {
        const lower = (cat || '').toLowerCase();
        if (lower === 'dsa') {
            return (
                <span className="track-cat-pill dsa">
                    <DSAIcon size={12} /> DSA
                </span>
            );
        } else if (lower === 'aptitude') {
            return (
                <span className="track-cat-pill aptitude">
                    <AptitudeIcon size={12} /> Aptitude
                </span>
            );
        } else if (lower === 'interview') {
            return (
                <span className="track-cat-pill interview">
                    <InterviewIcon size={12} /> Interview
                </span>
            );
        }
        return (
            <span className="track-cat-pill">
                {cat}
            </span>
        );
    };

    const rounds = roadmapData?.rounds || roadmapData?.milestones || [];

    return (
        <div className="roadmap-page">
            {/* Header Navigation Bar */}
            <div className="roadmap-topbar">
                <button className="back-btn" onClick={onBack} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <ArrowLeftIcon size={14} /> Back to Preparation
                </button>
                <div className="roadmap-title-box">
                    <h1 style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <RoadmapIcon size={28} /> Company-Specific Preparation Roadmap
                    </h1>
                    <p>Each company's usual rounds, with hiring trends and questions from real interview experiences shared on Reddit.</p>
                </div>
            </div>

            {/* Target Company Selector */}
            <div className="company-selection-card">
                <div className="company-type-tabs">
                    <span className="filter-label">Filter:</span>
                    <button 
                        className={`type-tab ${companyTypeFilter === 'all' ? 'active' : ''}`}
                        onClick={() => setCompanyTypeFilter('all')}
                    >
                        All ({ALL_COMPANIES.length})
                    </button>
                    <button 
                        className={`type-tab ${companyTypeFilter === 'product' ? 'active' : ''}`}
                        onClick={() => setCompanyTypeFilter('product')}
                    >
                        Product-Based ({PRODUCT_COMPANIES.length})
                    </button>
                    <button 
                        className={`type-tab ${companyTypeFilter === 'service' ? 'active' : ''}`}
                        onClick={() => setCompanyTypeFilter('service')}
                    >
                        Service-Based ({SERVICE_COMPANIES.length})
                    </button>
                </div>

                <div className="company-chips-grid">
                    {filteredCompanyList.map(comp => (
                        <button
                            key={comp.name}
                            className={`company-chip ${selectedCompany === comp.name ? 'selected' : ''}`}
                            onClick={() => selectCompany(comp.name)}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                        >
                            <CompanyLogo name={comp.name} size={20} />
                            <span className="chip-name">{comp.name}</span>
                            <span className={`chip-badge ${comp.type}`}>
                                {comp.type === 'product' ? 'Product' : 'Service'}
                            </span>
                        </button>
                    ))}
                </div>
            </div>

            {loading && (
                <div className="roadmap-loading">
                    <div className="spinner"></div>
                    <p>Loading {selectedCompany} recruitment rounds...</p>
                </div>
            )}

            {error && (
                <div className="roadmap-error">
                    <p>⚠️ {error}</p>
                    <button onClick={reloadRoadmap}>Retry</button>
                </div>
            )}

            {!loading && !error && roadmapData && (
                <>
                    {/* Company Intelligence & Blueprint Card */}
                    <div className="company-blueprint-card">
                        <div className="blueprint-header" style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
                            <CompanyLogo name={roadmapData.company.name} size={54} className="blueprint-company-logo" />
                            <div>
                                <span className={`company-tier-tag ${roadmapData.company.type}`}>
                                    {roadmapData.company.type === 'product' ? 'Product company' : 'Service company'}
                                </span>
                                <h2 style={{ margin: '4px 0 0 0' }}>{roadmapData.company.name} Placement Blueprint</h2>
                            </div>

                            <div className="blueprint-meta-stats">
                                <div className="meta-stat-pill">
                                    <strong>{roadmapData.stats.totalQuestions}</strong> Questions
                                </div>
                                <div className="meta-stat-pill">
                                    <strong>{roadmapData.stats.dsaCount}</strong> DSA
                                </div>
                                <div className="meta-stat-pill">
                                    <strong>{roadmapData.stats.aptitudeCount}</strong> Aptitude
                                </div>
                                <div className="meta-stat-pill">
                                    <strong>{roadmapData.stats.interviewCount}</strong> HR / CS
                                </div>
                                {roadmapData.stats.dsaCount > 0 && (
                                    <div className="meta-stat-pill" title="DSA questions without a close LeetCode equivalent">
                                        <strong>{roadmapData.stats.novelCount}</strong> without LeetCode equivalent
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Visual Hiring Stages Pipeline */}
                        <div className="hiring-pipeline-section">
                            <h3>Round Layout ({rounds.length} Rounds)</h3>
                            <p className="pipeline-note">
                                A general template for organising practice, not an official process: companies change
                                their rounds by year, role and campus. Each question is placed by the round its post reported.
                            </p>
                            <div className="pipeline-steps">
                                {roadmapData.company.hiringProcess?.map((step, idx) => (
                                    <div key={idx} className="pipeline-step-card">
                                        <div className="step-indicator">{step.step}</div>
                                        <h4>{step.name}</h4>
                                        <p>{step.desc}</p>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Key Focus Pillars & Difficulty Mix */}
                        <div className="blueprint-footer">
                            <div className="focus-pillars-box">
                                <span className="box-title">Most Reported Topics:</span>
                                <div className="pill-tags">
                                    {roadmapData.company.topReportedTopics?.length ? (
                                        roadmapData.company.topReportedTopics.map(({ topic, count }) => (
                                            <span key={topic} className="focus-tag">{topic} ({count})</span>
                                        ))
                                    ) : (
                                        <span className="focus-tag">No real reports yet</span>
                                    )}
                                </div>
                            </div>

                            <div className="difficulty-distribution-box">
                                <span className="box-title">Difficulty Mix:</span>
                                <div className="diff-bar-container">
                                    <span className="diff-count easy">Easy: {roadmapData.stats.difficulty.easy}</span>
                                    <span className="diff-count medium">Medium: {roadmapData.stats.difficulty.medium}</span>
                                    <span className="diff-count hard">Hard: {roadmapData.stats.difficulty.hard}</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Hiring trends from real reports (last 24 months) */}
                    <HiringTrends key={roadmapData.company.name} company={roadmapData.company.name} onOpenIDE={onOpenIDE} />

                    {/* Category Filter for Rounds */}
                    <div className="milestone-controls-bar">
                        <div className="category-filter-group">
                            <span className="filter-title">Filter Questions:</span>
                            {['All', 'DSA', 'Aptitude', 'Interview'].map(cat => (
                                <button
                                    key={cat}
                                    className={`cat-btn ${activeCategoryFilter === cat ? 'active' : ''}`}
                                    onClick={() => setActiveCategoryFilter(cat)}
                                >
                                    {cat}
                                </button>
                            ))}
                        </div>

                        <div className="expand-controls">
                            <button
                                onClick={() => setCollapsedRounds({})}
                            >
                                Expand All
                            </button>
                            <button
                                onClick={() => {
                                    const allCollapsed = {};
                                    rounds.forEach(r => { allCollapsed[r.roundNumber || r.level] = true; });
                                    setCollapsedRounds(allCollapsed);
                                }}
                            >
                                Collapse All
                            </button>
                        </div>
                    </div>

                    {/* Company Rounds Timeline */}
                    <div className="milestones-timeline">
                        {rounds.map((roundItem) => {
                            const rNum = roundItem.roundNumber || roundItem.level;
                            const isExpanded = !collapsedRounds[rNum];
                            const filteredQuestions = (roundItem.questions || []).filter(q => {
                                if (activeCategoryFilter === 'All') return true;
                                return q.category === activeCategoryFilter;
                            });

                            return (
                                <div key={roundItem.id} className={`milestone-container level-${rNum}`}>
                                    {/* Round Header */}
                                    <div
                                        className="milestone-header-row"
                                        onClick={() => toggleRound(rNum)}
                                        onKeyDown={onActivateKey(() => toggleRound(rNum))}
                                        role="button"
                                        tabIndex={0}
                                        aria-expanded={isExpanded}
                                    >
                                        <div className="milestone-badge-box">
                                            <span className="level-number">Round {rNum}</span>
                                        </div>

                                        <div className="milestone-headings">
                                            <h3>{roundItem.name || roundItem.title}</h3>
                                            <p>{roundItem.description}</p>
                                            <p className="milestone-placement-rule">{roundItem.placementRule}</p>
                                            <div className="milestone-focus-strip">
                                                {roundItem.reportedTopics?.map(({ topic, count }) => (
                                                    <span key={topic} className="focus-pill" title={`Reported ${count} time${count === 1 ? '' : 's'} in this round`}>
                                                        {topic} ({count})
                                                    </span>
                                                ))}
                                            </div>
                                        </div>

                                        <div className="milestone-actions-meta">
                                            <span className="q-count-badge">
                                                {filteredQuestions.length} Questions
                                            </span>
                                            <span className="accordion-arrow">
                                                {isExpanded ? <ChevronUpIcon size={14} /> : <ChevronDownIcon size={14} />}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Round Questions List */}
                                    {isExpanded && (
                                        <div className="milestone-body">
                                            {(roundItem.questions || []).length === 0 ? (
                                                <p className="no-q-msg">No reported questions for this round yet.</p>
                                            ) : filteredQuestions.length === 0 ? (
                                                <p className="no-q-msg">No reported questions in this round match the selected filter.</p>
                                            ) : (
                                                <div className="roadmap-curriculum-track">
                                                    {filteredQuestions.map((q, idx) => {
                                                        const isDetailOpen = expandedQuestionDetails[q._id];
                                                        const matched = hasLeetCodeMatch(q) ? q.matchedProblems[0] : null;
                                                        const reported = isReportedQuestion(q);
                                                        const interviewGuidance = hasInterviewGuidance(q);
                                                        const userChoice = quizAnswers[q._id];
                                                        const seqNumber = `#${String(idx + 1).padStart(2, '0')}`;

                                                        return (
                                                            <div key={q._id} className={`roadmap-track-item ${isDetailOpen ? 'is-expanded' : ''}`}>
                                                                {/* Problem Item Header Bar */}
                                                                <div className="track-item-top">
                                                                    <div className="track-badges-left">
                                                                        <span className="track-seq-idx">{seqNumber}</span>
                                                                        {renderCategoryBadge(q.category)}
                                                                        {q.difficulty && (
                                                                            <span className={`track-diff-pill ${getDifficultyClass(q.difficulty)}`}>
                                                                                {q.difficulty}
                                                                            </span>
                                                                        )}
                                                                        {q.topic && <span className="reported-chip topic">{q.topic}</span>}
                                                                        {q.category === 'DSA' && !matched ? (
                                                                            <span className="no-leetcode-tag" title="No close LeetCode equivalent was found for this question">
                                                                                No LeetCode equivalent
                                                                            </span>
                                                                        ) : matched ? (
                                                                            <a
                                                                                href={matched.problemUrl || `https://leetcode.com/problems/${matched.problemName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}/`}
                                                                                target="_blank"
                                                                                rel="noopener noreferrer"
                                                                                className="canonical-lc-link"
                                                                                title="View canonical problem on LeetCode"
                                                                            >
                                                                                <LinkIcon size={13} /> {matched.problemName}
                                                                                {matched.isPremium && <span className="premium-lock"> <LockIcon size={12} /></span>}
                                                                            </a>
                                                                        ) : null}
                                                                    </div>

                                                                    <div className="track-badges-right">
                                                                        {q.round && <span className="round-tag">{q.round}</span>}
                                                                        {q.year && <span className="round-tag">{q.year}</span>}
                                                                    </div>
                                                                </div>

                                                                {/* Question Title & Problem Premise */}
                                                                <div className="track-title-row">
                                                                    <h4 className="track-problem-title">{q.title}</h4>
                                                                </div>

                                                                <p className="track-problem-snippet">
                                                                    {snippet(q.problemStatement || q.question)}
                                                                </p>

                                                                {/* Direct Interactive Action Bar */}
                                                                <div className="track-action-bar">
                                                                    {q.category === 'DSA' && (
                                                                        <>
                                                                            <button 
                                                                                type="button"
                                                                                className="ide-btn"
                                                                                onClick={() => onOpenIDE(q)}
                                                                            >
                                                                                <ZapIcon size={14} /> Solve in IDE
                                                                            </button>
                                                                            <button
                                                                                type="button"
                                                                                className={`details-btn ${isDetailOpen ? 'active' : ''}`}
                                                                                onClick={() => toggleQuestionDetail(q._id)}
                                                                            >
                                                                                {isDetailOpen ? 'Hide Problem ▴' : 'View Problem Details ▾'}
                                                                            </button>
                                                                        </>
                                                                    )}

                                                                    {q.category === 'Aptitude' && (
                                                                        <button
                                                                            type="button"
                                                                            className={`quiz-btn ${isDetailOpen ? 'active' : ''}`}
                                                                            onClick={() => toggleQuestionDetail(q._id)}
                                                                            aria-expanded={Boolean(isDetailOpen)}
                                                                        >
                                                                            {reported
                                                                                ? (isDetailOpen ? 'Hide Question ▴' : <><AptitudeIcon size={14} /> View Reported Question ▾</>)
                                                                                : (isDetailOpen ? 'Hide Quiz ▴' : <><AptitudeIcon size={14} /> Practice Quiz ▾</>)}
                                                                        </button>
                                                                    )}

                                                                    {q.category === 'Interview' && (
                                                                        <button 
                                                                            type="button"
                                                                            className={`star-btn ${isDetailOpen ? 'active' : ''}`}
                                                                            onClick={() => toggleQuestionDetail(q._id)}
                                                                        >
                                                                            {interviewGuidance
                                                                                ? (isDetailOpen ? 'Hide Strategy ▴' : <><DocumentIcon size={14} /> View STAR Strategy ▾</>)
                                                                                : (isDetailOpen ? 'Hide Question ▴' : <><DocumentIcon size={14} /> View Full Question ▾</>)}
                                                                        </button>
                                                                    )}
                                                                </div>

                                                                {/* In-Place Full-Width Stage Workspace Drawer */}
                                                                {isDetailOpen && (
                                                                    <div className="track-stage-workspace">
                                                                        {/* Full Problem Statement */}
                                                                        <div className="workspace-statement">
                                                                            <span className="workspace-section-label">
                                                                                {getDetailLevelLabel(q) || 'Full Problem Statement'}
                                                                            </span>
                                                                            <p>{q.problemStatement || q.question}</p>
                                                                        </div>

                                                                        {reported && (
                                                                            <p className="reported-note">
                                                                                <strong>Reported question. </strong>
                                                                                The candidate shared this question without answer options, so there is nothing to score —
                                                                                solve it on paper and compare with the discussion in the post.
                                                                            </p>
                                                                        )}

                                                                        {/* Aptitude Multiple Choice Interactive Section */}
                                                                        {q.category === 'Aptitude' && isMcq(q) && (
                                                                            <div className="aptitude-quiz-console">
                                                                                <div className="quiz-console-header">
                                                                                    <span className="quiz-header-label">
                                                                                        <AptitudeIcon size={14} /> Multiple Choice Challenge
                                                                                    </span>
                                                                                    <span className="quiz-header-hint">
                                                                                        Select an option to evaluate your answer immediately
                                                                                    </span>
                                                                                </div>

                                                                                <div className="quiz-options-grid">
                                                                                    {(() => {
                                                                                        const correctLetter = normalizeOptionLetter(q.correctOption);
                                                                                        const userChoiceLetter = normalizeOptionLetter(userChoice);
                                                                                        const isUserAnswerCorrect = isCorrectOption(userChoiceLetter, q.correctOption);

                                                                                        return (
                                                                                            <>
                                                                                                <div className="quiz-opts-wrapper">
                                                                                                    {getOptions(q).map(({ letter: optLetter, text: cleanOptText }, i) => {
                                                                                                        const isSelected = userChoiceLetter === optLetter;
                                                                                                        const isOptCorrect = isCorrectOption(optLetter, q.correctOption);
                                                                                                        let optClass = 'quiz-opt-btn';
                                                                                                        if (userChoice) {
                                                                                                            if (isOptCorrect) optClass += ' correct';
                                                                                                            else if (isSelected) optClass += ' wrong';
                                                                                                            else optClass += ' disabled';
                                                                                                        }

                                                                                                        return (
                                                                                                            <button
                                                                                                                key={i}
                                                                                                                type="button"
                                                                                                                className={optClass}
                                                                                                                onClick={() => handleSelectOption(q, optLetter)}
                                                                                                                disabled={Boolean(userChoice)}
                                                                                                            >
                                                                                                                <span className="opt-letter-badge">{optLetter}</span>
                                                                                                                <span className="opt-text-val">{cleanOptText}</span>
                                                                                                                {userChoice && isOptCorrect && (
                                                                                                                    <span className="opt-status-check">✓ Correct</span>
                                                                                                                )}
                                                                                                                {userChoice && isSelected && !isOptCorrect && (
                                                                                                                    <span className="opt-status-cross">✗ Your choice</span>
                                                                                                                )}
                                                                                                            </button>
                                                                                                        );
                                                                                                    })}
                                                                                                </div>

                                                                                                {userChoice && (
                                                                                                    <div className={`quiz-feedback-banner ${isUserAnswerCorrect ? 'correct' : 'wrong'}`}>
                                                                                                        <div className="feedback-result-row">
                                                                                                            <span className="feedback-verdict">
                                                                                                                {isUserAnswerCorrect ? '✓ Correct Answer!' : `✗ Incorrect Choice`}
                                                                                                            </span>
                                                                                                            {!isUserAnswerCorrect && (
                                                                                                                <span className="feedback-correct-answer">
                                                                                                                    Correct Answer: Option {correctLetter || q.correctOption}
                                                                                                                </span>
                                                                                                            )}
                                                                                                            <button
                                                                                                                type="button"
                                                                                                                className="quiz-retry-btn"
                                                                                                                onClick={() => handleSelectOption(q, null)}
                                                                                                            >
                                                                                                                ↺ Retry Question
                                                                                                            </button>
                                                                                                        </div>
                                                                                                        {q.explanation && (
                                                                                                            <div className="quiz-math-explanation">
                                                                                                                <span className="solution-heading">Step-by-step Solution:</span>
                                                                                                                <p>{q.explanation}</p>
                                                                                                            </div>
                                                                                                        )}
                                                                                                    </div>
                                                                                                )}
                                                                                            </>
                                                                                        );
                                                                                    })()}
                                                                                </div>
                                                                            </div>
                                                                        )}

                                                                        {/* Interview STAR Answer Section */}
                                                                        {q.category === 'Interview' && interviewGuidance && (
                                                                            <div className="interview-star-console">
                                                                                <div className="star-console-header">
                                                                                    <span className="star-console-label">
                                                                                        <SparklesIcon size={14} color="#fbbf24" /> Recommended STAR Framework Strategy
                                                                                    </span>
                                                                                    {q.topic && (
                                                                                        <span className="interview-topic-tag">
                                                                                            Focus: {q.topic}
                                                                                        </span>
                                                                                    )}
                                                                                </div>
                                                                                <div className="star-console-body">
                                                                                    {q.answer ? (
                                                                                        <div className="star-answer-content">{q.answer}</div>
                                                                                    ) : (
                                                                                        <div className="star-answer-tips">
                                                                                            {q.answerTips}
                                                                                        </div>
                                                                                    )}
                                                                                </div>
                                                                            </div>
                                                                        )}

                                                                        {/* DSA Constraints & Test Cases */}
                                                                        {q.category === 'DSA' && (
                                                                            <div className="dsa-workspace-console">
                                                                                {q.constraints && q.constraints.length > 0 && (
                                                                                    <div className="dsa-constraints-box">
                                                                                        <span className="workspace-section-label">Constraints:</span>
                                                                                        <ul>
                                                                                            {q.constraints.map((c, i) => (
                                                                                                <li key={i}><code>{c}</code></li>
                                                                                            ))}
                                                                                        </ul>
                                                                                    </div>
                                                                                )}

                                                                                {!hasTestCases(q) && (
                                                                                    <p className="real-data-note">
                                                                                        No official test cases are available for this problem, so submissions can't be graded.
                                                                                        You can still run your code with a custom input.
                                                                                    </p>
                                                                                )}

                                                                                {hasTestCases(q) && (
                                                                                    <div className="dsa-sample-tc-box">
                                                                                        <span className="workspace-section-label">Sample Test Case:</span>
                                                                                        <div className="sample-tc-block">
                                                                                            <div className="tc-row">
                                                                                                <span className="tc-tag">Input:</span>
                                                                                                <code>{q.testCases[0].input}</code>
                                                                                            </div>
                                                                                            <div className="tc-row">
                                                                                                <span className="tc-tag">Output:</span>
                                                                                                <code>{q.testCases[0].output}</code>
                                                                                            </div>
                                                                                        </div>
                                                                                    </div>
                                                                                )}

                                                                                <div className="dsa-action-footer">
                                                                                    <button 
                                                                                        type="button"
                                                                                        className="ide-btn launch-ide-lg"
                                                                                        onClick={() => onOpenIDE(q)}
                                                                                    >
                                                                                        <ZapIcon size={14} /> Open in Sarathi Cloud IDE
                                                                                    </button>
                                                                                </div>
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                )}

                                                                {/* Card Footer with Provenance & Discussions Link */}
                                                                <div className="track-item-footer">
                                                                    <span className="source-info">
                                                                        Source: <strong>{q.source || 'Reddit'}</strong>
                                                                    </span>
                                                                    <SourceList question={q} className="track-source-link" withPlatformClass />
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </>
            )}
        </div>
    );
}

export default Roadmap;