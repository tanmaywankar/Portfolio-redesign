import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { Navbar } from './components/layout/Navbar';
import { Hero } from './components/hero/Hero';
import { TopProjects } from './components/projects/TopProjects';
import { OtherProjectsGrid } from './components/projects/OtherProjectsGrid';
import { SkillsEducation } from './components/skills/SkillsEducation';
import { Footer } from './components/layout/Footer';
import { CustomCursor } from './components/layout/CustomCursor';
import { LoadingScreen } from './components/layout/LoadingScreen';
import { useLenis } from './hooks/useLenis';

const ResumeModal = lazy(() => import('./components/resume/ResumeModal'));

export const App = () => {
  // Initialize Lenis smooth scroll for desktop with touch protection
  useLenis();

  const [isResumeOpen, setIsResumeOpen] = useState(
    () => typeof window !== 'undefined' && window.location.hash === '#resume'
  );

  const openResume = useCallback(() => {
    setIsResumeOpen(true);
    if (window.location.hash !== '#resume') {
      window.history.replaceState(null, '', '#resume');
    }
  }, []);

  const closeResume = useCallback(() => {
    setIsResumeOpen(false);
    if (window.location.hash === '#resume') {
      window.history.replaceState(
        null,
        '',
        window.location.pathname + window.location.search
      );
    }
  }, []);

  // Support opening/closing via URL hash (e.g. #resume)
  useEffect(() => {
    const handleHashChange = () => {
      setIsResumeOpen(window.location.hash === '#resume');
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Detect Android & mobile devices to ensure grayscale filter is removed
  useEffect(() => {
    if (typeof navigator !== 'undefined') {
      const isAndroid =
        /Android/i.test(navigator.userAgent) ||
        (navigator.userAgentData && navigator.userAgentData.platform === 'Android');
      if (isAndroid) {
        document.documentElement.classList.add('is-android');
      }
    }
  }, []);

  return (
    <div className="min-h-screen bg-paper dark:bg-charcoal text-ink dark:text-white font-sans selection:bg-cobalt selection:text-white relative transition-colors duration-250">
      <LoadingScreen />
      <CustomCursor />
      <Navbar />
      <main>
        <Hero onOpenResume={openResume} />
        <TopProjects />
        <OtherProjectsGrid />
        <SkillsEducation />
      </main>
      <Footer />

      {isResumeOpen && (
        <Suspense fallback={null}>
          <ResumeModal isOpen={isResumeOpen} onClose={closeResume} />
        </Suspense>
      )}
    </div>
  );
};

export default App;
