import type {
    APIEmbed,
    APIEmbedField,
    APIRole,
    APIRoleColors,
    APIUser,
    ComponentType as DiscordComponentType
} from 'discord-api-types/v10';

export type {
    APIEmbed,
    APIEmbedField,
    APIRole,
    APIRoleColors,
    APIUser,
    DiscordComponentType
};

export type Role = 'owner' | 'admin' | 'mod';
export type SectionType = 'mod' | 'public' | 'reaction' | 'response' | 'automod';
export type V2Kind = 'button' | 'container' | 'section' | 'textDisplay' | 'thumbnail' | 'mediaGallery' | 'file' | 'separator';

export type GuildSummary = { guildId: string; name: string | null; icon: string | null; role: Role }
export type GuildChannel = { id: string; name: string; type: number; position?: number; parent_id?: string | null; categoryName?: string }
export type AutomodRule = { id: string; name: string }
export type ReasonWeight = { reason: string; weight: number }
export type PunishmentStage = { label: string; minutes: number }
export type XpCurveSettings = { baseMultiplier: number; exponent: number; flatOffset: number; roundToNearest: number }
export type ReactionRole = { emoji: string; roleId: string }
export type V2ApiComponent = {
    type: number;
    id?: number;
    accent_color?: number;
    spacing?: number;
    style?: number;
    label?: string;
    custom_id?: string;
    url?: string;
    sku_id?: string;
    disabled?: boolean;
    placeholder?: string;
    min_values?: number;
    max_values?: number;
    channel_types?: number[];
    default_values?: { type: string; id: string }[];
    description?: string;
    spoiler?: boolean;
    divider?: boolean;
    content?: string;
    components?: V2ApiComponent[];
    options?: { label: string; value: string; description?: string; default?: boolean; emoji?: { id?: string; name?: string } }[];
    items?: { media?: { url?: string }; description?: string; spoiler?: boolean }[];
    media?: { url?: string };
    file?: { url?: string };
    accessory?: V2ApiComponent;
    [key: string]: unknown;
}
export type MessageConfig = {
    channelid?: string;
    format: 'v1' | 'v2';
    embeds?: APIEmbed[];
    components?: V2ApiComponent[];
    reactions?: ReactionRole[];
    messageId?: string;
}
export type AutomodSettings = {
    messagereasonsandweights?: Record<string, ReasonWeight>;
    automodreasonsandweights?: Record<string, ReasonWeight>;
} & Record<string, unknown>;
export type GuildConfigDoc = {
    guildId: string;
    name?: string | null;
    ownerId?: string;
    verifiedRole?: string;
    staffroles?: string[];
    modChannels?: Record<string, string>;
    publicChannels?: Record<string, string>;
    generalchannels?: string[];
    reactions?: Record<string, string | string[]>;
    guildRoles?: APIRole[]
    responses?: Record<string, string>;
    automodsettings?: AutomodSettings;
    Stages?: PunishmentStage[];
    baseMultiplier?: number;
    exponent?: number;
    flatOffset?: number;
    roundToNearest?: number;
    messageConfigs?: Record<string, MessageConfig>;
    _viewerRole: Role;
    twitchConnected?: boolean;
    guildChannels: GuildChannel[];
    rules: AutomodRule[];
    staffRoles: APIRole[]
}
export type OptionalEmbedKey = 'color' | 'url' | 'image' | 'thumbnail' | 'footer' | 'timestamp' | 'fields' | 'reactions';
export type V2FieldDef = { key: string; label: string; input: 'text' | 'textarea' | 'number' | 'checkbox' | 'select'; placeholder?: string; options?: { value: string; label: string }[] }
export type V2NodeDef = { label: string; type: number; canContain: V2Kind[]; fields: V2FieldDef[]; maxChildren?: number; list?: 'media'; hasAccessory?: boolean }
export type V2MediaItem = { url: string; description: string; spoiler: boolean }
export type V2Node = {
    id: string; apiId?: number; kind: V2Kind; fields: Record<string, string | boolean>;
    children: V2Node[]; accessory: V2Node | null; items: V2MediaItem[]; extra: Record<string, unknown>;
}
export type SectionValue = string | number | boolean | string[];
