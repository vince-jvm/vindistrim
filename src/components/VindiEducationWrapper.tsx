import React from 'react';
import './VindiEducationTheme.css';

// Load the education feature inside VindiStream's shared providers and router.
const VindiEduApp = React.lazy(() => {
  return import('@/components/vindi-edu/src/App').then(m => ({
    default: m.default
  }));
});

const VindiEducationWrapper: React.FC = () => {
  return (
    <div className="vindi-edu-theme">
      <React.Suspense
        fallback={
          <div className="flex min-h-screen w-full items-center justify-center bg-gray-950">
            <div className="text-center">
              <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-b-2 border-blue-500"></div>
              <p className="text-white">Initializing VindiEducation...</p>
            </div>
          </div>
        }
      >
        <VindiEduApp />
      </React.Suspense>
    </div>
  );
};

export default VindiEducationWrapper;
