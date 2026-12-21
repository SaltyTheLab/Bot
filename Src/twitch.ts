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
    'moderator:manage:automod',
];

type TwitchModerationConfig = {
    twitchAutomodSettings: {
        messagereasonsandweights: Record<string, { reason: string; weight: number }>;
        Duplicatespamthreshold: number;
        spamthreshold: number;
        spamwindowseconds?: number;
        capsthreshold: number;
        stages: { label: string; minutes: number }[];
    };
};
async function applyScalingPunishment(
    guildId: string,
    broadcasterId: string,
    twitchUserId: string,
    reason: string,
    totalWeight: number,
    stages: { label: string; minutes: number }[],
): Promise<void> {
    if (totalWeight <= 0 || stages.length === 0) return;
    const state = await usersCollection.findOne(
        { twitchId: twitchUserId, guildId },
        { projection: { twitchPunishments: 1 } },
    );
    const activeWarningWeight = Array.isArray(state?.twitchPunishments)
        ? state.twitchPunishments
            .filter((punishment: { timestamp?: number; weight?: number }) =>
                punishment.timestamp && punishment.timestamp > Date.now() - 86400000)
            .reduce((sum: number, punishment: { weight?: number }) => sum + (punishment.weight || 1), 0)
        : 0;
    const totalWarnings = activeWarningWeight + totalWeight;
    const stage = stages[Math.min(Math.max(Math.ceil(totalWarnings) - 1, 0), stages.length - 1)]!;

    await apiClient.asIntent(['api'], async api => {
        if (stage.minutes > 0) {
            await api.moderation.banUser(broadcasterId, {
                user: twitchUserId,
                duration: Math.min(Math.floor(stage.minutes * 60), 1209600),
                reason,
            });
        } else {
            await api.moderation.warnUser(broadcasterId, twitchUserId, reason);
        }
    });

    await usersCollection.updateOne(
        { twitchId: twitchUserId, guildId },
        [
            {
                $set: {
                    twitchPunishments: {
                        $slice: [
                            {
                                $concatArrays: [
                                    { $ifNull: ['$twitchPunishments', []] },
                                    [{ timestamp: Date.now(), weight: totalWeight, reason, stage: stage.label }],
                                ],
                            },
                            -100,
                        ],
                    },
                },
            },
        ],
        { upsert: true },
    );
}

