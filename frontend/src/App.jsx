import { useState } from 'react';
import Navbar from './components/Navbar';
import Companies from './components/Companies';
import DSA from './components/DSA';
import Aptitude from './components/Aptitude';
import Interviews from './components/Interviews';
import Roadmap from './components/Roadmap';
import IDE from './components/IDE';
import Tracker from './components/Tracker';
import AuthModal from './components/AuthModal';
import CompanyOnboardingModal from './components/CompanyOnboardingModal';
import { CompanyLogo } from './components/CompanyLogos';
import { useAuth } from './context/AuthContext';
import { API_BASE_URL } from './config';
import { COMPANIES, POPULAR_COMPANY_NAMES, countQuestionsByCompany, getCompanyTypeLabel } from './constants/companies';
import { useFetchJson } from './hooks/useFetchJson';
import { useSiteStats } from './hooks/useRealData';
import { formatCount, formatPostDate } from './utils/questions';

import {
    RoadmapIcon,
    DSAIcon,
    InterviewIcon,
    SearchIcon,
    ArrowLeftIcon,
    ArrowRightIcon
} from './components/Icons';
import './App.css';

const POPULAR_COMPANIES = POPULAR_COMPANY_NAMES
    .map(name => COMPANIES.find(c => c.name === name))
    .filter(Boolean)
    .map(c => ({ name: c.name, type: c.type, role: c.homeRole || c.role, badge: getCompanyTypeLabel(c.type) }));

// Title shown above each inner page
const VIEW_TITLES = {
    roadmap: 'Roadmaps',
    tracker: 'Sankalp tracker',
    companies: 'Companies',
    dsa: 'DSA questions',
    aptitude: 'Aptitude',
    interviews: 'Interview questions'
};

/** Inner page frame: a quiet back link plus the page name (pages do not repeat their own back button). */
function PageFrame({ backLabel, onBack, title, className = '', children }) {
    return (
        <div className={`view-wrapper ${className}`}>
            <div className="view-breadcrumb-bar">
                <button type="button" className="breadcrumb-back-btn" onClick={onBack}>
                    <ArrowLeftIcon size={14} />
                    <span>{backLabel}</span>
                </button>
                <span className="breadcrumb-sep" aria-hidden="true">/</span>
                <span className="breadcrumb-current">{title}</span>
            </div>
            {children}
        </div>
    );
}

