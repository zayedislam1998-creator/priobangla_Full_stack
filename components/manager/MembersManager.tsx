import React from 'react';
import { ContentManager } from './ContentManager';

interface Props { notify: (message: string, type?: 'success' | 'info' | 'error') => void }

export const MembersManager: React.FC<Props> = ({ notify }) => {
  return <ContentManager notify={notify} initialModule="teams" allowedModules={['teams']}/>;
};
