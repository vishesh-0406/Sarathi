import { useState } from 'react';
import { CompanyLogo } from './CompanyLogos';
import SourceList from './SourceList';
import EmptyState from './EmptyState';
import ReportedQuestionCard from './ReportedQuestionCard';
import { TopicShareBars } from './TopicTrends';
import {
    ArrowLeftIcon,
    ArrowRightIcon,
    CalendarIcon,
    ShuffleIcon,
    ChevronDownIcon,
    CheckIcon,
    SpinnerIcon,
    XIcon
} from './Icons';
import { API_BASE_URL } from '../config';
import { COMPANY_NAMES } from '../constants/companies';
import { APTITUDE_TOPIC_GROUPS } from '../constants/topics';
import { getOptions, isCorrectOption, normalizeOptionLetter } from '../utils/mcq';
import { getDetailLevelLabel, isMcq } from '../utils/questions';
import { useFetchJson } from '../hooks/useFetchJson';
import { useCompanyTrends } from '../hooks/useRealData';
import { useAuth } from '../context/AuthContext';
import './RealData.css';

const TOPICS = [
    { key: 'All', label: 'All aptitude', topics: null },
    ...APTITUDE_TOPIC_GROUPS
];

const COMPANIES_LIST = ['All', ...COMPANY_NAMES];

const EMPTY_LIST = [];

/** "Aptitude topics reported for {company} (last 24 months)" from the trends endpoint. */
function AptitudeTopicsPanel({ company }) {
    const { trends, loading, error } = useCompanyTrends(company);

    if (loading) {
        return (
            <section className="hiring-trends-card aptitude-trends-panel" aria-busy="true">
                <p className="hiring-trends-loading"><SpinnerIcon size={14} /> Loading {company} aptitude topics...</p>
            </section>
        );
    }
    if (error || !trends) return null; // the question list below still works without trends

    const totalReports = trends.totals?.reports || 0;
    const minReports = trends.minReportsForTrend || 3;
    const topics = trends.topicsByCategory?.Aptitude || [];

    return (
        <section className="hiring-trends-card aptitude-trends-panel" aria-labelledby="aptitude-topics-heading">
            <header className="hiring-trends-header">
                <h3 id="aptitude-topics-heading">Aptitude topics reported for {company} (last {trends.windowMonths || 24} months)</h3>
                <p>Based on {totalReports} real report{totalReports === 1 ? '' : 's'} from candidates on Reddit. Each share is the percentage of reports that mention the topic.</p>
            </header>
            {totalReports > 0 && totalReports < minReports && (
                <p className="hiring-trends-caution" role="note">
                    Only {totalReports} report{totalReports === 1 ? '' : 's'} so far — treat this as an early signal, not a pattern.
                </p>
            )}
            <TopicShareBars
                topics={topics}
                totalReports={totalReports}
                limit={10}
                emptyText={`No aptitude topics have been reported for ${company} in the last ${trends.windowMonths || 24} months.`}
            />
        </section>
    );
}

