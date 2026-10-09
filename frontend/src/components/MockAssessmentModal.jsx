import { useState, useEffect, useEffectEvent, useRef } from 'react';
import Editor from '@monaco-editor/react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { CompanyLogo } from './CompanyLogos';
import { generateLeetCodeTemplate } from '../utils/leetcodeTemplates';
import { getOptions } from '../utils/mcq';
import { onActivateKey } from '../utils/a11y';
import { API_BASE_URL } from '../config';
import { PythonIcon, JavaIcon, JavaScriptIcon, CppIcon } from './LanguageIcons';
import {
    TargetIcon,
    BrainIcon,
    CheckIcon,
    SpinnerIcon,
    PlayIcon,
    ArrowRightIcon,
    ArrowLeftIcon,
    SparklesIcon,
    UndoIcon,
    LeetCodeIcon
} from './Icons';
import './MockAssessmentModal.css';

const SUPPORTED_LANGUAGES = [
    { id: 'python', name: 'Python 3', icon: PythonIcon },
    { id: 'java', name: 'Java 17', icon: JavaIcon },
    { id: 'cpp', name: 'C++ 20', icon: CppIcon },
    { id: 'javascript', name: 'JavaScript (Node.js)', icon: JavaScriptIcon },
];

const DEFAULT_LANGUAGE = 'python';

const countWords = (text) => (text || '').trim().split(/\s+/).filter(Boolean).length;

function isCodeModifiedByUser(code, language, question) {
    if (!code || typeof code !== 'string') return false;
    const starter = question?.starterCode || generateLeetCodeTemplate(language || DEFAULT_LANGUAGE, question);
    const norm = (s) => (s || '').replace(/\r\n/g, '\n').replace(/\s+/g, ' ').trim();
    if (norm(code) === norm(starter)) return false;

    // Strip comments and standard function signature shells
    const stripped = code
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '')
        .replace(/#.*$/gm, '')
        .replace(/class\s+\w+[\s\S]*?:/g, '')
        .replace(/def\s+\w+\s*\([^)]*\)\s*(?:->\s*[^:]+)?:/g, '')
        .replace(/public\s+class\s+[\s\S]*?\{/g, '')
        .replace(/public\s+[\w<>[\]]+\s+\w+\s*\([^)]*\)\s*\{/g, '')
        .replace(/var\s+\w+\s*=\s*function\s*\([^)]*\)\s*\{/g, '')
        .replace(/\b(pass|return|return\s+0|return\s+false|return\s+true|return\s+null|return\s+nullptr|return\s+new\s+[\w[\]{}]+|return\s+\[\]|return\s+""|return\s+\{\})\s*;?/g, '')
        .replace(/[{}();\s]/g, '')
        .trim();

    return stripped.length >= 5;
}

function buildInitialAnswers(questions) {
    const initialAnswers = {};
    (questions || []).forEach(q => {
        initialAnswers[q._id] = {
            selectedOption: '',
            codeAnswer: q.starterCode || generateLeetCodeTemplate(DEFAULT_LANGUAGE, q),
            language: DEFAULT_LANGUAGE,
            responseText: '',
            hasUserWrittenCode: false
        };
    });
    return initialAnswers;
}

// A run case with no expected output is executed but not graded (server status 'Executed')
const caseOutcome = (c) => {
    if (!c) return null;
    if (c.passed) return 'passed';
    if (c.status === 'Executed' || (!c.error && !String(c.expected ?? '').trim())) return 'ungraded';
    return 'failed';
};

const formatTimer = (seconds) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
};

const readJson = async (res) => {
    try {
        return await res.json();
    } catch {
        return {};
    }
};

/**
 * Full-screen timed mock assessment. Rendered only while open (the parent mounts it per attempt),
 * so every mount starts a fresh server-side session.
 */
