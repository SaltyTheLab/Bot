import type { GuildGridSummary, XpCurveSettings } from './controller.types';

export const guildRoleOrder: Record<GuildGridSummary['role'], number> = {
    owner: 0,
    admin: 1,
    mod: 2,
    invite: 3,
};

export const logChannelDefinitions: Array<{ key: string; label: string }> = [
    { key: 'mutelogChannel', label: 'Moderation Actions Channel' },
    { key: 'deletedlogChannel', label: 'Deleted Message Events' },
    { key: 'welcomeChannel', label: 'User joins/leaves' },
    { key: 'updatedlogChannel', label: 'Edited Message Events' },
    { key: 'namelogChannel', label: 'Username change Events' },
    { key: 'banlogChannel', label: 'Ban Events' },
    { key: 'appealChannel', label: 'Ban Appeals Channel' },
    { key: 'applicationChannel', label: 'Application Submitting' },
    { key: 'adminChannel', label: 'Admin Chat' },
    { key: 'applyChannel', label: 'Staff Applications' },
    { key: 'voicelogChannel', label: 'Voice chat events' },
] as const;

export const automodThresholdDefinitions: Array<{ key: string, label: string; min: number; max?: number; step: string }> = [
    { key: 'Duplicatespamthreshold', label: 'Duplicate message threshold', min: 0, step: '1' },
    { key: 'spamthreshold', label: 'Messages per window', min: 0, step: '1' },
    { key: 'spamwindowseconds', label: 'Message window (seconds)', min: 1, step: '1' },
    { key: 'capsthreshold', label: 'Uppercase ratio', min: 0, max: 1, step: 'any' },
    { key: 'mediathreshold', label: 'Media threshold', min: 0, step: '1' },
    { key: 'messagethreshold', label: 'Message threshold', min: 0, step: '1' },
    { key: 'autokickthreshold', label: 'Auto-kick account age threshold (seconds; 0 disables)', min: 0, step: '1' },
] as const;

export const xpCurveFieldDefinitions: Array<{ key: keyof XpCurveSettings; label: string; fallback: number; min?: number; }> = [
    { key: 'baseMultiplier', label: 'Base multiplier', fallback: 0, min: 0 },
    { key: 'exponent', label: 'Exponent', fallback: 0, min: 0 },
    { key: 'flatOffset', label: 'Flat offset', fallback: 0 },
    { key: 'roundToNearest', label: 'Rounding divisor', fallback: 1, min: 0.000001 },
];

export const messageReasonCategories: Array<{ key: string; label: string; twitchOnly?: boolean; }> = [
    { key: 'hasInvite', label: 'Discord Invite Link' },
    { key: 'everyonePing', label: '@everyone / @here Ping' },
    { key: 'generalspam', label: 'General Spam', twitchOnly: true },
    { key: 'duplicateSpam', label: 'Duplicate Message Spam', twitchOnly: true },
    { key: 'nativeAutomod0', label: 'Twitch AutoMod Level 0', twitchOnly: true },
    { key: 'nativeAutomod1', label: 'Twitch AutoMod Level 1', twitchOnly: true },
    { key: 'nativeAutomod2', label: 'Twitch AutoMod Level 2', twitchOnly: true },
    { key: 'nativeAutomod3', label: 'Twitch AutoMod Level 3', twitchOnly: true },
    { key: 'nativeAutomod4', label: 'Twitch AutoMod Level 4', twitchOnly: true },
    { key: 'nativeBlockedTerm', label: 'Twitch Blocked Term', twitchOnly: true },
    { key: 'mediaViolation', label: 'Media Violation' },
    { key: 'ForbiddenWords', label: 'Forbidden Words' },
    { key: 'BannedWords', label: 'Banned Words' },
    { key: 'capSpam', label: 'Excessive Caps', twitchOnly: true },
    { key: 'maskedLinks', label: 'Masked Links' },
] as const;
