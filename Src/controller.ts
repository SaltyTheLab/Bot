import type { AutomodRule, AutomodSettings, GuildChannel, GuildConfigDoc, GuildGridSummary, MessageConfig, PunishmentStage, ReactionRole, ReasonWeight, SectionType, SectionValue, V2ApiComponent, V2ComponentDef, V2ContainerChild, V2Kind, XpCurveSettings } from './controller.types';
import { type APIEmbed, type APIEmbedField, type APIRole, type APIRoleColors, type APIUser, type APITextDisplayComponent, type APIThumbnailComponent, ComponentType } from 'discord-api-types/v10';
function el<T extends HTMLElement = HTMLElement>(id: string): T {
    const node = document.getElementById(id);
    if (!node) throw new Error(`#${id} not found in index.html`);
    return node as T;
}
function cloneTemplateElement(id: string): HTMLElement {
    const template = el(id);
    if (!(template instanceof HTMLTemplateElement)) throw new Error(`#${id} must be an HTML template.`);
    const element = template.content.firstElementChild?.cloneNode(true);
    if (!(element instanceof HTMLElement)) throw new Error(`#${id} must contain an HTML element.`);
    return element;
}
function initializeRolePickers() {
    const template = el<HTMLTemplateElement>('rolePickerTemplate');
    document.querySelectorAll<HTMLElement>('[data-role-picker-input]').forEach(target => {
        const picker = template.content.firstElementChild!.cloneNode(true) as HTMLElement;
        picker.querySelector('input')!.id = target.dataset.rolePickerInput!;
        target.replaceWith(picker);
    });
}
initializeRolePickers();
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
function getGuildRoleOrder(role: GuildGridSummary['role']): number {
    const template = document.getElementById('guildRoleOrder');
    if (!(template instanceof HTMLTemplateElement)) throw new Error('Missing guild role ordering markup.');
    const entry = Array.from(template.content.querySelectorAll<HTMLElement>('[data-guild-role]'))
        .find(item => item.dataset.guildRole === role);
    const order = Number(entry?.dataset.order);
    if (!entry || !Number.isFinite(order)) throw new Error(`Missing display order for guild role "${role}".`);
    return order;
}
const elements = {
    guildSelect: el<HTMLSelectElement>('guildSelect'),
    guildSelectGrid: el('guildSelectGrid'),
    discordUserAvatar: el<HTMLImageElement>('discordUserAvatar'),
    loginBtn: el<HTMLButtonElement>('loginBtn'),
    connectTwitchBtn: el<HTMLButtonElement>('connectTwitchBtn'),
    logoutBtn: el<HTMLButtonElement>('logoutBtn'),
    authStatus: el('authStatus'),
    modChannelsSection: el('modChannelsSection'),
    publicChannelsSection: el('publicChannelsSection'),
    GeneralChannelsSection: el('GeneralChannelsSection'),
    reactionsSection: el('reactionSection'),
    Responses: el('stringSection'),
    adminRoleInput: el<HTMLInputElement>('adminRoleInput'),
    modRoleInput: el<HTMLInputElement>('modRoleInput'),
    jrRoleInput: el<HTMLInputElement>('jrRoleInput'),
    verifiedRoleInput: el<HTMLInputElement>('verifiedRoleInput'),
    automodSection: el('AutomodSection'),
    twitchModuleLinkNotice: el('twitchModuleLinkNotice'),
    twitchAutoModSettings: el('twitchAutoModSettings'),
    twitchAutomodSection: el('twitchAutomodSection'),
    twitchMessageReasonsWeightsSection: el('twitchMessageReasonsWeightsSection'),
    twitchAddMessageReasonButtons: el('twitchAddMessageReasonButtons'),
    addPublicChannelBtn: el('addPublicChannelBtn'),
    EmbedSection: el('embedContentSection'),
    addMediaBtn: el<HTMLButtonElement>('addMediaBtn'),
    addReactionBtn: el<HTMLButtonElement>('addReactionBtn'),
    addStringBtn: el<HTMLButtonElement>('addStringBtn'),
    saveConfigBtn: el<HTMLButtonElement>('saveConfigBtn'),
    deleteConfigBtn: el<HTMLButtonElement>('deleteConfigBtn'),
    messageBox: el('messageBox'),
    reasonsWeightsSection: el('reasonsWeightsSection'),
    addReasonWeightBtn: el<HTMLButtonElement>('addReasonWeightBtn'),
    messageReasonsWeightsSection: el('messageReasonsWeightsSection'),
    addMessageReasonButtons: el('addMessageReasonButtons'),
    automodStagesSection: el('automodStagesSection'),
    addAutomodStageBtn: el<HTMLButtonElement>('addAutomodStageBtn'),
    twitchAutomodStagesSection: el('twitchAutomodStagesSection'),
    addTwitchAutomodStageBtn: el<HTMLButtonElement>('addTwitchAutomodStageBtn'),
    xpSection: el('xpSection'),
    buttonColumnText: el('buttoncolumnMessage'),
    channelsContainer: el('channelsContainer')
};
class EmbedEditor {
    messageConfigsDraft: Record<string, MessageConfig> = {};
    readonly v2FileUploads = new Map<string, File>();
    activeEmbedKey = '';

    constructor(
        readonly ui: typeof elements,
        private readonly getGuildRoles: () => APIRole[],
        private readonly getGuildChannels: () => GuildChannel[],
    ) { }

    get guildRoles(): APIRole[] {
        return this.getGuildRoles();
    }

    get guildChannels(): GuildChannel[] {
        return this.getGuildChannels();
    }

    queueEmbedUpload(file: File): File {
        const extension = file.name.match(/\.[a-z0-9]{1,10}$/i)?.[0] || '';
        const upload = new File([file], `embed-${crypto.randomUUID()}${extension}`, { type: file.type });
        this.v2FileUploads.set(`${this.activeEmbedKey}\0${upload.name}`, upload);
        return upload;
    }

    queueImageUpload(file: File): File | null {
        if (!file.type.startsWith('image/')) {
            showMessage('Choose an image file.', 'bg-yellow-500');
            return null;
        }
        return this.queueEmbedUpload(file);
    }

    render(container: HTMLElement, messageConfigs: Record<string, MessageConfig>) {
        this.messageConfigsDraft = structuredClone(messageConfigs || {});
        const keys = Object.keys(this.messageConfigsDraft);
        this.activeEmbedKey = keys.includes(this.activeEmbedKey) ? this.activeEmbedKey : (keys[0] || '');
        renderEmbedSection(this, container);
    }
}
function setTwitchSettingsAvailability(isConnected: boolean, isOwner = true) {
    elements.twitchModuleLinkNotice.textContent = isOwner
        ? 'Link the Twitch module first before configuring settings.'
        : 'Only the guild owner can link the Twitch module before configuring settings.';
    elements.twitchModuleLinkNotice.classList.toggle('hidden', isConnected);
    elements.twitchAutoModSettings.classList.toggle('hidden', !isConnected);
    elements.connectTwitchBtn.textContent = isConnected ? 'Unlink Twitch Chat Module' : 'Link Twitch Chat Module';
    elements.connectTwitchBtn.dataset.connected = String(isConnected);
}
function setDiscordUserAvatar(user?: APIUser) {
    const avatar = elements.discordUserAvatar;
    if (!user) {
        avatar.classList.add('hidden');
        avatar.removeAttribute('src');
        return;
    }
    const defaultpfp = Number((BigInt(user.id) >> 22n) % 6n)
    if (user.avatar) {
        avatar.src = `https://cdn.discordapp.com/avatars/${encodeURIComponent(user.id)}/${encodeURIComponent(user.avatar)}.${user.avatar.startsWith('a_') ? 'gif' : 'png'}?size=64`;
    } else {
        avatar.src = `https://cdn.discordapp.com/embed/avatars/${defaultpfp}.png?size=64`;
    }
    avatar.classList.remove('hidden');
}
function setDisabledState(el: HTMLButtonElement | HTMLSelectElement, isDisabled: boolean) {
    el.disabled = isDisabled;
    el.classList.toggle('cursor-not-allowed', isDisabled);
    el.classList.toggle('opacity-50', isDisabled);
}
function populateChannelOptions(select: HTMLSelectElement, selectedId: string, guildChannels: GuildChannel[]) {
    const grouped = new Map<string, GuildChannel[]>();
    const uncategorized: GuildChannel[] = [];

    guildChannels.forEach(ch => {
        if (!ch.categoryName) { uncategorized.push(ch); return; }
        if (!grouped.has(ch.categoryName)) grouped.set(ch.categoryName, []);
        grouped.get(ch.categoryName)!.push(ch);
    });

    const createOption = (channel: GuildChannel) => {
        const option = document.createElement('option');
        option.value = channel.id;
        option.selected = channel.id === selectedId;
        option.textContent = `#${channel.name}`;
        return option;
    };

    select.replaceChildren();
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = '-- Select a channel --';
    select.appendChild(placeholder);
    uncategorized.forEach(channel => select.appendChild(createOption(channel)));
    for (const [categoryName, channels] of grouped) {
        const group = document.createElement('optgroup');
        group.label = categoryName;
        channels.forEach(channel => group.appendChild(createOption(channel)));
        select.appendChild(group);
    }
}
function populateEmbedChannelOptions(select: HTMLSelectElement, selectedId: string, guildChannels: GuildChannel[]) {
    populateChannelOptions(select, selectedId, guildChannels);
    if (!selectedId || guildChannels.some(channel => channel.id === selectedId)) return;
    const option = document.createElement('option');
    option.value = selectedId;
    option.textContent = `Unavailable channel (${selectedId})`;
    option.selected = true;
    select.insertBefore(option, select.children[1] ?? null);
}
// --- API helpers ---------------------------------------------------------
function roleColorHex(colorInt: APIRoleColors) {
    if (!colorInt) return '#b9bbbe';
    return `#${colorInt.primary_color.toString(16).padStart(6, '0')}`;
}

// Wraps a hidden <input id="..."> with a Discord-style colored dropdown button/menu.
// Overrides .value on the input so all your existing loadSelectedGuild/getFormValues
// code (which just reads/writes .value) keeps working with zero changes elsewhere.
function makeRolePicker(hiddenInput: HTMLInputElement) {
    const wrapper = hiddenInput.closest<HTMLElement>('[data-role-picker]')!;
    const button = wrapper.querySelector<HTMLElement>('.role-picker-btn')!;
    const label = wrapper.querySelector<HTMLElement>('.role-picker-label')!;
    const menu = wrapper.querySelector<HTMLElement>('.role-picker-menu')!;

    let backingValue = hiddenInput.value || '';
    let roleLookup = new Map<string, APIRole>(); // roleId -> role

    Object.defineProperty(hiddenInput, 'value', {
        get() { return backingValue; },
        set(v: string) {
            backingValue = v || '';
            const role = roleLookup.get(backingValue);
            label.textContent = role ? `@${role.name}` : '-- Select a role --';
            label.style.color = role ? roleColorHex(role.colors) : '';
        },
        configurable: true,
    });

    button.addEventListener('click', (e) => {
        e.stopPropagation();
        if (menu.classList.contains('hidden')) {
            document.querySelectorAll('.role-picker-menu').forEach(m => m.classList.add('hidden'));
            menu.classList.remove('hidden');
        } else menu.classList.add('hidden');;
    });
    document.addEventListener('click', (e) => {
        if (!wrapper.contains(e.target as Node)) menu.classList.add('hidden');;
    });

    function setRoles(roles: APIRole[]) {
        roleLookup = new Map(roles.map(r => [r.id, r]));
        menu.innerHTML = '';
        const blank = document.createElement('div');
        blank.className = 'px-3 py-2 cursor-pointer hover:bg-gray-700 text-gray-400';
        blank.textContent = '-- Select a role --';
        blank.addEventListener('click', () => { hiddenInput.value = ''; menu.classList.add('hidden'); });
        menu.appendChild(blank);

        roles.forEach(role => {
            const item = document.createElement('div');
            item.className = 'px-3 py-2 cursor-pointer hover:bg-gray-700';
            item.textContent = `@${role.name}`;
            item.style.color = roleColorHex(role.colors);
            item.addEventListener('click', () => { hiddenInput.value = role.id; menu.classList.add('hidden'); });
            menu.appendChild(item);
        });

        const role = roleLookup.get(backingValue);
        label.textContent = role ? `@${role.name}` : '-- Select a role --';
        label.style.color = role ? roleColorHex(role.colors) : ''; // in case the currently-set value's role just became known
    }

    return { setRoles };
}
// --- Embed Generator ---------------------------------------------------------
// Required (at least one): title, description, author name. Everything else is optional
// and hidden behind a toggle button until the user asks for it, so the form isn't
// overwhelming for a simple "just post some text" embed.

