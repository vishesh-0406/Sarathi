import { useState, useEffect, useRef } from 'react';
import Editor from '@monaco-editor/react';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { generateLeetCodeTemplate } from '../utils/leetcodeTemplates';
import { getOptions, isCorrectOption, normalizeOptionLetter } from '../utils/mcq';
import { API_BASE_URL } from '../config';
import { LanguageIcon } from './LanguageIcons';
import CompanyLogo from './CompanyLogos';
import SourceList from './SourceList';
import ReportedQuestionCard from './ReportedQuestionCard';
import { getDetailLevelLabel, getRoundBucket, hasLeetCodeMatch, hasTestCases, isMcq } from '../utils/questions';
import { getLeetCodeUrl } from '../utils/source';
import './RealData.css';
import {
    ArrowLeftIcon,
    PlayIcon,
    UploadIcon,
    SpinnerIcon,
    UndoIcon,
    BookmarkIcon,
    LockIcon,
    DocumentIcon,
    CalendarIcon,
    ExternalLinkIcon,
    ChevronDownIcon,
    CheckIcon,
    XIcon,
    ClockIcon,
    UserIcon
} from './Icons';
import { defineEditorThemes, editorThemeFor } from '../utils/editorThemes';
import './IDE.css';

const LANGUAGES = [
    { id: 'python', label: 'Python 3', ext: 'py' },
    { id: 'java', label: 'Java', ext: 'java' },
    { id: 'javascript', label: 'JavaScript', ext: 'js' },
    { id: 'cpp', label: 'C++', ext: 'cpp' },
];

const getLanguage = (id) => LANGUAGES.find(l => l.id === id) || LANGUAGES[0];

// Candidate's own time on the question, e.g. "4m 12s"
const formatTimeTaken = (seconds) => {
    if (!seconds || seconds < 1) return null;
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (hrs > 0) return `${hrs}hr ${mins}m ${secs}s`;
    if (mins > 0) return `${mins}m ${secs}s`;
    return `${secs}s`;
};

// Whole seconds elapsed since a Date.now() timestamp (at least 1)
const secondsSince = (startMs) => Math.max(1, Math.round((Date.now() - startMs) / 1000));

