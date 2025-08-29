// auth.js - Authentication helper for Rezlie Chrome Extension

class RezlieAuth {
    constructor() {
        // Supabase configuration
        this.supabaseUrl = 'https://sdlmyaffbnjkmzwpdwqp.supabase.co';
        this.supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNkbG15YWZmYm5qa216d3Bkd3FwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTQ5NDYwNjMsImV4cCI6MjA3MDUyMjA2M30.4sAux871wQyke3_bTJtqR9j4Nca76SJ1_yKQjui5SGA';
        
        // Initialize Supabase client
        this.supabase = null;
        this.initSupabase();
    }

    async initSupabase() {
        try {
            console.log('🔧 Initializing Supabase connection...');
            this.supabase = {
                url: this.supabaseUrl,
                key: this.supabaseAnonKey
            };
            console.log('✅ Supabase connection initialized');
        } catch (error) {
            console.error('Failed to initialize Supabase connection:', error);
        }
    }

    // Get current user session
    async getCurrentUser() {
        if (!this.supabase) {
            console.error('Supabase connection not initialized');
            return null;
        }

        try {
            const session = await this.getStoredSession();
            console.log('🔍 Retrieved session from storage:', session);
            if (session && session.user) {
                console.log('✅ Found user in session:', session.user.email);
                return session.user;
            }
            console.log('❌ No user found in session');
            return null;
        } catch (error) {
            console.error('Error getting current user:', error);
            return null;
        }
    }

    // Sign in with email and password
    async signIn(email, password) {
        if (!this.supabase) {
            throw new Error('Supabase connection not initialized');
        }

        try {
            const response = await fetch(`${this.supabase.url}/auth/v1/token?grant_type=password`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'apikey': this.supabase.key,
                    'Authorization': `Bearer ${this.supabase.key}`
                },
                body: JSON.stringify({
                    email: email,
                    password: password
                })
            });

            const data = await response.json();
            
            if (!response.ok) {
                throw new Error(data.error_description || data.message || 'Sign in failed');
            }

            await this.storeSession(data);
            return data;
        } catch (error) {
            console.error('Sign in error:', error);
            throw error;
        }
    }

    // Sign up with email and password
    async signUp(email, password) {
        if (!this.supabase) {
            throw new Error('Supabase connection not initialized');
        }

        try {
            const response = await fetch(`${this.supabase.url}/auth/v1/signup`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'apikey': this.supabase.key,
                    'Authorization': `Bearer ${this.supabase.key}`
                },
                body: JSON.stringify({
                    email: email,
                    password: password,
                    data: {
                        signup_source: 'rezlie_extension'
                    }
                })
            });

            const data = await response.json();
            
            if (!response.ok) {
                throw new Error(data.error_description || data.message || 'Sign up failed');
            }

            if (data.user && !data.user.email_confirmed_at) {
                return {
                    ...data,
                    requiresEmailConfirmation: true,
                    message: 'Please check your email to verify your account before signing in.'
                };
            }

            if (data.session) {
                await this.storeSession(data.session);
            }

            return data;
        } catch (error) {
            console.error('Sign up error:', error);
            throw error;
        }
    }

    // Sign out
    async signOut() {
        if (!this.supabase) {
            throw new Error('Supabase connection not initialized');
        }

        try {
            const session = await this.getStoredSession();
            if (session && session.access_token) {
                await fetch(`${this.supabase.url}/auth/v1/logout`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'apikey': this.supabase.key,
                        'Authorization': `Bearer ${session.access_token}`
                    }
                });
            }
            
            await this.clearStoredSession();
        } catch (error) {
            console.error('Sign out error:', error);
            await this.clearStoredSession();
        }
    }

    // Get access token for API calls
    async getAccessToken() {
        const session = await this.getStoredSession();
        return session ? session.access_token : null;
    }

    // Get authorization header for API calls
    async getAuthHeader() {
        const token = await this.getAccessToken();
        if (!token) {
            return null;
        }
        
        // Check if token is expired and try to refresh
        try {
            const session = await this.getStoredSession();
            if (session && session.expires_at) {
                const now = Math.floor(Date.now() / 1000);
                if (session.expires_at < now) {
                    console.log('🔄 Token expired, attempting refresh...');
                    const refreshedSession = await this.refreshSession();
                    if (refreshedSession && refreshedSession.access_token) {
                        return `Bearer ${refreshedSession.access_token}`;
                    }
                }
            }
        } catch (error) {
            console.error('Error checking/refreshing token:', error);
        }
        
        return `Bearer ${token}`;
    }

    // Check if user is authenticated
    async isAuthenticated() {
        const user = await this.getCurrentUser();
        return !!user;
    }

    // Refresh the session token
    async refreshSession() {
        if (!this.supabase) {
            throw new Error('Supabase connection not initialized');
        }

        try {
            const session = await this.getStoredSession();
            if (!session || !session.refresh_token) {
                throw new Error('No refresh token available');
            }

            const response = await fetch(`${this.supabase.url}/auth/v1/token?grant_type=refresh_token`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'apikey': this.supabase.key,
                    'Authorization': `Bearer ${this.supabase.key}`
                },
                body: JSON.stringify({
                    refresh_token: session.refresh_token
                })
            });

            const data = await response.json();
            
            if (!response.ok) {
                throw new Error(data.error_description || data.message || 'Token refresh failed');
            }

            if (data.access_token) {
                // Update the stored session with new tokens
                const updatedSession = {
                    ...session,
                    access_token: data.access_token,
                    refresh_token: data.refresh_token || session.refresh_token,
                    expires_at: data.expires_at || (Math.floor(Date.now() / 1000) + data.expires_in)
                };
                
                await this.storeSession(updatedSession);
                console.log('✅ Session refreshed successfully');
                return updatedSession;
            }

            throw new Error('No access token in refresh response');
        } catch (error) {
            console.error('Session refresh error:', error);
            // Clear the invalid session
            await this.clearStoredSession();
            throw error;
        }
    }

    // Get user's rate limit info
    async getRateLimitInfo() {
        if (!this.supabase) {
            return null;
        }

        try {
            const token = await this.getAccessToken();
            if (!token) return null;

            const response = await fetch(`${this.supabase.url}/rest/v1/user_rate_limits?select=*`, {
                method: 'GET',
                headers: {
                    'apikey': this.supabase.key,
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });

            if (!response.ok) {
                console.error('Error getting rate limit info:', response.statusText);
                return null;
            }

            const data = await response.json();
            return data[0] || null;
        } catch (error) {
            console.error('Error in getRateLimitInfo:', error);
            return null;
        }
    }

    // Helper methods for session storage
    async storeSession(session) {
        try {
            await chrome.storage.local.set({ 'supabase_session': session });
        } catch (error) {
            console.error('Error storing session:', error);
        }
    }

    async getStoredSession() {
        try {
            const result = await chrome.storage.local.get(['supabase_session']);
            console.log('🔍 Storage result:', result);
            const session = result.supabase_session || null;
            console.log('🔍 Session from storage:', session);
            return session;
        } catch (error) {
            console.error('Error getting stored session:', error);
            return null;
        }
    }

    async clearStoredSession() {
        try {
            await chrome.storage.local.remove(['supabase_session']);
        } catch (error) {
            console.error('Error clearing stored session:', error);
        }
    }
}

// Export for use in other files
if (typeof module !== 'undefined' && module.exports) {
    module.exports = RezlieAuth;
} else {
    window.RezlieAuth = RezlieAuth;
    console.log('🔧 RezlieAuth class registered on window object');
}

export { RezlieAuth };
