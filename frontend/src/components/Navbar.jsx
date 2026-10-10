import { useState, useRef, useEffect } from 'react';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import CompanyLogo from './CompanyLogos';
import {
    SarathiLogo,
    HomeIcon,
    RoadmapIcon,
    CompanyIcon,
    DSAIcon,
    AptitudeIcon,
    InterviewIcon,
    SunIcon,
    MoonIcon,
    LogOutIcon,
    TargetIcon
} from './Icons';
import './Navbar.css';

const NAV_ITEMS = [
    { id: 'home', label: 'Home', icon: HomeIcon },
    { id: 'tracker', label: 'Sankalp', icon: TargetIcon },
    { id: 'roadmap', label: 'Roadmaps', icon: RoadmapIcon },
    { id: 'companies', label: 'Companies', icon: CompanyIcon },
    { id: 'dsa', label: 'DSA', icon: DSAIcon },
    { id: 'aptitude', label: 'Aptitude', icon: AptitudeIcon },
    { id: 'interviews', label: 'Interviews', icon: InterviewIcon },
];

function Navbar({ activeView, onNavigate, onOpenAuth }) {
    const { theme, toggleTheme } = useTheme();
    const { user, logout } = useAuth();
    const [profileMenuOpen, setProfileMenuOpen] = useState(false);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const profileDropdownRef = useRef(null);
    const [scrolled, setScrolled] = useState(false);

    // Close menus on outside click or Escape
    useEffect(() => {
        function handleClickOutside(event) {
            if (profileDropdownRef.current && !profileDropdownRef.current.contains(event.target)) {
                setProfileMenuOpen(false);
            }
        }
        function handleKey(event) {
            if (event.key === 'Escape') {
                setProfileMenuOpen(false);
                setMobileMenuOpen(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleKey);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKey);
        };
    }, []);

    // A hairline under the bar once the page scrolls
    useEffect(() => {
        const onScroll = () => setScrolled(window.scrollY > 4);
        onScroll();
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => window.removeEventListener('scroll', onScroll);
    }, []);

    const go = (id) => {
        onNavigate(id);
        setMobileMenuOpen(false);
        setProfileMenuOpen(false);
    };

    const firstName = (user?.name || '').trim().split(/\s+/)[0] || 'Account';

    return (
        <header className={`gov-navbar-wrapper ${scrolled ? 'is-scrolled' : ''}`}>
            <nav className="gov-navbar" aria-label="Main">
                <button type="button" className="gov-brand button-reset" onClick={() => go('home')} aria-label="Sarathi home">
                    <SarathiLogo size={28} />
                    <span className="gov-brand-name">Sarathi</span>
                </button>

                <div className="gov-nav-links">
                    {NAV_ITEMS.map(item => {
                        const isActive = activeView === item.id;
                        return (
                            <button
                                key={item.id}
                                type="button"
                                className={`gov-nav-pill ${isActive ? 'active' : ''}`}
                                aria-current={isActive ? 'page' : undefined}
                                onClick={() => go(item.id)}
                            >
                                {item.label}
                            </button>
                        );
                    })}
                </div>

                <div className="gov-nav-actions">
                    <button
                        type="button"
                        className="gov-theme-toggle"
                        onClick={toggleTheme}
                        title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
                        aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
                    >
                        {theme === 'light' ? <MoonIcon size={16} /> : <SunIcon size={16} />}
                    </button>

                    {!user ? (
                        <button
                            type="button"
                            className="gov-auth-btn signin-btn"
                            onClick={() => onOpenAuth && onOpenAuth('login')}
                            title="Sign in to save placement progress"
                        >
                            Sign in
                        </button>
                    ) : (
                        <div className="gov-user-profile-wrapper" ref={profileDropdownRef}>
                            <button
                                type="button"
                                className={`gov-user-chip-btn ${profileMenuOpen ? 'open' : ''}`}
                                onClick={() => setProfileMenuOpen(open => !open)}
                                aria-haspopup="menu"
                                aria-expanded={profileMenuOpen}
                                title="Your account"
                            >
                                <span className="user-avatar-circle" aria-hidden="true">
                                    {firstName.charAt(0).toUpperCase()}
                                </span>
                                <span className="user-display-name">{firstName}</span>
                            </button>

                            {profileMenuOpen && (
                                <div className="gov-profile-dropdown sar-drop-in" role="menu">
                                    <div className="dropdown-user-header">
                                        <div className="dropdown-user-name">{user.name}</div>
                                        <div className="dropdown-user-email">{user.email}</div>
                                    </div>

                                    {user.targetCompany && (
                                        <div className="dropdown-meta-row">
                                            <span className="meta-label">Target company</span>
                                            <span className="meta-val">
                                                <CompanyLogo name={user.targetCompany} size={14} />
                                                {user.targetCompany}
                                            </span>
                                        </div>
                                    )}

                                    <div className="dropdown-divider" />

                                    <button type="button" className="dropdown-item-btn" onClick={() => go('tracker')} role="menuitem">
                                        <TargetIcon size={14} />
                                        <span>Sankalp tracker</span>
                                    </button>

                                    <button
                                        type="button"
                                        className="dropdown-item-btn logout-btn"
                                        onClick={() => {
                                            logout();
                                            setProfileMenuOpen(false);
                                        }}
                                        role="menuitem"
                                    >
                                        <LogOutIcon size={14} />
                                        <span>Sign out</span>
                                    </button>
                                </div>
                            )}
                        </div>
                    )}

                    <button
                        type="button"
                        className={`gov-mobile-hamburger-btn ${mobileMenuOpen ? 'active' : ''}`}
                        onClick={() => setMobileMenuOpen(open => !open)}
                        aria-label="Toggle navigation menu"
                        aria-expanded={mobileMenuOpen}
                    >
                        <span className="hamburger-bar" />
                        <span className="hamburger-bar" />
                    </button>
                </div>
            </nav>

            {mobileMenuOpen && (
                <div className="gov-mobile-drawer">
                    <div className="mobile-drawer-links">
                        {NAV_ITEMS.map(item => {
                            const isActive = activeView === item.id;
                            const IconComponent = item.icon;
                            return (
                                <button
                                    key={item.id}
                                    type="button"
                                    className={`mobile-drawer-pill ${isActive ? 'active' : ''}`}
                                    aria-current={isActive ? 'page' : undefined}
                                    onClick={() => go(item.id)}
                                >
                                    <IconComponent size={17} />
                                    <span>{item.label}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}
        </header>
    );
}

export default Navbar;
