import React from 'react';
import { auth } from '../firebase';
import { useAuthState } from 'react-firebase-hooks/auth';
import { LogOut, User, Package, MapPin, Plus } from 'lucide-react';
import { GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';

interface LayoutProps {
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({ children }) => {
  const [user, loading] = useAuthState(auth);

  const handleLogin = async () => {
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (error: any) {
      if (error.code === 'auth/popup-closed-by-user') {
        // User closed the popup, no need to show an error
        console.log("Login popup closed by user");
        return;
      }
      console.error("Login failed:", error);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Logout failed:", error);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f5f5f0]">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-[#5A5A40]"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f5f5f0] font-serif text-[#1a1a1a] flex flex-col">
      <nav className="bg-white border-b border-[#1a1a1a]/10 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16 items-center">
            <div className="flex items-center space-x-2">
              <div className="bg-[#5A5A40] p-1.5 sm:p-2 rounded-lg">
                <Package className="text-white w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <span className="text-xl sm:text-2xl font-bold tracking-tight text-[#5A5A40]">MoveScan</span>
            </div>
            
            <div className="flex items-center space-x-2 sm:space-x-4">
              {user ? (
                <div className="flex items-center space-x-2 sm:space-x-4">
                  <div className="hidden md:flex flex-col items-end">
                    <span className="text-sm font-medium">{user.displayName}</span>
                    <span className="text-xs text-[#1a1a1a]/60">{user.email}</span>
                  </div>
                  {user.photoURL ? (
                    <img src={user.photoURL} alt="Profile" className="w-8 h-8 rounded-full border border-[#1a1a1a]/10" referrerPolicy="no-referrer" />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-[#5A5A40]/10 flex items-center justify-center">
                      <User className="w-4 h-4 text-[#5A5A40]" />
                    </div>
                  )}
                  <button 
                    onClick={handleLogout}
                    className="p-2 text-[#1a1a1a]/60 hover:text-[#5A5A40] transition-colors active:scale-95"
                    title="Logout"
                  >
                    <LogOut className="w-5 h-5" />
                  </button>
                </div>
              ) : (
                <button 
                  onClick={handleLogin}
                  className="bg-[#5A5A40] text-white px-4 sm:px-6 py-2 rounded-full text-sm font-medium hover:bg-[#4a4a35] transition-all shadow-sm active:scale-95"
                >
                  Register / Login
                </button>
              )}
            </div>
          </div>
        </div>
      </nav>

      <main className="flex-grow max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {children}
      </main>

      <footer className="bg-white border-t border-[#1a1a1a]/10 py-6 sm:py-8 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <p className="text-xs sm:text-sm text-[#1a1a1a]/40 italic">MoveScan AI — Point, Shoot, Pack. Effortless Moving.</p>
        </div>
      </footer>
    </div>
  );
};