function blankEmbed(): APIEmbed { return { title: '', description: '', author: { name: '' } }; }

// --- Components V2 Builder ---------------------------------------------------

function getV2ComponentType(kind: V2Kind): V2ApiComponent['type'] {
    switch (kind) {
        case 'container': return ComponentType.Container;
        case 'section': return ComponentType.Section;
        case 'textDisplay': return ComponentType.TextDisplay;
        case 'thumbnail': return ComponentType.Thumbnail;
        case 'mediaGallery': return ComponentType.MediaGallery;
        case 'file': return ComponentType.File;
        case 'separator': return ComponentType.Separator;
    }
}
function getV2KindForComponentType(type: number): V2Kind | null {
    switch (type) {
        case ComponentType.Container: return 'container';
        case ComponentType.Section: return 'section';
        case ComponentType.TextDisplay: return 'textDisplay';
        case ComponentType.Thumbnail: return 'thumbnail';
        case ComponentType.MediaGallery: return 'mediaGallery';
        case ComponentType.File: return 'file';
        case ComponentType.Separator: return 'separator';
        default: return null;
    }
}
function getV2ComponentTemplate(kind: V2Kind): HTMLElement {
    const definitions = document.getElementById('v2ComponentDefinitions');
    const template = definitions instanceof HTMLTemplateElement
        ? Array.from(definitions.content.querySelectorAll<HTMLElement>('[data-v2-kind]')).find(node => node.dataset.v2Kind === kind)
        : null;
    if (!template) throw new Error(`Missing Components V2 template for "${kind}".`);
    return template;
}
function isV2Kind(value: string): value is V2Kind {
    const definitions = document.getElementById('v2ComponentDefinitions');
    return definitions instanceof HTMLTemplateElement
        && Array.from(definitions.content.querySelectorAll<HTMLElement>('[data-v2-kind]')).some(node => node.dataset.v2Kind === value);
}
function getV2ComponentDef(kind: V2Kind): V2ComponentDef {
    const template = getV2ComponentTemplate(kind);
    const canContain = Array.from(template.querySelectorAll<HTMLElement>('[data-v2-child-kind]'))
        .map(child => child.dataset.v2ChildKind)
        .filter((child): child is V2Kind => !!child && isV2Kind(child));
    const accessoryKinds = Array.from(template.querySelectorAll<HTMLElement>('[data-v2-accessory-kind]'))
        .map(accessory => accessory.dataset.v2AccessoryKind)
        .filter((accessory): accessory is V2Kind => !!accessory && isV2Kind(accessory));
    const maxChildren = Number(template.dataset.v2MaxChildren);
    return {
        label: template.dataset.v2Label || kind,
        type: getV2ComponentType(kind),
        canContain,
        ...(maxChildren > 0 ? { maxChildren } : {}),
        ...(template.dataset.v2List === 'media' ? { list: 'media' as const } : {}),
        ...(accessoryKinds.length ? { hasAccessory: true, accessoryKinds } : {}),
    };
}
function getV2RootKinds(): V2Kind[] {
    const rootOptions = document.getElementById('v2RootKindOptions');
    if (!(rootOptions instanceof HTMLTemplateElement)) throw new Error('Missing Components V2 root options.');
    return Array.from(rootOptions.content.querySelectorAll<HTMLElement>('[data-v2-root-kind]'))
        .map(option => option.dataset.v2RootKind)
        .filter((kind): kind is V2Kind => !!kind && isV2Kind(kind));
}

