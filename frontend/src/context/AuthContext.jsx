import { createContext, useContext, useState, useEffect } from 'react';
import { API_BASE_URL } from '../config';

const AuthContext = createContext();

const TOKEN_KEY = 'sarathi_token';

// Parses a JSON body without throwing on empty / non-JSON responses (e.g. proxy errors)
async function readJson(res) {
    try {
        return await res.json();
    } catch {
        return {};
    }
}

// Message for a failed auth request; 429 (cooldown / rate limit) and 502 (email not sent) carry a server message
function errorMessage(res, data, fallback) {
    if (data?.message) return data.message;
    if (res.status === 429) return 'Too many attempts. Please wait a moment and try again.';
    if (res.status === 502) return 'We could not send the email right now. Please try again shortly.';
    return fallback;
}

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
    const [loading, setLoading] = useState(true);

    // Initial session verification: hydrate user profile if token is present
    useEffect(() => {
        async function verifySession() {
            const savedToken = localStorage.getItem(TOKEN_KEY);
            if (!savedToken) {
                setLoading(false);
                return;
            }

            try {
                const res = await fetch(`${API_BASE_URL}/auth/me`, {
                    headers: {
                        'Authorization': `Bearer ${savedToken}`
                    }
                });

                if (res.ok) {
                    // GET /auth/me returns the Profile object directly
                    const profile = await res.json();
                    setUser(profile);
                    setToken(savedToken);
                } else {
                    // Stale or invalid token: cleanly clear storage
                    localStorage.removeItem(TOKEN_KEY);
                    setUser(null);
                    setToken(null);
                }
            } catch (err) {
                console.error('Failed to verify stored session:', err);
                // In case of network glitch, preserve offline state without crashing
            } finally {
                setLoading(false);
            }
        }

        verifySession();
    }, []);

    // Stores the session from a successful login / verify / reset response: { token, user: Profile }
    const startSession = (data) => {
        if (!data?.token || !data?.user) return false;
        localStorage.setItem(TOKEN_KEY, data.token);
        setToken(data.token);
        setUser(data.user);
        return true;
    };

    // User Login
    const login = async (email, password) => {
        try {
            const res = await fetch(`${API_BASE_URL}/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });

            const data = await readJson(res);

            if (!res.ok) {
                if (data.requiresVerification) {
                    return {
                        success: false,
                        requiresVerification: true,
                        email: data.email,
                        error: data.message
                    };
                }
                return { success: false, status: res.status, error: errorMessage(res, data, 'Login failed') };
            }

            if (!startSession(data)) {
                return { success: false, error: 'Unexpected response from the server. Please try again.' };
            }
            return { success: true, user: data.user };
        } catch {
            return { success: false, error: 'Network error. Please ensure the Sarathi server is running.' };
        }
    };

    // User Registration (always requires email verification before a session is issued)
    const register = async (name, email, password, targetCompany) => {
        try {
            const res = await fetch(`${API_BASE_URL}/auth/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, email, password, targetCompany })
            });

            const data = await readJson(res);

            if (!res.ok) {
                return { success: false, status: res.status, error: errorMessage(res, data, 'Registration failed') };
            }

            if (data.requiresVerification) {
                return {
                    success: false,
                    requiresVerification: true,
                    email: data.email,
                    message: data.message
                };
            }

            startSession(data);
            return { success: true, user: data.user };
        } catch {
            return { success: false, error: 'Network error. Please ensure the Sarathi server is running.' };
        }
    };

    // Email OTP Verification
    const verifyEmail = async (email, otp) => {
        try {
            const res = await fetch(`${API_BASE_URL}/auth/verify-email`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, otp })
            });

            const data = await readJson(res);

            if (!res.ok) {
                // An already-verified account gets a 400 without a token: it must sign in with its password
                const alreadyVerified = res.status === 400 && /already verified/i.test(data.message || '');
                return {
                    success: false,
                    status: res.status,
                    alreadyVerified,
                    error: errorMessage(res, data, 'Verification failed')
                };
            }

            if (!startSession(data)) {
                return { success: false, error: 'Your email is verified. Please sign in with your password.' };
            }
            return { success: true, user: data.user };
        } catch {
            return { success: false, error: 'Network error during verification.' };
        }
    };

    // Resend Verification OTP (the server replies with a generic message whether or not the account exists)
    const resendOtp = async (email) => {
        try {
            const res = await fetch(`${API_BASE_URL}/auth/resend-otp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email })
            });

            const data = await readJson(res);
            if (!res.ok) {
                return { success: false, status: res.status, error: errorMessage(res, data, 'Failed to resend code') };
            }

            return { success: true, message: data.message };
        } catch {
            return { success: false, error: 'Network error while resending code.' };
        }
    };

    // Forgot Password - request a 6-digit OTP (generic reply whether or not the account exists)
    const forgotPassword = async (email) => {
        try {
            const res = await fetch(`${API_BASE_URL}/auth/forgot-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email })
            });

            const data = await readJson(res);
            if (!res.ok) {
                return { success: false, status: res.status, error: errorMessage(res, data, 'Failed to send password reset code') };
            }

            return { success: true, message: data.message, email: data.email };
        } catch {
            return { success: false, error: 'Network error while requesting password reset code.' };
        }
    };

    // Reset Password - Verify OTP and update password
    const resetPassword = async (email, otp, newPassword) => {
        try {
            const res = await fetch(`${API_BASE_URL}/auth/reset-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, otp, newPassword })
            });

            const data = await readJson(res);
            if (!res.ok) {
                return { success: false, status: res.status, error: errorMessage(res, data, 'Failed to reset password') };
            }

            startSession(data);
            return { success: true, message: data.message };
        } catch {
            return { success: false, error: 'Network error while resetting password.' };
        }
    };

    // User Logout
    const logout = () => {
        localStorage.removeItem(TOKEN_KEY);
        setUser(null);
        setToken(null);
    };

    // Update target company preference
    const updateTargetCompany = async (targetCompany) => {
        if (!token) return { success: false, error: 'Not authenticated' };

        try {
            const res = await fetch(`${API_BASE_URL}/auth/profile`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ targetCompany })
            });

            const data = await readJson(res);
            if (!res.ok) {
                return { success: false, error: data.message || 'Update failed' };
            }

            // PUT /auth/profile returns the full Profile
            setUser(prev => (prev ? { ...prev, ...data } : null));
            return { success: true, user: data };
        } catch (err) {
            return { success: false, error: err.message };
        }
    };

    // Refresh profile state (GET /auth/me returns the Profile directly)
    const refreshUser = async () => {
        if (!token) return;
        try {
            const res = await fetch(`${API_BASE_URL}/auth/me`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) {
                const profile = await res.json();
                setUser(profile);
            }
        } catch (err) {
            console.error('Failed to refresh user:', err);
        }
    };

    // Toggle bookmark for a question
    const toggleBookmark = async (questionId) => {
        if (!token) return { success: false, requiresAuth: true };
        try {
            const res = await fetch(`${API_BASE_URL}/user/bookmark`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ questionId })
            });
            const data = await readJson(res);
            if (res.ok && data.success) {
                setUser(prev => prev ? { ...prev, bookmarksCount: data.bookmarksCount } : null);
                return { success: true, bookmarked: data.bookmarked, count: data.bookmarksCount };
            }
            return { success: false, error: data.message };
        } catch (err) {
            return { success: false, error: err.message };
        }
    };

    // Record quiz attempt (no-op for guests)
    const recordQuizAttempt = async (questionId, selectedOption, isCorrect) => {
        if (!token || !questionId) return;
        try {
            await fetch(`${API_BASE_URL}/user/quiz-attempt`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ questionId, selectedOption, isCorrect })
            });
        } catch (err) {
            console.error('Failed to record quiz attempt:', err);
        }
    };

    // Update target placement drive date
    const updateTargetPlacementDate = async (targetDate) => {
        if (!token) return { success: false, error: 'Not authenticated' };

        try {
            const res = await fetch(`${API_BASE_URL}/user/target-date`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ targetDate })
            });

            const data = await readJson(res);
            if (!res.ok) {
                return { success: false, error: data.message || 'Update failed' };
            }

            setUser(prev => (prev && data.targetPlacementDate ? { ...prev, targetPlacementDate: data.targetPlacementDate } : prev));
            return { success: true, targetPlacementDate: data.targetPlacementDate, tracker: data.tracker };
        } catch (err) {
            return { success: false, error: err.message };
        }
    };

    // Complete Day 1 Onboarding and configure target company & timeline
    const completeOnboarding = async (targetCompany, targetPlacementDate) => {
        if (!token) return { success: false, error: 'Not authenticated' };

        try {
            const res = await fetch(`${API_BASE_URL}/user/mock-test/onboarding`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ targetCompany, targetPlacementDate })
            });

            const data = await readJson(res);
            if (!res.ok || !data.user) {
                return { success: false, error: data.message || 'Onboarding failed' };
            }

            // Response user: { _id, name, email, targetCompany, targetPlacementDate, hasCompletedOnboarding, onboardedAt }
            setUser(prev => prev ? {
                ...prev,
                targetCompany: data.user.targetCompany,
                hasCompletedOnboarding: data.user.hasCompletedOnboarding ?? true,
                onboardedAt: data.user.onboardedAt,
                targetPlacementDate: data.user.targetPlacementDate
            } : null);

            return { success: true, user: data.user };
        } catch (err) {
            return { success: false, error: err.message };
        }
    };

    return (
        <AuthContext.Provider value={{
            user,
            token,
            isAuthenticated: !!user,
            loading,
            login,
            register,
            verifyEmail,
            resendOtp,
            forgotPassword,
            resetPassword,
            logout,
            updateTargetCompany,
            updateTargetPlacementDate,
            completeOnboarding,
            toggleBookmark,
            recordQuizAttempt,
            refreshUser
        }}>
            {children}
        </AuthContext.Provider>
    );

}

// eslint-disable-next-line react-refresh/only-export-components -- the hook is intentionally co-located with its provider
export function useAuth() {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
}