function Aptitude({ onBack }) {
    const { isAuthenticated, recordQuizAttempt } = useAuth();
    const [selectedTopic, setSelectedTopic] = useState('All');
    const [selectedCompany, setSelectedCompany] = useState('All');
    const [currentIndex, setCurrentIndex] = useState(0);

    // Selected answers for this session (MCQs only): { [questionId]: { selected: 'A', isCorrect: true } }
    const [userAnswers, setUserAnswers] = useState({});
    const [showExplanation, setShowExplanation] = useState(false);

    const params = new URLSearchParams({ category: 'Aptitude' });
    if (selectedCompany !== 'All') params.set('company', selectedCompany);
    const { data, loading, error } = useFetchJson(`${API_BASE_URL}/questions?${params.toString()}`);
    const allQuestions = Array.isArray(data) ? data : EMPTY_LIST;

    // Topic tabs group the pipeline's fixed aptitude topics (exact match on the question's topic)
    const activeGroup = TOPICS.find(t => t.key === selectedTopic);
    const questions = activeGroup?.topics
        ? allQuestions.filter(q => activeGroup.topics.includes(q.topic))
        : allQuestions;

    const currentQ = questions[currentIndex];
    const currentIsMcq = isMcq(currentQ);
    const mcqCount = questions.filter(isMcq).length;
    const reportedCount = questions.length - mcqCount;
    // Reported questions have no answer key, so the score only ever counts MCQs
    const score = Object.values(userAnswers).filter(a => a.isCorrect).length;

    // A new filter starts a new practice session: the score and answers only cover the current question set
    const resetSession = () => {
        setCurrentIndex(0);
        setShowExplanation(false);
        setUserAnswers({});
    };

    const handleTopicChange = (topic) => {
        if (topic === selectedTopic) return;
        setSelectedTopic(topic);
        resetSession();
    };

    const handleCompanyChange = (company) => {
        setSelectedCompany(company);
        resetSession();
    };

    const handleSelectOption = (optionLetter) => {
        if (!currentQ || !currentIsMcq || userAnswers[currentQ._id]) return; // Already answered or not a quiz

        const isCorrect = isCorrectOption(optionLetter, currentQ.correctOption);
        setUserAnswers(prev => ({
            ...prev,
            [currentQ._id]: {
                selected: optionLetter,
                isCorrect
            }
        }));

        if (isAuthenticated) {
            recordQuizAttempt(currentQ._id, optionLetter, isCorrect);
        }
    };

    const handlePrev = () => {
        setCurrentIndex(prev => Math.max(0, prev - 1));
        setShowExplanation(false);
    };

    const handleNext = () => {
        setCurrentIndex(prev => Math.min(questions.length - 1, prev + 1));
        setShowExplanation(false);
    };

    const handleRandom = () => {
        if (questions.length <= 1) return;
        let randomIndex;
        do {
            randomIndex = Math.floor(Math.random() * questions.length);
        } while (randomIndex === currentIndex);
        setCurrentIndex(randomIndex);
        setShowExplanation(false);
    };

    const currentAnswer = currentQ && currentIsMcq ? userAnswers[currentQ._id] : null;
    const answeredCount = Object.keys(userAnswers).length;

    const navBar = (
        <div className="aptitude-nav-bar">
            <button
                className="nav-btn prev-btn"
                onClick={handlePrev}
                disabled={currentIndex === 0}
            >
                <ArrowLeftIcon size={13} /> Previous
            </button>

            <button
                className="nav-btn random-btn"
                onClick={handleRandom}
                disabled={questions.length <= 1}
            >
                <ShuffleIcon size={14} /> Random question
            </button>

            <button
                className="nav-btn next-btn"
                onClick={handleNext}
                disabled={currentIndex >= questions.length - 1}
            >
                Next question <ArrowRightIcon size={13} />
            </button>
        </div>
    );

    return (
        <section id="aptitude-section" className="aptitude-section">
            <div className="section-header-row">
                {onBack && (
                    <button type="button" className="list-back-btn" onClick={onBack}>
                        <ArrowLeftIcon size={14} /> Back to home
                    </button>
                )}
                <div>
                    <h2>Aptitude questions from real tests</h2>
                    <p className="section-intro">
                        Aptitude questions that candidates reported in <strong>real interview experiences on Reddit</strong>, each linked to its post.
                        Most are reported without answer options, so they are shown as <strong>reported questions</strong> rather than scored quizzes.
                    </p>
                </div>
            </div>

            {/* Toolbar: topic segments and company filter */}
            <div className="aptitude-toolbar">
                <div className="topic-tabs-row" role="group" aria-label="Aptitude topic">
                    {TOPICS.map(t => (
                        <button
                            key={t.key}
                            type="button"
                            className={`topic-tab-btn ${selectedTopic === t.key ? 'active' : ''}`}
                            aria-pressed={selectedTopic === t.key}
                            onClick={() => handleTopicChange(t.key)}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>

                <div className="filter-group">
                    <label htmlFor="aptitude-company-filter" className="list-sr-only">Filter by company</label>
                    <select
                        id="aptitude-company-filter"
                        value={selectedCompany}
                        onChange={(e) => handleCompanyChange(e.target.value)}
                        className="filter-select"
                    >
                        {COMPANIES_LIST.map(c => (
                            <option key={c} value={c}>{c === 'All' ? 'All companies' : c}</option>
                        ))}
                    </select>
                </div>
            </div>

            {selectedCompany !== 'All' && <AptitudeTopicsPanel key={selectedCompany} company={selectedCompany} />}

            {/* Score (multiple-choice questions only) and reported-question count */}
            <div className="aptitude-score-bar">
                {mcqCount > 0 && (
                    <>
                        <div className="score-stat">
                            <span>Score</span>
                            <strong>{score}</strong>
                        </div>
                        <div className="score-stat">
                            <span>Multiple-choice answered</span>
                            <strong>{answeredCount} / {mcqCount}</strong>
                        </div>
                    </>
                )}
                <div className="score-stat">
                    <span>Reported questions (not scored)</span>
                    <strong>{loading ? '—' : reportedCount}</strong>
                </div>
                <div className="recency-pill">
                    <CalendarIcon size={13} /> From reviewed Reddit reports
                </div>
            </div>

            {/* Loading & Error */}
            {loading && <div className="loading-spinner"><SpinnerIcon size={16} /> Loading aptitude questions...</div>}
            {error && <div className="error-box">{error}</div>}

            {!loading && !error && allQuestions.length === 0 && (
                <EmptyState company={selectedCompany} what="real aptitude questions" />
            )}

            {!loading && !error && allQuestions.length > 0 && questions.length === 0 && (
                <div className="no-results-box">
                    No {activeGroup?.label || 'aptitude'} questions have been reported{selectedCompany !== 'All' ? ` for ${selectedCompany}` : ''} yet.
                </div>
            )}

            {/* Reported question (no answer options): shown as reported, never scored */}
            {!loading && !error && currentQ && !currentIsMcq && (
                <ReportedQuestionCard
                    question={currentQ}
                    headerRight={
                        <span className="progress-counter">
                            Question {currentIndex + 1} of {questions.length}
                        </span>
                    }
                >
                    {navBar}
                </ReportedQuestionCard>
            )}

            {/* Interactive multiple-choice card */}
            {!loading && !error && currentQ && currentIsMcq && (
                <div className="aptitude-card">
                    <div className="aptitude-card-header">
                        <div className="header-badges">
                            <span className="company-tag">
                                <CompanyLogo name={currentQ.company} size={16} /> {currentQ.company}
                            </span>
                            {currentQ.topic && <span className="topic-tag">{currentQ.topic}</span>}
                            {currentQ.round && <span className="round-tag">{currentQ.round}</span>}
                            {currentQ.year && <span className="round-tag">{currentQ.year}</span>}
                        </div>
                        <span className="progress-counter">
                            Question {currentIndex + 1} of {questions.length}
                        </span>
                    </div>

                    <h3 className="aptitude-title">{currentQ.title}</h3>

                    <div className="aptitude-statement">
                        <p>{currentQ.problemStatement}</p>
                    </div>

                    {getDetailLevelLabel(currentQ) && (
                        <p className="aptitude-detail-level">{getDetailLevelLabel(currentQ)}</p>
                    )}

                    {/* Multiple Choice Options Grid */}
                    <div className="options-grid">
                        {getOptions(currentQ).map(({ letter: optionLetter, text: cleanOptText }, idx) => {
                            const isSelected = currentAnswer?.selected === optionLetter;
                            const isCorrectOpt = isCorrectOption(optionLetter, currentQ.correctOption);

                            let optionClass = 'option-btn';
                            if (currentAnswer) {
                                if (isCorrectOpt) {
                                    optionClass += ' option-correct correct';
                                } else if (isSelected && !currentAnswer.isCorrect) {
                                    optionClass += ' option-wrong incorrect wrong';
                                } else {
                                    optionClass += ' option-disabled';
                                }
                            }

                            return (
                                <button
                                    key={idx}
                                    type="button"
                                    className={optionClass}
                                    onClick={() => handleSelectOption(optionLetter)}
                                    disabled={!!currentAnswer}
                                >
                                    <span className="option-letter">{optionLetter}</span>
                                    <span className="option-text">{cleanOptText}</span>
                                    {currentAnswer && isCorrectOpt && <span className="feedback-icon"><CheckIcon size={14} /></span>}
                                    {currentAnswer && isSelected && !currentAnswer.isCorrect && <span className="feedback-icon"><XIcon size={14} /></span>}
                                </button>
                            );
                        })}
                    </div>

                    {/* Post-Answer Feedback Bar */}
                    {currentAnswer && (
                        <div className={`result-banner ${currentAnswer.isCorrect ? 'banner-correct' : 'banner-wrong'}`}>
                            {currentAnswer.isCorrect ? (
                                <span><CheckIcon size={16} /> <strong>Correct!</strong> Well done.</span>
                            ) : (
                                <span><XIcon size={16} /> <strong>Incorrect.</strong> The correct answer is <strong>Option {normalizeOptionLetter(currentQ.correctOption) || currentQ.correctOption}</strong>.</span>
                            )}
                        </div>
                    )}

                    {/* Step-by-Step Explanation Accordion (only when an explanation exists) */}
                    {currentQ.explanation && (
                        <div className="explanation-section">
                            <button
                                type="button"
                                className="explanation-toggle-btn"
                                onClick={() => setShowExplanation(prev => !prev)}
                                aria-expanded={showExplanation}
                            >
                                <span>{showExplanation ? 'Hide solution' : 'View solution'}</span>
                                <span className={`explanation-chevron ${showExplanation ? 'open' : ''}`} aria-hidden="true"><ChevronDownIcon size={14} /></span>
                            </button>

                            {showExplanation && (
                                <div className="explanation-box">
                                    <h4>Solution</h4>
                                    <pre className="explanation-text">{currentQ.explanation}</pre>
                                </div>
                            )}
                        </div>
                    )}

                    {navBar}

                    {/* Card Footer with Source */}
                    <div className="card-footer">
                        <span className="source-info">Source: <strong>{currentQ.source || 'Reddit'}</strong></span>
                        <SourceList
                            question={currentQ}
                            className="source-link"
                            withPlatformClass
                        />
                    </div>
                </div>
            )}
        </section>
    );
}

export default Aptitude;