const formatSubmissionDate = (isoStr) => {
    const d = new Date(isoStr);
    if (!isoStr || Number.isNaN(d.getTime())) return null;
    return d.toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

// A case with no expected output is executed but not graded (server status 'Executed')
const isUngradedCase = (c) => c?.status === 'Executed' || (!c?.error && !String(c?.expected ?? '').trim() && !c?.passed);

const caseOutcome = (c) => (c?.passed ? 'passed' : isUngradedCase(c) ? 'ungraded' : 'failed');

// Reads a JSON body without throwing on empty / non-JSON responses
const readJson = async (res) => {
    try {
        return await res.json();
    } catch {
        return {};
    }
};

// Places the cursor on the first editable line of a fresh template
const focusStarterLine = (editor) => {
    try {
        const model = editor.getModel();
        if (!model) return;
        const lines = model.getLinesContent();
        let targetLine = lines.findIndex(l => l.includes('pass') || l.includes('TODO') || l.includes('Write your code') || l.includes('return')) + 1;
        if (targetLine === 0) targetLine = Math.min(3, lines.length);
        editor.setPosition({ lineNumber: targetLine, column: 999 });
        editor.focus();
    } catch {
        // Cursor placement is best-effort only
    }
};

/** Bookmark state for a question; the profile only knows bookmark counts, so a local override tracks toggles. */
function useQuestionBookmark(question) {
    const { user, toggleBookmark } = useAuth();
    const [bookmarkOverride, setBookmarkOverride] = useState(null);
    const [bookmarkToast, setBookmarkToast] = useState('');

    const bookmarkedInProfile = Array.isArray(user?.bookmarks) && user.bookmarks.some(b =>
        (typeof b === 'string' ? b : b?._id) === question?._id
    );
    const isBookmarked = bookmarkOverride ?? bookmarkedInProfile;

    const showToast = (message, ms) => {
        setBookmarkToast(message);
        setTimeout(() => setBookmarkToast(''), ms);
    };

    const handleToggleBookmark = async () => {
        if (!user) {
            showToast('Sign in to bookmark questions', 3000);
            return;
        }
        if (!question?._id) return;
        const res = await toggleBookmark(question._id);
        if (res.success) {
            setBookmarkOverride(res.bookmarked);
            showToast(res.bookmarked ? 'Saved to Bookmarks' : 'Bookmark removed', 2500);
        }
    };

    return { isBookmarked, bookmarkToast, handleToggleBookmark };
}

function BookmarkButton({ question }) {
    const { isBookmarked, bookmarkToast, handleToggleBookmark } = useQuestionBookmark(question);
    return (
        <>
            <button
                type="button"
                className={`ide-bookmark-btn ${isBookmarked ? 'bookmarked' : ''}`}
                onClick={handleToggleBookmark}
                title={isBookmarked ? 'Remove bookmark' : 'Bookmark this question for revision'}
                aria-pressed={isBookmarked}
            >
                <BookmarkIcon size={13} filled={isBookmarked} />
                <span>{isBookmarked ? 'Bookmarked' : 'Bookmark'}</span>
            </button>
            {bookmarkToast && <span className="ide-bookmark-toast" role="status">{bookmarkToast}</span>}
        </>
    );
}

function SourceFooter({ question, fallback = 'Reddit', className = '' }) {
    return (
        <div className={`ide-source-footer ${className}`}>
            <SourceList question={question} fallbackLabel={question?.source || fallback} className="ide-source-link" />
        </div>
    );
}

/** Shared top bar for the non-coding views (title, company, bookmark). */
function NonCodingTopBar({ question, onBack, categoryLabel }) {
    return (
        <div className="ide-top-bar">
            <div className="ide-top-left">
                <button type="button" className="ide-back-btn" onClick={onBack}>
                    <ArrowLeftIcon size={14} /> Back to questions
                </button>
                <span className="ide-top-divider" aria-hidden="true" />
                <div className="ide-title-group">
                    <span className="ide-problem-title">{question?.title || 'Reported question'}</span>
                    {question?.company && (
                        <span className="company-tag">
                            <CompanyLogo name={question.company} size={14} />
                            <span>{question.company}</span>
                        </span>
                    )}
                    <span className="category-tag category-aptitude">{categoryLabel}</span>
                    <BookmarkButton question={question} />
                </div>
            </div>
        </div>
    );
}

/** A question reported without answer options (or a non-coding question): shown as reported, never scored. */
function ReportedWorkspace({ question, onBack }) {
    const categoryLabel = question?.category === 'Interview' ? 'Interview' : 'Aptitude';
    return (
        <div className="ide-container non-coding-container">
            <NonCodingTopBar question={question} onBack={onBack} categoryLabel={categoryLabel} />
            <div className="non-coding-workspace">
                <ReportedQuestionCard question={question} />
                <div className="non-coding-footer-hint">
                    <span>This question doesn't need code. It's shown exactly as a candidate reported it, with a link to the original post.</span>
                    <button type="button" className="ide-secondary-btn" onClick={onBack}>
                        <ArrowLeftIcon size={14} /> Back to questions list
                    </button>
                </div>
            </div>
        </div>
    );
}

/** Aptitude / verbal multiple-choice question view (no code execution). */
function McqWorkspace({ question, onBack }) {
    const { isAuthenticated, recordQuizAttempt } = useAuth();
    const [selectedOption, setSelectedOption] = useState(null);
    const correctLetter = normalizeOptionLetter(question.correctOption);

    const handleSelect = (letter) => {
        if (selectedOption) return;
        setSelectedOption(letter);
        if (isAuthenticated && question?._id) {
            recordQuizAttempt(question._id, letter, isCorrectOption(letter, question.correctOption));
        }
    };

    return (
        <div className="ide-container non-coding-container">
            <NonCodingTopBar question={question} onBack={onBack} categoryLabel="Aptitude and verbal" />

            <div className="non-coding-workspace">
                <div className="non-coding-card">
                    <div className="problem-header-meta">
                        {question?.round && <span className="round-tag">{question.round}</span>}
                        {question?.topic && <span className="round-tag">{question.topic}</span>}
                        {question?.year && <span className="recency-pill"><CalendarIcon size={12} /> {question.year}</span>}
                    </div>

                    <h2 className="panel-heading">{question?.title}</h2>
                    <div className="panel-statement">
                        <p>{question?.problemStatement}</p>
                    </div>

                    <div className="ide-options">
                        {getOptions(question).map(({ letter, text }, idx) => {
                            const isSelected = selectedOption === letter;
                            const isCorrect = isCorrectOption(letter, question.correctOption);
                            let btnClass = 'ide-option';
                            if (selectedOption) {
                                if (isCorrect) btnClass += ' is-correct';
                                else if (isSelected) btnClass += ' is-wrong';
                                else btnClass += ' is-dimmed';
                            }
                            return (
                                <button
                                    key={idx}
                                    type="button"
                                    className={btnClass}
                                    onClick={() => handleSelect(letter)}
                                    disabled={Boolean(selectedOption)}
                                >
                                    <span className="ide-option-letter">{letter}</span>
                                    <span className="ide-option-text">{text}</span>
                                </button>
                            );
                        })}

                        {selectedOption && question.explanation && (
                            <div className="ide-explanation">
                                {isCorrectOption(selectedOption, question.correctOption) ? (
                                    <div className="ide-explanation-status correct">
                                        <CheckIcon size={14} /> Correct answer
                                    </div>
                                ) : (
                                    <div className="ide-explanation-status wrong">
                                        <XIcon size={14} /> Incorrect selection (correct: option {correctLetter || question.correctOption})
                                    </div>
                                )}
                                <p className="ide-explanation-detail">{question.explanation}</p>
                            </div>
                        )}
                    </div>

                    <SourceFooter question={question} />
                </div>

                <div className="non-coding-footer-hint">
                    <span>Aptitude, verbal and logical reasoning questions are multiple-choice assessments and do not require code compilation.</span>
                    <button type="button" className="ide-secondary-btn" onClick={onBack}>
                        <ArrowLeftIcon size={14} /> Back to questions list
                    </button>
                </div>
            </div>
        </div>
    );
}

const SELF_REVIEW_CHECKLIST = [
    'Clarified problem constraints, inputs, and edge cases',
    'Chosen an optimal algorithm and data structure',
    'Tested implementation with custom input via Run',
    'Verified time & space complexity and boundary cases'
];

/** Coding workspace: problem statement, Monaco editor, sample-case console and graded submissions. */
function CodingWorkspace({ question, onBack, onRequestAuth }) {
    const { theme } = useTheme();
    const { user, token, refreshUser } = useAuth();
    const sampleCases = Array.isArray(question?.testCases) ? question.testCases : [];
    const hasSamples = hasTestCases(question);
    const matchedLeetcode = hasLeetCodeMatch(question) ? question.matchedProblems[0] : null;
    const matchedLeetcodeUrl = getLeetCodeUrl(matchedLeetcode);
    const isWhiteboardMode = !hasSamples && !matchedLeetcode;
    // Without official test cases the server answers 422 "Not Gradable", so Submit is replaced with Self-Review Mode
    const canSubmit = hasSamples && Boolean(question?._id);
    const roundBucket = question ? getRoundBucket(question) : '';
    const hasDistinctRawRound = Boolean(
        question?.round && roundBucket && question.round.trim().toLowerCase() !== roundBucket.toLowerCase()
    );

    const [language, setLanguage] = useState('python');
    const [activeTab, setActiveTab] = useState(hasSamples ? 'testcase' : 'whiteboard'); // 'whiteboard' | 'testcase' | 'result'
    const [leftPanelTab, setLeftPanelTab] = useState('description'); // 'description' | 'submission'
    const [langDropdownOpen, setLangDropdownOpen] = useState(false);
    const [selectedCaseIdx, setSelectedCaseIdx] = useState(hasSamples ? 0 : 'custom'); // 0, 1, ... or 'custom'
    const [selectedResultCaseIdx, setSelectedResultCaseIdx] = useState(0);
    const [currentInput, setCurrentInput] = useState(sampleCases[0]?.input || '');
    const [currentExpected, setCurrentExpected] = useState(sampleCases[0]?.output || '');
    const [running, setRunning] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [runResult, setRunResult] = useState(null);
    const [submissionResult, setSubmissionResult] = useState(null);
    const [selfReviewChecks, setSelfReviewChecks] = useState({});
    const [approachNotes, setApproachNotes] = useState('');
    const [timeComplexityNote, setTimeComplexityNote] = useState('');
    const [spaceComplexityNote, setSpaceComplexityNote] = useState('');
    const [authPrompt, setAuthPrompt] = useState(null);

    const checkedCount = SELF_REVIEW_CHECKLIST.filter((_, i) => selfReviewChecks[i]).length;
    const toggleSelfReviewCheck = (idx) => {
        setSelfReviewChecks(prev => ({ ...prev, [idx]: !prev[idx] }));
    };

    const editorRef = useRef(null);
    // Starts as the starter template, so Run/Submit work even before the editor has finished loading
    const codeRef = useRef(generateLeetCodeTemplate('python', question));
    const langDropdownRef = useRef(null);
    const questionStartTimeRef = useRef(0);

    // The workspace is remounted per question, so mount time is when the candidate started it
    useEffect(() => {
        questionStartTimeRef.current = Date.now();
    }, []);

    // Close language dropdown on clicking outside
    useEffect(() => {
        function handleClickOutside(event) {
            if (langDropdownRef.current && !langDropdownRef.current.contains(event.target)) {
                setLangDropdownOpen(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, []);

    const currentCode = () => (editorRef.current ? editorRef.current.getValue() : codeRef.current);

    const requireSignIn = (action) => {
        setAuthPrompt(`Sign in to ${action}. Code runs on the Sarathi server, which requires an account.`);
    };

    const handleLanguageChange = (newLang) => {
        setLangDropdownOpen(false);
        if (newLang === language) return;
        // The editor remounts with the new language's starter template
        codeRef.current = generateLeetCodeTemplate(newLang, question);
        editorRef.current = null; // the old editor is disposed; use codeRef until the new one mounts
        setLanguage(newLang);
        setRunResult(null);
        setSubmissionResult(null);
        setLeftPanelTab('description');
    };

    const handleResetCode = () => {
        const freshTemplate = generateLeetCodeTemplate(language, question);
        codeRef.current = freshTemplate;
        if (editorRef.current) {
            editorRef.current.setValue(freshTemplate);
        }
        setRunResult(null);
        setSubmissionResult(null);
        setLeftPanelTab('description');
    };

    const handleSelectCase = (idx) => {
        setSelectedCaseIdx(idx);
        if (idx !== 'custom' && sampleCases[idx]) {
            setCurrentInput(sampleCases[idx].input || '');
            setCurrentExpected(sampleCases[idx].output || '');
        } else if (idx === 'custom' && selectedCaseIdx !== 'custom') {
            // Start the custom case from a blank slate rather than a sample's values
            setCurrentInput('');
            setCurrentExpected('');
        }
    };

    // RUN: execute the sample cases (with any edits to the selected case) plus an optional custom case
    const handleRunAllCode = async () => {
        if (!token) {
            requireSignIn('run code');
            return;
        }
        setAuthPrompt(null);

        // "Return the answer in any order" is a property of the problem, so edited and custom cases keep it
        const problemAnyOrder = sampleCases.some(tc => tc.anyOrder);
        const casesToRun = sampleCases.map((tc, idx) => (
            selectedCaseIdx === idx
                ? { input: currentInput, output: currentExpected, anyOrder: problemAnyOrder }
                : { input: tc.input || '', output: tc.output || '', anyOrder: Boolean(tc.anyOrder) }
        ));
        if (selectedCaseIdx === 'custom' && (currentInput.trim() || casesToRun.length === 0)) {
            casesToRun.push({ input: currentInput, output: currentExpected, anyOrder: problemAnyOrder });
        }

        setRunning(true);
        setActiveTab('result');

        try {
            const res = await fetch(`${API_BASE_URL}/code/run-all`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    language,
                    code: currentCode(),
                    testCases: casesToRun
                })
            });
            const data = await readJson(res);

            if (res.status === 401) {
                setRunResult(null);
                requireSignIn('run code');
                return;
            }
            if (!res.ok) {
                const message = res.status === 429
                    ? (data.message || 'You are running code too quickly. Please wait a minute.')
                    : (data.message || `Server returned HTTP ${res.status}`);
                throw new Error(message);
            }

            setRunResult(data);
            // Default to first failing case or case 0
            const firstFail = (data.cases || []).findIndex((c) => caseOutcome(c) === 'failed');
            setSelectedResultCaseIdx(firstFail === -1 ? 0 : firstFail);
        } catch (err) {
            setRunResult({
                status: 'Execution Error',
                cases: [],
                error: err.message || 'Unable to connect to Sarathi code execution service.'
            });
        } finally {
            setRunning(false);
        }
    };

    // SUBMIT: the server grades against the question's stored sample + hidden cases
    const handleSubmitCode = async () => {
        if (!canSubmit) return;
        if (!token) {
            requireSignIn('submit solutions');
            return;
        }
        setAuthPrompt(null);

        if (!question?._id) {
            setLeftPanelTab('submission');
            setSubmissionResult({ status: 'Not Gradable', error: 'This question cannot be submitted for grading.' });
            return;
        }

        setSubmitting(true);
        setLeftPanelTab('submission');

        try {
            const res = await fetch(`${API_BASE_URL}/code/submit`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    language,
                    code: currentCode(),
                    questionId: question._id
                })
            });
            const data = await readJson(res);

            if (res.status === 401) {
                setSubmissionResult(null);
                setLeftPanelTab('description');
                requireSignIn('submit solutions');
                return;
            }
            if (!res.ok) {
                setSubmissionResult({
                    status: res.status === 422 ? (data.status || 'Not Gradable') : res.status === 429 ? 'Too Many Requests' : 'Submission Error',
                    error: data.message || (res.status === 429
                        ? 'You are running code too quickly. Please wait a minute.'
                        : `Server returned HTTP ${res.status}`)
                });
                return;
            }

            setSubmissionResult({ ...data, timeTaken: secondsSince(questionStartTimeRef.current) });
            if (data.userRecorded && refreshUser) {
                refreshUser();
            }
        } catch (err) {
            setSubmissionResult({
                status: 'Submission Error',
                error: err.message || 'Unable to connect to Sarathi submission service.'
            });
        } finally {
            setSubmitting(false);
        }
    };

    const isSummarised = !matchedLeetcode && question?.recollectionType === 'randomised';
    const matchPercent = typeof matchedLeetcode?.similarityScore === 'number'
        ? `${Math.round(matchedLeetcode.similarityScore * 100)}%`
        : null;
    const currentLanguage = getLanguage(language);
    const qIdentifier = question?._id || question?.title || 'default';

    return (
        <div className="ide-container">
            {/* Top Navigation & Action Bar */}
            <div className="ide-top-bar">
                <div className="ide-top-left">
                    <button type="button" className="ide-back-btn" onClick={onBack}>
                        <ArrowLeftIcon size={14} /> Back to questions
                    </button>
                    <span className="ide-top-divider" aria-hidden="true" />
                    <div className="ide-title-group">
                        <span className="ide-problem-title" title={question?.title}>{question?.title || 'Coding workspace'}</span>
                        {question?.company && (
                            <span className="company-tag">
                                <CompanyLogo name={question.company} size={14} />
                                <span>{question.company}</span>
                            </span>
                        )}
                        {question?.difficulty && (
                            <span className={`difficulty-badge ${question.difficulty.toLowerCase()}`}>
                                {question.difficulty}
                            </span>
                        )}
                        <BookmarkButton question={question} />
                    </div>
                </div>


                <div className="ide-top-right">
                    {/* Language Switcher */}
                    <div className="lc-lang-dropdown-container" ref={langDropdownRef}>
                        <button
                            type="button"
                            className="lc-lang-btn"
                            onClick={() => setLangDropdownOpen(!langDropdownOpen)}
                            title="Select programming language"
                            aria-haspopup="listbox"
                            aria-expanded={langDropdownOpen}
                        >
                            <span className="lc-lang-btn-icon"><LanguageIcon lang={language} size={14} /></span>
                            <span className="lc-lang-btn-label">{currentLanguage.label}</span>
                            <span className="lc-lang-btn-caret" aria-hidden="true"><ChevronDownIcon size={13} /></span>
                        </button>
                        {langDropdownOpen && (
                            <div className="lc-lang-menu sar-drop-in" role="listbox">
                                {LANGUAGES.map((item) => (
                                    <button
                                        key={item.id}
                                        type="button"
                                        role="option"
                                        aria-selected={language === item.id}
                                        className={`lc-lang-menu-item ${language === item.id ? 'active' : ''}`}
                                        onClick={() => handleLanguageChange(item.id)}
                                    >
                                        <span className="lc-menu-icon"><LanguageIcon lang={item.id} size={15} /></span>
                                        <span className="lc-menu-label">{item.label}</span>
                                        {language === item.id && <span className="lc-menu-check"><CheckIcon size={13} color="currentColor" /></span>}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    <button
                        className="reset-template-btn"
                        onClick={handleResetCode}
                        title="Reset code to original template"
                    >
                        <UndoIcon size={12} />
                        <span>Reset</span>
                    </button>

                    <button
                        className="run-code-btn"
                        onClick={handleRunAllCode}
                        disabled={running || submitting}
                        title={token ? 'Run code against the sample test cases' : 'Sign in to run code'}
                    >
                        {running ? (
                            <span className="btn-content-flex"><SpinnerIcon size={12} /> Running...</span>
                        ) : (
                            <span className="btn-content-flex">{token ? <PlayIcon size={11} /> : <LockIcon size={11} />} Run</span>
                        )}
                    </button>

                    {canSubmit ? (
                        <button
                            className="submit-code-btn"
                            onClick={handleSubmitCode}
                            disabled={running || submitting}
                            title={token ? 'Submit for grading against sample and hidden test cases' : 'Sign in to submit'}
                        >
                            {submitting ? (
                                <span className="btn-content-flex"><SpinnerIcon size={13} /> Submitting...</span>
                            ) : (
                                <span className="btn-content-flex">{token ? <UploadIcon size={13} /> : <LockIcon size={13} />} Submit</span>
                            )}
                        </button>
                    ) : (
                        <span
                            className="ide-self-review-badge"
                            title="Reported question without official test cases: practise with Run + self-review checklist"
                        >
                            Reported Question — Self-Review Mode
                        </span>
                    )}
                </div>
            </div>

            {/* Sign-in prompt shown instead of calling the execution API as a guest */}
            {authPrompt && (
                <div className="ide-auth-banner" role="alert">
                    <LockIcon size={14} />
                    <span>{authPrompt}</span>
                    {onRequestAuth && (
                        <button type="button" className="ide-auth-banner-btn" onClick={onRequestAuth}>
                            Sign in to run code
                        </button>
                    )}
                    <button type="button" className="ide-auth-banner-close" onClick={() => setAuthPrompt(null)} aria-label="Dismiss">
                        <XIcon size={14} color="currentColor" />
                    </button>
                </div>
            )}

            {/* Split Screen Workspace */}
            <div className="ide-workspace-body">
                {/* Left Panel: Problem Statement, Examples & Submission Result */}
                <div className="ide-problem-panel">
                    <div className="left-panel-tab-bar">
                        <button
                            type="button"
                            className={`left-panel-tab-btn ${leftPanelTab === 'description' ? 'active' : ''}`}
                            onClick={() => setLeftPanelTab('description')}
                        >
                            <span className="left-panel-tab-icon"><DocumentIcon size={14} /></span> Description
                        </button>
                        {(submissionResult || submitting) && (
                            <button
                                type="button"
                                className={`left-panel-tab-btn accepted-tab ${leftPanelTab === 'submission' ? 'active' : ''} ${!submitting && submissionResult?.passed ? 'is-passed' : ''}`}
                                onClick={() => setLeftPanelTab('submission')}
                            >
                                <span className="left-panel-tab-icon accepted-icon">
                                    {submitting
                                        ? <SpinnerIcon size={13} />
                                        : submissionResult.passed ? <CheckIcon size={14} /> : <XIcon size={14} />}
                                </span>
                                <span>
                                    {submitting
                                        ? 'Grading...'
                                        : submissionResult.passed ? 'Accepted' : (submissionResult.status || 'Submission')}
                                </span>
                            </button>
                        )}
                    </div>

                    {leftPanelTab === 'description' ? (
                        <div className="problem-panel-inner">
                            <div className="problem-header-meta">
                                {canSubmit ? (
                                    <span className="ide-gradable-badge" title="Includes official sample & hidden test cases">
                                        IDE Gradable
                                    </span>
                                ) : (
                                    <span className="ide-self-review-pill" title="Reported question without official test cases">
                                        Self-Review Mode
                                    </span>
                                )}
                                {roundBucket && <span className="round-tag">{roundBucket}</span>}
                                {hasDistinctRawRound && (
                                    <span className="round-tag" title="Exact round reported in the source post">
                                        {question.round}
                                    </span>
                                )}
                                {question?.topic && <span className="round-tag">{question.topic}</span>}
                                {question?.year && <span className="recency-pill"><CalendarIcon size={12} /> {question.year}</span>}
                                {matchedLeetcode && matchedLeetcodeUrl ? (
                                    <a
                                        href={matchedLeetcodeUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className={`leetcode-header-pill ${matchedLeetcode.isPremium ? 'premium-header-pill' : ''}`}
                                        title={`View the closest LeetCode problem: ${matchedLeetcode.problemName}${matchedLeetcode.isPremium ? ' (requires LeetCode Premium)' : ''}`}
                                    >
                                        {matchedLeetcode.isPremium && <LockIcon size={11} />}
                                        {matchedLeetcode.isPremium ? 'LeetCode Premium: ' : 'LeetCode: '}
                                        {matchedLeetcode.problemName}{matchPercent ? ` (${matchPercent})` : ''}
                                        <ExternalLinkIcon size={11} />
                                    </a>
                                ) : isWhiteboardMode ? (
                                    <span
                                        className="ide-whiteboard-badge"
                                        title="Candidate-reported problem with no LeetCode match or sample I/O"
                                    >
                                        No LeetCode Match · Whiteboard / Approach Mode
                                    </span>
                                ) : (
                                    <span
                                        className="novel-header-pill"
                                        title="No close LeetCode equivalent was found for this question"
                                    >
                                        No LeetCode equivalent
                                    </span>
                                )}
                                {isSummarised && (
                                    <span className="round-tag" title="The post did not contain the full problem statement">
                                        Statement summarised from the post
                                    </span>
                                )}
                                <SourceList question={question} className="ide-source-link" />
                            </div>

                            {!hasSamples && (
                                <div className="ide-self-review-card" role="region" aria-label="Self-review checklist">
                                    <div className="ide-self-review-head">
                                        <span className="ide-self-review-title">Reported Question — Self-Review Mode</span>
                                        <span className="ide-self-review-progress tabular-nums">{checkedCount}/{SELF_REVIEW_CHECKLIST.length} checked</span>
                                    </div>
                                    <p className="ide-self-review-desc">
                                        No official test cases exist for this candidate-reported problem, so Submit is disabled.
                                        Use <strong>Run</strong> with custom input below and walk through this checklist:
                                    </p>
                                    <ul className="ide-self-review-list">
                                        {SELF_REVIEW_CHECKLIST.map((item, idx) => (
                                            <li key={item}>
                                                <label className="ide-self-review-item">
                                                    <input
                                                        type="checkbox"
                                                        checked={Boolean(selfReviewChecks[idx])}
                                                        onChange={() => toggleSelfReviewCheck(idx)}
                                                    />
                                                    <span>{item}</span>
                                                </label>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                            <h2 className="panel-heading">{question?.title}</h2>

                            <div className="panel-statement">
                                <p>{question?.problemStatement}</p>
                            </div>

                            {/* Examples Section (hidden/adapted when no sample I/O in Whiteboard Mode) */}
                            {hasSamples ? (
                                <div className="panel-examples-section">
                                    <h4 className="section-subtitle">Examples and test cases</h4>
                                    <div className="examples-list">
                                        {sampleCases.map((tc, idx) => (
                                            <div key={idx} className="example-card">
                                                <div className="example-card-header">
                                                    <span className="example-number-badge">Example {idx + 1}</span>
                                                    {tc.anyOrder && (
                                                        <span className="any-order-hint" title="The grader accepts the output elements in any order">
                                                            Any order accepted
                                                        </span>
                                                    )}
                                                    <button
                                                        type="button"
                                                        className="load-case-btn"
                                                        onClick={() => {
                                                            handleSelectCase(idx);
                                                            setActiveTab('testcase');
                                                        }}
                                                        title="Load this test case into the bottom console"
                                                    >
                                                        Test this case
                                                    </button>
                                                </div>
                                                <div className="example-field">
                                                    <span className="example-field-name">Input</span>
                                                    <code className="example-code-val">{tc.input}</code>
                                                </div>
                                                <div className="example-field">
                                                    <span className="example-field-name">Output</span>
                                                    <code className="example-code-val">{tc.output}</code>
                                                </div>
                                                {tc.explanation && (
                                                    <div className="example-field">
                                                        <span className="example-field-name">Explanation</span>
                                                        <span className="example-explanation-val">{tc.explanation}</span>
                                                    </div>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ) : (
                                <div className="panel-examples-section">
                                    <h4 className="section-subtitle">Whiteboard / Approach Notes</h4>
                                    <div className="ide-no-cases">
                                        No sample input/output cases were recorded in the source report. Outline your approach and complexity in the scratchpad on the right, or switch to Custom Input to run test code.
                                    </div>
                                </div>
                            )}

                            {/* Constraints */}
                            {question?.constraints && question.constraints.length > 0 && (
                                <div className="panel-constraints">
                                    <h4 className="section-subtitle">Constraints and complexity</h4>
                                    <ul>
                                        {question.constraints.map((c, i) => (
                                            <li key={i}>{c}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                            {/* LeetCode Reference Box OR Whiteboard Notice */}
                            {matchedLeetcode && matchedLeetcodeUrl ? (
                                <div className="matched-leetcode-box ide-leetcode-box">
                                    <div className="match-info">
                                        <span className="platform-tag">LeetCode</span>
                                        <span className="match-name">{matchedLeetcode.problemName}</span>
                                        {matchPercent && (
                                            <span className="similarity-badge">{matchPercent} match</span>
                                        )}
                                    </div>
                                    <a
                                        href={matchedLeetcodeUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="solve-leetcode-btn"
                                    >
                                        View on LeetCode <ExternalLinkIcon size={12} />
                                    </a>
                                </div>
                            ) : (
                                <div className="matched-leetcode-box ide-leetcode-box novel-problem-box">
                                    <div className="match-info">
                                        <span className="match-name">
                                            {isWhiteboardMode ? 'No LeetCode Match · Whiteboard / Approach Mode' : 'No LeetCode equivalent'}
                                        </span>
                                    </div>
                                    <p className="novel-problem-text">
                                        {hasSamples
                                            ? 'Reported by a candidate; submissions are graded against its stored test cases.'
                                            : 'Reported by a candidate with no sample test cases; use the Approach & Complexity scratchpad and Self-Review checklist to practise.'}
                                        {getDetailLevelLabel(question) ? ` ${getDetailLevelLabel(question)}.` : ''}
                                    </p>
                                </div>
                            )}

                            <SourceFooter question={question} />
                        </div>
                    ) : (
                        <div className="lc-submission-wrapper">
                            {submitting && (
                                <div className="lc-evaluating-state" role="status">
                                    <div className="mini-spinner" aria-hidden="true"></div>
                                    <div className="lc-evaluating-text">Grading against sample and hidden test cases...</div>
                                </div>
                            )}

                            {!submitting && submissionResult && (
                                <SubmissionReport
                                    result={submissionResult}
                                    authorName={user?.name}
                                    onBackToDescription={() => setLeftPanelTab('description')}
                                />
                            )}
                        </div>
                    )}
                </div>

                {/* Right Panel: Monaco Editor & Testcase Console */}
                <div className="ide-editor-panel">
                    <div className="editor-header-bar">
                        <div className="editor-file-tab">
                            <span className="editor-file-icon"><LanguageIcon lang={language} size={15} /></span>
                            <span className="editor-file-name">solution.{currentLanguage.ext}</span>
                        </div>
                        <span className="editor-tip">Run executes your code against the sample cases on the Sarathi server</span>
                    </div>

                    <div className="monaco-wrapper">
                        <Editor
                            key={`${qIdentifier}_${language}`}
                            height="100%"
                            language={language}
                            defaultValue={generateLeetCodeTemplate(language, question)}
                            onChange={(val) => {
                                codeRef.current = val || '';
                            }}
                            beforeMount={defineEditorThemes}
                            onMount={(editor) => {
                                editorRef.current = editor;
                                codeRef.current = editor.getValue();
                                focusStarterLine(editor);
                            }}
                            theme={editorThemeFor(theme)}
                            options={{
                                fontSize: 14,
                                fontFamily: "'JetBrains Mono', 'Fira Code', ui-monospace, Menlo, Consolas, monospace",
                                minimap: { enabled: false },
                                scrollBeyondLastLine: false,
                                automaticLayout: true,
                                tabSize: 4,
                                lineNumbers: 'on',
                                wordWrap: 'on',
                                cursorBlinking: 'smooth',
                                cursorSmoothCaretAnimation: 'on',
                                cursorSurroundingLines: 3,
                                autoClosingBrackets: 'always',
                                autoClosingQuotes: 'always',
                                fixedOverflowWidgets: true,
                                smoothScrolling: true,
                                padding: { top: 12, bottom: 20 }
                            }}
                        />
                    </div>

                    {/* Bottom Console: Whiteboard Approach Scratchpad (when ungradable) or Testcase & Test Result */}
                    <div className="ide-console-panel">
                        <div className="console-tab-header">
                            {!hasSamples && (
                                <button
                                    type="button"
                                    className={`console-tab-btn ${activeTab === 'whiteboard' ? 'active' : ''}`}
                                    onClick={() => setActiveTab('whiteboard')}
                                >
                                    Approach &amp; Complexity
                                </button>
                            )}
                            <button
                                type="button"
                                className={`console-tab-btn ${activeTab === 'testcase' ? 'active' : ''}`}
                                onClick={() => setActiveTab('testcase')}
                            >
                                {hasSamples ? 'Testcase' : 'Custom Input'}
                            </button>
                            <button
                                type="button"
                                className={`console-tab-btn ${activeTab === 'result' ? 'active' : ''}`}
                                onClick={() => setActiveTab('result')}
                            >
                                Test result {runResult && (
                                    <span className={`tab-dot ${runSummaryClass(runResult)}`} aria-hidden="true" />
                                )}
                            </button>

                            {activeTab === 'result' && runResult && typeof runResult.duration === 'number' && (
                                <span className="console-runtime-badge">
                                    Runtime: {runResult.duration} ms
                                </span>
                            )}
                        </div>

                        <div className="console-tab-content">
                            {/* TAB 0: WHITEBOARD APPROACH & COMPLEXITY SCRATCHPAD */}
                            {!hasSamples && activeTab === 'whiteboard' && (
                                <div className="ide-whiteboard-pane">
                                    <div className="ide-whiteboard-inputs">
                                        <div className="ide-whiteboard-approach">
                                            <label className="field-title" htmlFor="ide-approach-notes">
                                                Approach &amp; key invariants
                                            </label>
                                            <textarea
                                                id="ide-approach-notes"
                                                className="testcase-textarea"
                                                rows={3}
                                                value={approachNotes}
                                                onChange={(e) => setApproachNotes(e.target.value)}
                                                placeholder="Outline data structures, state transitions, edge cases, and trade-offs..."
                                            />
                                        </div>
                                        <div className="ide-whiteboard-complexity">
                                            <div className="ide-complexity-field">
                                                <label className="field-title" htmlFor="ide-time-note">Time complexity</label>
                                                <input
                                                    id="ide-time-note"
                                                    type="text"
                                                    className="ide-whiteboard-input"
                                                    value={timeComplexityNote}
                                                    onChange={(e) => setTimeComplexityNote(e.target.value)}
                                                    placeholder="e.g. O(N log N)"
                                                />
                                            </div>
                                            <div className="ide-complexity-field">
                                                <label className="field-title" htmlFor="ide-space-note">Space complexity</label>
                                                <input
                                                    id="ide-space-note"
                                                    type="text"
                                                    className="ide-whiteboard-input"
                                                    value={spaceComplexityNote}
                                                    onChange={(e) => setSpaceComplexityNote(e.target.value)}
                                                    placeholder="e.g. O(N)"
                                                />
                                            </div>
                                        </div>
                                    </div>
                                    <div className="ide-whiteboard-checklist">
                                        <div className="ide-whiteboard-check-head">
                                            <span>Self-Review Checklist</span>
                                            <span className="tabular-nums">{checkedCount}/{SELF_REVIEW_CHECKLIST.length}</span>
                                        </div>
                                        <ul className="ide-self-review-list compact">
                                            {SELF_REVIEW_CHECKLIST.map((item, idx) => (
                                                <li key={item}>
                                                    <label className="ide-self-review-item">
                                                        <input
                                                            type="checkbox"
                                                            checked={Boolean(selfReviewChecks[idx])}
                                                            onChange={() => toggleSelfReviewCheck(idx)}
                                                        />
                                                        <span>{item}</span>
                                                    </label>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                </div>
                            )}
                            {/* TAB 1: TESTCASE SELECTOR & EDITOR */}
                            {activeTab === 'testcase' && (
                                <div className="testcase-tab-pane">
                                    <div className="case-selector-bar">
                                        {sampleCases.map((_, idx) => (
                                            <button
                                                key={idx}
                                                type="button"
                                                className={`case-pill-btn ${selectedCaseIdx === idx ? 'active' : ''}`}
                                                onClick={() => handleSelectCase(idx)}
                                            >
                                                Case {idx + 1}
                                            </button>
                                        ))}
                                        <button
                                            type="button"
                                            className={`case-pill-btn custom ${selectedCaseIdx === 'custom' ? 'active' : ''}`}
                                            onClick={() => handleSelectCase('custom')}
                                        >
                                            + Custom case
                                        </button>

                                        {selectedCaseIdx !== 'custom' && (
                                            <button
                                                type="button"
                                                className="restore-case-btn"
                                                onClick={() => {
                                                    if (sampleCases[selectedCaseIdx]) {
                                                        setCurrentInput(sampleCases[selectedCaseIdx].input || '');
                                                        setCurrentExpected(sampleCases[selectedCaseIdx].output || '');
                                                    }
                                                }}
                                                title="Restore this test case to its original values"
                                            >
                                                <UndoIcon size={11} /> Restore default
                                            </button>
                                        )}
                                    </div>

                                    {!hasSamples && (
                                        <div className="testcase-hint-banner">
                                            <span className="hint-text">
                                                No official test cases are available for this problem, so submissions can't be graded. You can still run your code with a custom input. Add an expected output if you want your run checked.
                                            </span>
                                        </div>
                                    )}

                                    <div className="testcase-inputs-grid">
                                        <div className="testcase-input-col">
                                            <div className="field-header">
                                                <label className="field-title" htmlFor="ide-case-input">Input (standard input / arguments)</label>
                                            </div>
                                            <textarea
                                                id="ide-case-input"
                                                className="testcase-textarea"
                                                value={currentInput}
                                                onChange={(e) => setCurrentInput(e.target.value)}
                                                placeholder="Enter test input (e.g. test string, numbers, or array)..."
                                                rows={3}
                                            />
                                        </div>
                                        <div className="testcase-input-col">
                                            <div className="field-header">
                                                <label className="field-title" htmlFor="ide-case-expected">Expected output (optional, used for checking)</label>
                                            </div>
                                            <textarea
                                                id="ide-case-expected"
                                                className="testcase-textarea"
                                                value={currentExpected}
                                                onChange={(e) => setCurrentExpected(e.target.value)}
                                                placeholder="Leave empty to just see your program's output..."
                                                rows={3}
                                            />
                                        </div>
                                    </div>

                                    {selectedCaseIdx !== 'custom' && sampleCases[selectedCaseIdx]?.explanation && (
                                        <div className="testcase-hint-banner">
                                            <span className="hint-text">{sampleCases[selectedCaseIdx].explanation}</span>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* TAB 2: TEST EXECUTION RESULT */}
                            {activeTab === 'result' && (
                                <div className="console-result-view">
                                    {!runResult && !running && (
                                        <div className="console-empty-prompt leetcode-empty-prompt">
                                            {token ? 'You must run your code first' : 'Sign in to run code'}
                                        </div>
                                    )}

                                    {running && (
                                        <div className="console-running-prompt" role="status">
                                            <div className="mini-spinner" aria-hidden="true"></div>
                                            Compiling and executing your code on the Sarathi server...
                                        </div>
                                    )}

                                    {runResult && !running && (
                                        <RunResultView
                                            runResult={runResult}
                                            selectedIdx={selectedResultCaseIdx}
                                            onSelect={setSelectedResultCaseIdx}
                                        />
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

// Tab dot class for the overall run: 'pass' | 'fail' | 'neutral'
function runSummaryClass(runResult) {
    const cases = runResult?.cases || [];
    if (runResult?.error || cases.some(c => caseOutcome(c) === 'failed')) return 'fail';
    if (cases.length > 0 && cases.every(c => caseOutcome(c) === 'ungraded')) return 'neutral';
    return cases.length > 0 ? 'pass' : 'fail';
}

const STATUS_LABELS = {
    'Accepted': 'Accepted',
    'Wrong Answer': 'Wrong answer',
    'Runtime Error': 'Runtime error',
    'Compilation Error': 'Compilation error',
    'Memory Limit Exceeded': 'Memory limit exceeded',
    'Execution Error': 'Execution error',
    'Executed': 'Executed (no expected output to compare)'
};

function RunResultView({ runResult, selectedIdx, onSelect }) {
    const cases = runResult.cases || [];
    const gradedCases = cases.filter(c => caseOutcome(c) !== 'ungraded');
    const ungradedCount = cases.length - gradedCases.length;
    const passedCount = cases.filter(c => c.passed).length;
    const allUngraded = cases.length > 0 && gradedCases.length === 0 && !cases.some(c => c.error);
    const status = allUngraded ? 'Executed' : runResult.status;
    const statusLabel = STATUS_LABELS[status]
        || (status?.includes('Time Limit') ? 'Time limit exceeded (TLE)' : status);
    const currCase = cases[selectedIdx] || cases[0];

    return (
        <div className="result-details">
            <div className="result-status-row">
                <span className={`status-pill ${allUngraded ? 'neutral' : (status || '').toLowerCase().replace(/[\s()]/g, '-')}`}>
                    {statusLabel}
                </span>
                {cases.length > 0 && (
                    <span className="tested-case-tag">
                        {gradedCases.length > 0
                            ? `${passedCount} / ${gradedCases.length} checked cases passed`
                            : `${cases.length} case${cases.length === 1 ? '' : 's'} executed`}
                        {ungradedCount > 0 && gradedCases.length > 0 && ` · ${ungradedCount} not checked`}
                    </span>
                )}
                {typeof runResult.duration === 'number' && (
                    <span className="tested-duration-tag">
                        <ClockIcon size={12} /> Total runtime: {runResult.duration} ms
                    </span>
                )}
            </div>

            {runResult.error && (
                <div className="error-section">
                    <span className="output-label error-label">Error details</span>
                    <pre className="error-terminal">{runResult.error}</pre>
                </div>
            )}

            {cases.length > 0 && (
                <div className="result-case-selector">
                    {cases.map((c, idx) => {
                        const outcome = caseOutcome(c);
                        return (
                            <button
                                key={idx}
                                type="button"
                                className={`result-case-pill ${selectedIdx === idx ? 'active' : ''} ${outcome}`}
                                onClick={() => onSelect(idx)}
                                title={outcome === 'ungraded' ? 'No expected output: executed but not checked' : c.status}
                            >
                                <span className="case-indicator-icon" aria-hidden="true">
                                    {outcome === 'passed'
                                        ? <CheckIcon size={12} />
                                        : outcome === 'failed' ? <XIcon size={12} /> : <span className="case-ungraded-ring" />}
                                </span>
                                <span>Case {idx + 1}</span>
                            </button>
                        );
                    })}
                </div>
            )}

            {currCase && (
                <div className="active-case-detail-wrap">
                    {currCase.error && (
                        <div className="error-section">
                            <span className="output-label error-label">Error details</span>
                            <pre className="error-terminal">{currCase.error}</pre>
                        </div>
                    )}

                    <div className="result-comparison-grid">
                        <div className="comparison-col">
                            <span className="output-label">Input</span>
                            <pre className="comparison-terminal neutral">
                                {currCase.input || '(empty input)'}
                            </pre>
                        </div>
                        <div className="comparison-col">
                            <span className="output-label">Your output</span>
                            <pre className={`comparison-terminal ${caseOutcome(currCase) === 'passed' ? 'pass' : caseOutcome(currCase) === 'failed' ? 'fail' : 'neutral'}`}>
                                {currCase.output || '(empty output)'}
                            </pre>
                        </div>
                        <div className="comparison-col">
                            <span className="output-label">Expected output</span>
                            <pre className="comparison-terminal expected">
                                {String(currCase.expected ?? '').trim() ? currCase.expected : '(not provided — output not checked)'}
                            </pre>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

/** Result of a graded submission (sample + hidden cases), measured runtime and estimated complexity. */
function SubmissionReport({ result, authorName, onBackToDescription }) {
    const failing = result.failingCase;
    const sampleCount = result.sampleCount ?? 0;
    const complexity = result.complexity;
    const timeTaken = formatTimeTaken(result.timeTaken);
    const submittedAt = formatSubmissionDate(result.submittedAt);
    const hasCounts = typeof result.passedCount === 'number' && typeof result.totalCount === 'number';

    return (
        <div className="lc-submission-container">
            <div className="lc-submission-subhead">
                <button
                    type="button"
                    className="lc-back-link"
                    onClick={onBackToDescription}
                >
                    <ArrowLeftIcon size={13} /> Problem description
                </button>
            </div>

            <div className="lc-result-header-row">
                <div className="lc-result-title-group">
                    <h2 className={`lc-result-verdict ${result.passed ? 'accepted' : 'failed'}`}>
                        {result.passed ? 'Accepted' : (result.status || 'Wrong Answer')}
                    </h2>
                    {hasCounts && (
                        <span className="lc-testcases-badge">
                            {result.passedCount} / {result.totalCount} test cases passed
                            {typeof result.sampleCount === 'number' && typeof result.hiddenCount === 'number' && (
                                <> ({result.sampleCount} sample + {result.hiddenCount} hidden)</>
                            )}
                        </span>
                    )}
                    {timeTaken && (
                        <span className="lc-time-taken">
                            Time on question: {timeTaken}
                        </span>
                    )}
                </div>
            </div>

            {submittedAt && (
                <div className="lc-author-row">
                    <div className="lc-author-avatar" aria-hidden="true"><UserIcon size={12} /></div>
                    {authorName && <span className="lc-author-name">{authorName}</span>}
                    <span className="lc-author-date">submitted at {submittedAt}</span>
                </div>
            )}

            {result.error && (
                <div className="lc-failing-case-box">
                    <div className="lc-failing-title">{result.status || 'Submission Error'}</div>
                    <p className="lc-complexity-desc">{result.error}</p>
                </div>
            )}

            {(typeof result.duration === 'number' || result.runtimeDisplay) && (
                <div className="lc-metric-cards-row single">
                    <div className="lc-metric-card static">
                        <div className="lc-card-header">
                            <span className="lc-card-icon"><ClockIcon size={13} /></span> Runtime (measured on Sarathi server)
                        </div>
                        <div className="lc-card-body">
                            <span className="lc-card-val">
                                {result.runtimeDisplay || `${result.duration} ms`}
                            </span>
                        </div>
                    </div>
                </div>
            )}

            {complexity && (
                <div className="lc-complexity-box">
                    <div className="lc-complexity-header">
                        <span className="lc-complexity-title">Estimated complexity (static analysis)</span>
                        {complexity.statusTag && (
                            <span className={`lc-complexity-tag ${complexity.overallOptimal ? 'opt' : 'warn'}`}>
                                {complexity.statusTag}
                            </span>
                        )}
                    </div>
                    <div className="lc-complexity-grid">
                        <div className="lc-complexity-row">
                            <span className="lc-complexity-label">Time</span>
                            <span className="lc-complexity-pill">Yours: {complexity.userTimeComplexity || '—'}</span>
                            <span className="lc-complexity-pill">Optimal: {complexity.optimalTimeComplexity || '—'}</span>
                            <span className={`lc-complexity-tag ${complexity.isTimeOptimal ? 'opt' : 'warn'}`}>
                                {complexity.isTimeOptimal ? 'Optimal' : 'Can improve'}
                            </span>
                        </div>
                        <div className="lc-complexity-row">
                            <span className="lc-complexity-label">Space</span>
                            <span className="lc-complexity-pill">Yours: {complexity.userSpaceComplexity || '—'}</span>
                            <span className="lc-complexity-pill">Optimal: {complexity.optimalSpaceComplexity || '—'}</span>
                            <span className={`lc-complexity-tag ${complexity.isSpaceOptimal ? 'opt' : 'warn'}`}>
                                {complexity.isSpaceOptimal ? 'Optimal' : 'Can improve'}
                            </span>
                        </div>
                    </div>
                    {complexity.feedback && (
                        <p className="lc-complexity-desc">{complexity.feedback}</p>
                    )}
                    <p className="lc-complexity-note">
                        These are heuristic estimates from reading your code, not measurements.
                    </p>
                </div>
            )}

            {!result.passed && failing && (
                failing.isHidden ? (
                    <div className="lc-failing-case-box">
                        <div className="lc-failing-title">
                            Hidden test case #{failing.caseIdx - sampleCount + 1} failed
                            {failing.status ? ` (${failing.status})` : ''}
                        </div>
                        <p className="lc-complexity-desc">
                            Hidden test cases are not revealed. Re-check edge cases such as empty inputs, duplicates, large values and boundaries.
                        </p>
                    </div>
                ) : (
                    <div className="lc-failing-case-box">
                        <div className="lc-failing-title">
                            Failed on sample test case #{failing.caseIdx + 1}{failing.status ? ` (${failing.status})` : ''}:
                        </div>
                        <div className="lc-failing-grid">
                            <div>
                                <span className="lc-failing-label">Input</span>
                                <pre className="lc-failing-pre">{failing.input || '(empty)'}</pre>
                            </div>
                            <div>
                                <span className="lc-failing-label">Your output</span>
                                <pre className="lc-failing-pre fail">{failing.output || failing.error || '(empty)'}</pre>
                            </div>
                            <div>
                                <span className="lc-failing-label">Expected output</span>
                                <pre className="lc-failing-pre expected">{failing.expected || '(none)'}</pre>
                            </div>
                        </div>
                    </div>
                )
            )}
        </div>
    );
}

function IDE({ question, onBack, onRequestAuth }) {
    if (isMcq(question)) {
        return <McqWorkspace question={question} onBack={onBack} />;
    }
    // Aptitude reported without options (and any other non-coding question) is shown as reported, never as a quiz
    if (question?.category && question.category !== 'DSA') {
        return <ReportedWorkspace question={question} onBack={onBack} />;
    }
    return <CodingWorkspace question={question} onBack={onBack} onRequestAuth={onRequestAuth} />;
}

export default IDE;
