import type { GuildGridSummary, XpCurveSettings } from './controller.types';

export const guildRoleOrder: Record<GuildGridSummary['role'], number> = {
    owner: 0,
    admin: 1,
    mod: 2,
    invite: 3,
};

export const logChannelDefinitions = [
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

export const automodThresholdDefinitions = [
    { key: 'Duplicatespamthreshold', label: 'Duplicate message threshold', min: 1, step: '1' },
    { key: 'spamthreshold', label: 'Messages per 8 seconds', min: 1, step: '1' },
    { key: 'capsthreshold', label: 'Uppercase ratio', min: 0, max: 1, step: 'any' },
    { key: 'mediathreshold', label: 'Media threshold', min: 0, step: '1' },
    { key: 'messagethreshold', label: 'Message threshold', min: 1, step: '1' },
] as const;

export const xpCurveFieldDefinitions: {
    key: keyof XpCurveSettings;
    label: string;
    fallback: number;
    min?: number;
}[] = [
    { key: 'baseMultiplier', label: 'Base multiplier', fallback: 0, min: 0 },
    { key: 'exponent', label: 'Exponent', fallback: 0, min: 0 },
    { key: 'flatOffset', label: 'Flat offset', fallback: 0 },
    { key: 'roundToNearest', label: 'Rounding divisor', fallback: 1, min: 0.000001 },
];

export const messageReasonCategories = [
    { key: 'hasInvite', label: 'Discord Invite Link' },
    { key: 'everyonePing', label: '@everyone / @here Ping' },
    { key: 'generalspam', label: 'General Spam', twitchOnly: true },
    { key: 'duplicateSpam', label: 'Duplicate Message Spam', twitchOnly: true },
    { key: 'mediaViolation', label: 'Media Violation' },
    { key: 'ForbiddenWords', label: 'Forbidden Words' },
    { key: 'BannedWords', label: 'Banned Words' },
    { key: 'capSpam', label: 'Excessive Caps', twitchOnly: true },
    { key: 'maskedLinks', label: 'Masked Links' },
] as const;
