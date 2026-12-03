import { createContext, useContext } from 'react';
import { Page } from '../types';

interface NavigationContextType {
  currentPage: Page;
  projectSlug: string | null;
  articleSlug: string | null;
  onNavigate: (page: Page) => void;
  onNavigatePath: (path: string) => void;
}

export const NavigationContext = createContext<NavigationContextType>({
  currentPage: Page.HOME,
  projectSlug: null,
  articleSlug: null,
  onNavigate: () => {},
  onNavigatePath: () => {},
});

export const useNavigation = () => useContext(NavigationContext);
