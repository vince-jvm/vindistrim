import React from 'react';
import './VindiEducationTheme.css';
import { VindiEduProvider } from '@/contexts/VindiEduContext';
import EducationHub from '@/components/mas/EducationHub';

const VindiEducationWrapper: React.FC = () => {
  return (
    <div className="vindi-edu-theme">
      <VindiEduProvider>
        <EducationHub />
      </VindiEduProvider>
    </div>
  );
};

export default VindiEducationWrapper;
