import type {
    APIEmbed, APIRole, APISectionComponent, APIContainerComponent, APIThumbnailComponent, APITextDisplayComponent, APIMediaGalleryComponent, APIFileComponent, APISeparatorComponent
} from 'discord-api-types/v10';
export type SectionType = 'mod' | 'public' | 'reaction' | 'response' | 'automod';
export type V2Kind = 'container' | 'section' | 'textDisplay' | 'thumbnail' | 'mediaGallery' | 'file' | 'separator';

export type GuildSummary = { guildId: string; name: string | null; icon: string | null; role: 'owner' | 'admin' | 'mod' }
export type GuildChannel = { id: string; name: string; type: number; position?: number; parent_id?: string | null; categoryName?: string }
export type AutomodRule = { id: string; name: string }
export type ReasonWeight = { reason: string; weight: number }
export type PunishmentStage = { label: string; minutes: number }
export type XpCurveSettings = { baseMultiplier: number; exponent: number; flatOffset: number; roundToNearest: number }
export type ReactionRole = { emoji: string; roleId: string }
export type V2SectionComponent = Omit<APISectionComponent, 'accessory'> & {
    accessory: APIThumbnailComponent;
};
export type V2ContainerChild =
    | APIFileComponent
    | APIMediaGalleryComponent
    | V2SectionComponent
    | APISeparatorComponent
    | APITextDisplayComponent;
export type V2ContainerComponent = Omit<APIContainerComponent, 'components'> & {
    components: V2ContainerChild[];
};
export type V2ApiComponent =
    | V2ContainerComponent
    | APIFileComponent
    | APIMediaGalleryComponent
    | V2SectionComponent
    | APISeparatorComponent
    | APITextDisplayComponent
    | APIThumbnailComponent;
export type MessageConfig = { 
    channelid?: string;
    format: 'v1' | 'v2';
    embeds?: APIEmbed[];
    components?: V2ApiComponent[];
    reactions?: ReactionRole[];
    messageId?: string;
}
export type GuildConfigDoc = {
    guildId: string;
    name: string;
    ownerId: string;
    verifiedRole: string;
    staffroles: string[];
    modChannels: Record<string, string>;
    publicChannels: Record<string, string>;
    generalchannels: string[];
    reactions: Record<string, string | string[]>;
    guildRoles: APIRole[]
    responses: Record<string, string>;
    automodsettings: {
        messagereasonsandweights: Record<string, ReasonWeight>;
        automodreasonsandweights: Record<string, ReasonWeight>;
        autokickthreshold: number;
        spamthreshold: number;
        spamwindowseconds: number;
    };
    twitchAutomodSettings?: {
        Duplicatespamthreshold: number;
        spamthreshold: number;
        spamwindowseconds: number;
        capsthreshold: number;
        messagereasonsandweights: Record<string, ReasonWeight>;
        stages: PunishmentStage[];
    };
    Stages: PunishmentStage[];
    baseMultiplier: number;
    exponent: number;
    flatOffset: number;
    roundToNearest: number;
    messageConfigs: Record<string, MessageConfig>;
    _viewerRole: 'owner' | 'admin' | 'mod';
    twitchConnected: boolean;
    guildChannels: GuildChannel[];
    rules: AutomodRule[];
    staffRoles: APIRole[]
}
export type V2ComponentDef = { label: string; type: V2ApiComponent['type']; canContain: V2Kind[]; maxChildren?: number; list?: 'media'; hasAccessory?: boolean; accessoryKinds?: V2Kind[] }
export type SectionValue = string | number | boolean | string[];
export type GuildGridSummary = Omit<GuildSummary, 'role'> & { role: GuildSummary['role'] | 'invite'; hasConfig: boolean };
export type SectionOption = { value: string; label: string; selected?: boolean; color?: string };
export type SectionOptionGroup = { label: string; options: SectionOption[] };
export type SectionSelectOption = SectionOption | SectionOptionGroup;
export type SectionControlDefinition = {
    kind: 'input' | 'select' | 'span' | 'button';
    value?: string;
    text?: string;
    options?: SectionSelectOption[];
    data?: Record<string, string>;
    onClick?: (row: HTMLElement, control: HTMLElement) => void;
    onChange?: (row: HTMLElement, control: HTMLElement) => void;
};
export type SectionRowDefinition =
    | {
        kind: 'field';
        label: string;
        value: string;
        type?: HTMLInputElement['type'];
        labelData?: Record<string, string>;
        inputData?: Record<string, string>;
    }
    | {
        kind: 'group';
        templateId: string;
        data?: Record<string, string>;
        controls: SectionControlDefinition[];
    };
