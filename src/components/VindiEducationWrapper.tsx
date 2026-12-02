import React from 'react';

// Load the education feature inside VindiStream's shared providers and router.
const VindiEduApp = React.lazy(() => {
  return import('@/components/vindi-edu/src/App').then(m => ({
    default: m.default
  }));
});

const VindiEducationWrapper: React.FC = () => {
  return (
    <React.Suspense 
      fallback={
        <div className="flex items-center justify-center h-screen w-full bg-gray-950">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-4"></div>
            <p className="text-white">Initializing VindiEducation...</p>
          </div>
        </div>
      }
    >
      <VindiEduApp />
    </React.Suspense>
  );
};

export default VindiEducationWrapper;
