import { useState, useEffect, useEffectEvent, useRef } from 'react';
import { createPortal } from 'react-dom';
import Editor from '@monaco-editor/react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { CompanyLogo } from './CompanyLogos';
import SourceList from './SourceList';
import { generateLeetCodeTemplate } from '../utils/leetcodeTemplates';
import { getOptions } from '../utils/mcq';
import { getLeetCodeUrl } from '../utils/source';
import { onActivateKey } from '../utils/a11y';
import { API_BASE_URL } from '../config';
import { PythonIcon, JavaIcon, JavaScriptIcon, CppIcon } from './LanguageIcons';
import {
    CheckIcon,
    XIcon,
    ClockIcon,
    SpinnerIcon,
    PlayIcon,
    ArrowRightIcon,
    ArrowLeftIcon,
    UndoIcon,
    LeetCodeIcon,
    DSAIcon,
    AptitudeIcon,
    ChatIcon,
    ExternalLinkIcon
} from './Icons';
import { defineEditorThemes, editorThemeFor } from '../utils/editorThemes';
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
                    testCases: sampleCases.map(tc => ({ input: tc.input || '', output: tc.output || '', anyOrder: Boolean(tc.anyOrder) }))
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


    const reportState = diagnosticReport
        ? (diagnosticReport.passed ? 'passed' : diagnosticReport.score === null ? 'self-review' : 'needs-work')
        : null;

    // Portalled to <body> so no transformed ancestor (page enter animations) can trap the fixed layout
    return createPortal(
        <div className="mt-root" role="dialog" aria-modal="true" aria-label={`${company} mock assessment`}>
            <header className="mt-header">
                <div className="mt-header-left">
                    <CompanyLogo name={company} size={24} />
                    <div className="mt-title-stack">
                        <div className="mt-title-line">
                            <h2 className="mt-title">
                                {diagnosticReport ? 'Report' : testSession?.roundTitle || roundTitle}
                            </h2>
                            <span className="mt-round-badge">
                                {isComprehensive ? 'Comprehensive drive' : `Round ${roundNumber}`}
                            </span>
                        </div>
                        <span className="mt-subtitle">
                            {company} mock test · {diagnosticReport ? 'Results' : `${totalQuestions} questions`}
                        </span>
                    </div>
                </div>

                {/* Question navigator */}
                {!diagnosticReport && testSession && (
                    <nav className="mt-qnav" aria-label="Questions">
                        <div className="mt-qnav-track">
                            {questions.map((q, idx) => {
                                const isDone = isQuestionAnswered(q);
                                const isCurrent = idx === currentIndex;
                                const TypeIcon = q.category === 'DSA' ? DSAIcon : q.category === 'Aptitude' ? AptitudeIcon : ChatIcon;

                                return (
                                    <button
                                        key={q._id}
                                        type="button"
                                        className={`mt-qnav-chip ${isCurrent ? 'is-current' : ''} ${isDone ? 'is-answered' : ''}`}
                                        onClick={() => handleNavigateToQuestion(idx)}
                                        title={`Q${idx + 1}: ${q.title} (${q.category})${isDone ? ' — answered' : ''}`}
                                        aria-current={isCurrent ? 'step' : undefined}
                                    >
                                        <span className="mt-qnav-type" aria-hidden="true"><TypeIcon size={12} /></span>
                                        <span className="mt-qnav-num">{idx + 1}</span>
                                        {isDone && <span className="mt-qnav-done" aria-hidden="true" />}
                                    </button>
                                );
                            })}
                        </div>
                    </nav>
                )}

                <div className="mt-header-right">
                    {!diagnosticReport && testSession && (
                        <>
                            <div className={`mt-timer ${timeLeft < 300 ? 'is-urgent' : ''}`} role="timer" aria-label="Time remaining">
                                <ClockIcon size={14} />
                                <span className="mt-timer-value">{formatTimer(timeLeft)}</span>
                            </div>

                            <button
                                type="button"
                                className="mt-btn mt-btn-primary mt-submit-btn"
                                onClick={handleSubmitTest}
                                disabled={submitting}
                            >
                                {submitting ? (
                                    <>
                                        <SpinnerIcon size={14} />
                                        <span>Grading…</span>
                                    </>
                                ) : (
                                    <span>
                                        Submit<span className="mt-hide-sm"> test</span>{' '}
                                        <span className="mt-submit-count">({countAnswered}/{totalQuestions})</span>
                                    </span>
                                )}
                            </button>
                        </>
                    )}

                    <button
                        type="button"
                        className="mt-icon-btn"
                        onClick={handleExit}
                        title="Exit assessment"
                        aria-label="Exit assessment"
                    >
                        <XIcon size={16} color="currentColor" />
                    </button>
                </div>
            </header>

            {submitError && (
                <div className="mt-inline-error" role="alert">
                    <span>{submitError}</span>
                    {!diagnosticReport && (
                        <button type="button" className="mt-btn mt-btn-danger mt-btn-sm" onClick={handleSubmitTest} disabled={submitting}>
                            Retry submit
                        </button>
                    )}
                </div>
            )}

            {/* Loading */}
            {loading && (
                <div className="mt-state-screen">
                    <span className="mt-state-icon"><SpinnerIcon size={20} /></span>
                    <h3>Preparing your {company} mock test…</h3>
                    <p>Loading questions and sample test cases for {roundTitle}.</p>
                </div>
            )}

            {/* Error or no questions */}
            {error && !loading && (
                <div className="mt-state-screen" role={errorKind === 'empty' ? 'status' : 'alert'}>
                    <h3>{errorKind === 'empty' ? `No mock test for ${company} yet` : 'Could not start the mock test'}</h3>
                    <p>{error}</p>
                    {errorKind === 'empty' && (
                        <p>
                            Sarathi builds mock tests only from questions in real candidates' posts — check back after the next data update,
                            or pick a target company that has reports.
                        </p>
                    )}
                    <button type="button" className="mt-btn mt-btn-primary" onClick={onClose}>
                        Return to Sankalp
                    </button>
                </div>
            )}

            {/* Test in progress: question on the left, answer on the right */}
            {!loading && !error && testSession && !diagnosticReport && currentQ && (
                <>
                    {/* Phone and tablet: one pane at a time */}
                    <div className="mt-pane-switch" role="group" aria-label="Show">
                        <button
                            type="button"
                            className={`mt-pane-switch-btn ${mobileTab === 'problem' ? 'is-active' : ''}`}
                            onClick={() => setMobileTab('problem')}
                            aria-pressed={mobileTab === 'problem'}
                        >
                            Question
                        </button>
                        <button
                            type="button"
                            className={`mt-pane-switch-btn ${mobileTab === 'ide' ? 'is-active' : ''}`}
                            onClick={() => setMobileTab('ide')}
                            aria-pressed={mobileTab === 'ide'}
                        >
                            {currentQ.category === 'DSA' ? 'Code editor' : 'Your answer'}
                        </button>
                    </div>

                    <main className={`mt-workspace mobile-view-${mobileTab}`}>
                        {/* Left: the question */}
                        <section className="mt-left-pane" aria-label="Question">
                            <div className="mt-pane-meta">
                                <div className="mt-tag-row">
                                    <span className={`mt-tag mt-diff-${currentQ.difficulty?.toLowerCase() || 'medium'}`}>
                                        {currentQ.difficulty || 'Medium'}
                                    </span>
                                    <span className="mt-tag">{currentQ.category}</span>
                                    <span className="mt-tag">{currentQ.topic || 'General'}</span>
                                </div>
                                <span className="mt-pane-counter">
                                    Question {currentIndex + 1} of {totalQuestions}
                                </span>
                            </div>

                            <div className="mt-pane-scroll" key={currentQ._id}>
                                {/* Where the question comes from */}
                                <div className="mt-provenance">
                                    {currentQ.recollectionType && (
                                        <span className={`mt-tag mt-recollection-${currentQ.recollectionType}`}>
                                            {currentQ.recollectionType === 'original' && 'Full question as reported'}
                                            {currentQ.recollectionType === 'constraint' && 'Modified constraints'}
                                            {currentQ.recollectionType === 'randomised' && 'Summarised from the post'}
                                        </span>
                                    )}

                                    {(() => {
                                        const matchedUrl = getLeetCodeUrl(matched);
                                        if (!matched || currentQ.isNovel) {
                                            return (
                                                <span className="mt-tag mt-tag-quiet" title="No close LeetCode equivalent was found for this question">
                                                    No LeetCode equivalent
                                                </span>
                                            );
                                        }
                                        if (matchedUrl) {
                                            return (
                                                <a
                                                    href={matchedUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="mt-tag mt-tag-leetcode mt-clickable-badge"
                                                    title={`Open ${matched.problemName} on LeetCode`}
                                                >
                                                    <LeetCodeIcon size={12} />
                                                    <span className="mt-tag-text">
                                                        LeetCode: {matched.problemName}
                                                        {typeof matched.similarityScore === 'number' && ` (${Math.round(matched.similarityScore * 100)}%)`}
                                                    </span>
                                                    <ExternalLinkIcon size={11} />
                                                </a>
                                            );
                                        }
                                        return (
                                            <span className="mt-tag mt-tag-leetcode" title={matched.problemName}>
                                                <LeetCodeIcon size={12} />
                                                <span className="mt-tag-text">
                                                    LeetCode: {matched.problemName}
                                                    {typeof matched.similarityScore === 'number' && ` (${Math.round(matched.similarityScore * 100)}%)`}
                                                </span>
                                            </span>
                                        );
                                    })()}

                                    <SourceList question={currentQ} className="mt-tag mt-source-link" fallbackLabel={currentQ.source || 'Reddit'} />
                                </div>

                                <h1 className="mt-problem-title">{currentQ.title}</h1>

                                <div className="mt-problem-text">
                                    {currentQ.problemStatement}
                                </div>

                                {currentQ.category === 'DSA' && currentQ.autoGraded === false && (
                                    <p className="mt-note mt-note-info">
                                        No verified test cases for this question, so it is not auto-graded and does not
                                        affect your score. Write your solution, then review it with the checklist in your report.
                                    </p>
                                )}

                                {currentQ.constraints && currentQ.constraints.length > 0 && (
                                    <div className="mt-block">
                                        <h4 className="mt-block-title">Constraints</h4>
                                        <ul className="mt-constraints">
                                            {currentQ.constraints.map((c, cIdx) => (
                                                <li key={cIdx}><code>{c}</code></li>
                                            ))}
                                        </ul>
                                    </div>
                                )}

                                {currentQ.category === 'DSA' && (
                                    <div className="mt-block">
                                        <h4 className="mt-block-title">Sample test cases</h4>
                                        {sampleCases.length === 0 ? (
                                            <p className="mt-empty-note">No sample test cases for this question. Try your code with inputs of your own.</p>
                                        ) : sampleCases.map((tc, tcIdx) => (
                                            <div key={tcIdx} className="mt-sample">
                                                <span className="mt-sample-label">Example {tcIdx + 1}</span>
                                                <div className="mt-sample-row">
                                                    <span className="mt-sample-key">Input</span>
                                                    <code className="mt-sample-code">{tc.input || '(empty)'}</code>
                                                </div>
                                                <div className="mt-sample-row">
                                                    <span className="mt-sample-key">Output</span>
                                                    <code className="mt-sample-code">{tc.output || '(not provided)'}</code>
                                                </div>
                                                {tc.explanation && (
                                                    <div className="mt-sample-row">
                                                        <span className="mt-sample-key">Explanation</span>
                                                        <span className="mt-sample-exp">{tc.explanation}</span>
                                                    </div>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div className="mt-pane-footer">
                                <button
                                    type="button"
                                    className="mt-btn mt-btn-secondary"
                                    disabled={currentIndex === 0}
                                    onClick={() => handleNavigateToQuestion(Math.max(0, currentIndex - 1))}
                                >
                                    <ArrowLeftIcon size={14} />
                                    <span>Previous</span>
                                </button>

                                <button
                                    type="button"
                                    className="mt-btn mt-btn-secondary mt-jump-btn"
                                    onClick={() => setMobileTab('ide')}
                                >
                                    {currentQ.category === 'DSA' ? 'Open editor' : 'Write answer'}
                                </button>

                                <button
                                    type="button"
                                    className="mt-btn mt-btn-secondary"
                                    disabled={currentIndex === totalQuestions - 1}
                                    onClick={() => handleNavigateToQuestion(Math.min(totalQuestions - 1, currentIndex + 1))}
                                >
                                    <span>Next</span>
                                    <ArrowRightIcon size={14} />
                                </button>
                            </div>
                        </section>

                        {/* Right: code editor, options or written answer */}
                        <section className="mt-right-pane" aria-label="Your answer">
                            {currentQ.category === 'DSA' && (
                                <div className="mt-ide">
                                    <div className="mt-ide-toolbar">
                                        <div className="mt-lang-group">
                                            <span className="mt-lang-label" id="mt-lang-label">Language</span>
                                            <div className="mt-segmented" role="group" aria-labelledby="mt-lang-label">
                                                {SUPPORTED_LANGUAGES.map(lang => {
                                                    const IconComp = lang.icon;
                                                    const isActive = selectedLanguage === lang.id;
                                                    return (
                                                        <button
                                                            key={lang.id}
                                                            type="button"
                                                            className={`mt-segment ${isActive ? 'is-active' : ''}`}
                                                            onClick={() => handleLanguageChange(lang.id)}
                                                            aria-pressed={isActive}
                                                        >
                                                            <IconComp size={14} />
                                                            <span>{lang.name}</span>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>

                                        <button
                                            type="button"
                                            className="mt-btn mt-btn-ghost mt-btn-sm"
                                            onClick={handleResetStarterCode}
                                            title="Reset to fresh boilerplate template"
                                        >
                                            <UndoIcon size={13} />
                                            <span>Reset code</span>
                                        </button>
                                    </div>

                                    <div className="mt-editor-host">
                                        <Editor
                                            key={`mock_dsa_${currentQ._id}_${selectedLanguage}`}
                                            height="100%"
                                            language={selectedLanguage}
                                            beforeMount={defineEditorThemes}
                                            theme={editorThemeFor(theme)}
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

                                    {/* Sample test cases and run output */}
                                    <div className="mt-console">
                                        <div className="mt-console-bar">
                                            <div className="mt-case-tabs" role="group" aria-label="Test cases">
                                                {sampleCases.map((_, idx) => {
                                                    const outcome = caseOutcome(runCases[idx]);
                                                    return (
                                                        <button
                                                            key={idx}
                                                            type="button"
                                                            className={`mt-case-tab ${selectedCaseIdx === idx ? 'is-active' : ''} ${outcome ? `is-${outcome}` : ''}`}
                                                            onClick={() => setSelectedCaseIdx(idx)}
                                                            aria-pressed={selectedCaseIdx === idx}
                                                        >
                                                            {outcome === 'passed' && <CheckIcon size={12} color="currentColor" />}
                                                            {outcome === 'failed' && <XIcon size={12} color="currentColor" />}
                                                            {outcome === 'ungraded' && <span className="mt-case-dot" aria-hidden="true" />}
                                                            <span>Case {idx + 1}</span>
                                                            {outcome && <span className="mt-visually-hidden">{` (${outcome})`}</span>}
                                                        </button>
                                                    );
                                                })}
                                                {sampleCases.length === 0 && <span className="mt-console-label">No test cases</span>}
                                            </div>

                                            <button
                                                type="button"
                                                className="mt-btn mt-btn-primary mt-btn-sm"
                                                onClick={handleRunCodeAgainstTestcases}
                                                disabled={runningCode || sampleCases.length === 0}
                                                title={sampleCases.length === 0 ? 'This question has no sample test cases to run' : 'Run your code against the sample test cases'}
                                            >
                                                {runningCode ? (
                                                    <>
                                                        <SpinnerIcon size={13} />
                                                        <span>Running…</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <PlayIcon size={12} />
                                                        <span>Run</span>
                                                    </>
                                                )}
                                            </button>
                                        </div>

                                        <div className="mt-console-body">
                                            {runForCurrent?.error ? (
                                                <div className="mt-run-result">
                                                    <div className="mt-run-head">
                                                        <span className="mt-status mt-status-failed">Error</span>
                                                        <span className="mt-run-meta">{runForCurrent.error}</span>
                                                    </div>
                                                </div>
                                            ) : runForCurrent?.data ? (
                                                <div className="mt-run-result">
                                                    <div className="mt-run-head">
                                                        <span className={`mt-status mt-status-${caseOutcome(selectedRunCase) || 'failed'}`}>
                                                            Case {selectedCaseIdx + 1}: {caseOutcome(selectedRunCase) === 'passed'
                                                                ? 'Passed'
                                                                : caseOutcome(selectedRunCase) === 'ungraded'
                                                                    ? 'Executed (not checked)'
                                                                    : (selectedRunCase?.status || 'Failed')}
                                                        </span>
                                                        <span className="mt-run-meta">
                                                            {runForCurrent.data.passedCount ?? runCases.filter(c => c.passed).length} / {runCases.length} sample cases passed
                                                            {typeof selectedRunCase?.duration === 'number' && ` · Runtime: ${selectedRunCase.duration} ms`}
                                                        </span>
                                                    </div>

                                                    {selectedRunCase?.error && (
                                                        <pre className="mt-io-body is-fail mt-run-error">{selectedRunCase.error}</pre>
                                                    )}

                                                    <div className="mt-io-grid">
                                                        <div className="mt-io-col">
                                                            <span className="mt-io-title">Input</span>
                                                            <pre className="mt-io-body">{sampleCases[selectedCaseIdx]?.input || '(empty)'}</pre>
                                                        </div>
                                                        <div className="mt-io-col">
                                                            <span className="mt-io-title">Expected</span>
                                                            <pre className="mt-io-body">{selectedRunCase?.expected || sampleCases[selectedCaseIdx]?.output || '(not provided)'}</pre>
                                                        </div>
                                                        <div className="mt-io-col">
                                                            <span className="mt-io-title">Your output</span>
                                                            <pre className={`mt-io-body ${caseOutcome(selectedRunCase) === 'passed' ? 'is-pass' : caseOutcome(selectedRunCase) === 'failed' ? 'is-fail' : ''}`}>
                                                                {selectedRunCase ? (selectedRunCase.output || '(empty output)') : '(not run)'}
                                                            </pre>
                                                        </div>
                                                    </div>
                                                </div>
                                            ) : sampleCases.length > 0 ? (
                                                <div className="mt-case-preview">
                                                    <div className="mt-case-row">
                                                        <span className="mt-case-key">Input</span>
                                                        <code className="mt-case-val">{sampleCases[selectedCaseIdx]?.input || '(empty)'}</code>
                                                    </div>
                                                    <div className="mt-case-row">
                                                        <span className="mt-case-key">Expected output</span>
                                                        <code className="mt-case-val">{sampleCases[selectedCaseIdx]?.output || '(not provided)'}</code>
                                                    </div>
                                                </div>
                                            ) : (
                                                <p className="mt-empty-note">No sample test cases for this question.</p>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Aptitude: multiple choice */}
                            {currentQ.category === 'Aptitude' && (
                                <div className="mt-answer-pane" key={currentQ._id}>
                                    <div className="mt-answer-head">
                                        <h3 id="mcq-prompt-heading">Choose one answer</h3>
                                        <p>Your choice is saved automatically.</p>
                                    </div>

                                    <div className="mt-options" role="radiogroup" aria-labelledby="mcq-prompt-heading">
                                        {getOptions(currentQ).map(({ letter, text }, optIdx) => {
                                            const isSelected = currentAnswer?.selectedOption === letter;

                                            return (
                                                <div
                                                    key={optIdx}
                                                    className={`mt-option ${isSelected ? 'is-selected' : ''}`}
                                                    onClick={() => handleAnswerMCQ(currentQ._id, letter)}
                                                    onKeyDown={onActivateKey(() => handleAnswerMCQ(currentQ._id, letter))}
                                                    role="radio"
                                                    aria-checked={isSelected}
                                                    tabIndex={0}
                                                >
                                                    <span className="mt-option-letter">{letter}</span>
                                                    <span className="mt-option-text">{text}</span>
                                                </div>
                                            );
                                        })}
                                    </div>

                                    {currentAnswer?.selectedOption && (
                                        <div className="mt-selection">
                                            <CheckIcon size={14} />
                                            <span>Option <strong>{currentAnswer.selectedOption}</strong> selected for question {currentIndex + 1}.</span>
                                            <button
                                                type="button"
                                                className="mt-btn mt-btn-ghost mt-btn-sm"
                                                onClick={() => handleAnswerMCQ(currentQ._id, '')}
                                            >
                                                Clear selection
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Interview: written answer, self-reviewed against a checklist for the topic */}
                            {currentQ.category === 'Interview' && (
                                <div className="mt-answer-pane" key={currentQ._id}>
                                    <div className="mt-answer-head mt-answer-head-row">
                                        <h3>Your answer</h3>
                                        <span className="mt-word-count">
                                            {interviewWords} word{interviewWords === 1 ? '' : 's'}
                                        </span>
                                    </div>

                                    {currentQ.answerGuide?.points?.length > 0 && (
                                        <div className="mt-checklist">
                                            <span className="mt-checklist-label">{currentQ.answerGuide?.label || 'Answer checklist'}</span>
                                            <ul className="mt-checklist-list">
                                                {currentQ.answerGuide.points.map(point => (
                                                    <li key={point}>{point}</li>
                                                ))}
                                            </ul>
                                        </div>
                                    )}

                                    <textarea
                                        className="mt-textarea"
                                        rows={14}
                                        aria-label="Your interview answer"
                                        placeholder="Write your answer as you would say it in the interview."
                                        value={currentAnswer?.responseText || ''}
                                        onChange={e => handleResponseChange(currentQ._id, e.target.value)}
                                    />
                                    <p className="mt-note">
                                        Not auto-graded: Sarathi has no model answer for interview questions. After submitting,
                                        compare your answer with the checklist above.
                                    </p>
                                </div>
                            )}
                        </section>
                    </main>
                </>
            )}

            {/* Report after submitting */}
            {diagnosticReport && (
                <div className="mt-report">
                    <div className="mt-report-inner">
                        <section className={`mt-summary is-${reportState}`}>
                            <div className="mt-score" aria-label={diagnosticReport.score === null ? 'No graded score' : `Graded score ${diagnosticReport.score}%`}>
                                <span className="mt-score-number">
                                    {diagnosticReport.score === null ? '—' : `${diagnosticReport.score}%`}
                                </span>
                                <span className="mt-score-label">Graded</span>
                            </div>

                            <div className="mt-summary-text">
                                <span className={`mt-status mt-status-${reportState === 'passed' ? 'passed' : reportState === 'self-review' ? 'review' : 'warning'}`}>
                                    {reportState === 'passed' && <CheckIcon size={12} color="currentColor" />}
                                    {diagnosticReport.passed
                                        ? 'Passed this practice test'
                                        : diagnosticReport.score === null ? 'Self-review' : 'More practice needed'}
                                </span>
                                <h3 className="mt-verdict">{diagnosticReport.verdict}</h3>
                                <p className="mt-summary-meta">
                                    {company} · {diagnosticReport.roundTitle} · {diagnosticReport.correctCount} of {diagnosticReport.gradedCount} auto-graded correct
                                    {diagnosticReport.selfReviewCount > 0 && ` · ${diagnosticReport.selfReviewCount} to self-review`}
                                </p>
                                <p className="mt-summary-note">
                                    A practice result on reported questions, not a prediction of the real round.
                                </p>
                            </div>
                        </section>

                        <div className="mt-tabs" role="tablist" aria-label="Report sections">
                            <button
                                type="button"
                                role="tab"
                                aria-selected={activeReviewTab === 'summary'}
                                className={`mt-tab ${activeReviewTab === 'summary' ? 'is-active' : ''}`}
                                onClick={() => setActiveReviewTab('summary')}
                            >
                                Strong & weak topics
                            </button>
                            <button
                                type="button"
                                role="tab"
                                aria-selected={activeReviewTab === 'diagnostics'}
                                className={`mt-tab ${activeReviewTab === 'diagnostics' ? 'is-active' : ''}`}
                                onClick={() => setActiveReviewTab('diagnostics')}
                            >
                                Detailed question solutions
                                <span className="mt-tab-count">{diagnosticReport.questionDiagnostics?.length || 0}</span>
                            </button>
                        </div>

                        {/* Strong and weak topics */}
                        {activeReviewTab === 'summary' && (
                            <div className="mt-tab-panel" role="tabpanel">
                                <div className="mt-topics-grid">
                                    <div className="mt-card">
                                        <div className="mt-card-head">
                                            <span className="mt-dot mt-dot-success" aria-hidden="true" />
                                            <h4>Strong topics</h4>
                                        </div>
                                        <p className="mt-card-sub">Topics where you got at least 70% of the auto-graded questions right.</p>
                                        <div className="mt-chip-row">
                                            {diagnosticReport.strongZones && diagnosticReport.strongZones.length > 0 ? (
                                                diagnosticReport.strongZones.map((sz, idx) => (
                                                    <span key={idx} className="mt-chip mt-chip-success">{sz}</span>
                                                ))
                                            ) : (
                                                <span className="mt-empty-note">Keep practising to build strong topics.</span>
                                            )}
                                        </div>
                                    </div>

                                    <div className="mt-card">
                                        <div className="mt-card-head">
                                            <span className="mt-dot mt-dot-danger" aria-hidden="true" />
                                            <h4>Weak topics</h4>
                                        </div>
                                        <p className="mt-card-sub">Topics where you got less than 70% of the auto-graded questions right.</p>
                                        <div className="mt-chip-row">
                                            {diagnosticReport.weakZones && diagnosticReport.weakZones.length > 0 ? (
                                                diagnosticReport.weakZones.map((wz, idx) => (
                                                    <span key={idx} className="mt-chip mt-chip-danger">{wz}</span>
                                                ))
                                            ) : (
                                                <span className="mt-empty-note">No weak topics in this test.</span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {diagnosticReport.remediationQuestions && diagnosticReport.remediationQuestions.length > 0 && (
                                    <div className="mt-card">
                                        <div className="mt-card-head">
                                            <h4>Recommended practice</h4>
                                        </div>
                                        <div className="mt-rec-list">
                                            {diagnosticReport.remediationQuestions.map(rq => (
                                                <div key={rq._id} className="mt-rec-item">
                                                    <div className="mt-rec-info">
                                                        <span className="mt-rec-title">{rq.title}</span>
                                                        <span className="mt-rec-meta">
                                                            <span className={`mt-tag mt-diff-${rq.difficulty?.toLowerCase() || 'medium'}`}>
                                                                {rq.difficulty || 'Medium'}
                                                            </span>
                                                            <span>{rq.topic}</span>
                                                        </span>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        className="mt-btn mt-btn-secondary mt-btn-sm"
                                                        onClick={() => {
                                                            onClose();
                                                            if (onSolveQuestion) onSolveQuestion(rq);
                                                        }}
                                                    >
                                                        <PlayIcon size={11} />
                                                        <span>Practice in IDE</span>
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Per-question review */}
                        {activeReviewTab === 'diagnostics' && (
                            <div className="mt-tab-panel" role="tabpanel">
                                <div className="mt-review-list">
                                    {(diagnosticReport.questionDiagnostics || []).map((qd, qIdx) => {
                                        const reviewState = qd.graded === false ? 'review' : qd.isCorrect ? 'passed' : 'failed';
                                        return (
                                            <article key={qd.questionId || qIdx} className={`mt-card mt-review-item is-${reviewState}`}>
                                                <div className="mt-review-head">
                                                    <span className={`mt-status mt-status-${reviewState}`}>
                                                        {reviewState === 'passed' && <CheckIcon size={12} color="currentColor" />}
                                                        {reviewState === 'failed' && <XIcon size={12} color="currentColor" />}
                                                        {qd.graded === false ? 'Self-review' : qd.isCorrect ? 'Correct' : 'Incorrect'}
                                                    </span>
                                                    <h5 className="mt-review-title">Q{qIdx + 1}: {qd.title}</h5>
                                                </div>

                                                <div className="mt-tag-row">
                                                    <span className="mt-tag">{qd.category}</span>
                                                    <span className="mt-tag">{qd.topic}</span>
                                                    {qd.recollectionType && (
                                                        <span className={`mt-tag mt-recollection-${qd.recollectionType}`}>
                                                            {qd.recollectionType === 'original' && 'Full question as reported'}
                                                            {qd.recollectionType === 'constraint' && 'Modified constraints'}
                                                            {qd.recollectionType === 'randomised' && 'Summarised from the post'}
                                                        </span>
                                                    )}
                                                    {(!qd.matchedProblems || qd.matchedProblems.length === 0 || qd.isNovel) ? (
                                                        <span className="mt-tag mt-tag-quiet">No LeetCode equivalent</span>
                                                    ) : (
                                                        <span className="mt-tag mt-tag-leetcode">
                                                            <LeetCodeIcon size={12} />
                                                            <span className="mt-tag-text">LeetCode: {qd.matchedProblems[0]?.problemName}</span>
                                                        </span>
                                                    )}
                                                    {qd.source && (
                                                        <span className="mt-tag mt-tag-quiet">
                                                            Source: {qd.source}
                                                        </span>
                                                    )}
                                                </div>

                                                <dl className="mt-answers">
                                                    <div className="mt-answer-row">
                                                        <dt>Your answer</dt>
                                                        <dd className="mt-user-answer">{qd.userAnswer || 'Not answered'}</dd>
                                                    </div>
                                                    {qd.correctOption && (
                                                        <div className="mt-answer-row">
                                                            <dt>{qd.category === 'DSA' ? 'To pass' : 'Correct option'}</dt>
                                                            <dd className="mt-correct-answer">{qd.correctOption}</dd>
                                                        </div>
                                                    )}
                                                </dl>

                                                {qd.answerGuide && (
                                                    <div className="mt-explain">
                                                        <span className="mt-explain-label">{qd.answerGuide.label}: does your answer cover these?</span>
                                                        <ul className="mt-checklist-list">
                                                            {qd.answerGuide.points.map(point => <li key={point}>{point}</li>)}
                                                        </ul>
                                                        <p className="mt-note">A general checklist, not the company's model answer.</p>
                                                    </div>
                                                )}

                                                {qd.explanation && (
                                                    <div className="mt-explain">
                                                        <span className="mt-explain-label">Explanation</span>
                                                        <p className="mt-explain-text">{qd.explanation}</p>
                                                    </div>
                                                )}
                                            </article>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        <div className="mt-report-footer">
                            <button
                                type="button"
                                className="mt-btn mt-btn-secondary mt-btn-lg"
                                onClick={handleRetakeTest}
                            >
                                <UndoIcon size={14} />
                                <span>Retake with new questions</span>
                            </button>
                            <button
                                type="button"
                                className="mt-btn mt-btn-primary mt-btn-lg"
                                onClick={onClose}
                            >
                                <span>Back to Sankalp</span>
                                <ArrowRightIcon size={14} />
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>,
        document.body
    );
}

export default MockAssessmentModal;