function hexColorToInt(hex: string) {
    const n = parseInt(String(hex || '').trim().replace(/^#/, ''), 16);
    return Number.isNaN(n) ? undefined : n;
}
function intColorToHex(n?: number | null) {
    return typeof n === 'number' ? '#' + n.toString(16).padStart(6, '0') : '';
}
function hasUnsupportedV2Components(value: unknown): boolean {
    if (Array.isArray(value)) return value.some(hasUnsupportedV2Components);
    if (!value || typeof value !== 'object') return false;
    const component = value as Record<string, unknown>;
    if (typeof component.type === 'number' && !getV2KindForComponentType(component.type)) return true;
    return hasUnsupportedV2Components(component.components) || hasUnsupportedV2Components(component.accessory);
}
function emptyV2Thumbnail(): APIThumbnailComponent {
    return { type: ComponentType.Thumbnail, media: { url: '' } };
}
function createV2ApiComponent(kind: V2Kind): V2ApiComponent {
    switch (kind) {
        case 'container':
            return { type: ComponentType.Container, spoiler: false, components: [] };
        case 'section':
            return { type: ComponentType.Section, components: [], accessory: emptyV2Thumbnail() };
        case 'textDisplay':
            return { type: ComponentType.TextDisplay, content: '' };
        case 'thumbnail':
            return { type: ComponentType.Thumbnail, media: { url: '' }, spoiler: false };
        case 'mediaGallery':
            return { type: ComponentType.MediaGallery, items: [] };
        case 'file':
            return { type: ComponentType.File, file: { url: '' }, spoiler: false };
        case 'separator':
            return { type: ComponentType.Separator, divider: true, spacing: 1 };
    }
}
function asV2ContainerChild(component: V2ApiComponent): V2ContainerChild {
    switch (component.type) {
        case ComponentType.File:
        case ComponentType.MediaGallery:
        case ComponentType.Section:
        case ComponentType.Separator:
        case ComponentType.TextDisplay:
            return component;
        default:
            throw new Error('This component cannot be placed inside a container.');
    }
}
function isV2ContainerChild(component: V2ApiComponent | null): component is V2ContainerChild {
    return component !== null && [
        ComponentType.File,
        ComponentType.MediaGallery,
        ComponentType.Section,
        ComponentType.Separator,
        ComponentType.TextDisplay,
    ].includes(component.type);
}
function isV2TextDisplayComponent(component: V2ApiComponent | null): component is APITextDisplayComponent {
    return component?.type === ComponentType.TextDisplay;
}
function sanitizeV2Component(component: V2ApiComponent): V2ApiComponent | null {
    if (!getV2KindForComponentType(component.type)) return null;
    if (component.type === ComponentType.Container) {
        component.components = component.components
            .map(sanitizeV2Component)
            .filter(isV2ContainerChild);
    } else if (component.type === ComponentType.Section) {
        component.components = component.components
            .map(sanitizeV2Component)
            .filter(isV2TextDisplayComponent);
        const accessory = sanitizeV2Component(component.accessory);
        component.accessory = accessory?.type === ComponentType.Thumbnail ? accessory : emptyV2Thumbnail();
    }
    return component;
}
function sanitizeV2Components(components: V2ApiComponent[]): V2ApiComponent[] {
    return components
        .map(sanitizeV2Component)
        .filter((component): component is V2ApiComponent => component !== null);
}
function getV2ComponentFieldValue(component: V2ApiComponent, key: string): string | boolean {
    switch (component.type) {
        case ComponentType.Container:
            if (key === 'accent_color') return intColorToHex(component.accent_color);
            if (key === 'spoiler') return !!component.spoiler;
            break;
        case ComponentType.TextDisplay:
            if (key === 'content') return component.content;
            break;
        case ComponentType.Thumbnail:
            if (key === 'media.url') return component.media.url;
            if (key === 'description') return component.description || '';
            if (key === 'spoiler') return !!component.spoiler;
            break;
        case ComponentType.File:
            if (key === 'file.url') return component.file.url;
            if (key === 'spoiler') return !!component.spoiler;
            break;
        case ComponentType.Separator:
            if (key === 'divider') return component.divider ?? true;
            if (key === 'spacing') return String(component.spacing ?? 1);
            break;
    }
    throw new Error(`Unsupported Components V2 field "${key}" for component type "${component.type}".`);
}
function setV2ComponentField(component: V2ApiComponent, key: string, value: string | boolean) {
    switch (component.type) {
        case ComponentType.Container:
            if (key === 'accent_color' && typeof value === 'string') {
                const color = hexColorToInt(value);
                if (color === undefined) delete component.accent_color;
                else component.accent_color = color;
                return;
            }
            if (key === 'spoiler') { component.spoiler = !!value; return; }
            break;
        case ComponentType.TextDisplay:
            if (key === 'content') { component.content = String(value); return; }
            break;
        case ComponentType.Thumbnail:
            if (key === 'media.url') { component.media.url = String(value).trim(); return; }
            if (key === 'description') {
                if (value) component.description = String(value);
                else delete component.description;
                return;
            }
            if (key === 'spoiler') { component.spoiler = !!value; return; }
            break;
        case ComponentType.File:
            if (key === 'file.url') { component.file.url = String(value).trim(); return; }
            if (key === 'spoiler') { component.spoiler = !!value; return; }
            break;
        case ComponentType.Separator:
            if (key === 'divider') { component.divider = !!value; return; }
            if (key === 'spacing') { component.spacing = Number(value) === 2 ? 2 : 1; return; }
            break;
    }
    throw new Error(`Unsupported Components V2 field "${key}" for component type "${component.type}".`);
}
function validateV2Components(components: V2ApiComponent[]) {
    if (!components.length) return 'Add at least one component.';
    let componentCount = 0;
    const inspect = (component: V2ApiComponent, parentType: number | null): string | null => {
        componentCount++;
        if (componentCount > 40) return 'Components V2 messages allow at most 40 components.';

        const allowedTypes: number[] = parentType === null
            ? getV2RootKinds().map(rootKind => getV2ComponentDef(rootKind).type)
            : parentType === ComponentType.Container
                ? getV2ComponentDef('container').canContain.map(childKind => getV2ComponentDef(childKind).type)
                : parentType === ComponentType.Section ? getV2ComponentDef('section').canContain.map(childKind => getV2ComponentDef(childKind).type) : [];
        if (!allowedTypes.includes(component.type)) return 'A component is in a position Discord does not allow.';

        if (component.type === ComponentType.TextDisplay) {
            const content = String(component.content || '');
            if (!content.trim()) return 'Text components need non-empty content.';
            if (content.length > 4000) return 'Text components cannot exceed 4,000 characters.';
        } else if (component.type === ComponentType.Section) {
            if (!Array.isArray(component.components) || component.components.length < 1 || component.components.length > 3) {
                return 'Sections need 1 to 3 text components.';
            }
            const accessory = component.accessory;
            if (accessory?.type === ComponentType.Thumbnail && !accessory.media?.url) return 'Section thumbnail accessories need an image URL.';
            if (!accessory || accessory.type !== ComponentType.Thumbnail) return 'Sections need a thumbnail accessory.';
            for (const child of component.components) {
                const error = inspect(child, ComponentType.Section);
                if (error) return error;
            }
        } else if (component.type === ComponentType.Container) {
            if (!Array.isArray(component.components) || component.components.length === 0 || component.components.length > 10) return 'Containers need 1 to 10 child components.';
            for (const child of component.components) {
                const error = inspect(child, ComponentType.Container);
                if (error) return error;
            }
        } else if (component.type === ComponentType.MediaGallery) {
            if (!Array.isArray(component.items) || component.items.length < 1 || component.items.length > 10) {
                return 'Media galleries need 1 to 10 images.';
            }
            if (component.items.some(item => !item.media?.url?.trim())) return 'Every gallery item needs an image URL.';
        } else if (component.type === ComponentType.File && !component.file?.url?.startsWith('attachment://')) return 'File components need an uploaded attachment.';
        return null;
    };
    for (const component of components) {
        const error = inspect(component, null);
        if (error) return error;
    }
    return null;
}
function collectAttachmentNames(config: MessageConfig): string[] {
    const fileNames = new Set<string>();
    const visit = (value: unknown) => {
        if (Array.isArray(value)) { value.forEach(visit); return; }
        if (!value || typeof value !== 'object') return;
        const record = value as Record<string, unknown>;
        if (typeof record.url === 'string' && record.url.startsWith('attachment://')) {
            fileNames.add(record.url.slice('attachment://'.length));
        }
        Object.values(record).forEach(visit);
    };
    visit(config.embeds || []);
    visit(config.components || []);
    return [...fileNames];
}
function addEmbedFieldRow(list: HTMLElement, field: APIEmbedField = { name: '', value: '', inline: false }) {
    if (list.children.length >= 25) {
        showMessage('Discord embeds allow a maximum of 25 fields.', 'bg-yellow-500');
        return;
    }
    const row = cloneTemplateElement('embedFieldRowTemplate');
    const nameInput = row.querySelector<HTMLInputElement>('[data-field-name]');
    const valueInput = row.querySelector<HTMLTextAreaElement>('[data-field-value]');
    const inlineInput = row.querySelector<HTMLInputElement>('[data-field-inline]');
    const removeButton = row.querySelector<HTMLButtonElement>('[data-remove-field-row]');
    if (!nameInput || !valueInput || !inlineInput || !removeButton) {
        throw new Error('Invalid embed field row template.');
    }
    nameInput.value = field.name || '';
    valueInput.value = field.value || '';
    inlineInput.checked = !!field.inline;
    removeButton.addEventListener('click', () => row.remove());
    list.appendChild(row);
}
function syncActiveEmbedFromForm(editor: EmbedEditor, formContainer: HTMLFormElement) {
    if (!editor.activeEmbedKey) return;

    const get = (name: string) => formContainer.querySelector<HTMLInputElement>(`[data-embed-field="${name}"]`);
    const embed: APIEmbed = {};

    const title = get('title')?.value.trim();
    const description = get('description')?.value.trim();
    const authorName = get('author.name')?.value.trim();
    if (title) embed.title = title;
    if (description) embed.description = description;
    if (authorName) embed.author = { name: authorName };

    const color = hexColorToInt(get('color')?.value ?? '');
    if (color !== undefined) embed.color = color; // Discord wants an int, not "#5865F2"

    const url = get('url')?.value.trim();
    if (url) embed.url = url;

    const image = get('image.url')?.value.trim();
    if (image) embed.image = { url: image };

    const thumbnail = get('thumbnail.url')?.value.trim();
    if (thumbnail) embed.thumbnail = { url: thumbnail };

    const footerText = get('footer.text')?.value.trim();
    const footerIcon = get('footer.icon_url')?.value.trim();
    if (footerText || footerIcon) embed.footer = { text: footerText || '', icon_url: footerIcon || undefined };

    const timestampChecked = get('timestamp')?.checked;
    if (timestampChecked) embed.timestamp = new Date().toISOString();

    const fieldsList = formContainer.querySelector('[data-embed-fields-list]');
    const fieldsGroup = formContainer.querySelector<HTMLElement>('[data-optional-field="fields"]');
    if (fieldsList && fieldsGroup && !fieldsGroup.classList.contains('hidden')) {
        const fields = [...fieldsList.querySelectorAll<HTMLElement>('.row')]
            .map(row => ({
                name: row.querySelector<HTMLInputElement>('[data-field-name]')!.value.trim(),
                value: row.querySelector<HTMLTextAreaElement>('[data-field-value]')!.value.trim(),
                inline: row.querySelector<HTMLInputElement>('[data-field-inline]')!.checked,
            }))
            .filter(f => f.name || f.value);
        if (fields.length) embed.fields = fields;
    }

    const reactionsList = formContainer.querySelector('[data-reactions-list]');
    const reactionsGroup = formContainer.querySelector<HTMLElement>('[data-optional-field="reactions"]');
    let reactionsPatch: { reactions?: ReactionRole[]; } = {};
    if (reactionsList && reactionsGroup) {
        const reactions = [...reactionsList.querySelectorAll<HTMLElement>('.row')]
            .map(row => ({
                emoji: row.querySelector<HTMLInputElement>('[data-reaction-emoji]')!.value.trim(),
                roleId: row.querySelector<HTMLSelectElement>('[data-reaction-role]')!.value,
            }))
            .filter(r => r.emoji && r.roleId);
        reactionsPatch = { reactions: reactionsGroup.classList.contains('hidden') ? [] : reactions };
    }

    const channelid = formContainer.querySelector<HTMLSelectElement>('[data-embed-field="channelid"]')?.value.trim() || '';
    const existing: MessageConfig = editor.messageConfigsDraft[editor.activeEmbedKey] || { channelid: '', format: 'v1' };
    editor.messageConfigsDraft[editor.activeEmbedKey] = { ...existing, channelid, embeds: [embed], ...reactionsPatch, format: 'v1' };
}
function rerender(editor: EmbedEditor, formContainer: HTMLElement) {
    const root = formContainer.querySelector<HTMLElement>('#v2TreeRoot')!;
    root.replaceChildren();
    const tree = editor.messageConfigsDraft[editor.activeEmbedKey]!.components || [];
    const commit = (nextTree: V2ApiComponent[]) => {
        editor.messageConfigsDraft[editor.activeEmbedKey] = { ...editor.messageConfigsDraft[editor.activeEmbedKey], components: nextTree, format: 'v2' };
    };
    tree.forEach((node, index) => root.appendChild(renderNode(editor, node, () => tree.splice(index, 1), tree, commit, formContainer)));
    const rootButtons = formContainer.querySelector('#v2RootAddButtons')!;
    const rootOptions = document.getElementById('v2RootKindOptions');
    if (!(rootOptions instanceof HTMLTemplateElement)) throw new Error('Missing Components V2 root options.');
    rootButtons.replaceChildren(rootOptions.content.cloneNode(true));
    rootButtons.querySelectorAll<HTMLButtonElement>('[data-v2-root-kind]').forEach(button => {
        const kind = button.dataset.v2RootKind;
        if (!kind || !isV2Kind(kind)) return;
        button.addEventListener('click', () => { tree.push(createV2ApiComponent(kind)); commit(tree); rerender(editor, formContainer); });
    });
}
function renderNode(editor: EmbedEditor, node: V2ApiComponent, removeNode: () => void, rootTree: V2ApiComponent[], commit: (tree: V2ApiComponent[]) => void, formContainer: HTMLElement): HTMLElement {
    const kind = getV2KindForComponentType(node.type);
    if (!kind) throw new Error(`Unsupported Components V2 component type "${node.type}".`);
    const def = getV2ComponentDef(kind);
    const template = getV2ComponentTemplate(kind);
    const wrap = document.createElement('div');
    wrap.className = 'border border-gray-600 rounded-lg p-3 space-y-2 bg-gray-800';
    const header = document.createElement('div');
    header.className = 'flex items-center justify-between';
    const label = document.createElement('span');
    label.className = 'font-semibold text-blue-300';
    label.textContent = def.label;
    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'remove-btn';
    removeBtn.textContent = '×';
    removeBtn.addEventListener('click', () => { removeNode(); commit(rootTree); rerender(editor, formContainer); });
    header.append(label, removeBtn);
    wrap.appendChild(header);

    const renderFields = (targetNode: V2ApiComponent, target: HTMLElement) => {
        const targetKind = getV2KindForComponentType(targetNode.type);
        if (!targetKind) throw new Error(`Unsupported Components V2 component type "${targetNode.type}".`);
        const fieldsTemplate = getV2ComponentTemplate(targetKind).querySelector('[data-v2-component-fields]');
        if (!fieldsTemplate) return;
        fieldsTemplate.querySelectorAll<HTMLElement>('[data-v2-field]').forEach(fieldTemplate => {
            const key = fieldTemplate.dataset.v2Field;
            const fieldWrap = fieldTemplate.cloneNode(true) as HTMLElement;
            const control = fieldWrap.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('[data-v2-control]');
            if (!key || !control) throw new Error(`Invalid Components V2 field markup for "${targetKind}".`);
            const updateField = (value: string | boolean) => { setV2ComponentField(targetNode, key, value); commit(rootTree); };
            const value = getV2ComponentFieldValue(targetNode, key);
            if (control instanceof HTMLInputElement && control.type === 'checkbox') {
                control.checked = value === true;
                control.addEventListener('change', () => updateField(control.checked));
            } else {
                control.value = String(value);
                control.addEventListener(control instanceof HTMLSelectElement ? 'change' : 'input', () => updateField(control.value));
            }
            const uploadInput = fieldWrap.querySelector<HTMLInputElement>('[data-v2-upload]');
            if (uploadInput) {
                uploadInput.addEventListener('change', () => {
                    const selected = uploadInput.files?.[0];
                    if (!selected) return;
                    const upload = editor.queueImageUpload(selected);
                    if (!upload) return;
                    const url = `attachment://${upload.name}`;
                    updateField(url);
                    control.value = url;
                });
            }
            target.appendChild(fieldWrap);
        });
    };
    renderFields(node, wrap);

    if (node.type === ComponentType.File) {
        const uploadWrap = document.createElement('div');
        uploadWrap.className = 'flex flex-col gap-1';
        const label = document.createElement('span');
        label.className = 'field-label';
        label.textContent = template.dataset.v2FileUploadLabel || 'Upload file';
        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.className = 'field';
        const selectedName = document.createElement('span');
        selectedName.className = 'text-sm text-gray-400';
        selectedName.textContent = node.file.url.replace(/^attachment:\/\//, '');
        fileInput.addEventListener('change', () => {
            const file = fileInput.files?.[0];
            if (!file) return;
            const upload = editor.queueEmbedUpload(file);
            node.file.url = `attachment://${upload.name}`;
            selectedName.textContent = upload.name;
            commit(rootTree);
        });
        uploadWrap.append(label, fileInput, selectedName);
        wrap.appendChild(uploadWrap);
    }

    if (def.list === 'media') {
        const listWrap = document.createElement('div');
        listWrap.className = 'space-y-1';
        const mediaItemTemplate = template.querySelector<HTMLTemplateElement>('template[data-v2-media-item]');
        if (!mediaItemTemplate) throw new Error('Missing media gallery item template.');
        if (node.type !== ComponentType.MediaGallery) throw new Error('Media list metadata requires a media gallery.');
        node.items.forEach((entry, entryIndex) => {
            const row = mediaItemTemplate.content.firstElementChild!.cloneNode(true) as HTMLElement;
            const mediaUrl = row.querySelector<HTMLInputElement>('[data-v2-media-field="media.url"]')!;
            const description = row.querySelector<HTMLInputElement>('[data-v2-media-field="description"]')!;
            const spoiler = row.querySelector<HTMLInputElement>('[data-v2-media-field="spoiler"]')!;
            const imageUpload = row.querySelector<HTMLInputElement>('[data-v2-media-upload]')!;
            mediaUrl.value = entry.media.url;
            description.value = entry.description || '';
            spoiler.checked = !!entry.spoiler;
            mediaUrl.addEventListener('input', () => { entry.media.url = mediaUrl.value.trim(); commit(rootTree); });
            description.addEventListener('input', () => {
                if (description.value) entry.description = description.value;
                else delete entry.description;
                commit(rootTree);
            });
            spoiler.addEventListener('change', () => {
                if (spoiler.checked) entry.spoiler = true;
                else delete entry.spoiler;
                commit(rootTree);
            });
            imageUpload.addEventListener('change', () => {
                const selected = imageUpload.files?.[0];
                if (!selected) return;
                const upload = editor.queueImageUpload(selected);
                if (!upload) return;
                entry.media.url = `attachment://${upload.name}`;
                mediaUrl.value = entry.media.url;
                commit(rootTree);
            });
            const remove = row.querySelector<HTMLButtonElement>('[data-v2-remove-media]')!;
            remove.addEventListener('click', () => {
                node.items.splice(entryIndex, 1);
                commit(rootTree); rerender(editor, formContainer);
            });
            listWrap.appendChild(row);
        });
        wrap.appendChild(listWrap);
        const addEntry = document.createElement('button');
        addEntry.type = 'button';
        addEntry.className = 'add-btn';
        addEntry.textContent = `+ ${template.querySelector('[data-v2-add-media]')?.textContent?.trim() || 'Add Media'}`;
        addEntry.addEventListener('click', () => {
            if (node.type !== ComponentType.MediaGallery) throw new Error('Media list metadata requires a media gallery.');
            node.items.push({ media: { url: '' } });
            commit(rootTree); rerender(editor, formContainer);
        });
        wrap.appendChild(addEntry);
    }

    if (def.hasAccessory) {
        const accessoryTemplate = template.querySelector<HTMLSelectElement>('[data-v2-accessory-kind]');
        if (!accessoryTemplate) throw new Error('Missing section accessory options.');
        if (node.type !== ComponentType.Section) throw new Error('Accessory metadata requires a section.');
        const accessoryType = accessoryTemplate.cloneNode(true) as HTMLSelectElement;
        accessoryType.value = getV2KindForComponentType(node.accessory.type) || '';
        accessoryType.addEventListener('change', () => {
            if (isV2Kind(accessoryType.value) && def.accessoryKinds?.includes(accessoryType.value)) {
                const accessory = createV2ApiComponent(accessoryType.value);
                if (accessory.type !== ComponentType.Thumbnail) throw new Error('Sections only support thumbnail accessories.');
                node.accessory = accessory;
            } else node.accessory = emptyV2Thumbnail();
            commit(rootTree); rerender(editor, formContainer);
        });
        wrap.appendChild(accessoryType);
        const accWrap = document.createElement('div');
        accWrap.className = 'flex flex-col border-t border-gray-700 pt-2';
        renderFields(node.accessory, accWrap);
        wrap.appendChild(accWrap);
    }

    if (def.canContain.length) {
        const childrenWrap = document.createElement('div');
        childrenWrap.className = 'pl-4 border-l border-gray-600 space-y-2';
        if (node.type !== ComponentType.Container && node.type !== ComponentType.Section) {
            throw new Error('Child metadata requires a container or section.');
        }
        const children = node.components;
        children.forEach((child, i) => {
            childrenWrap.appendChild(renderNode(editor, child, () => children.splice(i, 1), rootTree, commit, formContainer));
        });
        wrap.appendChild(childrenWrap);

        const atLimit = !!def.maxChildren && children.length >= def.maxChildren;
        if (!atLimit) {
            const addChildButtons = document.createElement('div');
            addChildButtons.className = 'flex gap-2 flex-wrap';
            template.querySelectorAll<HTMLElement>('[data-v2-child-kind]').forEach(childOption => {
                const kind = childOption.dataset.v2ChildKind;
                if (!kind || !isV2Kind(kind)) return;
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'add-btn';
                btn.textContent = `+ ${childOption.dataset.v2ChildLabel || getV2ComponentDef(kind).label}`;
                btn.addEventListener('click', () => {
                    const child = createV2ApiComponent(kind);
                    if (node.type === ComponentType.Container) node.components.push(asV2ContainerChild(child));
                    else if (node.type === ComponentType.Section && child.type === ComponentType.TextDisplay) node.components.push(child);
                    else throw new Error('This component cannot be placed inside this parent.');
                    commit(rootTree); rerender(editor, formContainer);
                });
                addChildButtons.appendChild(btn);
            });
            wrap.appendChild(addChildButtons);
        }
    }

    return wrap;
}
function renderEmbedForm(editor: EmbedEditor, container: HTMLElement) {
    const formContainer = container.querySelector('#embedFormFields') as HTMLFormElement;
    if (!editor.activeEmbedKey || !editor.messageConfigsDraft[editor.activeEmbedKey]) { formContainer.innerHTML = ''; return; }
    if (editor.messageConfigsDraft[editor.activeEmbedKey]!.format === 'v2') {
        const components = editor.messageConfigsDraft[editor.activeEmbedKey]!.components || [];
        if (hasUnsupportedV2Components(components)) {
            showMessage('This V2 message contains unsupported interactive components. They will be omitted if you save it.', 'bg-yellow-500');
        }
        const tree = sanitizeV2Components(components);
        editor.messageConfigsDraft[editor.activeEmbedKey] = { ...editor.messageConfigsDraft[editor.activeEmbedKey], components: tree, format: 'v2' };
        formContainer.innerHTML = `
        <div class="flex flex-col gap-2">
            <span class="field-label text-red-400">Channel ID</span>
            <select class="field" data-embed-field="channelid"></select>
            <p class="text-sm text-yellow-400">Format can't be changed after creation — switching to Standard means deleting this entry and sending a new one.</p>
            <div id="v2TreeRoot" class="space-y-3 mt-2"></div>
            <div id="v2RootAddButtons" class="flex gap-2 flex-wrap"></div>
        </div>
    `;
        const channelSelect = formContainer.querySelector<HTMLSelectElement>('[data-embed-field="channelid"]');
        if (!channelSelect) throw new Error('Missing channel selector in V2 embed form.');
        populateEmbedChannelOptions(channelSelect, editor.messageConfigsDraft[editor.activeEmbedKey]!.channelid || '', editor.guildChannels);
        channelSelect.addEventListener('change', (e) => {
            editor.messageConfigsDraft[editor.activeEmbedKey] = { ...editor.messageConfigsDraft[editor.activeEmbedKey], channelid: (e.target as HTMLSelectElement).value.trim(), format: 'v2' };
        });
        rerender(editor, container);
        return;
    }
    const activeConfig = editor.messageConfigsDraft[editor.activeEmbedKey]!;
    editor.messageConfigsDraft[editor.activeEmbedKey] = { ...activeConfig, components: [] };
    const embed = editor.messageConfigsDraft[editor.activeEmbedKey]!.embeds?.[0] || blankEmbed();
    formContainer.innerHTML = `
                <div class="flex flex-col">
                    <div id="optionalFieldButtons" class="flex gap-2 flex-wrap"></div>
                    <span class="field-label text-red-400">Channel</span>
                    <select class="field" data-embed-field="channelid"></select>
                    <span class="field-label">Title</span>
                    <input type="text" class="field" data-embed-field="title">
                    <span class="field-label">Description</span>
                    <textarea class="field" data-embed-field="description"></textarea>
                    <span class="field-label">Author Name</span>
                    <input type="text" class="field" data-embed-field="author.name">
                    <div id="optionalFieldGroups" class="space-y-3"></div>
                </div>
            `;
    const channelSelect = formContainer.querySelector<HTMLSelectElement>('[data-embed-field="channelid"]');
    if (!channelSelect) throw new Error('Missing channel selector in embed form.');
    populateEmbedChannelOptions(channelSelect, editor.messageConfigsDraft[editor.activeEmbedKey]!.channelid || '', editor.guildChannels);
    const buttonsEl = formContainer.querySelector('#optionalFieldButtons') as HTMLElement;
    const groupsEl = formContainer.querySelector('#optionalFieldGroups') as HTMLElement;
    const optionalTemplate = document.getElementById('optionalEmbedFieldGroups');
    if (!(optionalTemplate instanceof HTMLTemplateElement)) throw new Error('Missing optional embed field templates.');
    groupsEl.replaceChildren(optionalTemplate.content.cloneNode(true));
    const optionalGroups = Array.from(groupsEl.querySelectorAll<HTMLElement>('[data-optional-field]'));
    const setInputValue = (field: string, value: string) => {
        const input = formContainer.querySelector<HTMLInputElement>(`[data-embed-field="${field}"]`);
        if (input) input.value = value;
    };
    setInputValue('title', embed.title || '');
    setInputValue('description', embed.description || '');
    setInputValue('author.name', embed.author?.name || '');
    setInputValue('color', intColorToHex(embed.color));
    setInputValue('url', embed.url || '');
    setInputValue('image.url', embed.image?.url || '');
    setInputValue('thumbnail.url', embed.thumbnail?.url || '');
    setInputValue('footer.text', embed.footer?.text || '');
    setInputValue('footer.icon_url', embed.footer?.icon_url || '');
    const timestamp = formContainer.querySelector<HTMLInputElement>('[data-embed-field="timestamp"]');
    if (timestamp) timestamp.checked = !!embed.timestamp;

    optionalGroups.forEach(group => {
        const key = group.dataset.optionalField;
        const populated = key === 'fields'
            ? !!embed.fields?.length
            : key === 'reactions'
                ? !!editor.messageConfigsDraft[editor.activeEmbedKey]!.reactions?.length
                : Array.from(group.querySelectorAll<HTMLInputElement>('[data-embed-field]'))
                    .some(input => input.type === 'checkbox' ? input.checked : !!input.value.trim());
        group.classList.toggle('hidden', !populated);
        const removeButton = document.createElement('button');
        removeButton.type = 'button';
        removeButton.className = 'remove-btn';
        removeButton.textContent = 'Remove';
        removeButton.addEventListener('click', () => {
            group.classList.add('hidden');
            group.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('[data-embed-field]').forEach(control => {
                if (control instanceof HTMLInputElement && control.type === 'checkbox') control.checked = false;
                else control.value = '';
            });
            group.querySelector('[data-embed-fields-list]')?.replaceChildren();
            group.querySelector('[data-reactions-list]')?.replaceChildren();
            syncActiveEmbedFromForm(editor, formContainer);
            drawButtons();
        });
        group.appendChild(removeButton);
    });

    const fieldsGroup = optionalGroups.find(group => group.dataset.optionalField === 'fields');
    if (fieldsGroup) {
        const list = fieldsGroup.querySelector<HTMLElement>('[data-embed-fields-list]')!;
        (embed.fields || []).forEach(field => addEmbedFieldRow(list, field));
        const addFieldBtn = fieldsGroup.querySelector<HTMLButtonElement>('[data-add-embed-field]')!;
        addFieldBtn.disabled = list.children.length >= 25;
        addFieldBtn.classList.toggle('hidden', list.children.length >= 25);
        addFieldBtn.addEventListener('click', () => { addEmbedFieldRow(list) });
    }

    const reactionsGroup = optionalGroups.find(group => group.dataset.optionalField === 'reactions');
    if (reactionsGroup) {
        const list = reactionsGroup.querySelector<HTMLElement>('[data-reactions-list]')!;
        const addReactionRow = (reaction?: ReactionRole) => {
            if (list.children.length >= 20) {
                showMessage('Discord messages can only track up to 20 distinct reactions.', 'bg-yellow-500');
                return;
            }
            const row = cloneTemplateElement('reactionRoleRowTemplate');
            const emojiInput = row.querySelector<HTMLInputElement>('[data-reaction-emoji]');
            const roleSelect = row.querySelector<HTMLSelectElement>('[data-reaction-role]');
            const removeButton = row.querySelector<HTMLButtonElement>('[data-remove-reaction-row]');
            if (!emojiInput || !roleSelect || !removeButton) {
                throw new Error('Invalid reaction role row template.');
            }
            emojiInput.value = reaction?.emoji || '';
            editor.guildRoles.forEach(role => {
                const option = document.createElement('option');
                option.value = role.id;
                option.style.color = roleColorHex(role.colors);
                option.selected = role.id === reaction?.roleId;
                option.textContent = `@${role.name}`;
                roleSelect.appendChild(option);
            });
            removeButton.addEventListener('click', () => {
                row.remove();
                syncActiveEmbedFromForm(editor, formContainer);
            });
            list.appendChild(row);
        };
        (editor.messageConfigsDraft[editor.activeEmbedKey]!.reactions || []).forEach(reaction => addReactionRow(reaction));
        reactionsGroup.querySelector('[data-add-reaction]')!.addEventListener('click', () => addReactionRow());
    }

    optionalGroups.filter(group => group.dataset.optionalField === 'image' || group.dataset.optionalField === 'thumbnail').forEach(group => {
        const imageInput = group.querySelector<HTMLInputElement>('[data-embed-image-upload]')!;
        imageInput.addEventListener('change', () => {
            const selected = imageInput.files?.[0];
            if (!selected) return;
            const upload = editor.queueImageUpload(selected);
            if (!upload) return;
            const urlInput = group.querySelector<HTMLInputElement>('[data-embed-field$=".url"]')!;
            urlInput.value = `attachment://${upload.name}`;
            syncActiveEmbedFromForm(editor, formContainer);
        });
    });

    function drawButtons() {
        buttonsEl.replaceChildren();
        optionalGroups.filter(group => group.classList.contains('hidden')).forEach(group => {
            const key = group.dataset.optionalField;
            const label = group.dataset.optionalLabel;
            if (!key || !label) throw new Error('Optional embed field markup is missing its label or key.');
            const button = cloneTemplateElement('addOptionalEmbedFieldButtonTemplate');
            if (!(button instanceof HTMLButtonElement)) {
                throw new Error('Optional embed field button template must contain a button.');
            }
            button.dataset.showOptional = key;
            button.textContent = `+ ${label}`;
            button.addEventListener('click', () => {
                group.classList.remove('hidden');
                drawButtons();
            });
            buttonsEl.appendChild(button);
        });
    }
    drawButtons();
    formContainer.addEventListener('input', () => syncActiveEmbedFromForm(editor, formContainer));
    formContainer.addEventListener('change', () => syncActiveEmbedFromForm(editor, formContainer));
}
function getMessageReasonsWeightsValues(container: HTMLElement) {
    const result: Record<string, ReasonWeight> = {};
    container.querySelectorAll<HTMLElement>('[data-mrw-key]').forEach(row => {
        const key = row.dataset.mrwKey;
        const reason = row.querySelector<HTMLInputElement>('[data-mrw-reason]')!.value.trim();
        const weight = Number(row.querySelector<HTMLInputElement>('[data-mrw-weight]')!.value);
        if (key && reason && !Number.isNaN(weight)) result[key] = { reason, weight };
    });
    return result;
}
function createAutomodStageInput(container: HTMLElement, stage: PunishmentStage = { label: '', minutes: 0 }) {
    const row = cloneTemplateElement('automodStageInputTemplate');
    const labelInput = row.querySelector<HTMLInputElement>('[data-stage-label]');
    const minutesInput = row.querySelector<HTMLInputElement>('[data-stage-minutes]');
    if (!labelInput || !minutesInput) throw new Error('Invalid AutoMod stage input template.');
    labelInput.value = stage.label;
    minutesInput.value = String(stage.minutes);
    row.querySelector<HTMLButtonElement>('[data-stage-up]')!.addEventListener('click', () => {
        const previous = row.previousElementSibling;
        if (previous) container.insertBefore(row, previous);
        updateAutomodStageControls(container);
    });
    row.querySelector<HTMLButtonElement>('[data-stage-down]')!.addEventListener('click', () => {
        const next = row.nextElementSibling;
        if (next) container.insertBefore(next, row);
        updateAutomodStageControls(container);
    });
    row.querySelector<HTMLButtonElement>('[data-stage-remove]')!.addEventListener('click', () => {
        row.remove();
        updateAutomodStageControls(container);
    });
    container.appendChild(row);
    updateAutomodStageControls(container);
}
function updateAutomodStageControls(container: HTMLElement) {
    const rows = Array.from(container.children) as HTMLElement[];
    rows.forEach((row, index) => {
        row.querySelector<HTMLElement>('[data-stage-index]')!.textContent = `Stage ${index + 1}`;
        row.querySelector<HTMLButtonElement>('[data-stage-up]')!.disabled = index === 0;
        row.querySelector<HTMLButtonElement>('[data-stage-down]')!.disabled = index === rows.length - 1;
    });
}
function getAutomodStageValues(container: HTMLElement): PunishmentStage[] {
    return Array.from(container.children).map(row => ({
        label: row.querySelector<HTMLInputElement>('[data-stage-label]')!.value.trim(),
        minutes: Number(row.querySelector<HTMLInputElement>('[data-stage-minutes]')!.value),
    }));
}
function hasValidAutomodStages(container: HTMLElement) {
    const rows = Array.from(container.children);
    return rows.length > 0 && rows.every(row => {
        const label = row.querySelector<HTMLInputElement>('[data-stage-label]')!.value.trim();
        const minutesInput = row.querySelector<HTMLInputElement>('[data-stage-minutes]')!;
        const minutes = Number(minutesInput.value);
        return label !== '' && minutesInput.value !== '' && Number.isInteger(minutes) && minutes >= 0;
    });
}
function renderXpCurveSection(container: HTMLElement, settings: Partial<XpCurveSettings>) {
    const template = document.getElementById('xpCurveFields');
    if (!(template instanceof HTMLTemplateElement)) throw new Error('Missing XP curve field markup.');
    container.innerHTML = '';
    container.appendChild(template.content.cloneNode(true));
    container.querySelectorAll<HTMLInputElement>('[data-xp-field]').forEach(input => {
        const key = input.dataset.xpField as keyof XpCurveSettings;
        const fallback = Number(input.dataset.xpFallback);
        const value = settings[key];
        input.value = String(key === 'roundToNearest' && (!value || value <= 0) ? fallback : value ?? fallback);
    });
}
function getXpCurveValues(container: HTMLElement): XpCurveSettings {
    const values = {} as XpCurveSettings;
    container.querySelectorAll<HTMLInputElement>('[data-xp-field]').forEach(input => {
        values[input.dataset.xpField as keyof XpCurveSettings] = Number(input.value);
    });
    return values;
}
function hasValidXpCurve(container: HTMLElement) {
    const values = getXpCurveValues(container);
    return Object.values(values).every(Number.isFinite)
        && values.baseMultiplier >= 0
        && values.exponent >= 0
        && values.roundToNearest > 0;
}
function getSectionValues(container: HTMLElement, type: SectionType) {
    const values: Record<string, SectionValue> = {};
    const nameSelector = type === 'automod' ? '[data-automod-name]' : '[data-channel-name]';
    const valueSelector = type === 'automod' ? '[data-automod-value]' : '[data-channel-id]';

    container.querySelectorAll('div').forEach(div => {
        const nameElement = div.querySelector<HTMLElement>(nameSelector);
        const valueElement = div.querySelector<HTMLInputElement | HTMLSelectElement>(valueSelector);
        const name = nameElement instanceof HTMLInputElement
            ? nameElement.value.trim()
            : nameElement?.dataset[type === 'automod' ? 'automodName' : 'channelName']?.trim();
        if (!name || !valueElement) return;

        if (type === 'reaction' && valueElement instanceof HTMLSelectElement) {
            const selected = Array.from(valueElement.selectedOptions, option => option.value);
            values[name] = selected.length > 1 ? selected : selected[0] || '';
        } else if (type === 'automod') {
            const raw = valueElement.value.trim();
            values[name] = raw === 'true' ? true
                : raw === 'false' ? false
                    : raw !== '' && !Number.isNaN(Number(raw)) ? Number(raw) : raw;
        } else {
            values[name] = valueElement.value.trim();
        }
    });
    return values;
}
function createChannelInput(
    container: HTMLElement,
    name: string,
    value: string | string[],
    type: SectionType,
    guildRoles: APIRole[],
    guildChannels: GuildChannel[],
) {
    const row = cloneTemplateElement(type === 'reaction' ? 'reactionChannelInputTemplate' : type === 'public' ? 'publicChannelInputTemplate' : 'channelInputTemplate');
    const nameInput = row.querySelector<HTMLInputElement>('[data-channel-name]');
    const valueControl = row.querySelector<HTMLInputElement | HTMLSelectElement>('[data-channel-id]');
    const removeButton = row.querySelector<HTMLButtonElement>('.remove-btn');
    if (!nameInput || !valueControl || !removeButton) throw new Error(`Invalid channel input template "${type === 'reaction' ? 'reactionChannelInputTemplate' : type === 'public' ? 'publicChannelInputTemplate' : 'channelInputTemplate'}".`);

    const scalarValue = Array.isArray(value) ? value.join(',') : value;
    nameInput.dataset.channelName = type;
    nameInput.placeholder = type === 'reaction' ? 'Reaction' : type === 'response' ? 'Trigger' : 'Channel Name';
    nameInput.value = name;
    valueControl.dataset.channelId = type;

    if (valueControl instanceof HTMLSelectElement) {
        if (type === 'reaction') {
            const selectedIds = Array.isArray(value) ? value : (value ? value.split(',').map(v => v.trim()) : []);
            guildRoles.forEach(role => {
                const option = document.createElement('option');
                option.value = role.id;
                option.style.color = roleColorHex(role.colors);
                option.selected = selectedIds.includes(role.id);
                option.textContent = `@${role.name}`;
                valueControl.appendChild(option);
            });
        } else {
            populateChannelOptions(valueControl, scalarValue, guildChannels);
        }
    } else {
        valueControl.placeholder = type === 'response' ? 'Response text' : 'Channel ID';
        valueControl.value = scalarValue;
    }

    removeButton.addEventListener('click', () => row.remove());
    container.appendChild(row);
}
function createReasonWeightInput(container: HTMLElement, ruleOptions: AutomodRule[], key = '', reason = '', weight = 1) {
    const row = cloneTemplateElement('reasonWeightInputTemplate');
    const ruleSelect = row.querySelector<HTMLSelectElement>('[data-rw-ruleid]');
    const reasonInput = row.querySelector<HTMLInputElement>('[data-rw-reason]');
    const weightInput = row.querySelector<HTMLInputElement>('[data-rw-weight]');
    const removeButton = row.querySelector<HTMLButtonElement>('.remove-btn');
    if (!ruleSelect || !reasonInput || !weightInput || !removeButton) throw new Error('Invalid reason weight input template.');
    row.dataset.rwKey = key;

    const usedIds = new Set(
        [...container.querySelectorAll<HTMLElement>('[data-rw-key]')].map(node => node.dataset.rwKey)
    );
    ruleOptions
        .filter(rule => rule.id === key || !usedIds.has(rule.id))
        .forEach(rule => {
            const option = document.createElement('option');
            option.value = rule.id;
            option.selected = rule.id === key;
            option.textContent = rule.name;
            ruleSelect.appendChild(option);
        });
    reasonInput.value = reason;
    weightInput.value = String(weight);
    ruleSelect.addEventListener('change', () => { row.dataset.rwKey = ruleSelect.value; });
    removeButton.addEventListener('click', () => row.remove());
    container.appendChild(row);
}
// General Channels is a flat array of channel IDs in Mongo (no key:value pairs).
function createArrayChannelInput(value: string, guildChannels: GuildChannel[]) {
    const row = cloneTemplateElement('generalChannelInputTemplate');
    const select = row.querySelector<HTMLSelectElement>('[data-array-value="channel"]');
    const removeButton = row.querySelector<HTMLButtonElement>('.remove-btn');
    if (!select || !removeButton) throw new Error('Invalid general channel input template.');
    populateChannelOptions(select, value, guildChannels);
    removeButton.addEventListener('click', () => row.remove());
    return row;
}
function renderArraySection(container: HTMLElement, items: string[], guildChannels: GuildChannel[]) {
    container.replaceChildren();
    (items || []).forEach((value: string) => {
        container.appendChild(createArrayChannelInput(value, guildChannels));
    });
}
function getArraySectionValues(container: HTMLElement) {
        const values: string[] = [];
    container.querySelectorAll<HTMLSelectElement>('[data-array-value]').forEach(node => {
        const v = node.value.trim();
            if (v) values.push(v);
        });
        return values;
}
function getReasonsAndWeightsValues(container: HTMLElement) {
        const result: Record<string,{reason: string, weight: number}> = {};
        container.querySelectorAll<HTMLSelectElement>('[data-rw-ruleid]').forEach(select => {
            const row = select.closest('div')!;
            const ruleId = select.value;
            const reason = row.querySelector<HTMLInputElement>('[data-rw-reason]')!.value.trim();
            const weight = Number(row.querySelector<HTMLInputElement>('[data-rw-weight]')!.value);
            if (ruleId && reason && !Number.isNaN(weight)) result[ruleId] = { reason, weight };
        });
        return result;
}
function confirmModal(message: string) {
    return new Promise<boolean>((resolve) => {
        const modal = cloneTemplateElement('confirmModalTemplate');
        const messageElement = modal.querySelector<HTMLElement>('[data-confirm-message]');
        const confirmButton = modal.querySelector<HTMLButtonElement>('[data-confirm-yes]');
        const cancelButton = modal.querySelector<HTMLButtonElement>('[data-confirm-no]');
        if (!messageElement || !confirmButton || !cancelButton) throw new Error('Invalid confirmation modal template.');
        messageElement.textContent = message;
        document.body.appendChild(modal);
        confirmButton.addEventListener('click', () => { modal.remove(); resolve(true); });
        cancelButton.addEventListener('click', () => { modal.remove(); resolve(false); });
    });
}
function getFormValues(includeTwitchSettings: boolean) {
    const { modChannelsSection, publicChannelsSection, GeneralChannelsSection, reactionsSection, automodSection, Responses, adminRoleInput, modRoleInput, jrRoleInput, verifiedRoleInput, reasonsWeightsSection, messageReasonsWeightsSection } = elements;
    const modChannels = getSectionValues(modChannelsSection, 'mod');
    const publicChannels = getSectionValues(publicChannelsSection, 'public');
    const generalchannels = getArraySectionValues(GeneralChannelsSection);
    const reactions = getSectionValues(reactionsSection, 'reaction');
    const automodThresholds = getSectionValues(automodSection, 'automod');
    const messagereasonsandweights = getMessageReasonsWeightsValues(messageReasonsWeightsSection);
    const automodreasonsandweights = getReasonsAndWeightsValues(reasonsWeightsSection);
    const responses = getSectionValues(Responses, 'response');
    const staffroles = [adminRoleInput.value.trim(), modRoleInput.value.trim(), jrRoleInput.value.trim()];

    const config = {
        modChannels,
        publicChannels,
        generalchannels,
        reactions,
        automodsettings: { ...automodThresholds, messagereasonsandweights, automodreasonsandweights },
        ...(includeTwitchSettings ? {
            twitchAutomodSettings: {
                ...getSectionValues(elements.twitchAutomodSection, 'automod'),
                messagereasonsandweights: getMessageReasonsWeightsValues(elements.twitchMessageReasonsWeightsSection),
                stages: getAutomodStageValues(elements.twitchAutomodStagesSection),
            },
        } : {}),
        Stages: getAutomodStageValues(elements.automodStagesSection),
        ...getXpCurveValues(elements.xpSection),
        responses,
        staffroles,
        verifiedRole: verifiedRoleInput.value.trim(),
    };
    return config;
}
function showMessage(message: string, colorClass: string) {
    const { messageBox } = elements;
    messageBox.textContent = message;
    messageBox.className = `text-center p-3 rounded-lg hidden opacity-transition duration-150 ${colorClass}`;
    messageBox.classList.remove('hidden');
    setTimeout(() => {
        messageBox.classList.add('opacity-0');
        messageBox.addEventListener('transitionend', () => {
            messageBox.classList.add('hidden');
        }, { once: true });
    }, 5000);
}
// --- Guild list / selection ------------------------------------------------

function createGuildAvatar(guild: GuildGridSummary | undefined) {
    const avatar = cloneTemplateElement('guildAvatarTemplate');
    const initials = avatar.querySelector<HTMLElement>('[data-guild-avatar-initials]');
    const image = avatar.querySelector<HTMLImageElement>('[data-guild-avatar-image]');
    if (!initials || !image) throw new Error('Invalid guild avatar template.');
    initials.textContent = guild?.name?.trim().split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase() || '?';

    if (guild?.icon) {
        const format = guild.icon.startsWith('a_') ? 'gif' : 'png';
        image.src = `https://cdn.discordapp.com/icons/${encodeURIComponent(guild.guildId)}/${encodeURIComponent(guild.icon)}.${format}?size=128`;
        image.addEventListener('error', () => image.remove(), { once: true });
    } else image.remove();
    if (guild?.role === 'invite') avatar.classList.add('grayscale');
    return avatar;
}

function renderGuildGrid(controller: ConfiguratorController) {
    const { guildSelect, guildSelectGrid } = controller.ui;
    guildSelectGrid.replaceChildren();
    if (controller.guildSummaries.length === 0) {
        const emptyMessage = document.createElement('div');
        emptyMessage.className = 'col-span-full py-2 text-center text-gray-400';
        emptyMessage.textContent = 'No staff guilds available';
        guildSelectGrid.appendChild(emptyMessage);
        return;
    }

    controller.guildSummaries.sort((a, b) => getGuildRoleOrder(a.role) - getGuildRoleOrder(b.role)).forEach(guild => {
        const inviteOnly = !guild.hasConfig;
        const card = cloneTemplateElement(inviteOnly ? 'inviteGuildCardTemplate' : 'guildSelectCardTemplate');
        const avatarSlot = card.querySelector<HTMLElement>('[data-guild-card-avatar]');
        const name = card.querySelector<HTMLElement>('[data-guild-card-name]');
        if (!avatarSlot || !name) throw new Error('Invalid guild summary card template.');
        avatarSlot.replaceWith(createGuildAvatar(guild));
        name.textContent = guild.name ?? 'Unknown guild';

        if (inviteOnly) {
            if (!(card instanceof HTMLAnchorElement)) throw new Error('Invite guild card template must contain a link.');
            card.href = `https://discord.com/oauth2/authorize?client_id=1420927654701301951&permissions=1202859404454&integration_type=0&scope=bot+applications.commands&guild_id=${encodeURIComponent(guild.guildId)}&disable_guild_select=true`;
            card.setAttribute('aria-label', `Add the bot to ${guild.name}`);
        } else {
            if (!(card instanceof HTMLButtonElement)) throw new Error('Selectable guild card template must contain a button.');
            const role = card.querySelector<HTMLElement>('[data-guild-card-role]');
            if (!role) throw new Error('Selectable guild card template is missing its role label.');
            role.textContent = guild.role;
            card.dataset.guildId = guild.guildId;
            card.setAttribute('aria-pressed', guildSelect.value);
            card.classList.toggle('border-blue-400', guild.guildId === guildSelect.value);
            card.classList.toggle('bg-gray-700', guild.guildId === guildSelect.value);
            card.addEventListener('click', () => {
                guildSelect.value = guild.guildId;
                controller.renderGuildGrid();
                guildSelectGrid.querySelector<HTMLButtonElement>(`[data-guild-id="${CSS.escape(guild.guildId)}"]`)?.focus();
                guildSelect.dispatchEvent(new Event('change', { bubbles: true }));
            });
        }
        guildSelectGrid.appendChild(card);
    });
}

async function refreshGuildSelect(controller: ConfiguratorController) {
    const { guildSelect, guildSelectGrid, deleteConfigBtn, loginBtn, connectTwitchBtn, authStatus, logoutBtn } = controller.ui;
    controller.renderGuildGrid();
    if (new URLSearchParams(location.search).get('twitch') === 'connected') {
        showMessage('Twitch module connected.', 'bg-green-500');
        history.replaceState({}, document.title, location.pathname);
    }
    const response = await fetch(`/api/auth/me`, { credentials: 'include' });
    const res: { user?: APIUser; guilds?: Array<GuildGridSummary>; loggedIn?: boolean; twitchConnected?: boolean } = await response.json();
    connectTwitchBtn.dataset.connected = String(res.twitchConnected === true);
    connectTwitchBtn.textContent = res.twitchConnected ? 'Unlink Twitch Chat Module' : 'Link Twitch Chat Module';
    if (res.user) {
        setDiscordUserAvatar(res.user);
        guildSelectGrid.classList.remove('hidden');
        loginBtn.classList.add('hidden');
        logoutBtn.classList.remove('hidden');
        authStatus.textContent = `${res.user.username}`;
    } else {
        setDiscordUserAvatar();
        guildSelectGrid.classList.add('hidden');
        loginBtn.classList.remove('hidden');
        connectTwitchBtn.classList.add('hidden');
        logoutBtn.classList.add('hidden');
        deleteConfigBtn.classList.add('hidden');
        authStatus.textContent = 'Not logged in';
        return;
    }
    try {
        controller.guildSummaries = res.guilds ?? [];
        if (controller.guildSummaries.length === 0) {
            controller.renderGuildGrid();
            await controller.loadSelectedGuild(null);
            return;
        }
        controller.guildSummaries.sort((a, b) => getGuildRoleOrder(a.role) - getGuildRoleOrder(b.role)).filter(guild => guild.hasConfig && guild.role !== 'invite').forEach(guild => {
            const option = document.createElement('option');
            option.value = guild.guildId;
            option.textContent = `${guild.name ?? 'Unknown guild'} (${guild.role})`;
            guildSelect.appendChild(option);
        })
        const selectedGuild = controller.guildSummaries.find(entry => entry.guildId === guildSelect.value);
        guildSelect.value = selectedGuild?.hasConfig && selectedGuild.role !== 'invite' ? guildSelect.value : '';
        controller.renderGuildGrid();
    } catch (error) {
        showMessage(`Could not reach the config API: ${errMsg(error)}`, 'bg-red-500');
        return;
    }
    await controller.loadSelectedGuild(guildSelect.value || null);
}
function setGuildRoles(controller: ConfiguratorController, roles: APIRole[]) {
    controller.rolePickers.admin.setRoles(roles);
    controller.rolePickers.mod.setRoles(roles);
    controller.rolePickers.jr.setRoles(roles);
}
async function loadSelectedGuild(controller: ConfiguratorController, guildId: string | null = null) {
    const { deleteConfigBtn, saveConfigBtn, buttonColumnText, channelsContainer, adminRoleInput, modRoleInput, jrRoleInput, connectTwitchBtn } = controller.ui;
    setTwitchSettingsAvailability(false);
    if (!guildId) {
        deleteConfigBtn.classList.add('hidden');
        saveConfigBtn.classList.add('hidden');
        connectTwitchBtn.classList.add('hidden');
        controller.currentGuildChannels = [];
        controller.currentGuildRoles = [];
        controller.currentAutomodRules = [];
        buttonColumnText.textContent = 'Please select a guild or invite the bot';
        channelsContainer.classList.add('hidden')
        return;
    }

    const guildconfig = controller.guildSummaries.find(entry => entry.guildId == guildId);
    if (!guildconfig || !guildconfig.hasConfig || guildconfig.role === 'invite') {
        showMessage(`Guild ${guildId} is no longer available. Refresh and try again.`, 'bg-red-500');
        return;
    }
    const isOwner = guildconfig.role === 'owner';
    setTwitchSettingsAvailability(false, isOwner);
    deleteConfigBtn.classList.remove('hidden');
    saveConfigBtn.classList.remove('hidden');
    connectTwitchBtn.classList.toggle('hidden', !isOwner);
    channelsContainer.classList.remove('hidden')
    buttonColumnText.textContent = '';
    try {
        const res = await fetch(`/api/${encodeURIComponent(guildId)}`, { method: 'GET', credentials: 'include', cache: 'no-store' });
        if (!res.ok) throw new Error(`Failed to load guild ${guildId} (${res.status})`);
        const doc: GuildConfigDoc = await res.json();
        setTwitchSettingsAvailability(doc.twitchConnected === true, isOwner);
        controller.currentAutomodRules = doc.rules
        controller.currentGuildChannels = doc.guildChannels || [];
        controller.staffRoles = doc.staffRoles
        controller.currentGuildRoles = doc.guildRoles!
        controller.rolePickers.verified.setRoles((doc.guildRoles ?? []).filter(role => !role.managed && role.id !== guildId));
        const canEdit = doc._viewerRole === 'admin' || doc._viewerRole === 'owner';
        setDisabledState(saveConfigBtn, !canEdit);
        saveConfigBtn.title = canEdit ? '' : 'Admin role required';
        setDisabledState(deleteConfigBtn, !canEdit);
        deleteConfigBtn.title = canEdit ? '' : 'Admin role required';
        setGuildRoles(controller, controller.staffRoles)
        renderConfig(controller, doc);
        adminRoleInput.value = doc.staffroles![0] ?? '';
        modRoleInput.value = doc.staffroles![1] ?? '';
        jrRoleInput.value = doc.staffroles![2] ?? '';
        elements.verifiedRoleInput.value = doc.verifiedRole ?? '';
    } catch (error) {
        showMessage(`Failed to load config: ${errMsg(error)}`, 'bg-red-500');
    }
}
// --- Config rendering ------------------------------------------------------

function renderConfig(controller: ConfiguratorController, config: GuildConfigDoc) {
    const { ui } = controller;
    renderSection(ui.modChannelsSection, config.modChannels || {}, 'mod', controller.currentGuildRoles, controller.currentGuildChannels);
    renderSection(ui.publicChannelsSection, config.publicChannels || {}, 'public', controller.currentGuildRoles, controller.currentGuildChannels);
    renderSection(ui.reactionsSection, config.reactions || {}, 'reaction', controller.currentGuildRoles, controller.currentGuildChannels);
    renderSection(ui.Responses, config.responses || {}, 'response', controller.currentGuildRoles, controller.currentGuildChannels);
    // Twitch AutoMod settings migrate from the previous shared values on first save.
    const { messagereasonsandweights = {}, automodreasonsandweights, ...automodThresholds } = config.automodsettings ?? ({} as AutomodSettings);
    const twitchSettings = config.twitchAutomodSettings ?? {};
    const twitchThresholds = {
        Duplicatespamthreshold: twitchSettings.Duplicatespamthreshold ?? 3,
        spamthreshold: twitchSettings.spamthreshold ?? 4,
        capsthreshold: twitchSettings.capsthreshold ?? 0.7,
    };
    renderSection(ui.automodSection, {
        Duplicatespamthreshold: 3,
        spamthreshold: 4,
        capsthreshold: 0.7,
        mediathreshold: 1,
        messagethreshold: 10,
        ...automodThresholds,
    }, 'automod', controller.currentGuildRoles, controller.currentGuildChannels);
    renderSection(ui.twitchAutomodSection, twitchThresholds, 'automod', controller.currentGuildRoles, controller.currentGuildChannels);
    const discordStages = config.Stages?.length ? config.Stages : [{ label: 'Warning', minutes: 0 }];
    ui.automodStagesSection.innerHTML = '';
    discordStages.forEach(stage => createAutomodStageInput(ui.automodStagesSection, stage));
    const twitchStages = twitchSettings.stages?.length ? twitchSettings.stages : [{ label: 'Warning', minutes: 0 }];
    ui.twitchAutomodStagesSection.innerHTML = '';
    twitchStages.forEach(stage => createAutomodStageInput(ui.twitchAutomodStagesSection, stage));
    renderXpCurveSection(ui.xpSection, config);
    const twitchMessageReasons = Object.fromEntries(
        Object.entries(twitchSettings.messagereasonsandweights ?? {}),
    );
    renderMessageReasonsWeightsSection(
        ui.messageReasonsWeightsSection,
        ui.addMessageReasonButtons,
        messagereasonsandweights,
    );
    renderMessageReasonsWeightsSection(
        ui.twitchMessageReasonsWeightsSection,
        ui.twitchAddMessageReasonButtons,
        twitchMessageReasons,
        true,
    );
    renderReasonsAndWeightsSection(ui.reasonsWeightsSection, automodreasonsandweights, controller.currentAutomodRules);
    renderArraySection(ui.GeneralChannelsSection, config.generalchannels || [], controller.currentGuildChannels);
    controller.embedEditor.render(ui.EmbedSection, config.messageConfigs || {});
}
function renderSection(
    container: HTMLElement,
    data: Record<string, unknown>,
    type: SectionType,
    guildRoles: APIRole[],
    guildChannels: GuildChannel[],
) {
    container.innerHTML = '';
    const logChannelLabels = document.getElementById('logChannelLabels');
    const automodThresholdFields = document.getElementById('automodThresholdFields');
    for (const key in data) {
        if (!Object.hasOwnProperty.call(data, key)) continue;

        if (type === 'mod') {
            const row = cloneTemplateElement('logChannelInputTemplate');
            const nameElement = row.querySelector<HTMLElement>('[data-channel-name]');
            const channelSelect = row.querySelector<HTMLSelectElement>('[data-channel-id]');
            if (!nameElement || !channelSelect) throw new Error('Invalid log channel row template.');
            const label = logChannelLabels instanceof HTMLTemplateElement
                ? Array.from(logChannelLabels.content.querySelectorAll<HTMLElement>('[data-log-channel-key]'))
                    .find(item => item.dataset.logChannelKey === key)?.textContent?.trim() || key
                : key;
            nameElement.textContent = label;
            nameElement.dataset.channelName = key;
            channelSelect.dataset.channelId = key;
            populateChannelOptions(channelSelect, String(data[key] ?? ''), guildChannels);
            container.appendChild(row);
        } else if (type === 'automod') {
            const thresholdDefinition = automodThresholdFields instanceof HTMLTemplateElement
                ? Array.from(automodThresholdFields.content.querySelectorAll<HTMLElement>('[data-automod-key]'))
                    .find(item => item.dataset.automodKey === key)
                : null;
            if (thresholdDefinition) {
                const row = thresholdDefinition.cloneNode(true) as HTMLElement;
                row.classList.add('row', 'relative');
                const nameElement = row.querySelector<HTMLElement>('[data-automod-name]');
                const valueElement = row.querySelector<HTMLInputElement>('[data-automod-value]');
                if (!nameElement || !valueElement) throw new Error(`Invalid AutoMod threshold markup for "${key}".`);
                nameElement.dataset.automodName = key;
                valueElement.value = String(data[key] ?? '');
                container.appendChild(row);
            } else {
                const row = cloneTemplateElement('automodFallbackFieldTemplate');
                const nameElement = row.querySelector<HTMLElement>('[data-automod-name]');
                const valueElement = row.querySelector<HTMLInputElement>('[data-automod-value]');
                if (!nameElement || !valueElement) throw new Error('Invalid AutoMod fallback field template.');
                nameElement.textContent = key;
                nameElement.dataset.automodName = key;
                valueElement.value = String(data[key] ?? '');
                container.appendChild(row);
            }
        } else {
            createChannelInput(container, key, data[key] as string | string[], type, guildRoles, guildChannels);
        }
    }
}
function renderReasonsAndWeightsSection(container: HTMLElement, reasonsandweights: Record<string, ReasonWeight> | undefined, ruleOptions: AutomodRule[]) {
    container.innerHTML = '';
    Object.entries(reasonsandweights || {}).forEach(([key, obj]) =>
        createReasonWeightInput(container, ruleOptions, key, obj.reason, obj.weight)
    );
}
function getMessageReasonCategories(twitchOnly: boolean) {
    const template = document.getElementById('messageReasonCategories');
    if (!(template instanceof HTMLTemplateElement)) throw new Error('Missing message reason category markup.');
    return Array.from(template.content.querySelectorAll<HTMLButtonElement>('[data-message-reason]'))
        .filter(button => !twitchOnly || button.hasAttribute('data-twitch-reason'))
        .map(button => {
            const key = button.dataset.messageReason;
            if (!key) throw new Error('Message reason markup is missing its data key.');
            return { key, label: button.textContent?.trim() || key };
        });
}
function renderMessageReasonsWeightsSection(
    container: HTMLElement,
    buttonsContainer: HTMLElement,
    data: Record<string, ReasonWeight>,
    twitchOnly = false,
) {
    const categories = getMessageReasonCategories(twitchOnly);
    container.innerHTML = '';
    const active = new Set(Object.keys(data || {}));

    function addRow(key: string, reason = '', weight = 1) {
        const cat = categories.find(c => c.key === key);
        const row = cloneTemplateElement('messageReasonWeightInputTemplate');
        const label = row.querySelector<HTMLElement>('[data-mrw-label]');
        const reasonInput = row.querySelector<HTMLInputElement>('[data-mrw-reason]');
        const weightInput = row.querySelector<HTMLInputElement>('[data-mrw-weight]');
        const removeButton = row.querySelector<HTMLButtonElement>('[data-remove-message-reason]');
        if (!label || !reasonInput || !weightInput || !removeButton) {
            throw new Error('Invalid message reason weight input template.');
        }
        row.dataset.mrwKey = key;
        label.textContent = cat?.label ?? key;
        reasonInput.value = reason;
        weightInput.value = String(weight);
        removeButton.addEventListener('click', () => {
            row.remove();
            active.delete(key);
            drawButtons();
        });
        container.appendChild(row);
    }

    function drawButtons() {
        buttonsContainer.replaceChildren();
        categories.filter(category => !active.has(category.key)).forEach(category => {
            const button = cloneTemplateElement('addMessageReasonButtonTemplate');
            if (!(button instanceof HTMLButtonElement)) {
                throw new Error('Message reason button template must contain a button.');
            }
            button.dataset.addMessageReason = category.key;
            button.textContent = `+ ${category.label}`;
            button.addEventListener('click', () => {
                const key = button.dataset.addMessageReason;
                if (!key) throw new Error('Message reason button is missing its category key.');
                active.add(key);
                addRow(key);
                drawButtons();
            });
            buttonsContainer.appendChild(button);
        });
    }

    categories.forEach(c => { if (active.has(c.key)) addRow(c.key, data[c.key]?.reason || '', data[c.key]?.weight ?? 1); });
    drawButtons();
}
function renderEmbedSection(editor: EmbedEditor, container: HTMLElement) {
    const keys = Object.keys(editor.messageConfigsDraft);

    const sectionTemplate = el('embedSectionTemplate');
    if (!(sectionTemplate instanceof HTMLTemplateElement)) throw new Error('Missing embed section template.');
    container.replaceChildren(sectionTemplate.content.cloneNode(true));
    const v1info = container.querySelector('#v1info')!;
    const select = container.querySelector<HTMLSelectElement>('#embedSelect')!;
    const deleteBtn = container.querySelector('#deleteEmbedBtn')as HTMLButtonElement ;
    const orSeparator = container.querySelector('#orSeparator')!;
    const createBtn = container.querySelector('#createEmbedBtn')as HTMLButtonElement;
    const saveEmbedBtn = container.querySelector('#saveEmbedBtn') as HTMLButtonElement;
    const pushBtn = container.querySelector('#pushEmbedBtn')as HTMLButtonElement;
    const pushHint = container.querySelector('#pushEmbedHint')!;
    const hasEmbeds = keys.length > 0;
    const isV1 = !!editor.activeEmbedKey && editor.messageConfigsDraft[editor.activeEmbedKey]?.format !== 'v2';
    v1info.classList.toggle('hidden', !isV1);
    setDisabledState(select, !hasEmbeds);
    select.classList.toggle('hidden', !hasEmbeds);
    setDisabledState(deleteBtn, !hasEmbeds);
    setDisabledState(saveEmbedBtn, !hasEmbeds);
    setDisabledState(pushBtn, !hasEmbeds);
    deleteBtn.classList.toggle('hidden', !hasEmbeds);
    saveEmbedBtn.classList.toggle('hidden', !hasEmbeds);
    orSeparator.classList.toggle('hidden', !hasEmbeds);
    pushBtn.classList.toggle('hidden', !hasEmbeds);
    select.replaceChildren();
    if (hasEmbeds) {
        keys.forEach(key => {
            const option = document.createElement('option');
            option.value = key;
            option.textContent = key;
            option.selected = key === editor.activeEmbedKey;
            select.appendChild(option);
        });
    } else {
        const option = document.createElement('option');
        option.value = '';
        option.textContent = '-- No embeds yet, create one --';
        select.appendChild(option);
    }

    select.addEventListener('change', () => {
        editor.activeEmbedKey = select.value;
        renderEmbedForm(editor, container);
    });
    saveEmbedBtn.addEventListener('click', async () => {
        if (!editor.activeEmbedKey) return;
        setDisabledState(saveEmbedBtn, true);
        try {
            const res = await fetch('/api/embed', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ guildId: editor.ui.guildSelect.value, embedName: editor.activeEmbedKey, config: editor.messageConfigsDraft[editor.activeEmbedKey] }),
            });
            const result = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(result.error || `Failed to save embed (${res.status})`);
            showMessage(`Saved embed "${editor.activeEmbedKey}" to database.`, 'bg-green-500');
        } catch (error) {
            showMessage(`Save failed: ${errMsg(error)}`, 'bg-red-500');
        } finally {
            setDisabledState(saveEmbedBtn, false);
        }
    });
    pushBtn.addEventListener('click', async () => {
        if (!editor.activeEmbedKey) return;
        const config = editor.messageConfigsDraft[editor.activeEmbedKey];
        if (!config?.channelid) { showMessage('Set a Channel before pushing.', 'bg-yellow-500'); return; }

        const componentError = config.format === 'v2' ? validateV2Components(config.components || []) : null;
        if (componentError) { showMessage(componentError, 'bg-yellow-500'); return; }
        const fileNames = collectAttachmentNames(config);
        if (fileNames.length > 10) { showMessage('Discord messages can include at most 10 uploaded files.', 'bg-yellow-500'); return; }
        if (!config.messageId) {
            const missingUpload = fileNames.find(name => !editor.v2FileUploads.has(`${editor.activeEmbedKey}\0${name}`));
            if (missingUpload) { showMessage(`Select the file for "${missingUpload}" before creating this message.`, 'bg-yellow-500'); return; }
        }
        const hasContent = config.format === 'v2'
            ? !!config.components?.length
            : !!(config.embeds?.[0]?.title?.trim() || config.embeds?.[0]?.description?.trim() || config.embeds?.[0]?.author?.name?.trim());
        if (!hasContent) {
            showMessage(config.format === 'v2' ? 'You need to add some components first' : 'Add a Title, Description, or Author Name before pushing.', 'bg-yellow-500');
            return;
        }

        setDisabledState(pushBtn, true);
        pushHint.classList.remove('hidden');
        try {
            const formData = new FormData();
            formData.append('guildId', editor.ui.guildSelect.value);
            formData.append('embedName', editor.activeEmbedKey);
            formData.append('config', JSON.stringify(config));
            const sentFiles: string[] = [];
            fileNames.forEach(name => {
                const file = editor.v2FileUploads.get(`${editor.activeEmbedKey}\0${name}`);
                if (file) { formData.append('files', file, file.name); sentFiles.push(name); }
            });
            const res = await fetch(`/api/embed`, { method: 'POST', credentials: 'include', body: formData, });
            const responseText = await res.text();
            let result: { messageId?: string; error?: string };
            try {
                result = responseText ? JSON.parse(responseText) : {};
            } catch {
                throw new Error(`Push API returned invalid JSON: ${responseText.slice(0, 160) || '(empty response)'}`);
            }
            if (!res.ok) throw new Error(result.error || `Failed to push embed (${res.status})`);
            if (!result.messageId) throw new Error(result.error || 'Push API did not return a Discord message ID.');
            config.messageId = result.messageId;
            editor.messageConfigsDraft[editor.activeEmbedKey] = config;
            sentFiles.forEach(name => editor.v2FileUploads.delete(`${editor.activeEmbedKey}\0${name}`));
            showMessage('Updated Discord message.', 'bg-green-500');
        } catch (error: any) {
            showMessage(`Push failed: ${error.message}`, 'bg-red-500');
        } finally {
            setDisabledState(pushBtn, false);
            pushHint.classList.add('hidden');
        }
    });
    createBtn.addEventListener('click', () => {
        const nameInput = container.querySelector<HTMLInputElement>('#newEmbedNameInput');
        if (!nameInput) {
            const detailsTemplate = el('newEmbedDetailsTemplate');
            if (!(detailsTemplate instanceof HTMLTemplateElement)) throw new Error('Missing new embed details template.');
            const details = detailsTemplate.content.cloneNode(true);
            const newNameInput = details.querySelector<HTMLInputElement>('#newEmbedNameInput');
            if (!newNameInput || !details.querySelector<HTMLSelectElement>('#newEmbedFormatSelect')) {
                throw new Error('Invalid new embed details template.');
            }
            createBtn.before(details);
            newNameInput.focus();
            createBtn.textContent = 'Confirm';
            newNameInput.addEventListener('keydown', (e: KeyboardEvent) => {
                if (e.key === 'Enter') { e.preventDefault(); createBtn.click(); }
            });
            return;
        }

        // Second click (or Enter): actually create the embed.
        const name = nameInput.value.trim();
        if (!name) { showMessage('Enter a key name for the new embed.', 'bg-yellow-500'); return; }
        if (editor.messageConfigsDraft[name]) { showMessage(`"${name}" already exists.`, 'bg-yellow-500'); return; }

        const format = container.querySelector<HTMLSelectElement>('#newEmbedFormatSelect');
        if (!format) throw new Error('New embed format selector is missing.');
        editor.messageConfigsDraft[name] = format.value === 'v2'
            ? { channelid: '', format: 'v2', components: [] }
            : { channelid: '', format: 'v1', embeds: [blankEmbed()] };
        editor.activeEmbedKey = name;
        editor.render(container, editor.messageConfigsDraft);
    });

    deleteBtn.addEventListener('click', async () => {
        if (!editor.activeEmbedKey) return;
        const key = editor.activeEmbedKey;
        setDisabledState(deleteBtn, true);
        try {
            const res = await fetch(`/api/embed/${encodeURIComponent(editor.ui.guildSelect.value ?? '')}/${encodeURIComponent(editor.activeEmbedKey)}`, {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
            });
            if (!res.ok) {
                const body = await res.json().catch(() => ({}));
                throw new Error(body.error || `Failed to delete embed "${key}" (${res.status})`);
            }
            delete editor.messageConfigsDraft[key];
            editor.activeEmbedKey = '';
            editor.render(container, editor.messageConfigsDraft);
            showMessage('Embed deleted.', 'bg-green-500');
        } catch (error) {
            showMessage(`Delete failed: ${errMsg(error)}`, 'bg-red-500');
        } finally {
            setDisabledState(deleteBtn, false);
        }
    });

    renderEmbedForm(editor, container);


}
// --- Tabs ------------------------------------------------------------------
function initTabs() {
    const tabs = document.querySelectorAll('.tab-btn:not(.subtab-btn)');
    const tabContents = document.querySelectorAll('.tab-content');
    const tabBar = document.getElementById('tabBar')!;
    const hamburgerBtn = document.getElementById('hamburgerBtn')!;

    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            tabs.forEach(item => item.classList.remove('tab-btn-active'));
            tabContents.forEach(content => content.classList.add('hidden'));

            const targetId = tab.getAttribute('data-target')!;
            document.getElementById(targetId)!.classList.remove('hidden');
            tab.classList.add('tab-btn-active');
            tabBar.classList.remove('mobile-open');
            hamburgerBtn.setAttribute('aria-expanded', 'false');
        });
    });

    hamburgerBtn.addEventListener('click', () => {
        const isOpen = tabBar.classList.toggle('mobile-open');
        hamburgerBtn.setAttribute('aria-expanded', String(isOpen));
    });

    document.getElementById('modChannelsTab')!.click();
}

