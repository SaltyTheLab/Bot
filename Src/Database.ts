import type { EmbedData } from 'discord.js';
import { MongoClient } from 'mongodb';
const client = new MongoClient("mongodb://localhost:27017");
await client.connect().catch(error => { console.error("Failed to connect to MongoDB:", error); process.exit(1); });
const usersCollection = client.db("Database").collection('users');
const guildconfigs = client.db("Database").collection("guildconfigs")
const logos = client.db("Database").collection("logos")
const twitchconfig = client.db("Database").collection("websocket")
const twitchAutomod = client.db("Database").collection("twitchAutomod")
const oauthSessions = client.db("Database").collection("oauthSessions")
await oauthSessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }, {});
await twitchAutomod.createIndex({ twitchUserId: 1 }, { unique: true }, {});
type DbInvite = { uses: number; inviterId: string; code: string; bot: boolean };
type Messageconfig = { [string: string]: { messageId: string; channelId: string; embeds: EmbedData, format: string; reactions: Array<{ emoji: string, roleId: string }> } }
export { usersCollection, guildconfigs, logos, twitchconfig, twitchAutomod, oauthSessions, type DbInvite, type Messageconfig }