function MockAssessmentModal({
    company = 'Amazon',
    roundNumber = 1,
    roundTitle = 'Mock Assessment',
    isComprehensive = false,
    onClose,
    onSolveQuestion,
    onTestCompleted
}) {
    const { token } = useAuth();
    const { theme } = useTheme();
    const [attempt, setAttempt] = useState(0);
    const [loading, setLoading] = useState(Boolean(token));
    const [error, setError] = useState(token ? null : 'Please sign in to take a mock assessment.');
    // 'empty' when the company has no usable real questions yet (server 404), so the message is shown as an empty state
    const [errorKind, setErrorKind] = useState(null);
    const [testSession, setTestSession] = useState(null);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [answers, setAnswers] = useState({});
    const [deadline, setDeadline] = useState(null);
    const [now, setNow] = useState(0);
    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState(null);
    const [diagnosticReport, setDiagnosticReport] = useState(null);
    const [activeReviewTab, setActiveReviewTab] = useState('summary'); // 'summary' | 'diagnostics'

    // DSA IDE State
    const [selectedCaseIdx, setSelectedCaseIdx] = useState(0);
    const [runningCode, setRunningCode] = useState(false);
    const [codeRunResult, setCodeRunResult] = useState(null); // { questionId, data } | { questionId, error }
    const [mobileTab, setMobileTab] = useState('problem'); // 'problem' | 'ide'
    const editorRef = useRef(null);
    const startedKeyRef = useRef(null);
    const submittingRef = useRef(false);
    const autoSubmittedRef = useRef(false);

    // Start a server-side session for this attempt (the server remembers which questions were served)
    useEffect(() => {
        if (!token) return;
        const key = `${company}|${roundNumber}|${isComprehensive}|${attempt}`;
        // StrictMode re-runs effects: never start the same attempt twice, or the stored session could mismatch
        if (startedKeyRef.current === key) return;
        startedKeyRef.current = key;

        fetch(`${API_BASE_URL}/user/mock-test/start`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ company, roundNumber, isComprehensive })
        })
            .then(async (res) => {
                const data = await readJson(res);
                if (res.status === 404) {
                    const empty = new Error(data.message || `No real interview questions for ${company} yet, so a mock test can't be built.`);
                    empty.kind = 'empty';
                    throw empty;
                }
                if (!res.ok || !data.success || !data.testSession) {
                    throw new Error(data.message || 'Failed to start mock assessment');
                }
                if (!Array.isArray(data.testSession.questions) || data.testSession.questions.length === 0) {
                    const empty = new Error(`No real interview questions for ${company} yet, so a mock test can't be built.`);
                    empty.kind = 'empty';
                    throw empty;
                }
                return data.testSession;
            })
            .then((session) => {
                if (startedKeyRef.current !== key) return; // a newer attempt superseded this one
                const startedAt = Date.now();
                setTestSession(session);
                setAnswers(buildInitialAnswers(session.questions));
                setDeadline(startedAt + (session.durationMinutes || 30) * 60 * 1000);
                setNow(startedAt);
                setLoading(false);
            })
            .catch((err) => {
                if (startedKeyRef.current !== key) return;
                if (err.kind !== 'empty') console.error('Error starting test:', err);
                setErrorKind(err.kind || 'error');
                setError(err.message || 'Unable to load mock test questions');
                setLoading(false);
            });
    }, [token, company, roundNumber, isComprehensive, attempt]);

    // One ticking interval per session; the remaining time is always derived from the fixed deadline
    useEffect(() => {
        if (!deadline || diagnosticReport) return undefined;
        const interval = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(interval);
    }, [deadline, diagnosticReport]);

    const timeLeft = deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : 0;
    const timeUp = Boolean(deadline) && timeLeft === 0;

    const questions = testSession?.questions || [];
    const currentQ = questions[currentIndex];
    const totalQuestions = questions.length;
    const currentAnswer = currentQ ? answers[currentQ._id] : null;
    const selectedLanguage = currentAnswer?.language || DEFAULT_LANGUAGE;

    const updateAnswer = (qId, patch) => {
        setAnswers(prev => ({
            ...prev,
            [qId]: {
                ...prev[qId],
                ...patch
            }
        }));
    };

    const handleSubmitTest = async () => {
        if (!testSession || submittingRef.current || diagnosticReport) return;
        submittingRef.current = true;
        setSubmitting(true);
        setSubmitError(null);

        try {
            // Untouched boilerplate is sent as "no code written"
            const sanitizedAnswers = {};
            questions.forEach(q => {
                const ans = answers[q._id] || {};
                if (q.category === 'DSA') {
                    const liveCode = (q._id === currentQ?._id && editorRef.current)
                        ? editorRef.current.getValue()
                        : (ans.codeAnswer || '');
                    const hasRealCode = isCodeModifiedByUser(liveCode, ans.language || DEFAULT_LANGUAGE, q);
                    sanitizedAnswers[q._id] = {
                        codeAnswer: hasRealCode ? liveCode : '',
                        language: ans.language || DEFAULT_LANGUAGE,
                        hasUserWrittenCode: hasRealCode
                    };
                } else if (q.category === 'Aptitude') {
                    sanitizedAnswers[q._id] = { selectedOption: ans.selectedOption || '' };
                } else {
                    sanitizedAnswers[q._id] = { responseText: ans.responseText || '' };
                }
            });

            // The server grades the session it stored at /start and computes the time taken itself
            const res = await fetch(`${API_BASE_URL}/user/mock-test/submit`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ answers: sanitizedAnswers })
            });

            const data = await readJson(res);
            if (!res.ok || !data.success) {
                throw new Error(data.message || 'Failed to submit test');
            }

            setDiagnosticReport(data.report);
            if (onTestCompleted) {
                onTestCompleted(data.report);
            }
        } catch (err) {
            console.error('Error submitting test:', err);
            setSubmitError(`Failed to submit: ${err.message}`);
            submittingRef.current = false;
        } finally {
            setSubmitting(false);
        }
    };

    // Auto-submit exactly once when the countdown reaches zero
    const onTimeUp = useEffectEvent(() => {
        if (autoSubmittedRef.current) return;
        autoSubmittedRef.current = true;
        handleSubmitTest();
    });

    useEffect(() => {
        if (timeUp && !diagnosticReport) {
            onTimeUp();
        }
    }, [timeUp, diagnosticReport]);

    const handleExit = () => {
        const inProgress = testSession && !diagnosticReport;
        if (inProgress && !window.confirm('Exit this assessment? Your answers will be discarded and the test will not be graded.')) {
            return;
        }
        onClose();
    };

    const handleAnswerMCQ = (qId, optionKey) => {
        updateAnswer(qId, { selectedOption: optionKey });
    };

    const handleNavigateToQuestion = (targetIdx) => {
        if (targetIdx === currentIndex) return;
        setCurrentIndex(targetIdx);
        setSelectedCaseIdx(0);
        setCodeRunResult(null);
    };

    const handleCodeChange = (newCode) => {
        if (!currentQ) return;
        const code = newCode || '';
        updateAnswer(currentQ._id, {
            codeAnswer: code,
            hasUserWrittenCode: isCodeModifiedByUser(code, selectedLanguage, currentQ)
        });
    };

    // Language is remembered per question; switching loads that language's starter template
    const handleLanguageChange = (newLang) => {
        if (!currentQ || newLang === selectedLanguage) return;
        updateAnswer(currentQ._id, {
            codeAnswer: generateLeetCodeTemplate(newLang, currentQ),
            language: newLang,
            hasUserWrittenCode: false
        });
        setCodeRunResult(null);
    };

    const handleResetStarterCode = () => {
        if (!currentQ) return;
        const freshTempl = generateLeetCodeTemplate(selectedLanguage, currentQ);
        updateAnswer(currentQ._id, {
            codeAnswer: freshTempl,
            hasUserWrittenCode: false
        });
        if (editorRef.current) {
            editorRef.current.setValue(freshTempl);
        }
        setCodeRunResult(null);
    };

    const handleResponseChange = (qId, text) => {
        updateAnswer(qId, { responseText: text });
    };

    const sampleCases = Array.isArray(currentQ?.testCases) ? currentQ.testCases : [];

    // Run code against the question's sample test cases
    const handleRunCodeAgainstTestcases = async () => {
        if (!currentQ || runningCode || sampleCases.length === 0) return;
        const questionId = currentQ._id;

        if (!token) {
            setCodeRunResult({ questionId, error: 'Sign in to run code.' });
            return;
        }

        try {
            setRunningCode(true);
            const userCode = editorRef.current ? editorRef.current.getValue() : (currentAnswer?.codeAnswer || '');

            const res = await fetch(`${API_BASE_URL}/code/run-all`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    language: selectedLanguage,
                    code: userCode,
                    testCases: sampleCases.map(tc => ({ input: tc.input || '', output: tc.output || '' }))
                })
            });
            const data = await readJson(res);

            if (!res.ok) {
                const message = res.status === 401
                    ? 'Sign in to run code.'
                    : res.status === 429
                        ? (data.message || 'You are running code too quickly. Please wait a minute.')
                        : (data.message || `Execution service returned HTTP ${res.status}`);
                throw new Error(message);
            }

            setCodeRunResult({ questionId, data });
            const firstFail = (data.cases || []).findIndex(c => caseOutcome(c) === 'failed');
            setSelectedCaseIdx(firstFail === -1 ? 0 : firstFail);
        } catch (err) {
            console.error('Error running test code:', err);
            setCodeRunResult({ questionId, error: err.message });
        } finally {
            setRunningCode(false);
        }
    };

    const handleRetakeTest = () => {
        setDiagnosticReport(null);
        setTestSession(null);
        setCurrentIndex(0);
        setAnswers({});
        setDeadline(null);
        setCodeRunResult(null);
        setSubmitError(null);
        setActiveReviewTab('summary');
        setError(null);
        setErrorKind(null);
        setLoading(true);
        submittingRef.current = false;
        autoSubmittedRef.current = false;
        setAttempt(a => a + 1);
    };

    const isQuestionAnswered = (q) => {
        if (!q) return false;
        const a = answers[q._id];
        if (!a) return false;
        if (q.category === 'Aptitude') {
            return Boolean(a.selectedOption && a.selectedOption.trim());
        }
        if (q.category === 'DSA') {
            return Boolean(a.hasUserWrittenCode);
        }
        if (q.category === 'Interview') {
            return countWords(a.responseText) > 0;
        }
        return false;
    };

    const countAnswered = questions.filter(isQuestionAnswered).length;

    // Run results only belong to the question they were produced for
    const runForCurrent = codeRunResult && codeRunResult.questionId === currentQ?._id ? codeRunResult : null;
    const runCases = runForCurrent?.data?.cases || [];
    const selectedRunCase = runCases[selectedCaseIdx];
    const matched = currentQ?.matchedProblems?.[0];
    const interviewWords = countWords(currentAnswer?.responseText);

    return (
        <div className="assessment-arena-fullscreen" role="dialog" aria-modal="true" aria-label={`${company} mock assessment`}>
            {/* 1. TOP CONSOLE COMMAND BAR */}
            <header className="arena-top-bar">
                <div className="arena-top-left">
                    <div className="arena-brand">
                        <CompanyLogo name={company} size={26} />
                        <div className="arena-title-stack">
                            <div className="arena-title-line">
                                <h2 className="arena-test-name">
                                    {diagnosticReport ? 'Diagnostic Report Card' : testSession?.roundTitle || roundTitle}
                                </h2>
                                <span className={`arena-round-badge ${isComprehensive ? 'comp' : 'round'}`}>
                                    {isComprehensive ? 'Comprehensive Drive' : `Round ${roundNumber}`}
                                </span>
                            </div>
                            <span className="arena-subtitle">
                                {company} Recruitment Assessment Arena • {diagnosticReport ? 'Performance Analysis' : `${totalQuestions} Questions`}
                            </span>
                        </div>
                    </div>
                </div>

                {/* Question Navigator Ribbon (Horizontal Palette) */}
                {!diagnosticReport && testSession && (
                    <div className="arena-palette-ribbon">
                        {questions.map((q, idx) => {
                            const isDone = isQuestionAnswered(q);
                            const isCurrent = idx === currentIndex;
                            const typeIcon = q.category === 'DSA' ? '💻' : q.category === 'Aptitude' ? '🧠' : '💬';

                            return (
                                <button
                                    key={q._id}
                                    type="button"
                                    className={`palette-chip ${isCurrent ? 'active' : ''} ${isDone ? 'answered' : ''}`}
                                    onClick={() => handleNavigateToQuestion(idx)}
                                    title={`Q${idx + 1}: ${q.title} (${q.category})${isDone ? ' — answered' : ''}`}
                                    aria-current={isCurrent ? 'step' : undefined}
                                >
                                    <span className="palette-chip-icon">{typeIcon}</span>
                                    <span className="palette-chip-num">{idx + 1}</span>
                                    {isDone && <span className="palette-done-dot">✓</span>}
                                </button>
                            );
                        })}
                    </div>
                )}

                <div className="arena-top-right">
                    {!diagnosticReport && testSession && (
                        <>
                            <div className={`arena-timer-pill ${timeLeft < 300 ? 'urgent' : ''}`} role="timer" aria-label="Time remaining">
                                <span className="timer-symbol">⏱</span>
                                <span className="timer-countdown">{formatTimer(timeLeft)}</span>
                            </div>

                            <button
                                type="button"
                                className="arena-submit-btn"
                                onClick={handleSubmitTest}
                                disabled={submitting}
                            >
                                {submitting ? (
                                    <>
                                        <SpinnerIcon size={15} />
                                        <span>Grading...</span>
                                    </>
                                ) : (
                                    <>
                                        <CheckIcon size={15} />
                                        <span>Submit Test ({countAnswered}/{totalQuestions})</span>
                                    </>
                                )}
                            </button>
                        </>
                    )}

                    <button
                        type="button"
                        className="arena-exit-btn"
                        onClick={handleExit}
                        title="Exit Assessment"
                        aria-label="Exit assessment"
                    >
                        ✕
                    </button>
                </div>
            </header>

            {submitError && (
                <div className="arena-inline-error" role="alert">
                    <span>{submitError}</span>
                    {!diagnosticReport && (
                        <button type="button" onClick={handleSubmitTest} disabled={submitting}>
                            Retry Submit
                        </button>
                    )}
                </div>
            )}

            {/* 2. LOADING STATE */}
            {loading && (
                <div className="arena-loading-screen">
                    <SpinnerIcon size={40} />
                    <h3>Preparing your {company} assessment...</h3>
                    <p>Loading questions and sample test cases for {roundTitle}.</p>
                </div>
            )}

            {/* 3. ERROR STATE */}
            {error && !loading && (
                <div className="arena-error-screen" role={errorKind === 'empty' ? 'status' : 'alert'}>
                    <h3>{errorKind === 'empty' ? `No mock test for ${company} yet` : 'Unable to Initialize Assessment Console'}</h3>
                    <p>{error}</p>
                    {errorKind === 'empty' && (
                        <p>
                            Sarathi builds mock tests only from questions in real candidates' posts — check back after the next data update,
                            or pick a target company that has reports.
                        </p>
                    )}
                    <button type="button" className="arena-primary-btn" onClick={onClose}>
                        Return to Sankalp
                    </button>
                </div>
            )}

            {/* 4. ACTIVE ASSESSMENT WORKSPACE (TWO-PANE SPLIT) */}
            {!loading && !error && testSession && !diagnosticReport && currentQ && (
                <>
                    {/* Mobile Pane Switcher (Responsive for phones & tablets <= 768px) */}
                    <div className="arena-mobile-pane-switcher">
                        <button
                            type="button"
                            className={`mobile-switch-btn ${mobileTab === 'problem' ? 'active' : ''}`}
                            onClick={() => setMobileTab('problem')}
                        >
                            <span>📄 Problem Specs</span>
                        </button>
                        <button
                            type="button"
                            className={`mobile-switch-btn ${mobileTab === 'ide' ? 'active' : ''}`}
                            onClick={() => setMobileTab('ide')}
                        >
                            <span>{currentQ.category === 'DSA' ? '💻 Code Editor' : '✏️ Answer Console'}</span>
                        </button>
                    </div>

                    <main className={`arena-workspace mobile-view-${mobileTab}`}>
                    {/* A. LEFT PANEL: PROBLEM SPECIFICATIONS & CONSTRAINTS */}
                    <section className="arena-left-pane">
                        <div className="pane-header-meta">
                            <div className="pane-meta-tags">
                                <span className={`pane-tag diff-${currentQ.difficulty?.toLowerCase() || 'medium'}`}>
                                    {currentQ.difficulty || 'Medium'}
                                </span>
                                <span className="pane-tag category-tag">{currentQ.category}</span>
                                <span className="pane-tag topic-tag">{currentQ.topic || 'General'}</span>
                            </div>
                            <span className="pane-counter-label">
                                Question {currentIndex + 1} of {totalQuestions}
                            </span>
                        </div>

                        {/* Question Provenance & Origin Bar */}
                        <div className="pane-provenance-bar">
                            {currentQ.recollectionType && (
                                <span className={`arena-badge recollection-badge recollection-${currentQ.recollectionType}`}>
                                    {currentQ.recollectionType === 'original' && '🎯 Full question as reported'}
                                    {currentQ.recollectionType === 'constraint' && '⚡ Modified Constraints'}
                                    {currentQ.recollectionType === 'randomised' && '🧠 Summarised from the post'}
                                </span>
                            )}

                            {(!matched || currentQ.isNovel) ? (
                                <span className="arena-badge exclusive-badge" title="No close LeetCode equivalent was found for this question">
                                    <SparklesIcon size={12} /> No LeetCode equivalent
                                </span>
                            ) : (
                                <span className="arena-badge leetcode-badge" title={matched.problemName}>
                                    <LeetCodeIcon size={13} /> LeetCode: {matched.problemName}
                                    {typeof matched.similarityScore === 'number' && ` (${Math.round(matched.similarityScore * 100)}%)`}
                                </span>
                            )}

                            {currentQ.source && (
                                <span className="arena-badge source-badge" title="Question recollection source">
                                    Source: {currentQ.source}
                                </span>
                            )}
                        </div>

                        <div className="pane-scroll-body">
                            <h1 className="problem-primary-title">{currentQ.title}</h1>

                            <div className="problem-description-text">
                                {currentQ.problemStatement}
                            </div>

                            {currentQ.category === 'DSA' && currentQ.autoGraded === false && (
                                <p className="self-review-note">
                                    No verified test cases for this question, so it is not auto-graded and does not
                                    affect your score. Write your solution, then review it with the checklist in your report.
                                </p>
                            )}

                            {currentQ.constraints && currentQ.constraints.length > 0 && (
                                <div className="problem-section-block">
                                    <h4 className="section-block-title">Constraints</h4>
                                    <ul className="constraints-list">
                                        {currentQ.constraints.map((c, cIdx) => (
                                            <li key={cIdx}><code>{c}</code></li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                            {currentQ.category === 'DSA' && (
                                <div className="problem-section-block">
                                    <h4 className="section-block-title">Sample Testcases & Format</h4>
                                    {sampleCases.length === 0 ? (
                                        <p className="no-sample-cases-note">No sample test cases for this question. Try your code with inputs of your own.</p>
                                    ) : sampleCases.map((tc, tcIdx) => (
                                        <div key={tcIdx} className="sample-case-box">
                                            <span className="case-box-label">Example {tcIdx + 1}:</span>
                                            <div className="case-io-row">
                                                <span className="io-name">Input:</span>
                                                <code className="io-code">{tc.input || '(empty)'}</code>
                                            </div>
                                            <div className="case-io-row">
                                                <span className="io-name">Output:</span>
                                                <code className="io-code">{tc.output || '(not provided)'}</code>
                                            </div>
                                            {tc.explanation && (
                                                <div className="case-io-row">
                                                    <span className="io-name">Explanation:</span>
                                                    <span className="io-exp">{tc.explanation}</span>
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Bottom Navigation on Left Pane */}
                        <div className="pane-nav-footer">
                            <button
                                type="button"
                                className="arena-nav-btn prev-btn"
                                disabled={currentIndex === 0}
                                onClick={() => handleNavigateToQuestion(Math.max(0, currentIndex - 1))}
                            >
                                <ArrowLeftIcon size={14} />
                                <span>Previous</span>
                            </button>

                            <button
                                type="button"
                                className="arena-nav-btn mobile-jump-btn"
                                onClick={() => setMobileTab('ide')}
                            >
                                <span>{currentQ.category === 'DSA' ? 'Open Editor 💻' : 'Open Answer ✏️'}</span>
                            </button>

                            <button
                                type="button"
                                className="arena-nav-btn next-btn"
                                disabled={currentIndex === totalQuestions - 1}
                                onClick={() => handleNavigateToQuestion(Math.min(totalQuestions - 1, currentIndex + 1))}
                            >
                                <span>Next</span>
                                <ArrowRightIcon size={14} />
                            </button>
                        </div>
                    </section>

                    {/* B. RIGHT PANEL: CODE IDE OR QUIZ CONSOLE */}
                    <section className="arena-right-pane">
                        {/* MODE 1: DSA CODE IDE WITH MONACO EDITOR */}
                        {currentQ.category === 'DSA' && (
                            <div className="arena-ide-wrapper">
                                <div className="ide-toolbar">
                                    <div className="lang-picker-group">
                                        <span className="lang-picker-label">Language:</span>
                                        <div className="lang-buttons-row">
                                            {SUPPORTED_LANGUAGES.map(lang => {
                                                const IconComp = lang.icon;
                                                const isActive = selectedLanguage === lang.id;
                                                return (
                                                    <button
                                                        key={lang.id}
                                                        type="button"
                                                        className={`lang-select-pill ${isActive ? 'active' : ''}`}
                                                        onClick={() => handleLanguageChange(lang.id)}
                                                        aria-pressed={isActive}
                                                    >
                                                        <IconComp size={15} />
                                                        <span>{lang.name}</span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        className="reset-code-btn"
                                        onClick={handleResetStarterCode}
                                        title="Reset to fresh boilerplate template"
                                    >
                                        <UndoIcon size={13} />
                                        <span>Reset Boilerplate</span>
                                    </button>
                                </div>

                                <div className="monaco-host-container">
                                    <Editor
                                        key={`mock_dsa_${currentQ._id}_${selectedLanguage}`}
                                        height="100%"
                                        language={selectedLanguage}
                                        theme={theme === 'dark' ? 'vs-dark' : 'vs'}
                                        defaultValue={currentAnswer?.codeAnswer || generateLeetCodeTemplate(selectedLanguage, currentQ)}
                                        onChange={handleCodeChange}
                                        onMount={(editor) => {
                                            editorRef.current = editor;
                                            try {
                                                const model = editor.getModel();
                                                if (model) {
                                                    const lines = model.getLinesContent();
                                                    let targetLine = lines.findIndex(l => l.includes('pass') || l.includes('TODO') || l.includes('// Write') || l.includes('# Write') || l.includes('return')) + 1;
                                                    if (targetLine === 0) targetLine = Math.min(3, lines.length);
                                                    editor.setPosition({ lineNumber: targetLine, column: 999 });
                                                    editor.focus();
                                                }
                                            } catch {
                                                // Cursor placement is best-effort only
                                            }
                                        }}
                                        options={{
                                            fontSize: 13.5,
                                            fontFamily: "'JetBrains Mono', 'Fira Code', ui-monospace, Menlo, Consolas, monospace",
                                            minimap: { enabled: false },
                                            scrollBeyondLastLine: false,
                                            lineNumbers: 'on',
                                            roundedSelection: true,
                                            cursorBlinking: 'smooth',
                                            cursorSmoothCaretAnimation: 'on',
                                            cursorSurroundingLines: 3,
                                            autoClosingBrackets: 'always',
                                            autoClosingQuotes: 'always',
                                            fixedOverflowWidgets: true,
                                            automaticLayout: true,
                                            tabSize: 4,
                                            renderWhitespace: 'none',
                                            padding: { top: 12, bottom: 20 }
                                        }}
                                    />
                                </div>

                                {/* Bottom Testcase & Execution Console */}
                                <div className="ide-console-dock">
                                    <div className="console-tabs-strip">
                                        <div className="console-testcases-tabs">
                                            <span className="console-label">Testcase:</span>
                                            {sampleCases.map((_, idx) => {
                                                const outcome = caseOutcome(runCases[idx]);
                                                return (
                                                    <button
                                                        key={idx}
                                                        type="button"
                                                        className={`tc-tab-btn ${selectedCaseIdx === idx ? 'active' : ''} ${outcome || ''}`}
                                                        onClick={() => setSelectedCaseIdx(idx)}
                                                    >
                                                        {outcome === 'passed' && '✓ '}
                                                        {outcome === 'failed' && '✗ '}
                                                        {outcome === 'ungraded' && '○ '}
                                                        Case {idx + 1}
                                                    </button>
                                                );
                                            })}
                                            {sampleCases.length === 0 && <span className="console-label">none</span>}
                                        </div>

                                        <button
                                            type="button"
                                            className="run-testcase-btn"
                                            onClick={handleRunCodeAgainstTestcases}
                                            disabled={runningCode || sampleCases.length === 0}
                                            title={sampleCases.length === 0 ? 'This question has no sample test cases to run' : 'Run your code against the sample test cases'}
                                        >
                                            {runningCode ? (
                                                <>
                                                    <SpinnerIcon size={14} />
                                                    <span>Running...</span>
                                                </>
                                            ) : (
                                                <>
                                                    <PlayIcon size={13} />
                                                    <span>Run Code</span>
                                                </>
                                            )}
                                        </button>
                                    </div>

                                    <div className="console-output-pane">
                                        {runForCurrent?.error ? (
                                            <div className="run-results-viewer">
                                                <div className="result-status-header">
                                                    <span className="run-status-chip failed">Error</span>
                                                    <span className="run-time-meta">{runForCurrent.error}</span>
                                                </div>
                                            </div>
                                        ) : runForCurrent?.data ? (
                                            <div className="run-results-viewer">
                                                <div className="result-status-header">
                                                    <span className={`run-status-chip ${caseOutcome(selectedRunCase) || 'failed'}`}>
                                                        Case {selectedCaseIdx + 1}: {caseOutcome(selectedRunCase) === 'passed'
                                                            ? 'Passed'
                                                            : caseOutcome(selectedRunCase) === 'ungraded'
                                                                ? 'Executed (not checked)'
                                                                : (selectedRunCase?.status || 'Failed')}
                                                    </span>
                                                    <span className="run-time-meta">
                                                        {runForCurrent.data.passedCount ?? runCases.filter(c => c.passed).length} / {runCases.length} sample cases passed
                                                        {typeof selectedRunCase?.duration === 'number' && ` • Runtime: ${selectedRunCase.duration} ms`}
                                                    </span>
                                                </div>

                                                {selectedRunCase?.error && (
                                                    <pre className="io-col-body fail" style={{ marginBottom: '0.6rem', maxHeight: '90px' }}>{selectedRunCase.error}</pre>
                                                )}

                                                <div className="result-io-grid">
                                                    <div className="io-col">
                                                        <span className="io-col-title">Sample Input:</span>
                                                        <pre className="io-col-body">{sampleCases[selectedCaseIdx]?.input || '(empty)'}</pre>
                                                    </div>
                                                    <div className="io-col">
                                                        <span className="io-col-title">Expected:</span>
                                                        <pre className="io-col-body">{selectedRunCase?.expected || sampleCases[selectedCaseIdx]?.output || '(not provided)'}</pre>
                                                    </div>
                                                    <div className="io-col">
                                                        <span className="io-col-title">Your Output:</span>
                                                        <pre className={`io-col-body ${caseOutcome(selectedRunCase) === 'passed' ? 'actual' : caseOutcome(selectedRunCase) === 'failed' ? 'fail' : 'neutral'}`}>
                                                            {selectedRunCase ? (selectedRunCase.output || '(empty output)') : '(not run)'}
                                                        </pre>
                                                    </div>
                                                </div>
                                            </div>
                                        ) : sampleCases.length > 0 ? (
                                            <div className="case-preview-viewer">
                                                <div className="case-row">
                                                    <span className="case-key">Input:</span>
                                                    <code className="case-val">{sampleCases[selectedCaseIdx]?.input || '(empty)'}</code>
                                                </div>
                                                <div className="case-row">
                                                    <span className="case-key">Expected Output:</span>
                                                    <code className="case-val">{sampleCases[selectedCaseIdx]?.output || '(not provided)'}</code>
                                                </div>
                                            </div>
                                        ) : (
                                            <p className="no-sample-cases-note">No sample test cases for this question.</p>
                                        )}
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* MODE 2: APTITUDE / MCQ INTERFACE */}
                        {currentQ.category === 'Aptitude' && (
                            <div className="arena-mcq-wrapper">
                                <div className="mcq-console-header">
                                    <h3 id="mcq-prompt-heading">Select Correct Option</h3>
                                    <p>Select one of the options below. Your choice is automatically recorded into your assessment.</p>
                                </div>

                                <div className="mcq-options-grid" role="radiogroup" aria-labelledby="mcq-prompt-heading">
                                    {getOptions(currentQ).map(({ letter, text }, optIdx) => {
                                        const isSelected = currentAnswer?.selectedOption === letter;

                                        return (
                                            <div
                                                key={optIdx}
                                                className={`mcq-card-option ${isSelected ? 'selected' : ''}`}
                                                onClick={() => handleAnswerMCQ(currentQ._id, letter)}
                                                onKeyDown={onActivateKey(() => handleAnswerMCQ(currentQ._id, letter))}
                                                role="radio"
                                                aria-checked={isSelected}
                                                tabIndex={0}
                                            >
                                                <div className="mcq-radio-circle">
                                                    <span className="mcq-letter-label">{letter}</span>
                                                    {isSelected && <div className="radio-dot" />}
                                                </div>
                                                <div className="mcq-text-content">
                                                    <span className="mcq-opt-text">{text}</span>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>

                                {currentAnswer?.selectedOption && (
                                    <div className="mcq-selection-confirmed">
                                        <CheckIcon size={14} />
                                        <span>Option <strong>{currentAnswer.selectedOption}</strong> registered for Question {currentIndex + 1}.</span>
                                        <button
                                            type="button"
                                            className="clear-choice-btn"
                                            onClick={() => handleAnswerMCQ(currentQ._id, '')}
                                        >
                                            Clear Selection
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* MODE 3: INTERVIEW ANSWER (self-reviewed against a checklist for the topic) */}
                        {currentQ.category === 'Interview' && (
                            <div className="arena-star-wrapper">
                                <div className="star-console-header">
                                    <div className="star-header-left">
                                        <span className="star-framework-tag">{currentQ.answerGuide?.label || 'Answer checklist'}</span>
                                        <h4>Your Answer</h4>
                                    </div>
                                    <span className="star-word-counter">
                                        {interviewWords} word{interviewWords === 1 ? '' : 's'}
                                    </span>
                                </div>

                                {currentQ.answerGuide?.points?.length > 0 && (
                                    <ul className="star-guidance-strip">
                                        {currentQ.answerGuide.points.map(point => (
                                            <li key={point} className="star-pillar">{point}</li>
                                        ))}
                                    </ul>
                                )}

                                <textarea
                                    className="star-response-editor"
                                    rows={14}
                                    aria-label="Your interview answer"
                                    placeholder="Write your answer as you would say it in the interview."
                                    value={currentAnswer?.responseText || ''}
                                    onChange={e => handleResponseChange(currentQ._id, e.target.value)}
                                />
                                <p className="star-min-words-hint">
                                    Not auto-graded: Sarathi has no model answer for interview questions. After submitting,
                                    compare your answer with the checklist above.
                                </p>
                            </div>
                        )}
                    </section>
                </main>
                </>
            )}

            {/* 5. POST-SUBMISSION DIAGNOSTIC REPORT CARD */}
            {diagnosticReport && (
                <div className="arena-report-container">
                    <div className="report-content-max">
                        {/* Score Hero Banner */}
                        <div className={`report-score-hero ${diagnosticReport.passed ? 'passed' : 'needs-work'}`}>
                            <div className="score-meter-wrap">
                                <div className="score-circle">
                                    <span className="score-number">
                                        {diagnosticReport.score === null ? '—' : `${diagnosticReport.score}%`}
                                    </span>
                                    <span className="score-label">Graded</span>
                                </div>
                            </div>

                            <div className="score-details">
                                <div className="verdict-tag">
                                    {diagnosticReport.passed
                                        ? '✅ PASSED THIS PRACTICE TEST'
                                        : diagnosticReport.score === null ? '📝 SELF-REVIEW' : '⚠️ MORE PRACTICE NEEDED'}
                                </div>
                                <h3 className="verdict-headline">{diagnosticReport.verdict}</h3>
                                <p className="verdict-sub">
                                    {company} • {diagnosticReport.roundTitle} • {diagnosticReport.correctCount} of {diagnosticReport.gradedCount} auto-graded correct
                                    {diagnosticReport.selfReviewCount > 0 && ` • ${diagnosticReport.selfReviewCount} to self-review`}
                                </p>
                                <p className="verdict-sub">
                                    A practice result on reported questions, not a prediction of the real round.
                                </p>
                            </div>
                        </div>

                        {/* Tab Switcher */}
                        <div className="report-tabs-bar">
                            <button
                                type="button"
                                className={`report-tab ${activeReviewTab === 'summary' ? 'active' : ''}`}
                                onClick={() => setActiveReviewTab('summary')}
                            >
                                <BrainIcon size={15} />
                                <span>Strong & Weak Zones Radar</span>
                            </button>
                            <button
                                type="button"
                                className={`report-tab ${activeReviewTab === 'diagnostics' ? 'active' : ''}`}
                                onClick={() => setActiveReviewTab('diagnostics')}
                            >
                                <TargetIcon size={15} />
                                <span>Detailed Question Solutions ({diagnosticReport.questionDiagnostics?.length || 0})</span>
                            </button>
                        </div>

                        {/* TAB 1: SUMMARY (STRONG & WEAK ZONES) */}
                        {activeReviewTab === 'summary' && (
                            <div className="report-tab-pane">
                                <div className="zones-grid">
                                    <div className="zone-card strong-zone-card">
                                        <div className="zone-card-header">
                                            <span className="zone-icon">🟢</span>
                                            <h4>Demonstrated Strong Zones</h4>
                                        </div>
                                        <p className="zone-sub">Topics where you got at least 70% of the auto-graded questions right.</p>
                                        <div className="zone-chips-wrap">
                                            {diagnosticReport.strongZones && diagnosticReport.strongZones.length > 0 ? (
                                                diagnosticReport.strongZones.map((sz, idx) => (
                                                    <span key={idx} className="zone-chip strong-chip">
                                                        ✓ {sz}
                                                    </span>
                                                ))
                                            ) : (
                                                <span className="zone-empty-text">Continue practicing to solidify strong zones.</span>
                                            )}
                                        </div>
                                    </div>

                                    <div className="zone-card weak-zone-card">
                                        <div className="zone-card-header">
                                            <span className="zone-icon">🔴</span>
                                            <h4>Vulnerable / Weak Zones</h4>
                                        </div>
                                        <p className="zone-sub">High-priority areas requiring immediate remediation.</p>
                                        <div className="zone-chips-wrap">
                                            {diagnosticReport.weakZones && diagnosticReport.weakZones.length > 0 ? (
                                                diagnosticReport.weakZones.map((wz, idx) => (
                                                    <span key={idx} className="zone-chip weak-chip">
                                                        ⚠ {wz}
                                                    </span>
                                                ))
                                            ) : (
                                                <span className="zone-empty-text">No critical weak zones identified in this test.</span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {diagnosticReport.remediationQuestions && diagnosticReport.remediationQuestions.length > 0 && (
                                    <div className="remediation-section">
                                        <div className="remediation-header">
                                            <SparklesIcon size={16} />
                                            <h4>Targeted Practice Recommendations to Plug Weak Zones</h4>
                                        </div>
                                        <div className="remediation-list">
                                            {diagnosticReport.remediationQuestions.map(rq => (
                                                <div key={rq._id} className="remediation-item">
                                                    <div className="rem-left">
                                                        <span className={`diff-pill ${rq.difficulty?.toLowerCase() || 'medium'}`}>
                                                            {rq.difficulty || 'Medium'}
                                                        </span>
                                                        <span className="rem-title">{rq.title}</span>
                                                        <span className="rem-topic">{rq.topic}</span>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        className="rem-solve-btn"
                                                        onClick={() => {
                                                            onClose();
                                                            if (onSolveQuestion) onSolveQuestion(rq);
                                                        }}
                                                    >
                                                        <PlayIcon size={12} />
                                                        <span>Practice in IDE</span>
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* TAB 2: DETAILED QUESTION DIAGNOSTICS */}
                        {activeReviewTab === 'diagnostics' && (
                            <div className="report-tab-pane">
                                <div className="diagnostics-list">
                                    {(diagnosticReport.questionDiagnostics || []).map((qd, qIdx) => (
                                        <div key={qd.questionId || qIdx} className={`diag-item ${qd.graded === false ? 'self-review' : qd.isCorrect ? 'correct' : 'incorrect'}`}>
                                            <div className="diag-item-head">
                                                <div className="diag-title-row">
                                                    <span className={`diag-status-badge ${qd.graded === false ? 'is-self-review' : qd.isCorrect ? 'is-correct' : 'is-wrong'}`}>
                                                        {qd.graded === false ? '📝 Self-review' : qd.isCorrect ? '✓ Correct' : '✗ Incorrect'}
                                                    </span>
                                                    <h5 className="diag-q-title">Q{qIdx + 1}: {qd.title}</h5>
                                                </div>
                                                <div className="diag-meta-tags">
                                                    <span className="diag-meta-tag">{qd.category}</span>
                                                    <span className="diag-meta-tag">{qd.topic}</span>
                                                    {qd.recollectionType && (
                                                        <span className={`arena-badge recollection-badge recollection-${qd.recollectionType}`}>
                                                            {qd.recollectionType === 'original' && '🎯 Full question as reported'}
                                                            {qd.recollectionType === 'constraint' && '⚡ Modified Constraints'}
                                                            {qd.recollectionType === 'randomised' && '🧠 Summarised from the post'}
                                                        </span>
                                                    )}
                                                    {(!qd.matchedProblems || qd.matchedProblems.length === 0 || qd.isNovel) ? (
                                                        <span className="arena-badge exclusive-badge">
                                                            <SparklesIcon size={11} /> No LeetCode equivalent
                                                        </span>
                                                    ) : (
                                                        <span className="arena-badge leetcode-badge">
                                                            <LeetCodeIcon size={12} /> LeetCode: {qd.matchedProblems[0]?.problemName}
                                                        </span>
                                                    )}
                                                    {qd.source && (
                                                        <span className="arena-badge source-badge">
                                                            Source: {qd.source}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="diag-answers-box">
                                                <div className="diag-ans-row">
                                                    <span className="ans-label">Your Submission:</span>
                                                    <span className="ans-val user-val">{qd.userAnswer || 'Not answered'}</span>
                                                </div>
                                                {qd.correctOption && (
                                                    <div className="diag-ans-row">
                                                        <span className="ans-label">{qd.category === 'DSA' ? 'To pass:' : 'Correct Option:'}</span>
                                                        <span className="ans-val correct-val">{qd.correctOption}</span>
                                                    </div>
                                                )}
                                            </div>

                                            {qd.answerGuide && (
                                                <div className="diag-explanation">
                                                    <span className="exp-label">{qd.answerGuide.label}: does your answer cover these?</span>
                                                    <ul className="diag-guide-list">
                                                        {qd.answerGuide.points.map(point => <li key={point}>{point}</li>)}
                                                    </ul>
                                                    <p className="exp-text">A general checklist, not the company's model answer.</p>
                                                </div>
                                            )}

                                            {qd.explanation && (
                                                <div className="diag-explanation">
                                                    <span className="exp-label">Explanation:</span>
                                                    <p className="exp-text">{qd.explanation}</p>
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Report Footer Actions */}
                        <div className="mock-report-footer">
                            <button
                                type="button"
                                className="report-retake-btn"
                                onClick={handleRetakeTest}
                            >
                                <SparklesIcon size={14} />
                                <span>Retake Test (Generate New Questions)</span>
                            </button>
                            <button
                                type="button"
                                className="report-done-btn"
                                onClick={onClose}
                            >
                                <span>Save Report & Return to Sankalp</span>
                                <ArrowRightIcon size={14} />
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default MockAssessmentModal;