function initSubtabs() {
    const subtabs = document.querySelectorAll('.subtab-btn');
    const subtabContents = document.querySelectorAll('.subtab-content');

    subtabs.forEach(tab => {
        tab.addEventListener('click', () => {
            subtabs.forEach(item => item.classList.remove('tab-btn-active'));
            subtabContents.forEach(content => content.classList.add('hidden'));

            const targetId = tab.getAttribute('data-subtarget');
            document.getElementById(targetId!)!.classList.remove('hidden');
            tab.classList.add('tab-btn-active');
        });
    });
}

function initSettingsTabs() {
    document.querySelectorAll<HTMLElement>('.settings-tab-group').forEach(group => {
        const tabs = Array.from(group.querySelectorAll<HTMLButtonElement>('[data-settings-target]'));
        const panels = Array.from(group.querySelectorAll<HTMLElement>('.settings-tab-content'));

        const activateTab = (tab: HTMLButtonElement, focus = false) => {
            const targetId = tab.dataset.settingsTarget;
            if (!targetId) throw new Error('Settings tab is missing its target.');
            const panel = document.getElementById(targetId);
            if (!(panel instanceof HTMLElement) || !group.contains(panel)) {
                throw new Error(`Settings tab target "${targetId}" was not found in its tab group.`);
            }

            tabs.forEach(item => {
                const isActive = item === tab;
                item.classList.toggle('settings-tab-btn-active', isActive);
                item.setAttribute('aria-selected', String(isActive));
                item.tabIndex = isActive ? 0 : -1;
            });
            panels.forEach(item => item.classList.toggle('hidden', item !== panel));
            if (focus) tab.focus();
        };

        tabs.forEach((tab, index) => {
            tab.tabIndex = tab.getAttribute('aria-selected') === 'true' ? 0 : -1;
            tab.addEventListener('click', () => activateTab(tab));
            tab.addEventListener('keydown', event => {
                let nextIndex: number | undefined;
                if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
                if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
                if (event.key === 'Home') nextIndex = 0;
                if (event.key === 'End') nextIndex = tabs.length - 1;
                if (nextIndex === undefined) return;
                event.preventDefault();
                activateTab(tabs[nextIndex]!, true);
            });
        });
    });
}
class ConfiguratorController {
    currentAutomodRules: AutomodRule[] = [];
    currentGuildRoles: APIRole[] = [];
    currentGuildChannels: GuildChannel[] = [];
    staffRoles: APIRole[] = [];
    guildSummaries: GuildGridSummary[] = [];
    readonly rolePickers: {
        admin: ReturnType<typeof makeRolePicker>;
        mod: ReturnType<typeof makeRolePicker>;
        jr: ReturnType<typeof makeRolePicker>;
        verified: ReturnType<typeof makeRolePicker>;
    };
    readonly embedEditor: EmbedEditor;

