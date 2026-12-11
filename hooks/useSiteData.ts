import { useState, useEffect, useMemo } from 'react';
import { contentService } from '../services/contentService';

export function useSiteData() {
    const [tick, setTick] = useState(0);

    useEffect(() => {
        // Initialize once when the hook mounts (if not already initialized)
        contentService.initialize().catch(err => console.error("contentService init failed:", err));
        
        // Subscribe to changes
        const unsubscribe = contentService.subscribe(() => {
            setTick(t => t + 1);
        });

        return () => {
            unsubscribe();
        };
    }, []);

    // Memoize getters per content revision so consumers can safely pass values to effect/memo deps.
    return useMemo(() => {
        const texts = contentService.getTexts();
        return {
            hero: contentService.getHero(),
            events: contentService.getEvents(),
            teams: contentService.getTeams(),
            teamTabGroups: contentService.getTeamTabGroups(),
            teamTabsAutoplayConfig: contentService.getTeamTabsAutoplay(),
            teamGridColumns: contentService.getTeamGridColumns(),
            teamMobileLayout: contentService.getTeamMobileLayout(),
            texts,
            teamCardDesign: contentService.getTeamCardDesign(),
            headerFooter: contentService.getHeaderFooter(),
            menus: contentService.getMenus(),
            getTxt: (key: string, fallback: string) => {
                const item = texts.find(t => t.key === key);
                return item ? item.content : fallback;
            }
        };
    }, [tick]);
}
