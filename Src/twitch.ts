import { ApiClient } from '@twurple/api';
import { RefreshingAuthProvider } from '@twurple/auth';
import { ChatClient, type ChatMessage } from '@twurple/chat';
import { EventSubWsListener } from '@twurple/eventsub-ws';
import { createHash } from 'node:crypto';
import { guildconfigs, twitchconfig, usersCollection } from './Database';
import awardXp from './xp';

const requiredScopes = [
    'chat:read',
    'chat:edit',
    'moderator:manage:warnings',
    'moderator:manage:banned_users',
    'moderator:manage:chat_messages',
];

type TwitchModerationConfig = {
    twitchAutomodSettings?: {
        messagereasonsandweights?: Record<string, { reason: string; weight: number }>;
        Duplicatespamthreshold?: number;
        spamthreshold?: number;
        capsthreshold?: number;
        stages?: { label: string; minutes: number }[];
    };
    automodsettings?: {
        messagereasonsandweights?: Record<string, { reason: string; weight: number }>;
        Duplicatespamthreshold?: number;
        spamthreshold?: number;
        capsthreshold?: number;
    };
    Stages?: { label: string; minutes: number }[];
};

const moderationQueues = new Map<string, Promise<void>>();

async function moderateTwitchMessage(
    channel: string,
    text: string,
    message: ChatMessage,
    guildId: string,
    broadcasterId: string,
): Promise<boolean> {
    const queueKey = `${broadcasterId}:${message.userInfo.userId}`;
    const previous = moderationQueues.get(queueKey) ?? Promise.resolve();
    let release!: () => void;
    const queued = new Promise<void>(resolve => { release = resolve; });
    moderationQueues.set(queueKey, queued);
    await previous;

    try {
        return await scanTwitchMessage(channel, text, message, guildId, broadcasterId);
    } finally {
        release();
        if (moderationQueues.get(queueKey) === queued) moderationQueues.delete(queueKey);
    }
}