function App() {
    const { user } = useAuth();
    const { stats } = useSiteStats();
    const { data: allQuestionsData } = useFetchJson(`${API_BASE_URL}/questions`);
    const countsByCompany = countQuestionsByCompany(allQuestionsData);
    const byCategory = stats?.byCategory || {};
    const latestReportDate = formatPostDate(stats?.latestReportAt);
    const [activeView, setActiveView] = useState('home'); // 'home' | 'roadmap' | 'companies' | 'dsa' | 'aptitude' | 'interviews' | 'tracker'
    const [activeIdeQuestion, setActiveIdeQuestion] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedCompanyForRoadmap, setSelectedCompanyForRoadmap] = useState('Amazon');
    const [authModal, setAuthModal] = useState({ isOpen: false, mode: 'login' });
    const [onboardingOpen, setOnboardingOpen] = useState(false);
    const [prevUserId, setPrevUserId] = useState(null);

    // When a different user signs in: open the tracker and trigger Day 1 onboarding if needed.
    // (State adjusted during render instead of in an effect, per React's "storing information from previous renders" pattern.)
    const currentUserId = user?._id ?? null;
    if (currentUserId !== prevUserId) {
        setPrevUserId(currentUserId);
        if (user) {
            setActiveView('tracker');
            if (user.targetCompany) {
                setSelectedCompanyForRoadmap(user.targetCompany);
            }
            if (!user.hasCompletedOnboarding) {
                setOnboardingOpen(true);
            }
        } else {
            setOnboardingOpen(false);
        }
    }

    const handleOnboardingComplete = (updatedUser) => {
        setOnboardingOpen(false);
        if (updatedUser?.targetCompany) {
            setSelectedCompanyForRoadmap(updatedUser.targetCompany);
        }
        setActiveView('tracker');
    };

    const handleOpenAuth = (mode = 'login') => {
        setAuthModal({ isOpen: true, mode });
    };

    const handleCloseAuth = () => {
        setAuthModal(prev => ({ ...prev, isOpen: false }));
    };

    // New pages start at the top immediately; a smooth scroll would show the old page scrolling away
    const handleNavigate = (viewName) => {
        setActiveIdeQuestion(null);
        setActiveView(viewName);
        window.scrollTo({ top: 0, behavior: 'instant' });
    };

    const handleOpenIDE = (question) => {
        setActiveIdeQuestion(question);
        window.scrollTo({ top: 0, behavior: 'instant' });
    };

    const handleBackFromIDE = () => {
        setActiveIdeQuestion(null);
        window.scrollTo({ top: 0, behavior: 'instant' });
    };

    const handleSearch = (e) => {
        e.preventDefault();
        const q = searchQuery.trim().toLowerCase();
        if (!q) return;

        // Check if query matches a company
        const matchComp = POPULAR_COMPANIES.find(c => c.name.toLowerCase().includes(q));
        if (matchComp) {
            setSelectedCompanyForRoadmap(matchComp.name);
            handleNavigate('roadmap');
        } else if (q.includes('dsa') || q.includes('code') || q.includes('tree') || q.includes('graph') || q.includes('dp')) {
            handleNavigate('dsa');
        } else if (q.includes('interview') || q.includes('hr') || q.includes('star') || q.includes('design')) {
            handleNavigate('interviews');
        } else {
            handleNavigate('roadmap');
        }
    };

    const handleLaunchCompanyRoadmap = (compName) => {
        setSelectedCompanyForRoadmap(compName);
        handleNavigate('roadmap');
    };

    const backHome = () => handleNavigate('home');
    const showView = (view) => !activeIdeQuestion && activeView === view;

    const featureCards = [
        {
            view: 'roadmap', icon: RoadmapIcon, title: 'Company roadmaps', cta: 'Explore roadmaps',
            text: "Each company's usual rounds, hiring trends from real reports, and the questions candidates say they were asked."
        },
        {
            view: 'dsa', icon: DSAIcon, title: 'DSA questions', cta: 'Start coding',
            text: `${formatCount(byCategory.DSA)} coding questions reported by candidates, with LeetCode links where one exists and a built-in code runner.`
        },
        {
            view: 'interviews', icon: InterviewIcon, title: 'Interview questions', cta: 'Prepare interviews',
            text: `${formatCount(byCategory.Interview)} HR, core CS and project questions from real interview rounds, each linked to its post.`
        }
    ];

    return (
        <div className="gov-app-container">
            <Navbar
                activeView={activeIdeQuestion ? 'ide' : activeView}
                onNavigate={handleNavigate}
                onOpenAuth={handleOpenAuth}
            />

            <main className="gov-main-content">
                {activeIdeQuestion && (
                    <PageFrame
                        className="ide-view"
                        backLabel={activeView === 'roadmap' ? 'Roadmap' : activeView === 'dsa' ? 'DSA questions' : 'Back'}
                        onBack={handleBackFromIDE}
                        title="Code workspace"
                    >
                        <IDE
                            key={activeIdeQuestion._id || activeIdeQuestion.title}
                            question={activeIdeQuestion}
                            onBack={handleBackFromIDE}
                            onRequestAuth={() => handleOpenAuth('login')}
                        />
                    </PageFrame>
                )}

                {showView('roadmap') && (
                    <PageFrame key="roadmap" backLabel="Home" onBack={backHome} title={VIEW_TITLES.roadmap}>
                        <Roadmap
                            initialCompany={selectedCompanyForRoadmap}
                            onOpenIDE={handleOpenIDE}
                        />
                    </PageFrame>
                )}

                {showView('tracker') && (
                    <PageFrame key="tracker" backLabel="Home" onBack={backHome} title={VIEW_TITLES.tracker}>
                        <Tracker
                            onSolveQuestion={handleOpenIDE}
                            onOpenAuth={handleOpenAuth}
                            onSelectRoadmap={handleLaunchCompanyRoadmap}
                        />
                    </PageFrame>
                )}

                {showView('companies') && (
                    <PageFrame key="companies" backLabel="Home" onBack={backHome} title={VIEW_TITLES.companies}>
                        <Companies onOpenIDE={handleOpenIDE} onSelectRoadmap={handleLaunchCompanyRoadmap} />
                    </PageFrame>
                )}

                {showView('dsa') && (
                    <PageFrame key="dsa" backLabel="Home" onBack={backHome} title={VIEW_TITLES.dsa}>
                        <DSA onOpenIDE={handleOpenIDE} />
                    </PageFrame>
                )}

                {showView('aptitude') && (
                    <PageFrame key="aptitude" backLabel="Home" onBack={backHome} title={VIEW_TITLES.aptitude}>
                        <Aptitude />
                    </PageFrame>
                )}

                {showView('interviews') && (
                    <PageFrame key="interviews" backLabel="Home" onBack={backHome} title={VIEW_TITLES.interviews}>
                        <Interviews />
                    </PageFrame>
                )}

                {showView('home') && (
                    <div className="gov-home-portal">
                        <section className="gov-hero-section">
                            <div className="gov-hero-content">
                                <p className="gov-hero-tag">Placement prep from real interview reports</p>

                                <h1 className="gov-hero-title">
                                    Prepare with the questions candidates were actually asked.
                                </h1>

                                <p className="gov-hero-desc">
                                    Every question on Sarathi comes from a real interview experience that a candidate shared on Reddit.
                                    Each one is reviewed by a person and linked to the original post. Practise coding questions in the
                                    built-in code runner and see what each company actually asks.
                                </p>

                                <form className="gov-search-form" onSubmit={handleSearch} role="search">
                                    <div className="gov-search-box">
                                        <span className="search-icon"><SearchIcon size={16} /></span>
                                        <input
                                            type="text"
                                            placeholder="Search a company, topic or round, e.g. Amazon, Graphs, NQT"
                                            aria-label="Search companies and topics"
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                        />
                                        <button type="submit" className="search-action-btn">
                                            Search
                                        </button>
                                    </div>
                                </form>

                                <div className="gov-popular-tags">
                                    <span className="tags-label">Popular</span>
                                    {POPULAR_COMPANY_NAMES.map(tag => (
                                        <button
                                            key={tag}
                                            type="button"
                                            className="tag-pill"
                                            onClick={() => handleLaunchCompanyRoadmap(tag)}
                                        >
                                            {tag}
                                        </button>
                                    ))}
                                </div>

                                <div className="gov-hero-actions">
                                    <button type="button" className="primary-hero-btn" onClick={() => handleNavigate('roadmap')}>
                                        Explore roadmaps
                                        <ArrowRightIcon size={15} />
                                    </button>
                                    <button type="button" className="secondary-hero-btn" onClick={() => handleNavigate('companies')}>
                                        Browse companies
                                    </button>
                                    <button type="button" className="tertiary-hero-btn" onClick={() => handleNavigate('tracker')}>
                                        Readiness tracker
                                    </button>
                                </div>
                            </div>

                            {/* What the collection holds right now, straight from /api/stats */}
                            <aside className="gov-hero-graphic-card" aria-label="Data collected so far">
                                <div className="graphic-glass-panel">
                                    <p className="graphic-badge">In the collection</p>
                                    <dl className="graphic-stat-strip">
                                        <div className="g-stat">
                                            <dt>Reviewed questions</dt>
                                            <dd className="tabular-nums">{formatCount(stats?.questions)}</dd>
                                        </div>
                                        <div className="g-stat">
                                            <dt>Source posts</dt>
                                            <dd className="tabular-nums">{formatCount(stats?.sourcePosts)}</dd>
                                        </div>
                                        <div className="g-stat">
                                            <dt>Companies covered</dt>
                                            <dd className="tabular-nums">{formatCount(stats?.companies)}</dd>
                                        </div>
                                    </dl>
                                    <div className="graphic-category-bars">
                                        {['DSA', 'Interview'].map(cat => {
                                            const total = stats?.questions || 0;
                                            const count = byCategory[cat] || 0;
                                            const pct = total ? Math.round((count / total) * 100) : 0;
                                            return (
                                                <div key={cat} className="g-cat-row">
                                                    <span className="g-cat-label">{cat}</span>
                                                    <span className="g-cat-track"><span className="g-cat-fill" style={{ width: `${pct}%` }} /></span>
                                                    <span className="g-cat-count tabular-nums">{formatCount(count)}</span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                    <p className="graphic-stat-caption">
                                        {latestReportDate
                                            ? `Latest report ${latestReportDate}. Counts update as new posts are reviewed.`
                                            : 'Counts update as new posts are reviewed.'}
                                    </p>
                                </div>
                            </aside>
                        </section>

                        <section className="gov-quick-cards-section" aria-label="Sections">
                            <div className="gov-cards-grid">
                                {featureCards.map(card => {
                                    const Icon = card.icon;
                                    return (
                                        <button
                                            key={card.view}
                                            type="button"
                                            className="gov-feature-card"
                                            onClick={() => handleNavigate(card.view)}
                                        >
                                            <span className="card-icon-bubble"><Icon size={18} /></span>
                                            <h3>{card.title}</h3>
                                            <p>{card.text}</p>
                                            <span className="card-arrow-link">
                                                {card.cta} <ArrowRightIcon size={13} />
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </section>

                        <section className="gov-workflow-section">
                            <div className="workflow-title-box">
                                <h2>How it works</h2>
                                <p>Three steps from choosing a company to practising what it asks.</p>
                            </div>

                            <ol className="workflow-steps-strip">
                                <li className="workflow-step">
                                    <span className="step-num-badge">1</span>
                                    <h4>Pick a target company</h4>
                                    <p>Choose the product or service company you are preparing for.</p>
                                </li>
                                <li className="workflow-step">
                                    <span className="step-num-badge">2</span>
                                    <h4>Follow its rounds</h4>
                                    <p>See each stage and the questions past candidates reported from it on Reddit.</p>
                                </li>
                                <li className="workflow-step">
                                    <span className="step-num-badge">3</span>
                                    <h4>Practise and track</h4>
                                    <p>Solve coding questions in the IDE and rehearse interview answers.</p>
                                </li>
                            </ol>
                        </section>

                        <section className="gov-popular-companies-section">
                            <div className="companies-strip-header">
                                <div>
                                    <h2>Popular recruiters</h2>
                                    <p>Companies students prepare for most often.</p>
                                </div>
                                <button type="button" className="view-all-link" onClick={() => handleNavigate('companies')}>
                                    All companies <ArrowRightIcon size={13} />
                                </button>
                            </div>

                            <div className="popular-companies-cards-row">
                                {POPULAR_COMPANIES.map(comp => {
                                    const qCount = countsByCompany[comp.name.toLowerCase()];
                                    return (
                                        <button
                                            key={comp.name}
                                            type="button"
                                            className="popular-comp-card"
                                            onClick={() => handleLaunchCompanyRoadmap(comp.name)}
                                            aria-label={`Open ${comp.name} roadmap`}
                                        >
                                            <span className="comp-card-top">
                                                <CompanyLogo name={comp.name} size={32} className="popular-comp-logo" />
                                                <span className={`comp-type-pill ${comp.type}`}>{comp.badge}</span>
                                            </span>
                                            <span className="comp-card-name">{comp.name}</span>
                                            <span className="comp-role-sub">
                                                {typeof qCount === 'number' && Array.isArray(allQuestionsData)
                                                    ? `${comp.role} · ${qCount} question${qCount === 1 ? '' : 's'}`
                                                    : comp.role}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </section>
                    </div>
                )}
            </main>

            <AuthModal
                isOpen={authModal.isOpen}
                initialMode={authModal.mode}
                onClose={handleCloseAuth}
            />

            <CompanyOnboardingModal
                isOpen={onboardingOpen}
                onClose={() => setOnboardingOpen(false)}
                onComplete={handleOnboardingComplete}
            />
        </div>
    );
}

export default App;
