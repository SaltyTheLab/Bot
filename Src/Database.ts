import type { EmbedData } from 'discord.js';
import { MongoClient, ObjectId } from 'mongodb';
const client = new MongoClient("mongodb://localhost:27017");
await client.connect().catch(error => { console.error("Failed to connect to MongoDB:", error); process.exit(1); });
const usersCollection = client.db("Database").collection('users');
const guildconfigs = client.db("Database").collection("guildconfigs")
const logos = client.db("Database").collection("logos")
const twitchconfig = client.db("Database").collection("websocket")
const oauthSessions = client.db("Database").collection("oauthSessions")
await oauthSessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }, {});
type DbInvite = { uses: number; inviterId: string; code: string; bot: boolean };
type Messageconfig = { [string: string]: { messageId: string; channelId: string; embeds: EmbedData[], format: string; reactions: Array<{ emoji: string, roleId: string }> } }
type Punishment = {
    _id: ObjectId
    userId: string,
    moderatorId: string,
    reason: string,
    duration: number,
    timestamp: number,
    active: number,
    weight: number,
    type: string,
    guildId: string,
    channel: string,
    refrence: string,
    warns: number
}
export { usersCollection, guildconfigs, logos, twitchconfig, oauthSessions, type DbInvite, type Messageconfig, type Punishment }