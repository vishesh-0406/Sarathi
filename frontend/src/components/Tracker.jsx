import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import CompanyLogo from './CompanyLogos';
import CompanyOnboardingModal from './CompanyOnboardingModal';
import MockAssessmentModal from './MockAssessmentModal';
import {
    TargetIcon,
    TrophyIcon,
    BookmarkIcon,
    BrainIcon,
    PlayIcon,
    ArrowRightIcon,
    CheckIcon,
    XIcon,
    SpinnerIcon,
    CalendarIcon,
    FlameIcon,
    ChevronDownIcon,
    DocumentIcon
} from './Icons';
import { API_BASE_URL } from '../config';
import { COMPANY_NAMES_PRODUCT_FIRST } from '../constants/companies';
import EmptyState from './EmptyState';
import './Tracker.css';

// The backend sends a tier/status name plus a hex colour; the UI picks a theme token from the name instead
const TIER_TONE = {
    'Strong Coverage': 'success',
    'Good Progress': 'accent',
    'Active Progression': 'warning'
};
const ROUND_STATUS_TONE = {
    'Fully practised': 'success',
    'In progress': 'warning'
};
const toneOf = (map, key) => map[key] || 'neutral';

const formatShortDate = (value) => new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

const ALL_COMPANIES = COMPANY_NAMES_PRODUCT_FIRST;