async function scanTwitchMessage(
    channel: string,
    text: string,
    message: ChatMessage,
    guildId: string,
    broadcasterId: string,
): Promise<boolean> {
    if (message.userInfo.isMod || message.userInfo.isBroadcaster || message.userInfo.userId === broadcasterId) return false;

    const config = await guildconfigs.findOne({ guildId }, {
        projection: { twitchAutomodSettings: 1, automodsettings: 1, Stages: 1 },
    }) as TwitchModerationConfig | null;
    if (!config) return false;

    const settings = config.twitchAutomodSettings ?? {
        ...config.automodsettings,
        messagereasonsandweights: Object.fromEntries(
            Object.entries(config.automodsettings?.messagereasonsandweights ?? {})
                .filter(([category]) => ['duplicateSpam', 'generalspam', 'capSpam'].includes(category)),
        ),
        stages: config.Stages,
    };
    const reasonWeights = settings.messagereasonsandweights ?? {};
    const supportedCategories = ['duplicateSpam', 'generalspam', 'capSpam'];
    if (!supportedCategories.some(category => category in reasonWeights)) return false;

    const now = Date.now();
    const normalizedText = text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const duplicateKey = createHash('sha256').update(normalizedText).digest('hex');
    const hasText = normalizedText.length > 0;
    const capsRatio = text.length > 20 ? (text.match(/[A-Z]/g)?.length ?? 0) / text.length : 0;
    const duplicateThreshold = settings.Duplicatespamthreshold ?? 3;
    const spamThreshold = settings.spamthreshold ?? 4;
    const capsThreshold = settings.capsthreshold ?? 0.7;

    const state = await usersCollection.findOneAndUpdate(
        { twitchId: message.userInfo.userId, guildId },
        [
            {
                $set: {
                    _twitchRecentMessages: {
                        $filter: {
                            input: { $ifNull: ['$twitchMessageTimestamps', []] },
                            as: 'timestamp',
                            cond: { $gt: ['$$timestamp', now - 8000] },
                        },
                    },
                    _twitchInactive: { $gte: [{ $subtract: [now, { $ifNull: ['$twitchLastMessage', 0] }] }, 1800000] },
                    _twitchDuplicateCount: {
                        $size: {
                            $filter: {
                                input: { $ifNull: ['$twitchRecentHashes', []] },
                                as: 'hash',
                                cond: { $eq: ['$$hash', duplicateKey] },
                            },
                        },
                    },
                },
            },
            {
                $set: {
                    twitchMessageMarks: {
                        duplicateSpam: {
                            $gt: [
                                { $add: [{ $cond: ['$_twitchInactive', 0, '$_twitchDuplicateCount'] }, hasText ? 1 : 0] },
                                duplicateThreshold,
                            ],
                        },
                        generalspam: { $gt: [{ $add: [{ $size: '$_twitchRecentMessages' }, 1] }, spamThreshold] },
                        capSpam: capsRatio > capsThreshold,
                    },
                    twitchMessageTimestamps: {
                        $slice: [{ $concatArrays: ['$_twitchRecentMessages', [now]] }, -15],
                    },
                    twitchLastMessage: now,
                    twitchRecentHashes: {
                        $slice: [
                            {
                                $concatArrays: [
                                    { $cond: ['$_twitchInactive', [], { $ifNull: ['$twitchRecentHashes', []] }] },
                                    hasText ? [duplicateKey] : [],
                                ],
                            },
                            -100,
                        ],
                    },
                },
            },
            {
                $unset: [
                    '_twitchRecentMessages',
                    '_twitchInactive',
                    '_twitchDuplicateCount',
                ],
            },
        ],
        { returnDocument: 'after', projection: { twitchMessageMarks: 1, twitchPunishments: 1 }, upsert: true },
    );
    if (message.userInfo.isMod || message.userInfo.isBroadcaster || message.userInfo.userId === broadcasterId) return false;
    const marks = state?.twitchMessageMarks ?? {};
    const activeChecks = Object.entries(reasonWeights)
        .filter(([category, check]) => marks[category] === true && Number.isFinite(check.weight) && check.weight > 0)
        .map(([, check]) => check);
    if (!activeChecks.length) return false;

    const totalWeight = activeChecks.reduce((sum, check) => sum + check.weight, 0);
    const reason = `AutoMod: ${activeChecks.map(check => check.reason).join('; ')}`.slice(0, 500);
    const activeWarningWeight = Array.isArray(state?.twitchPunishments)
        ? state.twitchPunishments
            .filter((punishment: { timestamp?: number; weight?: number }) =>
                punishment.timestamp && punishment.timestamp > now - 86400000)
            .reduce((sum: number, punishment: { weight?: number }) => sum + (punishment.weight || 1), 0)
        : 0;
    const totalWarnings = activeWarningWeight + totalWeight;
    const stages = settings.stages?.length ? settings.stages : [{ label: 'Warning', minutes: 0 }];
    const stage = stages[Math.min(Math.max(Math.ceil(totalWarnings) - 1, 0), stages.length - 1)]!;

    await apiClient.asIntent(['api'], async api => {
        if (stage.minutes > 0) {
            await api.moderation.banUser(broadcasterId, {
                user: message.userInfo.userId,
                duration: Math.min(Math.floor(stage.minutes * 60), 1209600),
                reason,
            });
        } else {
            await api.moderation.warnUser(broadcasterId, message.userInfo.userId, reason);
        }
    });
    try {
        await apiClient.asIntent(['api'], api => api.moderation.deleteChatMessages(broadcasterId, message.id));
    } catch (error) {
        console.error(`[twitch] Could not delete moderated message ${message.id} in #${channel}`, error);
    }
    return true;
}

const authProvider = new RefreshingAuthProvider({
    clientId: process.env.TWITCH_ID!,
    clientSecret: process.env.TWITCH_SECRET!,
    redirectUri: `${process.env.DISCORD_REDIRECT!}/api/auth/twitch/redirect`,
});

const apiClient = new ApiClient({ authProvider });

authProvider.onRefreshFailure((userId, error) => {
    console.error(`[twitch] token refresh failed for ${userId}`, error);
});

