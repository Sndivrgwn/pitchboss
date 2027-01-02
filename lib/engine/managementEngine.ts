/**
 * Management Engine Barrel Facade
 * Re-exports all domain management modules so existing imports from '@/lib/engine/managementEngine'
 * remain 100% compatible while keeping domain implementations modular and maintainable.
 */
export * from './management/scoutingEngine';
export * from './management/economyEngine';
export * from './management/stadiumEngine';
export * from './management/campusEngine';
export * from './management/staffEngine';
export * from './management/youthLeagueEngine';
export * from './management/fanEngine';
export * from './management/domesticCupEngine';
export * from './management/transferEngine';
export * from './management/developmentEngine';
export * from './management/aiClubEngine';
export * from './management/rivalryEngine';
export * from './management/managerCareerEngine';
export * from './management/boardEngine';
export * from './management/deadlineDayEngine';
export * from './management/tacticalBriefEngine';
