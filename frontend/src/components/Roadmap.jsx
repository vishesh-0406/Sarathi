import { useMemo, useState } from 'react';
import { CompanyLogo } from './CompanyLogos';
import SourceList from './SourceList';
import HiringTrends from './HiringTrends';
import {
    ArrowLeftIcon,
    ZapIcon,
    LinkIcon,
    LockIcon,
    SparklesIcon,
    AptitudeIcon,
    DocumentIcon,
    ChevronDownIcon,
    DSAIcon,
    InterviewIcon,
    CheckIcon,
    XIcon,
    UndoIcon
} from './Icons';
import { API_BASE_URL } from '../config';
import { COMPANIES, PRODUCT_COMPANIES, SERVICE_COMPANIES, countQuestionsByCompany, sortCompaniesByCount } from '../constants/companies';
import { getOptions, isCorrectOption, normalizeOptionLetter } from '../utils/mcq';
import { ROUND_BUCKETS, getDetailLevelLabel, getRoundBucket, hasLeetCodeMatch, hasTestCases, isMcq, isReportedQuestion, sortGradableFirst } from '../utils/questions';
import { getLeetCodeUrl } from '../utils/source';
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
    const { data: allQuestionsData } = useFetchJson(`${API_BASE_URL}/questions`);
    const countsByCompany = countQuestionsByCompany(allQuestionsData);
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

    const filteredCompanyList = sortCompaniesByCount(
        ALL_COMPANIES.filter(c => {
            if (companyTypeFilter === 'all') return true;
            return c.type === companyTypeFilter;
        }),
        countsByCompany
    );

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
    const showAptitudeFilter = (roadmapData?.stats?.aptitudeCount || 0) > 0;

    // Group fragmented candidate-reported round labels into 4 clean display buckets, keeping raw round strings on each card
    const cleanRoundGroups = useMemo(() => {
        const buckets = new Map(ROUND_BUCKETS.map(name => [name, []]));
        const rawRounds = roadmapData?.rounds || roadmapData?.milestones || [];
        for (const r of rawRounds) {
            for (const q of (r.questions || [])) {
                const bucket = getRoundBucket(q);
                buckets.get(bucket)?.push(q);
            }
        }
        return ROUND_BUCKETS.map((bucketName, idx) => {
            const list = sortGradableFirst(buckets.get(bucketName) || []);
            const topicCounts = new Map();
            for (const q of list) {
                if (q.topic) topicCounts.set(q.topic, (topicCounts.get(q.topic) || 0) + 1);
            }
            const reportedTopics = [...topicCounts.entries()]
                .sort((a, b) => b[1] - a[1])
                .slice(0, 6)
                .map(([topic, count]) => ({ topic, count }));
            return {
                id: `bucket-${idx + 1}`,
                roundNumber: idx + 1,
                name: bucketName,
                description: list.length > 0
                    ? `${list.length} real reported question${list.length === 1 ? '' : 's'} grouped into ${bucketName}.`
                    : `No reported questions in ${bucketName} yet.`,
                reportedTopics,
                questions: list
            };
        });
    }, [roadmapData]);

    const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

    return (
        <div className="roadmap-page">
            {/* Page header */}
            <div className="roadmap-topbar">
                {onBack && (
                    <button type="button" className="back-btn" onClick={onBack}>
                        <ArrowLeftIcon size={14} /> Back to preparation
                    </button>
                )}
                <div className="roadmap-title-box">
                    <h1>Company preparation roadmap</h1>
                    <p>Each company's usual rounds, with hiring trends and questions from real interview experiences shared on Reddit.</p>
                </div>
            </div>

            {/* Company selector */}
            <section className="company-selection-card" aria-label="Choose a company">
                <div className="company-type-tabs">
                    <span className="filter-label" id="roadmap-type-filter-label">Company type</span>
                    <div className="roadmap-segmented" role="group" aria-labelledby="roadmap-type-filter-label">
                        <button
                            type="button"
                            className={`type-tab ${companyTypeFilter === 'all' ? 'active' : ''}`}
                            aria-pressed={companyTypeFilter === 'all'}
                            onClick={() => setCompanyTypeFilter('all')}
                        >
                            All <span className="seg-count">{ALL_COMPANIES.length}</span>
                        </button>
                        <button
                            type="button"
                            className={`type-tab ${companyTypeFilter === 'product' ? 'active' : ''}`}
                            aria-pressed={companyTypeFilter === 'product'}
                            onClick={() => setCompanyTypeFilter('product')}
                        >
                            Product-based <span className="seg-count">{PRODUCT_COMPANIES.length}</span>
                        </button>
                        <button
                            type="button"
                            className={`type-tab ${companyTypeFilter === 'service' ? 'active' : ''}`}
                            aria-pressed={companyTypeFilter === 'service'}
                            onClick={() => setCompanyTypeFilter('service')}
                        >
                            Service-based <span className="seg-count">{SERVICE_COMPANIES.length}</span>
                        </button>
                    </div>
                </div>

                <div className="company-chips-grid">
                    {filteredCompanyList.map(comp => {
                        const qCount = countsByCompany[comp.name.toLowerCase()] || 0;
                        const typeLabel = comp.type === 'product' ? 'Product' : 'Service';
                        return (
                            <button
                                type="button"
                                key={comp.name}
                                className={`company-chip ${selectedCompany === comp.name ? 'selected' : ''}`}
                                aria-pressed={selectedCompany === comp.name}
                                onClick={() => selectCompany(comp.name)}
                            >
                                <CompanyLogo name={comp.name} size={20} />
                                <span className="chip-text">
                                    <span className="chip-name">{comp.name}</span>
                                    <span className={`chip-badge ${comp.type}`}>
                                        {qCount > 0 ? `${typeLabel} · ${qCount}` : typeLabel}
                                    </span>
                                </span>
                            </button>
                        );
                    })}
                </div>
            </section>

            {loading && (
                <div className="roadmap-loading">
                    <div className="spinner"></div>
                    <p>Loading {selectedCompany} recruitment rounds...</p>
                </div>
            )}

            {error && (
                <div className="roadmap-error" role="alert">
                    <p>{error}</p>
                    <button type="button" onClick={reloadRoadmap}>Retry</button>
                </div>
            )}

            {!loading && !error && roadmapData && (
                <>
                    {/* Company overview */}
                    <section className="company-blueprint-card">
                        <div className="blueprint-header">
                            <div className="blueprint-identity">
                                <CompanyLogo name={roadmapData.company.name} size={44} className="blueprint-company-logo" />
                                <div className="blueprint-identity-text">
                                    <span className={`company-tier-tag ${roadmapData.company.type}`}>
                                        {roadmapData.company.type === 'product' ? 'Product company' : 'Service company'}
                                    </span>
                                    <h2>{roadmapData.company.name} placement roadmap</h2>
                                </div>
                            </div>

                            <dl className="blueprint-meta-stats">
                                <div className="meta-stat-pill">
                                    <dt>Questions</dt>
                                    <dd>{roadmapData.stats.totalQuestions}</dd>
                                </div>
                                <div className="meta-stat-pill">
                                    <dt>DSA</dt>
                                    <dd>{roadmapData.stats.dsaCount}</dd>
                                </div>
                                {showAptitudeFilter && (
                                    <div className="meta-stat-pill">
                                        <dt>Aptitude</dt>
                                        <dd>{roadmapData.stats.aptitudeCount}</dd>
                                    </div>
                                )}
                                <div className="meta-stat-pill">
                                    <dt>HR / CS</dt>
                                    <dd>{roadmapData.stats.interviewCount}</dd>
                                </div>
                                {roadmapData.stats.dsaCount > 0 && (
                                    <div className="meta-stat-pill" title="DSA questions without a close LeetCode equivalent">
                                        <dt>Without LeetCode equivalent</dt>
                                        <dd>{roadmapData.stats.novelCount}</dd>
                                    </div>
                                )}
                            </dl>
                        </div>

                        {/* Round layout (practice template) */}
                        <div className="hiring-pipeline-section">
                            <div className="roadmap-section-head">
                                <h3>Round layout</h3>
                                <span className="section-meta">{plural(rounds.length, 'round')}</span>
                            </div>
                            <p className="pipeline-note">
                                A general template for organising practice, not an official process: companies change
                                their rounds by year, role and campus. Each question is placed by the round its post reported.
                            </p>
                            <ol className="pipeline-steps">
                                {roadmapData.company.hiringProcess?.map((step, idx) => (
                                    <li key={idx} className="pipeline-step-card">
                                        <span className="step-indicator">{step.step}</span>
                                        <h4>{step.name}</h4>
                                        <p>{step.desc}</p>
                                    </li>
                                ))}
                            </ol>
                        </div>

                        {/* Most reported topics and difficulty mix */}
                        <div className="blueprint-footer">
                            <div className="focus-pillars-box">
                                <span className="box-title">Most reported topics</span>
                                <div className="pill-tags">
                                    {roadmapData.company.topReportedTopics?.length ? (
                                        roadmapData.company.topReportedTopics.map(({ topic, count }) => (
                                            <span key={topic} className="focus-tag">
                                                {topic} <span className="tag-count">{count}</span>
                                            </span>
                                        ))
                                    ) : (
                                        <span className="focus-tag empty">No real reports yet</span>
                                    )}
                                </div>
                            </div>

                            <div className="difficulty-distribution-box">
                                <span className="box-title">Difficulty mix</span>
                                <div className="diff-bar-container">
                                    <span className="diff-count easy">Easy <strong>{roadmapData.stats.difficulty.easy}</strong></span>
                                    <span className="diff-count medium">Medium <strong>{roadmapData.stats.difficulty.medium}</strong></span>
                                    <span className="diff-count hard">Hard <strong>{roadmapData.stats.difficulty.hard}</strong></span>
                                </div>
                            </div>
                        </div>
                    </section>

                    {/* Hiring trends from real reports (last 24 months) */}
                    <HiringTrends key={roadmapData.company.name} company={roadmapData.company.name} onOpenIDE={onOpenIDE} />

                    {/* Rounds: category filter and expand / collapse */}
                    <div className="roadmap-section-head rounds-head">
                        <h3>Rounds</h3>
                    </div>
                    <div className="milestone-controls-bar">
                        <div className="category-filter-group">
                            <span className="filter-title" id="roadmap-cat-filter-label">Filter questions</span>
                            <div className="roadmap-segmented" role="group" aria-labelledby="roadmap-cat-filter-label">
                                {(showAptitudeFilter ? ['All', 'DSA', 'Aptitude', 'Interview'] : ['All', 'DSA', 'Interview']).map(cat => (
                                    <button
                                        type="button"
                                        key={cat}
                                        className={`cat-btn ${activeCategoryFilter === cat ? 'active' : ''}`}
                                        aria-pressed={activeCategoryFilter === cat}
                                        onClick={() => setActiveCategoryFilter(cat)}
                                    >
                                        {cat}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="expand-controls">
                            <button
                                type="button"
                                onClick={() => setCollapsedRounds({})}
                            >
                                Expand all
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    const allCollapsed = {};
                                    cleanRoundGroups.forEach(r => { allCollapsed[r.roundNumber] = true; });
                                    setCollapsedRounds(allCollapsed);
                                }}
                            >
                                Collapse all
                            </button>
                        </div>
                    </div>

                    {/* Rounds timeline grouped into 4 clean display buckets */}
                    <ol className="milestones-timeline">
                        {cleanRoundGroups.map((roundItem) => {
                            const rNum = roundItem.roundNumber;
                            const isExpanded = !collapsedRounds[rNum];
                            const filteredQuestions = (roundItem.questions || []).filter(q => {
                                if (activeCategoryFilter === 'All') return true;
                                return q.category === activeCategoryFilter;
                            });

                            return (
                                <li key={roundItem.id} className={`milestone-container level-${rNum} ${isExpanded ? 'is-open' : ''}`}>
                                    <div className="milestone-rail">
                                        <span className="milestone-marker" title={`Round ${rNum}`}>{rNum}</span>
                                    </div>

                                    <div className="milestone-card">
                                        {/* Round header */}
                                        <div
                                            className="milestone-header-row"
                                            onClick={() => toggleRound(rNum)}
                                            onKeyDown={onActivateKey(() => toggleRound(rNum))}
                                            role="button"
                                            tabIndex={0}
                                            aria-expanded={isExpanded}
                                        >
                                            <div className="milestone-headings">
                                                <h3>{roundItem.name || roundItem.title}</h3>
                                                <p>{roundItem.description}</p>
                                                {roundItem.placementRule && (
                                                    <p className="milestone-placement-rule">{roundItem.placementRule}</p>
                                                )}
                                                {roundItem.reportedTopics?.length > 0 && (
                                                    <div className="milestone-focus-strip">
                                                        {roundItem.reportedTopics.map(({ topic, count }) => (
                                                            <span key={topic} className="focus-pill" title={`Reported ${count} time${count === 1 ? '' : 's'} in this round`}>
                                                                {topic} <span className="tag-count">{count}</span>
                                                            </span>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>

                                            <div className="milestone-actions-meta">
                                                <span className="q-count-badge">
                                                    {plural(filteredQuestions.length, 'question')}
                                                </span>
                                                <span className={`accordion-arrow ${isExpanded ? 'open' : ''}`} aria-hidden="true">
                                                    <ChevronDownIcon size={16} />
                                                </span>
                                            </div>
                                        </div>

                                        {/* Round questions */}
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
                                                            const seqNumber = String(idx + 1).padStart(2, '0');

                                                            return (
                                                                <article key={q._id} className={`roadmap-track-item ${isDetailOpen ? 'is-expanded' : ''}`}>
                                                                    {/* Tags */}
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
                                                                                    href={getLeetCodeUrl(matched)}
                                                                                    target="_blank"
                                                                                    rel="noopener noreferrer"
                                                                                    className="canonical-lc-link"
                                                                                    title="View canonical problem on LeetCode"
                                                                                >
                                                                                    <LinkIcon size={12} /> {matched.problemName}
                                                                                    {matched.isPremium && <span className="premium-lock"> <LockIcon size={12} /></span>}
                                                                                </a>
                                                                            ) : null}
                                                                        </div>

                                                                        <div className="track-badges-right">
                                                                            {q.category === 'DSA' && (hasTestCases(q) ? (
                                                                                <span className="gradable-badge" title="Includes official test cases for automated IDE grading">
                                                                                    IDE Gradable
                                                                                </span>
                                                                            ) : (
                                                                                <span className="no-leetcode-tag" title="No official test cases: practise with Run + self-review checklist">
                                                                                    Reported · Self-Review Mode
                                                                                </span>
                                                                            ))}
                                                                            {q.round && (
                                                                                <span className="round-tag" title="Exact round reported in post">
                                                                                    {q.round}
                                                                                </span>
                                                                            )}
                                                                            {q.year && <span className="round-tag">{q.year}</span>}
                                                                        </div>
                                                                    </div>

                                                                    {/* Title and statement */}
                                                                    <div className="track-title-row">
                                                                        <h4 className="track-problem-title">{q.title}</h4>
                                                                    </div>

                                                                    <p className="track-problem-snippet">
                                                                        {snippet(q.problemStatement || q.question)}
                                                                    </p>

                                                                    {/* Actions */}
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
                                                                                    aria-expanded={Boolean(isDetailOpen)}
                                                                                >
                                                                                    {isDetailOpen ? 'Hide problem' : 'View problem details'}
                                                                                    <ChevronDownIcon size={14} className="btn-chevron" />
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
                                                                                <AptitudeIcon size={14} />
                                                                                {reported
                                                                                    ? (isDetailOpen ? 'Hide question' : 'View reported question')
                                                                                    : (isDetailOpen ? 'Hide quiz' : 'Practice quiz')}
                                                                                <ChevronDownIcon size={14} className="btn-chevron" />
                                                                            </button>
                                                                        )}

                                                                        {q.category === 'Interview' && (
                                                                            <button
                                                                                type="button"
                                                                                className={`star-btn ${isDetailOpen ? 'active' : ''}`}
                                                                                onClick={() => toggleQuestionDetail(q._id)}
                                                                                aria-expanded={Boolean(isDetailOpen)}
                                                                            >
                                                                                <DocumentIcon size={14} />
                                                                                {interviewGuidance
                                                                                    ? (isDetailOpen ? 'Hide strategy' : 'View STAR strategy')
                                                                                    : (isDetailOpen ? 'Hide question' : 'View full question')}
                                                                                <ChevronDownIcon size={14} className="btn-chevron" />
                                                                            </button>
                                                                        )}
                                                                    </div>

                                                                    {/* Expanded detail */}
                                                                    {isDetailOpen && (
                                                                        <div className="track-stage-workspace">
                                                                            {/* Full statement */}
                                                                            <div className="workspace-statement">
                                                                                <span className="workspace-section-label">
                                                                                    {getDetailLevelLabel(q) || 'Full problem statement'}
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

                                                                            {/* Aptitude multiple choice */}
                                                                            {q.category === 'Aptitude' && isMcq(q) && (
                                                                                <div className="aptitude-quiz-console">
                                                                                    <div className="quiz-console-header">
                                                                                        <span className="quiz-header-label">
                                                                                            <AptitudeIcon size={14} /> Multiple choice
                                                                                        </span>
                                                                                        <span className="quiz-header-hint">
                                                                                            Select an option to check your answer straight away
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
                                                                                                                        <span className="opt-status-check">
                                                                                                                            <CheckIcon size={13} color="currentColor" /> Correct
                                                                                                                        </span>
                                                                                                                    )}
                                                                                                                    {userChoice && isSelected && !isOptCorrect && (
                                                                                                                        <span className="opt-status-cross">
                                                                                                                            <XIcon size={13} color="currentColor" /> Your choice
                                                                                                                        </span>
                                                                                                                    )}
                                                                                                                </button>
                                                                                                            );
                                                                                                        })}
                                                                                                    </div>

                                                                                                    {userChoice && (
                                                                                                        <div className={`quiz-feedback-banner ${isUserAnswerCorrect ? 'correct' : 'wrong'}`}>
                                                                                                            <div className="feedback-result-row">
                                                                                                                <span className="feedback-verdict">
                                                                                                                    {isUserAnswerCorrect
                                                                                                                        ? <><CheckIcon size={15} color="currentColor" /> Correct answer</>
                                                                                                                        : <><XIcon size={15} color="currentColor" /> Incorrect choice</>}
                                                                                                                </span>
                                                                                                                {!isUserAnswerCorrect && (
                                                                                                                    <span className="feedback-correct-answer">
                                                                                                                        Correct answer: option {correctLetter || q.correctOption}
                                                                                                                    </span>
                                                                                                                )}
                                                                                                                <button
                                                                                                                    type="button"
                                                                                                                    className="quiz-retry-btn"
                                                                                                                    onClick={() => handleSelectOption(q, null)}
                                                                                                                >
                                                                                                                    <UndoIcon size={13} /> Retry question
                                                                                                                </button>
                                                                                                            </div>
                                                                                                            {q.explanation && (
                                                                                                                <div className="quiz-math-explanation">
                                                                                                                    <span className="solution-heading">Step-by-step solution</span>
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

                                                                            {/* Interview STAR guidance */}
                                                                            {q.category === 'Interview' && interviewGuidance && (
                                                                                <div className="interview-star-console">
                                                                                    <div className="star-console-header">
                                                                                        <span className="star-console-label">
                                                                                            <SparklesIcon size={14} /> Suggested STAR strategy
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

                                                                            {/* DSA constraints and test cases */}
                                                                            {q.category === 'DSA' && (
                                                                                <div className="dsa-workspace-console">
                                                                                    {q.constraints && q.constraints.length > 0 && (
                                                                                        <div className="dsa-constraints-box">
                                                                                            <span className="workspace-section-label">Constraints</span>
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
                                                                                            <span className="workspace-section-label">Sample test case</span>
                                                                                            <div className="sample-tc-block">
                                                                                                <div className="tc-row">
                                                                                                    <span className="tc-tag">Input</span>
                                                                                                    <code>{q.testCases[0].input}</code>
                                                                                                </div>
                                                                                                <div className="tc-row">
                                                                                                    <span className="tc-tag">Output</span>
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
                                                                                            <ZapIcon size={14} /> Open in Sarathi IDE
                                                                                        </button>
                                                                                    </div>
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                    )}

                                                                    {/* Source */}
                                                                    <div className="track-item-footer">
                                                                        <SourceList question={q} className="track-source-link" withPlatformClass fallbackLabel={q.source || 'Reddit'} />
                                                                    </div>
                                                                </article>
                                                            );
                                                        })}
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </li>
                            );
                        })}
                    </ol>
                </>
            )}
        </div>
    );
}

export default Roadmap;