authProvider.onRefresh(async (userId, token) => {
    await twitchconfig.updateOne(
        { twitchuserid: userId },
        {
            $set: {
                twitchaccess: token.accessToken,
                twitchrefresh: token.refreshToken,
                twitchexpires: token.expiresIn,
                twitchobtained: token.obtainmentTimestamp,
                twitchscopes: token.scope,
            },
        },
    );
});

const twitch = await twitchconfig.findOne({ twitchuserid: '901114331' });

if (twitch) {
    const scopes: string[] = Array.isArray(twitch.twitchscopes) ? twitch.twitchscopes : [];
    const missingScopes = requiredScopes.filter(scope => !scopes.includes(scope));

    if (missingScopes.length > 0) {
        throw new Error(
            `[twitch] Saved token is missing ${missingScopes.join(', ')}. Reconnect Twitch through the website to grant chat moderation access.`,
        );
    }

    authProvider.addUser(
        twitch.twitchuserid,
        {
            accessToken: twitch.twitchaccess,
            refreshToken: twitch.twitchrefresh,
            expiresIn: twitch.twitchexpires,
            obtainmentTimestamp: twitch.twitchobtained,
            scope: scopes,
        },
        ['chat', 'api'],
    );

    const twitchUser = await apiClient.users.getUserById(twitch.twitchuserid);
    if (!twitchUser) throw new Error(`[twitch] User ${twitch.twitchuserid} was not found`);

    const chatClient = new ChatClient({ authProvider, channels: [twitchUser.name], });
    chatClient.onTokenFetchFailure(error => {
        console.error('[twitch] chat token fetch failed:', error);
        if (error instanceof Error) console.error(error.stack);
    });

    chatClient.onMessage(async (channel, user, text, message) => {
        try {
            if (text.startsWith('!lvl')) {
                const record = await usersCollection.findOne({ twitchChannelLogin: user, guildId: twitch.guildId }, { projection: { xp: 1, level: 1 } });
                if (!record) {
                    await chatClient.say(channel, 'Your Twitch channel is not linked, please link it using /link in my server');
                    return;
                }
                const { level, xp } = record
                await chatClient.say(channel, `@${user}, your level is currently ${level}, with ${xp} xp.`);
                return;
            }

            if (text.startsWith('!discord')) {
                await chatClient.say(channel, 'I have a discord at https://discord.gg/f7ru3KcPy5');
                return;
            }
            if (await moderateTwitchMessage(channel, text, message, twitch.guildId, twitch.twitchuserid)) return;
            const levelUp = await awardXp({ twitchChannelLogin: user, guildId: twitch.guildId }, twitch.guildId);
            if (levelUp) { await chatClient.say(channel, `@${user} reached level ${levelUp.level}! You are now #${levelUp.rank + 1}!`); }
        } catch (error) {
            console.error(`[twitch] Failed to process chat message from ${user} in #${channel}`, error);
        }
    })
    chatClient.onMessageFailed((channel, reason) => { console.log('[twitch] message failed', channel, reason); });
    chatClient.onMessageRatelimit((channel, message) => { console.log('[twitch] ratelimited', channel, message); });

    const eventSubListener = new EventSubWsListener({ apiClient });
    eventSubListener.onStreamOnline(twitch.twitchuserid, () => { if (!chatClient.isConnected && !chatClient.isConnecting) chatClient.connect(); console.info(`[twitch] chat connected for ${twitch.guildId}`); });
    eventSubListener.onStreamOffline(twitch.twitchuserid, () => { chatClient.quit(); console.info(`[twitch] chat disconnected for ${twitch.guildId}`); });
    eventSubListener.start();
    const activeStream = await apiClient.streams.getStreamByUserId(twitch.twitchuserid);
    if (activeStream && !chatClient.isConnected && !chatClient.isConnecting) {
        chatClient.connect();
        console.info(`[twitch] chat connected for active stream in ${twitch.guildId}`);
    }
} else { console.info('[twitch] no Twitch account is configured'); }

export { authProvider, apiClient };