    constructor(readonly ui: typeof elements) {
        this.rolePickers = {
            admin: makeRolePicker(ui.adminRoleInput),
            mod: makeRolePicker(ui.modRoleInput),
            jr: makeRolePicker(ui.jrRoleInput),
            verified: makeRolePicker(ui.verifiedRoleInput),
        };
        this.embedEditor = new EmbedEditor(ui, () => this.currentGuildRoles, () => this.currentGuildChannels);
    }

    renderGuildGrid() {
        renderGuildGrid(this);
    }

    async refreshGuildSelect() {
        await refreshGuildSelect(this);
    }

    async loadSelectedGuild(guildId: string | null = null) {
        await loadSelectedGuild(this, guildId);
    }

    renderConfig(config: GuildConfigDoc) {
        renderConfig(this, config);
    }

    async initialize() {
        const { ui } = this;
        ui.guildSelect.addEventListener('change', async () => { await this.loadSelectedGuild(ui.guildSelect.value || null); });
        ui.loginBtn.addEventListener('click', () => { window.location.href = `/api/auth/discord/login`; });
        ui.connectTwitchBtn.addEventListener('click', async () => {
            if (ui.connectTwitchBtn.dataset.connected !== 'true') {
                const guildId = ui.guildSelect.value;
                if (!guildId) return;
                const params = new URLSearchParams({ guildId });
                window.location.href = `/api/auth/twitch/login?${params}`;
                return;
            }
            ui.connectTwitchBtn.disabled = true;
            try {
                const response = await fetch(`/api/auth/twitch?guildId=${encodeURIComponent(ui.guildSelect.value)}`, { method: 'DELETE', credentials: 'include' });
                const result = await response.json().catch(() => ({}));
                if (!response.ok) throw new Error(result.error || 'Could not unlink Twitch');
                setTwitchSettingsAvailability(false);
                showMessage('Twitch account unlinked.', 'bg-green-500');
            } catch (error) {
                showMessage(`Twitch unlink failed: ${errMsg(error)}`, 'bg-red-500');
            } finally {
                ui.connectTwitchBtn.disabled = false;
            }
        });
        ui.logoutBtn.addEventListener('click', async () => {
            await fetch(`/api/auth/logout`, { method: 'POST', credentials: 'include' });
            const { loginBtn, logoutBtn, authStatus, saveConfigBtn, channelsContainer } = ui;
            setDiscordUserAvatar();
            loginBtn.classList.remove('hidden');
            logoutBtn.classList.add('hidden');
            saveConfigBtn.classList.add('hidden');
            channelsContainer.classList.add('hidden');
            authStatus.textContent = 'Not logged in';
            ui.guildSelect.value = '';
            await this.refreshGuildSelect();
        });
        ui.addPublicChannelBtn.addEventListener('click', () => createChannelInput(
            ui.publicChannelsSection, '', '', 'public', this.currentGuildRoles, this.currentGuildChannels,
        ));
        ui.addMediaBtn.addEventListener('click', () => {
            ui.GeneralChannelsSection.appendChild(createArrayChannelInput('', this.currentGuildChannels));
        });
        ui.addReactionBtn.addEventListener('click', () => createChannelInput(
            ui.reactionsSection, '', '', 'reaction', this.currentGuildRoles, this.currentGuildChannels,
        ));
        ui.addStringBtn.addEventListener('click', () => createChannelInput(
            ui.Responses, '', '', 'response', this.currentGuildRoles, this.currentGuildChannels,
        ));
        ui.addReasonWeightBtn.addEventListener('click', () => createReasonWeightInput(ui.reasonsWeightsSection, this.currentAutomodRules, '', '', 1));
        ui.addAutomodStageBtn.addEventListener('click', () => createAutomodStageInput(ui.automodStagesSection, { label: '', minutes: 0 }));
        ui.addTwitchAutomodStageBtn.addEventListener('click', () => createAutomodStageInput(ui.twitchAutomodStagesSection, { label: '', minutes: 0 }));
        ui.saveConfigBtn.addEventListener('click', async () => {
            const includeTwitchSettings = ui.connectTwitchBtn.dataset.connected === 'true';
            const invalidAutomodInput = [
                ...ui.automodSection.querySelectorAll<HTMLInputElement>('[data-automod-value]'),
                ...(includeTwitchSettings
                    ? [...ui.twitchAutomodSection.querySelectorAll<HTMLInputElement>('[data-automod-value]')]
                    : []),
            ].find(input => input.type === 'number' && (!input.value.trim() || !input.checkValidity()));
            if (invalidAutomodInput) {
                invalidAutomodInput.reportValidity();
                showMessage('AutoMod thresholds must be valid numbers within their allowed ranges.', 'bg-red-500');
                return;
            }
            if (!ui.adminRoleInput.value.trim() || !ui.modRoleInput.value.trim()) {
                showMessage('Admin and Mod Role IDs are both required (Staff Roles tab).', 'bg-red-500');
                return;
            }
            if (!hasValidAutomodStages(ui.automodStagesSection)
                || (includeTwitchSettings && !hasValidAutomodStages(ui.twitchAutomodStagesSection))) {
                showMessage('Add at least one stage, and give each stage a label and a whole-number mute duration of 0 or more.', 'bg-red-500');
                return;
            }
            if (!hasValidXpCurve(ui.xpSection)) {
                showMessage('XP curve values must be valid numbers; base multiplier and exponent must be nonnegative, and rounding divisor must be greater than 0.', 'bg-red-500');
                return;
            }
            const config = getFormValues(includeTwitchSettings);
            try {
                const res = await fetch(`/api/${encodeURIComponent(ui.guildSelect.value)}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify(config),
                });
                if (!res.ok) {
                    const body = await res.json().catch(() => ({}));
                    throw new Error(body.error || `Failed to save guild ${ui.guildSelect.value} (${res.status})`);
                }
                showMessage('Saved to database!', 'bg-green-500');
            } catch (error) {
                showMessage(`Save failed: ${errMsg(error)}`, 'bg-red-500');
            }
        });
        ui.deleteConfigBtn.addEventListener('click', async () => {
            const shouldDelete = await confirmModal(`Are you sure you want to permanently delete the config for Guild ID: ${ui.guildSelect.value} from the database?`);
            if (!shouldDelete) return;
            const res = await fetch(`/api/${encodeURIComponent(ui.guildSelect.value)}`, { method: 'DELETE', credentials: 'include' });
            if (!res.ok) {
                const body = await res.json().catch(() => ({}));
                throw new Error(body.error || `Failed to delete guild ${ui.guildSelect.value} (${res.status})`);
            }
            showMessage('Configuration deleted from database.', 'bg-green-500');
            ui.guildSelect.value = '';
            await this.refreshGuildSelect();
        });
        initTabs();
        initSubtabs();
        initSettingsTabs();
        await this.refreshGuildSelect();
    }
}
const configurator = new ConfiguratorController(elements);
await configurator.initialize();