async function scanTwitchMessage(channel: string, text: string, message: ChatMessage, guildId: string, broadcasterId: string,): Promise<boolean> {
    const config = await guildconfigs.findOne({ guildId: guildId }, { projection: { twitchAutomodSettings: 1 } }) as TwitchModerationConfig | null;
    if (!config) return false;
    const { messagereasonsandweights, spamthreshold, spamwindowseconds = 8, capsthreshold, Duplicatespamthreshold, stages } = config.twitchAutomodSettings;
    const normalizedText = text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const duplicateKey = createHash('sha256').update(normalizedText).digest('hex');
    const hasText = normalizedText.length > 0;
    const capsRatio = text.length > 20 ? (text.match(/[A-Z]/g)?.length ?? 0) / text.length : 0;
    const state = await usersCollection.findOneAndUpdate(
        { twitchId: message.userInfo.userId, guildId: guildId },
        [{
            $set: {
                _twitchRecentMessages: {
                        $filter: {
                            input: { $ifNull: ['$twitchMessageTimestamps', []] },
                            as: 'timestamp',
                            cond: { $gt: ['$$timestamp', Date.now() - spamwindowseconds * 1000] },
                        },
                    },
                _twitchInactive: { $gte: [{ $subtract: [Date.now(), { $ifNull: ['$twitchLastMessage', 0] }] }, 1800000] },
                    _twitchDuplicateCount: {
                        $size: { $filter: { input: { $ifNull: ['$twitchRecentHashes', []] }, as: 'hash', cond: { $eq: ['$$hash', duplicateKey] }, }, },
                    },
                },
            },
            {
                $set: {
                    twitchMessageMarks: {
                        duplicateSpam: {
                            $gt: [
                                { $add: [{ $cond: ['$_twitchInactive', 0, '$_twitchDuplicateCount'] }, hasText ? 1 : 0] },
                                Duplicatespamthreshold,
                            ],
                        },
                        generalspam: { $gt: [{ $add: [{ $size: '$_twitchRecentMessages' }, 1] }, spamthreshold] },
                        capSpam: capsRatio > capsthreshold,
                    },
                    twitchMessageTimestamps: { $slice: [{ $concatArrays: ['$_twitchRecentMessages', [Date.now()]] }, { $multiply: [-1, { $add: [spamthreshold, 1] }] },], },
                    twitchLastMessage: Date.now(),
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
            { $unset: ['_twitchRecentMessages', '_twitchInactive', '_twitchDuplicateCount',], },
        ],
        { returnDocument: 'after', projection: { twitchMessageMarks: 1, twitchPunishments: 1 }, upsert: true },
    );
    if (message.userInfo.isMod || message.userInfo.isBroadcaster) return false;
    const marks = state?.twitchMessageMarks ?? {};
    const activeChecks = Object.entries(messagereasonsandweights)
        .filter(([category, check]) => marks[category] === true && Number.isFinite(check.weight) && check.weight > 0)
        .map(([, check]) => check);
    if (!activeChecks.length) return false;
    const totalWeight = activeChecks.reduce((sum, check) => sum + check.weight, 0);
    const reason = `AutoMod: ${activeChecks.map(check => check.reason).join('; ')}`.slice(0, 500);
    await applyScalingPunishment(guildId, broadcasterId, message.userInfo.userId, reason, totalWeight, stages);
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
        throw new Error(`[twitch] Saved token is missing ${missingScopes.join(', ')}. Reconnect Twitch through the website to grant chat moderation access.`);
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
            const levelUp = await awardXp({ twitchChannelLogin: user, guildId: twitch.guildId }, twitch.guildId);
            if (levelUp) { await chatClient.say(channel, `@${user} reached level ${levelUp.level}! You are now #${levelUp.rank + 1}!`); }
            if (await scanTwitchMessage(channel, text, message, twitch.guildId, twitch.twitchuserid)) return;
        } catch (error) {
            console.error(`[twitch] Failed to process chat message from ${user} in #${channel}`, error);
        }
    })
    chatClient.onMessageFailed((channel, reason) => { console.log('[twitch] message failed', channel, reason); });
    chatClient.onMessageRatelimit((channel, message) => { console.log('[twitch] ratelimited', channel, message); });

    const eventSubListener = new EventSubWsListener({ apiClient });
    const processedAutoModMessages = new Set<string>();
    eventSubListener.onAutoModMessageHoldV2(twitch.twitchuserid, twitch.twitchuserid, async data => {
        if (processedAutoModMessages.has(data.messageId)) return;
        processedAutoModMessages.add(data.messageId);
        if (processedAutoModMessages.size > 1000) {
            const oldest = processedAutoModMessages.values().next().value;
            if (oldest) processedAutoModMessages.delete(oldest);
        }

        const config = await guildconfigs.findOne({ guildId: twitch.guildId }, { projection: { twitchAutomodSettings: 1 } }) as TwitchModerationConfig | null;
        if (!config) return;
        const { messagereasonsandweights, stages } = config.twitchAutomodSettings;
        const activeChecks: { reason: string; weight: number }[] = [];
        if (data.reason === 'blocked_term' && data.blockedTerms?.length) {
            const check = messagereasonsandweights.nativeBlockedTerm;
            if (check && Number.isFinite(check.weight) && check.weight > 0) activeChecks.push(check);
        } else if (data.reason === 'automod' && data.autoMod) {
            const severityCheck = messagereasonsandweights[`nativeAutomod${data.autoMod.level}`];
            if (severityCheck && Number.isFinite(severityCheck.weight) && severityCheck.weight > 0) {
                activeChecks.push(severityCheck);
            }
        }
        if (!activeChecks.length) return;

        const totalWeight = activeChecks.reduce((sum, check) => sum + check.weight, 0);
        const reason = `AutoMod: ${activeChecks.map(check => check.reason).join('; ')}`.slice(0, 500);
        try {
            await apiClient.asIntent(['api'], api =>
                api.moderation.processHeldAutoModMessage(twitch.twitchuserid, data.messageId, false),
            );
        } catch (error) {
            console.error(`[twitch] Could not deny held AutoMod message ${data.messageId}`, error);
        }
        try {
            await applyScalingPunishment(twitch.guildId, twitch.twitchuserid, data.userId, reason, totalWeight, stages);
        } catch (error) {
            console.error(`[twitch] Failed to apply scaling punishment for held message ${data.messageId}`, error);
        }
    });
    eventSubListener.onAutoModMessageUpdateV2(twitch.twitchuserid, twitch.twitchuserid, data => {
        if (data.status === 'approved') {
            console.info(`[twitch] AutoMod message ${data.messageId} was approved`);
        } else if (data.status === 'denied') {
            console.info(`[twitch] AutoMod message ${data.messageId} was denied`);
        } else {
            console.info(`[twitch] AutoMod message ${data.messageId} expired`);
        }
    });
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