function Tracker({ onSolveQuestion, onOpenAuth, onSelectRoadmap }) {
    const { user, token, isAuthenticated, updateTargetCompany, updateTargetPlacementDate, toggleBookmark } = useAuth();
    // Last successful tracker payload is kept while refreshing so background refreshes never blank the page
    const [trackerState, setTrackerState] = useState({ key: null, data: null, error: null });
    const [reloadCount, setReloadCount] = useState(0);
    const [openingQuestionId, setOpeningQuestionId] = useState(null);
    const [openQuestionError, setOpenQuestionError] = useState(null);
    const [activeTab, setActiveTab] = useState('solved'); // 'solved' | 'bookmarks' | 'reports'
    const [companyDropdownOpen, setCompanyDropdownOpen] = useState(false);
    const [updatingCompany, setUpdatingCompany] = useState(false);
    const [dateModalOpen, setDateModalOpen] = useState(false);
    const [customDate, setCustomDate] = useState('');
    const [updatingDate, setUpdatingDate] = useState(false);
    const [hoveredCell, setHoveredCell] = useState(null);
    const [onboardingModalOpen, setOnboardingModalOpen] = useState(false);
    const [mockModal, setMockModal] = useState({
        isOpen: false,
        company: 'Amazon',
        roundNumber: 1,
        roundTitle: '',
        isComprehensive: false
    });

    const handleOpenMockTest = (roundNum, rTitle, isComp = false) => {
        if (!isAuthenticated) {
            if (onOpenAuth) onOpenAuth('login');
            return;
        }
        setMockModal({
            isOpen: true,
            company: trackerData?.targetCompany || user?.targetCompany || 'Amazon',
            roundNumber: roundNum,
            roundTitle: rTitle || (isComp ? `Full simulation` : `Round ${roundNum} mock test`),
            isComprehensive: isComp
        });
    };

    const handleCloseMockTest = () => {
        setMockModal(prev => ({ ...prev, isOpen: false }));
    };

    // Refetch whenever the session, target company or solved count changes, or a refresh is requested
    const requestKey = token ? `${token}|${user?.targetCompany}|${user?.solvedCount}|${reloadCount}` : null;

    useEffect(() => {
        if (!token || !requestKey) return undefined;
        const controller = new AbortController();

        fetch(`${API_BASE_URL}/user/tracker`, {
            headers: { 'Authorization': `Bearer ${token}` },
            signal: controller.signal
        })
            .then(async (res) => {
                const json = await res.json().catch(() => ({}));
                if (!res.ok || !json.success) {
                    throw new Error(json.message || `Failed to load tracker (HTTP ${res.status})`);
                }
                setTrackerState({ key: requestKey, data: json.tracker, error: null });
            })
            .catch((err) => {
                if (err.name === 'AbortError') return;
                console.error('Error fetching tracker metrics:', err);
                setTrackerState(prev => ({ ...prev, key: requestKey, error: err.message || 'Unable to connect to tracker service' }));
            });

        return () => controller.abort();
    }, [token, requestKey]);

    const trackerData = trackerState.data;
    const loading = Boolean(requestKey) && trackerState.key !== requestKey;
    const error = trackerState.key === requestKey ? trackerState.error : null;

    // Refresh tracker metrics in the background (keeps the current data on screen)
    const refreshTracker = () => setReloadCount(c => c + 1);

    const handleTestCompleted = () => {
        // Silently update tracker metrics and heatmap without unmounting the modal or showing a full-page loader
        refreshTracker();
    };

    // Tracker lists only carry a question summary: load the full question (statement, test cases) before opening the IDE
    const handleOpenQuestion = async (summary) => {
        const questionId = summary?._id || summary?.questionId;
        if (!questionId || openingQuestionId) return;
        setOpeningQuestionId(questionId);
        setOpenQuestionError(null);
        try {
            const res = await fetch(`${API_BASE_URL}/questions/${encodeURIComponent(questionId)}`);
            const question = await res.json().catch(() => null);
            if (!res.ok || !question?._id) {
                throw new Error(question?.message || `Could not load this question (HTTP ${res.status})`);
            }
            onSolveQuestion(question);
        } catch (err) {
            setOpenQuestionError(`Could not open "${summary?.title || 'question'}": ${err.message || 'network error'}`);
        } finally {
            setOpeningQuestionId(null);
        }
    };

    const handleSelectCompany = async (comp) => {
        setCompanyDropdownOpen(false);
        if (comp === trackerData?.targetCompany) return;

        try {
            setUpdatingCompany(true);
            const res = await updateTargetCompany(comp);
            if (res.success) {
                refreshTracker();
            }
        } catch (err) {
            console.error('Failed to update target company:', err);
        } finally {
            setUpdatingCompany(false);
        }
    };

    const handleSetPlacementDays = async (days) => {
        const target = new Date();
        target.setDate(target.getDate() + days);
        await savePlacementDate(target.toISOString());
    };

    const handleSaveCustomDate = async (e) => {
        e.preventDefault();
        if (!customDate) return;
        await savePlacementDate(new Date(customDate).toISOString());
    };

    const savePlacementDate = async (dateStr) => {
        try {
            setUpdatingDate(true);
            const res = await updateTargetPlacementDate(dateStr);
            if (res.success) {
                setDateModalOpen(false);
                refreshTracker();
            }
        } catch (err) {
            console.error('Failed to update target date:', err);
        } finally {
            setUpdatingDate(false);
        }
    };

    const handleRemoveBookmark = async (qId) => {
        const res = await toggleBookmark(qId);
        if (res.success) {
            refreshTracker();
        }
    };

    // GUEST PREVIEW MODE
    if (!isAuthenticated) {
        return (
            <div className="trk-page">
                <header className="trk-page-header">
                    <div className="trk-page-heading">
                        <p className="trk-eyebrow">Sankalp</p>
                        <h1 className="trk-page-title">Placement readiness tracker</h1>
                        <p className="trk-page-sub">
                            Sign in to get a formula-based 0–100% placement readiness score tailored to your dream company,
                            see how many real questions you have practised in each round, track your daily solving heatmap, and maintain a consistent prep streak.
                        </p>
                    </div>
                    <div className="trk-page-actions">
                        <button type="button" className="trk-btn trk-btn-primary" onClick={() => onOpenAuth('login')}>
                            Sign in to see your score
                        </button>
                    </div>
                </header>

                {/* Preview of the dashboard sections (not interactive) */}
                <div className="trk-preview-grid" aria-hidden="true">
                    <div className="trk-card trk-preview-card trk-preview-score">
                        <div className="trk-preview-ring">
                            <span className="trk-preview-ring-value">--%</span>
                            <span className="trk-preview-ring-label">Readiness</span>
                        </div>
                        <h3 className="trk-preview-title">Target company: Amazon</h3>
                        <p className="trk-muted-text">Track how much of your target company's real interview questions you have practised.</p>
                    </div>

                    <div className="trk-card trk-preview-card">
                        <h3 className="trk-preview-title">Round practice coverage</h3>
                        <ul className="trk-preview-list">
                            <li><span className="trk-dot"></span> See how many real questions you have practised in each hiring round</li>
                            <li><span className="trk-dot"></span> Rounds are built from candidates' own interview reports</li>
                        </ul>
                    </div>

                    <div className="trk-card trk-preview-card">
                        <h3 className="trk-preview-title">Activity heatmap and countdown</h3>
                        <p className="trk-muted-text trk-preview-note">Example: set your drive date to get a daily practice pace</p>
                        <div className="trk-preview-heatmap">
                            {Array.from({ length: 28 * 7 }).map((_, i) => (
                                <div key={i} className={`trk-mini-cell trk-level-${(i % 5 === 0) ? 2 : (i % 7 === 0) ? 4 : (i % 3 === 0) ? 1 : 0}`}></div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    if (loading && !trackerData) {
        return (
            <div className="trk-page trk-loading-state" role="status">
                <SpinnerIcon size={22} className="trk-spin" />
                <p>Loading your readiness data…</p>
            </div>
        );
    }

    if ((error || !trackerData) && !loading) {
        return (
            <div className="trk-page">
                <div className="trk-error-banner" role="alert">
                    <p>{error || 'Unable to load readiness data'}</p>
                    <button type="button" className="trk-btn trk-btn-secondary trk-btn-sm" onClick={refreshTracker}>Retry</button>
                </div>
            </div>
        );
    }


    const {
        targetCompany,
        readinessScore,
        readinessTier,
        stats = {},
        topicMastery = {},
        roundClearance = [],
        heatmap = { days: [], currentStreak: 0, longestStreak: 0, totalActiveDays: 0, totalActivities: 0 },
        countdown,
        insights = {},
        recommendedQuestions = [],
        solvedHistory = [],
        bookmarks = []
    } = trackerData;

    // Countdown values: use ?? so a real 0 is shown; "—" when no target date is set
    const dayNumber = trackerData.dayNumber ?? 1;
    const daysRemaining = countdown?.daysRemaining ?? null;
    const dailyPace = countdown?.dailyTargetPace ?? 0;
    // Pace is based on the target company's gradable real questions (capped benchmark)
    const paceLabel = (countdown?.targetBenchmark ?? 0) === 0
        ? 'no gradable questions yet'
        : dailyPace === 0
            ? 'goal reached'
            : `${dailyPace} problem${dailyPace === 1 ? '' : 's'}/day`;
    const targetDateLabel = countdown?.formattedTargetDate ?? 'Not set';
    const quizAccuracy = stats.totalQuizzesAttempted > 0
        ? `${Math.round(((stats.correctQuizzes ?? 0) / stats.totalQuizzesAttempted) * 100)}%`
        : '—';

    // Calculate SVG circle progress
    const radius = 54;
    const circumference = 2 * Math.PI * radius;
    const strokeDashoffset = circumference - (readinessScore / 100) * circumference;

    // Group heatmap into 28 weeks (columns of 7 days)
    const weeks = [];
    const totalDays = heatmap.days.length;
    for (let i = 0; i < totalDays; i += 7) {
        weeks.push(heatmap.days.slice(i, i + 7));
    }

    // Determine month labels for heatmap
    const monthLabels = [];
    let lastMonth = '';
    weeks.forEach((w, wIdx) => {
        if (w.length > 0) {
            const d = new Date(w[0].date);
            const m = d.toLocaleString('default', { month: 'short' });
            if (m !== lastMonth && wIdx % 4 === 0) {
                monthLabels.push({ index: wIdx, label: m });
                lastMonth = m;
            }
        }
    });

    const readinessTone = toneOf(TIER_TONE, readinessTier);
    const mockReports = trackerData?.mockTestReports || [];
    const fullyReady = readinessScore >= 100;

    return (
        <div className="trk-page">
            {/* PAGE HEADER: target company, day count, countdown and pace */}
            <header className="trk-page-header">
                <div className="trk-page-heading">
                    <p className="trk-eyebrow">
                        Sankalp <span className="trk-eyebrow-sep" aria-hidden="true">·</span> Day <span className="tabular-nums">{dayNumber}</span>
                    </p>
                    <h1 className="trk-page-title">{targetCompany} SDE placement roadmap</h1>
                    <p className="trk-page-sub">
                        {daysRemaining !== null ? (
                            <>
                                Day {dayNumber} of {daysRemaining + dayNumber}
                                <span className="trk-sep" aria-hidden="true">·</span>
                                <strong>{daysRemaining} day{daysRemaining === 1 ? '' : 's'} remaining</strong> until campus drive
                            </>
                        ) : (
                            <>Day {dayNumber}<span className="trk-sep" aria-hidden="true">·</span><strong>No campus drive date set</strong></>
                        )}
                        <span className="trk-sep" aria-hidden="true">·</span>
                        Recommended pace: <strong>{paceLabel}</strong>
                    </p>
                </div>
                <div className="trk-page-actions">
                    <button
                        type="button"
                        className="trk-btn trk-btn-secondary"
                        onClick={() => setOnboardingModalOpen(true)}
                        title="Change target company or reconfigure campus drive timeline"
                    >
                        Change plan
                    </button>
                </div>
            </header>

            {/* READINESS SCORE */}
            <section className="trk-card trk-readiness-card" aria-labelledby="trk-readiness-title">
                <div className={`trk-gauge trk-tone-${readinessTone}`}>
                    <svg className="trk-gauge-svg" viewBox="0 0 136 136" aria-hidden="true">
                        <circle
                            className="trk-gauge-track"
                            cx="68"
                            cy="68"
                            r={radius}
                            strokeWidth="10"
                        />
                        <circle
                            className="trk-gauge-fill"
                            cx="68"
                            cy="68"
                            r={radius}
                            strokeWidth="10"
                            strokeDasharray={circumference}
                            strokeDashoffset={strokeDashoffset}
                        />
                    </svg>
                    <div className="trk-gauge-inner">
                        <span className="trk-gauge-score">{readinessScore}%</span>
                        <span className="trk-gauge-label">Readiness</span>
                    </div>
                </div>

                <div className="trk-readiness-body">
                    <div className="trk-readiness-title-row">
                        <h2 id="trk-readiness-title" className="trk-card-title">Placement readiness</h2>
                        <span className={`trk-badge trk-tone-${readinessTone}`}>{readinessTier}</span>
                    </div>
                    <p className="trk-readiness-desc">
                        A simple formula: target-company questions solved, difficulty mix, aptitude accuracy and
                        topic spread. Every goal is capped by the real questions available, so practising all of
                        them counts as full marks.
                    </p>

                    <div className="trk-controls-row">
                        {/* Target company switcher */}
                        <div className="trk-control">
                            <span className="trk-control-label">Target company</span>
                            <div className="trk-dropdown">
                                <button
                                    type="button"
                                    className="trk-select-btn"
                                    onClick={() => setCompanyDropdownOpen(!companyDropdownOpen)}
                                    disabled={updatingCompany}
                                    aria-haspopup="true"
                                    aria-expanded={companyDropdownOpen}
                                >
                                    <CompanyLogo name={targetCompany} size={16} />
                                    <span className="trk-select-value">{targetCompany}</span>
                                    <ChevronDownIcon size={14} className={`trk-caret ${companyDropdownOpen ? 'open' : ''}`} />
                                </button>

                                {companyDropdownOpen && (
                                    <div className="trk-dropdown-menu">
                                        {ALL_COMPANIES.map(comp => (
                                            <button
                                                key={comp}
                                                type="button"
                                                className={`trk-dropdown-item ${comp === targetCompany ? 'active' : ''}`}
                                                onClick={() => handleSelectCompany(comp)}
                                            >
                                                <CompanyLogo name={comp} size={16} />
                                                <span>{comp}</span>
                                                {comp === targetCompany && <CheckIcon size={13} className="trk-dropdown-check" />}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Campus drive countdown */}
                        <div className="trk-control">
                            <span className="trk-control-label">Campus drive</span>
                            <button
                                type="button"
                                className="trk-select-btn trk-date-btn"
                                onClick={() => setDateModalOpen(true)}
                                title="Adjust your campus placement target date"
                            >
                                <CalendarIcon size={14} />
                                <span className="trk-select-value tabular-nums">
                                    {daysRemaining !== null ? `${daysRemaining} day${daysRemaining === 1 ? '' : 's'}` : '—'}
                                </span>
                                <span className="trk-date-sub">{targetDateLabel}</span>
                                <span className="trk-edit-hint">Edit</span>
                            </button>
                        </div>

                        {/* Recommended daily pace */}
                        <div className="trk-control">
                            <span className="trk-control-label">Pace</span>
                            <span className="trk-pace-value">
                                <FlameIcon size={14} />
                                <strong>{paceLabel}</strong>
                            </span>
                        </div>
                    </div>
                </div>
            </section>

            {/* STAT TILES */}
            <div className="trk-stat-grid">
                <div className="trk-stat-tile">
                    <span className="trk-stat-label"><TrophyIcon size={14} /> Problems solved</span>
                    <span className="trk-stat-value">{stats.totalSolved}</span>
                </div>
                <div className="trk-stat-tile">
                    <span className="trk-stat-label"><TargetIcon size={14} /> {targetCompany} questions</span>
                    <span className="trk-stat-value">{stats.targetCompanySolved}</span>
                </div>
                <div className="trk-stat-tile">
                    <span className="trk-stat-label"><BookmarkIcon size={14} /> Bookmarked</span>
                    <span className="trk-stat-value">{stats.totalBookmarks}</span>
                </div>
                <div className="trk-stat-tile">
                    <span className="trk-stat-label"><BrainIcon size={14} /> Aptitude accuracy</span>
                    <span className="trk-stat-value" title={stats.totalQuizzesAttempted > 0 ? `${stats.correctQuizzes ?? 0} of ${stats.totalQuizzesAttempted} correct` : 'No aptitude questions attempted yet'}>
                        {quizAccuracy}
                    </span>
                </div>
            </div>

            {/* DATE PICKER MODAL */}
            {dateModalOpen && (
                <div className="trk-modal-overlay" onClick={() => setDateModalOpen(false)}>
                    <div
                        className="trk-modal"
                        onClick={e => e.stopPropagation()}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="tracker-date-modal-title"
                    >
                        <div className="trk-modal-header">
                            <h3 id="tracker-date-modal-title">Set campus drive date</h3>
                            <button type="button" className="trk-icon-btn" onClick={() => setDateModalOpen(false)} aria-label="Close">
                                <XIcon size={16} color="currentColor" />
                            </button>
                        </div>
                        <p className="trk-modal-sub">
                            Choose when your target company's campus drive begins. Your daily practice pace is worked out from this date.
                        </p>

                        <div className="trk-preset-grid">
                            <button type="button" className="trk-btn trk-btn-secondary" onClick={() => handleSetPlacementDays(30)} disabled={updatingDate}>
                                30 days (1 month)
                            </button>
                            <button type="button" className="trk-btn trk-btn-secondary" onClick={() => handleSetPlacementDays(45)} disabled={updatingDate}>
                                45 days (standard)
                            </button>
                            <button type="button" className="trk-btn trk-btn-secondary" onClick={() => handleSetPlacementDays(60)} disabled={updatingDate}>
                                60 days (2 months)
                            </button>
                            <button type="button" className="trk-btn trk-btn-secondary" onClick={() => handleSetPlacementDays(90)} disabled={updatingDate}>
                                90 days (quarter)
                            </button>
                        </div>

                        <form onSubmit={handleSaveCustomDate} className="trk-date-form">
                            <label className="trk-form-label" htmlFor="tracker-custom-date">Or pick an exact date</label>
                            <div className="trk-date-row">
                                <input
                                    id="tracker-custom-date"
                                    type="date"
                                    className="trk-input"
                                    value={customDate}
                                    min={new Date().toISOString().split('T')[0]}
                                    onChange={e => setCustomDate(e.target.value)}
                                    required
                                />
                                <button type="submit" className="trk-btn trk-btn-primary" disabled={updatingDate || !customDate}>
                                    {updatingDate ? 'Saving…' : 'Set date'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ACTIVITY HEATMAP */}
            <section className="trk-card" aria-labelledby="trk-activity-title">
                <div className="trk-section-head">
                    <div>
                        <div className="trk-title-row">
                            <h2 id="trk-activity-title" className="trk-card-title">Activity</h2>
                            <span className="trk-badge">Auto-updated</span>
                        </div>
                        <p className="trk-section-sub">
                            Every solved coding problem in any round, aptitude test, and mock assessment updates this activity map automatically.
                        </p>
                    </div>
                </div>

                <dl className="trk-streak-row">
                    <div className="trk-streak">
                        <dt>Current streak</dt>
                        <dd>{heatmap.currentStreak} <span>day{heatmap.currentStreak === 1 ? '' : 's'}</span></dd>
                    </div>
                    <div className="trk-streak">
                        <dt>Longest streak</dt>
                        <dd>{heatmap.longestStreak} <span>day{heatmap.longestStreak === 1 ? '' : 's'}</span></dd>
                    </div>
                    <div className="trk-streak">
                        <dt>Active days</dt>
                        <dd>{heatmap.totalActiveDays}</dd>
                    </div>
                    <div className="trk-streak">
                        <dt>Total submissions</dt>
                        <dd>{heatmap.totalActivities}</dd>
                    </div>
                </dl>

                <div className="trk-heatmap-scroll">
                    <div className="trk-heatmap">
                        {/* Day of week labels (Mon, Wed, Fri) */}
                        <div className="trk-heatmap-days" aria-hidden="true">
                            <span></span>
                            <span>Mon</span>
                            <span></span>
                            <span>Wed</span>
                            <span></span>
                            <span>Fri</span>
                            <span></span>
                        </div>

                        {/* 28-week heatmap columns */}
                        <div className="trk-heatmap-weeks">
                            {weeks.map((week, wIdx) => (
                                <div key={wIdx} className="trk-heatmap-week">
                                    {week.map((day) => (
                                        <div
                                            key={day.date}
                                            className={`trk-cell trk-level-${day.level}`}
                                            onMouseEnter={() => setHoveredCell(day)}
                                            onMouseLeave={() => setHoveredCell(null)}
                                        />
                                    ))}
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                <div className="trk-heatmap-foot">
                    <div className="trk-heatmap-readout" aria-live="polite">
                        {hoveredCell && (
                            <>
                                <strong className="tabular-nums">{hoveredCell.count} question{hoveredCell.count === 1 ? '' : 's'} solved / attempted</strong>
                                <span> on {new Date(hoveredCell.date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</span>
                            </>
                        )}
                    </div>
                    <div className="trk-legend" aria-hidden="true">
                        <span>Less</span>
                        <span className="trk-cell trk-level-0"></span>
                        <span className="trk-cell trk-level-1"></span>
                        <span className="trk-cell trk-level-2"></span>
                        <span className="trk-cell trk-level-3"></span>
                        <span className="trk-cell trk-level-4"></span>
                        <span>More</span>
                    </div>
                </div>
            </section>

            {/* ROUND-BY-ROUND PRACTICE COVERAGE */}
            <section className="trk-card" aria-labelledby="trk-rounds-title">
                <div className="trk-section-head">
                    <div>
                        <h2 id="trk-rounds-title" className="trk-card-title">Round practice coverage</h2>
                        <p className="trk-section-sub">
                            How many of the gradable questions reported for each <strong>{targetCompany}</strong> round you have practised.
                            This measures your coverage of real questions, not a probability of clearing the round.
                        </p>
                    </div>
                    <span className="trk-meta">{roundClearance.length} hiring stage{roundClearance.length === 1 ? '' : 's'}</span>
                </div>

                <div className="trk-round-grid">
                    {roundClearance.map((rc) => {
                        const tone = toneOf(ROUND_STATUS_TONE, rc.status);
                        const allPractised = rc.gradableQuestions > 0 && rc.coveragePercent >= 100;
                        return (
                            <article key={rc.roundNumber} className="trk-round-card">
                                <div className="trk-round-head">
                                    <span className="trk-badge">Round {rc.roundNumber}</span>
                                    <span className={`trk-badge trk-tone-${tone}`}>{rc.status}</span>
                                </div>

                                <div>
                                    <h3 className="trk-round-name">{rc.name}</h3>
                                    <p className="trk-round-desc">{rc.description}</p>
                                </div>

                                {/* Coverage meter: practised / gradable real questions in this round */}
                                <div className="trk-meter">
                                    <div className="trk-meter-head">
                                        <span className={`trk-meter-value trk-tone-${tone}`}>
                                            {rc.gradableQuestions > 0 ? `${rc.coveragePercent}%` : '—'}
                                        </span>
                                        <span className="trk-meter-caption">
                                            {rc.gradableQuestions > 0
                                                ? `${rc.practisedCount} of ${rc.gradableQuestions} gradable practised`
                                                : `${rc.totalQuestions} question${rc.totalQuestions === 1 ? '' : 's'} to rehearse`}
                                        </span>
                                    </div>
                                    <div className="trk-progress">
                                        <div
                                            className={`trk-progress-fill trk-tone-${tone}`}
                                            style={{ width: `${Math.min(100, rc.coveragePercent)}%` }}
                                        ></div>
                                    </div>
                                </div>

                                {/* Topics reported in this round's real questions */}
                                {rc.reportedTopics?.length > 0 && (
                                    <div className="trk-chip-row">
                                        {rc.reportedTopics.map(({ topic, count }) => (
                                            <span key={topic} className="trk-chip" title={`Reported ${count} time${count === 1 ? '' : 's'} in this round`}>{topic} <span className="trk-chip-count">{count}</span></span>
                                        ))}
                                    </div>
                                )}

                                {/* General tip for this kind of round */}
                                <p className="trk-round-tip">{rc.roundTip}</p>

                                {/* Actions: take the round mock test, practise in the roadmap */}
                                <div className="trk-round-actions">
                                    <button
                                        type="button"
                                        className={`trk-btn ${allPractised ? 'trk-btn-primary' : 'trk-btn-secondary'} trk-btn-block`}
                                        onClick={() => handleOpenMockTest(rc.roundNumber, `${rc.name} mock test`, false)}
                                    >
                                        <TargetIcon size={14} />
                                        <span>
                                            {allPractised
                                                ? `Take round ${rc.roundNumber} mock test (all practised)`
                                                : `Take round ${rc.roundNumber} mock test`}
                                        </span>
                                    </button>

                                    {onSelectRoadmap && (
                                        <button
                                            type="button"
                                            className="trk-btn trk-btn-ghost trk-btn-block"
                                            onClick={() => onSelectRoadmap(targetCompany)}
                                        >
                                            <span>Practise round {rc.roundNumber} in roadmap</span>
                                            <ArrowRightIcon size={13} />
                                        </button>
                                    )}
                                </div>
                            </article>
                        );
                    })}
                </div>
            </section>

            {/* FULL COMPANY MOCK SIMULATION */}
            <section className={`trk-card trk-sim-card ${fullyReady ? 'is-ready' : ''}`} aria-labelledby="trk-sim-title">
                <div className="trk-sim-icon" aria-hidden="true">
                    <TrophyIcon size={20} />
                </div>
                <div className="trk-sim-body">
                    <span className={`trk-badge ${fullyReady ? 'trk-tone-success' : ''}`}>
                        {fullyReady ? '100% readiness reached — full mock test available' : <>Readiness <span className="tabular-nums">{readinessScore}% / 100%</span></>}
                    </span>
                    <h2 id="trk-sim-title" className="trk-card-title">Full {targetCompany} campus drive simulation</h2>
                    <p className="trk-section-sub">
                        A timed, end-to-end mock covering every recruitment round, followed by a report of your strong and weak topics.
                    </p>
                </div>
                <div className="trk-sim-action">
                    <button
                        type="button"
                        className={`trk-btn ${fullyReady ? 'trk-btn-primary' : 'trk-btn-secondary'}`}
                        onClick={() => handleOpenMockTest(0, `Full ${targetCompany} campus drive simulation`, true)}
                    >
                        <span>{fullyReady ? 'Take full mock test' : 'Take full simulation'}</span>
                        <ArrowRightIcon size={14} />
                    </button>
                </div>
            </section>

            {/* TOPIC MASTERY */}
            <section className="trk-card" aria-labelledby="trk-mastery-title">
                <div className="trk-section-head">
                    <div>
                        <h2 id="trk-mastery-title" className="trk-card-title">Topic mastery</h2>
                        <p className="trk-section-sub">Goals are capped by the real gradable questions available for each topic.</p>
                    </div>
                    <span className="trk-meta">6 core topics</span>
                </div>
                <div className="trk-mastery-grid">
                    {Object.entries(topicMastery).map(([topicName, info]) => {
                        // Goals are capped by the real gradable questions available for each pillar
                        const target = info.target ?? 0;
                        const pct = target > 0 ? Math.min(100, Math.round((info.solved / target) * 100)) : 0;
                        const tone = pct >= 80 ? 'success' : pct >= 40 ? 'accent' : 'warning';
                        return (
                            <div key={topicName} className="trk-mastery-item">
                                <div className="trk-mastery-head">
                                    <span className="trk-mastery-name">{topicName}</span>
                                    <span className="trk-mastery-counts" title={`${info.available ?? 0} gradable real question(s) available`}>
                                        {info.isMastered && (
                                            <span className="trk-goal-reached" title="Goal reached">
                                                <CheckIcon size={12} /> Goal reached
                                            </span>
                                        )}
                                        {target > 0 ? `${info.solved} practised · goal ${target}` : 'No gradable questions yet'}
                                    </span>
                                </div>
                                <div className="trk-progress">
                                    <div className={`trk-progress-fill trk-tone-${tone}`} style={{ width: `${pct}%` }}></div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </section>

            {/* INSIGHTS & RECOMMENDED QUESTIONS */}
            <section className="trk-card" aria-labelledby="trk-insights-title">
                <div className="trk-section-head">
                    <div>
                        <h2 id="trk-insights-title" className="trk-card-title">Insights and next questions</h2>
                        <p className="trk-section-sub">For {targetCompany}</p>
                    </div>
                </div>

                {insights.strategicAdvice && (
                    <p className="trk-advice">{insights.strategicAdvice}</p>
                )}

                <div className="trk-insight-grid">
                    <div className="trk-insight-col">
                        <span className="trk-insight-label">Strengths</span>
                        <div className="trk-chip-row">
                            {(insights.strengths || []).map((str, idx) => (
                                <span key={idx} className="trk-badge trk-tone-success">{str}</span>
                            ))}
                            {(insights.strengths || []).length === 0 && <span className="trk-muted-text">None yet</span>}
                        </div>
                    </div>
                    <div className="trk-insight-col">
                        <span className="trk-insight-label">Weak topics</span>
                        <div className="trk-chip-row">
                            {(insights.blindspots || []).map((b, idx) => (
                                <span key={idx} className="trk-badge trk-tone-warning">{b}</span>
                            ))}
                            {(insights.blindspots || []).length === 0 && <span className="trk-muted-text">None</span>}
                        </div>
                    </div>
                </div>

                {/* Recommended questions */}
                <div className="trk-rec-section">
                    <h3 className="trk-subsection-title">Questions to practise next</h3>
                    {openQuestionError && (
                        <div className="trk-error-banner" role="alert">
                            <p>{openQuestionError}</p>
                        </div>
                    )}
                    {recommendedQuestions.length === 0 && (
                        <EmptyState
                            compact
                            message={`No questions to recommend for ${targetCompany} right now. Sarathi only recommends questions from real candidates' posts — check back after the next data update, or switch your target company.`}
                        />
                    )}
                    <div className="trk-rec-grid">
                        {recommendedQuestions.map((q) => (
                            <article key={q._id} className="trk-rec-card">
                                <div className="trk-rec-tags">
                                    <span className="trk-company-chip">
                                        <CompanyLogo name={q.company || targetCompany} size={14} />
                                        <span>{q.company || targetCompany}</span>
                                    </span>
                                    {q.difficulty && (
                                        <span className={`trk-badge trk-diff-${q.difficulty.toLowerCase()}`}>
                                            {q.difficulty}
                                        </span>
                                    )}
                                </div>
                                {(q.round || q.topic) && <span className="trk-rec-round">{q.round || q.topic}</span>}

                                <h4 className="trk-rec-title">{q.title}</h4>
                                <p className="trk-rec-snippet">
                                    {String(q.problemStatement || '').length > 110
                                        ? `${q.problemStatement.slice(0, 110)}...`
                                        : q.problemStatement}
                                </p>

                                <button
                                    type="button"
                                    className="trk-btn trk-btn-secondary trk-btn-sm trk-rec-btn"
                                    onClick={() => handleOpenQuestion(q)}
                                    disabled={Boolean(openingQuestionId)}
                                >
                                    {openingQuestionId === q._id ? <SpinnerIcon size={12} className="trk-spin" /> : <PlayIcon size={12} />}
                                    <span>{openingQuestionId === q._id ? 'Opening…' : (q.category && q.category !== 'DSA' ? 'Open question' : 'Solve in IDE')}</span>
                                </button>
                            </article>
                        ))}
                    </div>
                </div>
            </section>

            {/* HISTORY: SOLVED / BOOKMARKS / MOCK TEST REPORTS */}
            <section className="trk-card trk-history-card" aria-label="History">
                <div className="trk-tabs" role="tablist">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'solved'}
                        className={`trk-tab ${activeTab === 'solved' ? 'active' : ''}`}
                        onClick={() => setActiveTab('solved')}
                    >
                        Solved <span className="trk-tab-count">{solvedHistory.length}</span>
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'bookmarks'}
                        className={`trk-tab ${activeTab === 'bookmarks' ? 'active' : ''}`}
                        onClick={() => setActiveTab('bookmarks')}
                    >
                        Bookmarks <span className="trk-tab-count">{bookmarks.length}</span>
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'reports'}
                        className={`trk-tab ${activeTab === 'reports' ? 'active' : ''}`}
                        onClick={() => setActiveTab('reports')}
                    >
                        Mock test reports <span className="trk-tab-count">{mockReports.length}</span>
                    </button>
                </div>

                <div className="trk-tab-panel" key={activeTab}>
                    {openQuestionError && (
                        <div className="trk-error-banner" role="alert">
                            <p>{openQuestionError}</p>
                        </div>
                    )}
                    {activeTab === 'solved' && (
                        solvedHistory.length === 0 ? (
                            <div className="trk-empty">
                                <TrophyIcon size={20} />
                                <p>No questions solved yet. Solve one in the IDE and it will show up here and on your activity heatmap.</p>
                            </div>
                        ) : (
                            <div className="trk-table-wrap">
                                <table className="trk-table">
                                    <thead>
                                        <tr>
                                            <th>Problem</th>
                                            <th>Company</th>
                                            <th>Difficulty</th>
                                            <th>Language</th>
                                            <th>Solved on</th>
                                            <th><span className="trk-sr-only">Action</span></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {solvedHistory.map((item, idx) => (
                                            <tr key={idx}>
                                                <td className="trk-table-title">{item.title}</td>
                                                <td>
                                                    <span className="trk-company-inline">
                                                        <CompanyLogo name={item.company} size={14} />
                                                        <span>{item.company}</span>
                                                    </span>
                                                </td>
                                                <td>
                                                    <span className={`trk-badge trk-diff-${(item.difficulty || 'medium').toLowerCase()}`}>
                                                        {item.difficulty}
                                                    </span>
                                                </td>
                                                <td><code className="trk-code-tag">{item.language}</code></td>
                                                <td className="trk-table-date">{formatShortDate(item.solvedAt)}</td>
                                                <td className="trk-table-actions">
                                                    <button
                                                        type="button"
                                                        className="trk-btn trk-btn-secondary trk-btn-sm"
                                                        onClick={() => handleOpenQuestion({ _id: item.questionId, title: item.title })}
                                                        disabled={Boolean(openingQuestionId)}
                                                    >
                                                        {openingQuestionId === item.questionId ? 'Opening…' : 'Review'}
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )
                    )}

                    {activeTab === 'bookmarks' && (
                        bookmarks.length === 0 ? (
                            <div className="trk-empty">
                                <BookmarkIcon size={20} />
                                <p>No bookmarked questions yet. Use the Bookmark button in the IDE to save questions for revision.</p>
                            </div>
                        ) : (
                            <div className="trk-table-wrap">
                                <table className="trk-table">
                                    <thead>
                                        <tr>
                                            <th>Problem</th>
                                            <th>Company</th>
                                            <th>Difficulty</th>
                                            <th>Category</th>
                                            <th><span className="trk-sr-only">Actions</span></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {bookmarks.map((bm) => (
                                            <tr key={bm._id}>
                                                <td className="trk-table-title">{bm.title}</td>
                                                <td>
                                                    <span className="trk-company-inline">
                                                        <CompanyLogo name={bm.company} size={14} />
                                                        <span>{bm.company}</span>
                                                    </span>
                                                </td>
                                                <td>
                                                    <span className={`trk-badge trk-diff-${(bm.difficulty || 'medium').toLowerCase()}`}>
                                                        {bm.difficulty}
                                                    </span>
                                                </td>
                                                <td><span className="trk-badge">{bm.category}</span></td>
                                                <td className="trk-table-actions">
                                                    <button
                                                        type="button"
                                                        className="trk-btn trk-btn-secondary trk-btn-sm"
                                                        onClick={() => handleOpenQuestion(bm)}
                                                        disabled={Boolean(openingQuestionId)}
                                                    >
                                                        {openingQuestionId === bm._id ? 'Opening…' : 'Solve'}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="trk-btn trk-btn-danger trk-btn-sm"
                                                        onClick={() => handleRemoveBookmark(bm._id)}
                                                        title="Remove from bookmarks"
                                                    >
                                                        Remove
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )
                    )}

                    {activeTab === 'reports' && (
                        mockReports.length === 0 ? (
                            <div className="trk-empty">
                                <DocumentIcon size={20} />
                                <p>No mock test reports yet. Take a round mock test above or the full simulation to get a report.</p>
                            </div>
                        ) : (
                            <div className="trk-report-grid">
                                {mockReports.map((rep, idx) => (
                                    <article key={idx} className="trk-report-card">
                                        <div className="trk-report-head">
                                            <div className="trk-report-heading">
                                                <span className="trk-badge">
                                                    {rep.isComprehensive ? 'Full campus drive simulation' : `Round ${rep.roundNumber}`}
                                                </span>
                                                <h4 className="trk-report-title">{rep.roundTitle}</h4>
                                            </div>
                                            <div className="trk-report-score">
                                                <span className="trk-report-score-value">{rep.score == null ? '—' : `${rep.score}%`}</span>
                                                <span className={`trk-report-result ${rep.passed ? 'trk-tone-success' : rep.score == null ? 'trk-tone-neutral' : 'trk-tone-warning'}`}>
                                                    {rep.passed ? 'Passed' : rep.score == null ? 'Self-review only' : 'Needs practice'}
                                                </span>
                                            </div>
                                        </div>

                                        <dl className="trk-report-zones">
                                            <div className="trk-zone-row">
                                                <dt>Strong</dt>
                                                <dd>
                                                    {(rep.strongZones || []).slice(0, 3).map((z, zIdx) => (
                                                        <span key={zIdx} className="trk-badge trk-tone-success">{z}</span>
                                                    ))}
                                                </dd>
                                            </div>
                                            <div className="trk-zone-row">
                                                <dt>Weak</dt>
                                                <dd>
                                                    {(rep.weakZones || []).slice(0, 3).map((z, zIdx) => (
                                                        <span key={zIdx} className="trk-badge trk-tone-danger">{z}</span>
                                                    ))}
                                                </dd>
                                            </div>
                                        </dl>

                                        <div className="trk-report-foot">
                                            <span className="trk-table-date">{formatShortDate(rep.completedAt)}</span>
                                            <button
                                                type="button"
                                                className="trk-btn trk-btn-secondary trk-btn-sm"
                                                onClick={() => handleOpenMockTest(rep.roundNumber, rep.roundTitle, rep.isComprehensive)}
                                            >
                                                <span>Retake</span>
                                                <ArrowRightIcon size={12} />
                                            </button>
                                        </div>
                                    </article>
                                ))}
                            </div>
                        )
                    )}
                </div>
            </section>

            {/* COMPANY ONBOARDING / PLAN CHANGE MODAL */}
            <CompanyOnboardingModal
                isOpen={onboardingModalOpen}
                onClose={() => setOnboardingModalOpen(false)}
                onComplete={() => {
                    setOnboardingModalOpen(false);
                    refreshTracker();
                }}
            />

            {/* MOCK ASSESSMENT MODAL */}
            {/* Mounted only while open, so every opening starts a fresh assessment session */}
            {mockModal.isOpen && (
                <MockAssessmentModal
                    company={mockModal.company}
                    roundNumber={mockModal.roundNumber}
                    roundTitle={mockModal.roundTitle}
                    isComprehensive={mockModal.isComprehensive}
                    onClose={handleCloseMockTest}
                    onSolveQuestion={handleOpenQuestion}
                    onTestCompleted={handleTestCompleted}
                />
            )}
        </div>
    );
}

export default Tracker;
