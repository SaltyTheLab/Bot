import type { AutomodRule, GuildChannel, GuildConfigDoc, GuildGridSummary, PunishmentStage, ReasonWeight, SectionType, SectionValue, XpCurveSettings, SectionRowDefinition, SectionSelectOption, SectionOption, SectionControlDefinition } from './controller.types';
import { EmbedEditor } from './embedEditor';
import { automodThresholdDefinitions, guildRoleOrder, logChannelDefinitions, messageReasonCategories, xpCurveFieldDefinitions } from './configurationData';
import { type APIRole, type APIRoleColors, type APIUser } from 'discord-api-types/v10';
function el<T extends HTMLElement = HTMLElement>(id: string): T {
    const node = document.getElementById(id);
    if (!node) throw new Error(`#${id} not found in index.html`);
    return node as T;
}
function getRequiredElement<T extends Element>(root: ParentNode, selector: string, expectedTag?: string): T {
    const node = root.querySelector<T>(selector);
    if (!node) throw new Error(`Required element "${selector}" was not found.`);
    if (expectedTag && node.localName !== expectedTag) {
        throw new Error(`Expected "${selector}" to match <${expectedTag}>, got <${node.localName}>.`);
    }
    return node;
}
function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function isStringArray(value: unknown): value is string[] {
    return Array.isArray(value) && value.every(item => typeof item === 'string');
}
function isStringRecord(value: unknown): value is Record<string, string> {
    return isRecord(value) && Object.values(value).every(item => typeof item === 'string');
}
function isReasonWeightRecord(value: unknown): value is Record<string, ReasonWeight> {
    return isRecord(value) && Object.values(value).every(item =>
        isRecord(item) && typeof item.reason === 'string' && typeof item.weight === 'number' && Number.isFinite(item.weight));
}
function isStageArray(value: unknown): value is PunishmentStage[] {
    return Array.isArray(value) && value.every(stage =>
        isRecord(stage) && typeof stage.label === 'string' && typeof stage.minutes === 'number' && Number.isFinite(stage.minutes));
}
function isGuildGridSummary(value: unknown): value is GuildGridSummary {
    return isRecord(value)
        && typeof value.guildId === 'string'
        && (value.name === null || typeof value.name === 'string')
        && (value.icon === null || typeof value.icon === 'string')
        && (value.role === 'owner' || value.role === 'admin' || value.role === 'mod' || value.role === 'invite')
        && typeof value.hasConfig === 'boolean';
}
type AuthMeResponse = {
    user?: Pick<APIUser, 'id' | 'username' | 'avatar'>;
    guilds?: GuildGridSummary[];
    twitchConnected?: boolean;
};
function parseAuthMeResponse(value: unknown): AuthMeResponse {
    if (!isRecord(value)) throw new Error('Authentication response must be an object.');
    let user: AuthMeResponse['user'];
    if (value.user !== undefined && value.user !== null) {
        const candidate = value.user;
        if (!isRecord(candidate)
            || typeof candidate.id !== 'string'
            || !/^\d+$/.test(candidate.id)
            || typeof candidate.username !== 'string'
            || (candidate.avatar !== null && typeof candidate.avatar !== 'string')) {
            throw new Error('Authentication response contains an invalid user.');
        }
        user = { id: candidate.id, username: candidate.username, avatar: candidate.avatar };
    }

    let guilds: GuildGridSummary[] | undefined;
    if (value.guilds !== undefined) {
        if (!Array.isArray(value.guilds) || !value.guilds.every(isGuildGridSummary)) {
            throw new Error('Authentication response contains an invalid guild list.');
        }
        guilds = value.guilds;
    }
    if (user && !guilds) throw new Error('Authentication response is missing the guild list.');
    if (value.twitchConnected !== undefined && typeof value.twitchConnected !== 'boolean') {
        throw new Error('Authentication response contains an invalid Twitch status.');
    }
    const twitchConnected = value.twitchConnected;
    return { user, guilds, twitchConnected };
}
function isGuildRoleArray(value: unknown): value is APIRole[] {
    return Array.isArray(value) && value.every(role =>
        isRecord(role)
        && typeof role.id === 'string'
        && typeof role.name === 'string'
        && typeof role.managed === 'boolean'
        && isRecord(role.colors)
        && typeof role.colors.primary_color === 'number');
}
function isGuildChannelArray(value: unknown): value is GuildChannel[] {
    return Array.isArray(value) && value.every(channel =>
        isRecord(channel)
        && typeof channel.id === 'string'
        && typeof channel.name === 'string'
        && typeof channel.type === 'number'
        && (channel.categoryName === undefined || typeof channel.categoryName === 'string'));
}
function isAutomodSettings(value: unknown): value is GuildConfigDoc['automodsettings'] {
    return isRecord(value)
        && typeof value.autokickthreshold === 'number' && Number.isFinite(value.autokickthreshold)
        && typeof value.spamthreshold === 'number' && Number.isFinite(value.spamthreshold)
        && typeof value.spamwindowseconds === 'number' && Number.isFinite(value.spamwindowseconds)
        && isReasonWeightRecord(value.messagereasonsandweights)
        && isReasonWeightRecord(value.automodreasonsandweights);
}
function isTwitchAutomodSettings(value: unknown): value is NonNullable<GuildConfigDoc['twitchAutomodSettings']> {
    return isRecord(value)
        && typeof value.Duplicatespamthreshold === 'number' && Number.isFinite(value.Duplicatespamthreshold)
        && typeof value.spamthreshold === 'number' && Number.isFinite(value.spamthreshold)
        && typeof value.spamwindowseconds === 'number' && Number.isFinite(value.spamwindowseconds)
        && typeof value.capsthreshold === 'number' && Number.isFinite(value.capsthreshold)
        && isReasonWeightRecord(value.messagereasonsandweights)
        && isStageArray(value.stages);
}
function assertGuildConfigDoc(value: unknown): asserts value is GuildConfigDoc {
    if (!isRecord(value)) throw new Error('Guild config API returned a non-object response.');
    const invalidFields: string[] = [];
    const check = (field: string, valid: boolean) => {
        if (!valid) invalidFields.push(field);
    };
    const reactionsValid = isRecord(value.reactions) && Object.values(value.reactions).every(item =>
        typeof item === 'string' || isStringArray(item));
    const rulesValid = Array.isArray(value.rules) && value.rules.every(rule =>
        isRecord(rule) && typeof rule.id === 'string' && typeof rule.name === 'string');
    const messagesValid = isRecord(value.messageConfigs) && Object.values(value.messageConfigs).every(isRecord);
    const twitchSettingsValid = value.twitchConnected !== true
        || value.twitchAutomodSettings === undefined
        || value.twitchAutomodSettings === null
        || isTwitchAutomodSettings(value.twitchAutomodSettings);

    check('guildId', typeof value.guildId === 'string');
    check('verifiedRole', typeof value.verifiedRole === 'string');
    check('staffroles', isStringArray(value.staffroles));
    check('modChannels', isStringRecord(value.modChannels));
    check('publicChannels', isStringRecord(value.publicChannels));
    check('generalchannels', isStringArray(value.generalchannels));
    check('reactions', reactionsValid);
    check('responses', isStringRecord(value.responses));
    check('automodsettings', isAutomodSettings(value.automodsettings));
    check('Stages', isStageArray(value.Stages));
    check('baseMultiplier', typeof value.baseMultiplier === 'number' && Number.isFinite(value.baseMultiplier));
    check('exponent', typeof value.exponent === 'number' && Number.isFinite(value.exponent));
    check('flatOffset', typeof value.flatOffset === 'number' && Number.isFinite(value.flatOffset));
    check('roundToNearest', typeof value.roundToNearest === 'number' && Number.isFinite(value.roundToNearest));
    check('messageConfigs', messagesValid);
    check('_viewerRole', value._viewerRole === 'owner' || value._viewerRole === 'admin' || value._viewerRole === 'mod');
    check('twitchConnected', typeof value.twitchConnected === 'boolean');
    check('guildChannels', isGuildChannelArray(value.guildChannels));
    check('rules', rulesValid);
    check('guildRoles', isGuildRoleArray(value.guildRoles));
    check('staffRoles', isGuildRoleArray(value.staffRoles));
    check('twitchAutomodSettings', twitchSettingsValid);

    if (invalidFields.length) {
        throw new Error(`Guild config API returned invalid data for: ${invalidFields.join(', ')}.`);
    }
}
function cloneTemplateElement(id: string): HTMLElement {
    const template = el(id);
    if (!(template instanceof HTMLTemplateElement)) throw new Error(`#${id} must be an HTML template.`);
    const element = template.content.firstElementChild?.cloneNode(true);
    if (!(element instanceof HTMLElement)) throw new Error(`#${id} must contain an HTML element.`);
    return element;
}
function createFieldInput(labelText: string, type: HTMLInputElement['type'] = 'text') {
    const row = cloneTemplateElement('fieldInputTemplate');
    const label = getRequiredElement<HTMLElement>(row, '[data-field-label]');
    const input = getRequiredElement<HTMLInputElement>(row, '[data-field-input]', 'input');
    label.textContent = labelText;
    input.type = type;
    input.setAttribute('aria-label', labelText);
    return { row, label, input };
}

function setDataAttributes(element: HTMLElement, data?: Record<string, string>) {
    Object.entries(data || {}).forEach(([key, value]) => { element.dataset[key] = value; });
}
function renderSection(container: HTMLElement, definitions: SectionRowDefinition[], append = false) {
    const rows = definitions.map(definition => {
        if (definition.kind === 'field') {
            const { row, label, input } = createFieldInput(definition.label, definition.type);
            setDataAttributes(label, definition.labelData);
            input.value = definition.value;
            setDataAttributes(input, definition.inputData);
            return row;
        }

        const row = cloneTemplateElement(definition.templateId);
        setDataAttributes(row, definition.data);
        definition.controls.forEach(def => {
            const dataKey = Object.keys(def.data || {})[0];
            if (!dataKey) throw new Error(`Missing data selector in "${definition.templateId}".`);
            const selector = `[data-${dataKey.replace(/[A-Z]/g, char => `-${char.toLowerCase()}`)}]`;
            const control = getRequiredElement<HTMLElement>(row, selector);

            if (def.kind === 'input') {
                if (!(control instanceof HTMLInputElement)) throw new Error(`${selector} must be an input.`);
                if (def.value !== undefined) control.value = def.value;
            } else if (def.kind === 'select') {
                if (!(control instanceof HTMLSelectElement)) throw new Error(`${selector} must be a select.`);
                control.replaceChildren();
                appendSectionOptions(control, def.options || []);
                if (!control.multiple && def.value !== undefined) control.value = def.value;
            } else if (def.kind === 'span') {
                control.textContent = def.text || '';
            } else {
                if (!(control instanceof HTMLButtonElement)) throw new Error(`${selector} must be a button.`);
                control.textContent = def.text || '';
            }
            setDataAttributes(control, def.data);
            if (def.onClick) control.addEventListener('click', () => def.onClick!(row, control));
            if (def.onChange) control.addEventListener('change', () => def.onChange!(row, control));
        });
        return row;
    });

    if (append) container.append(...rows);
    else container.replaceChildren(...rows);
    return rows;
}
function appendSectionOptions(select: HTMLSelectElement, options: SectionSelectOption[]) {
    options.forEach(option => {
        if ('options' in option) {
            const group = document.createElement('optgroup');
            group.label = option.label;
            option.options.forEach(item => group.appendChild(createSectionOption(item)));
            select.appendChild(group);
        } else {
            select.appendChild(createSectionOption(option));
        }
    });
}
function createSectionOption(option: SectionOption) {
    const node = new Option(option.label, option.value, false, option.selected ?? false);
    if (option.color) node.style.color = option.color;
    return node;
}
const template = el<HTMLTemplateElement>('rolePickerTemplate');
document.querySelectorAll<HTMLElement>('[data-role-picker-input]').forEach(target => {
    const picker = template.content.firstElementChild!.cloneNode(true) as HTMLElement;
    const inputId = target.dataset.rolePickerInput;
    if (!inputId) throw new Error('Role picker target is missing its input ID.');
    getRequiredElement<HTMLInputElement>(picker, 'input', 'input').id = inputId;
    target.replaceWith(picker);
});
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
function getGuildRoleOrder(role: GuildGridSummary['role']): number { return guildRoleOrder[role]; }
const elements = {
    guildSelect: el<HTMLSelectElement>('guildSelect'),
    guildSelectGrid: el('guildSelectGrid'),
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
    twitchAutomodSection: el('twitchAutomodSection'),
    reasonsWeightsSection: el('reasonsWeightsSection'),
    messageReasonsWeightsSection: el('messageReasonsWeightsSection'),
    automodStagesSection: el('automodStagesSection'),
    twitchAutomodStagesSection: el('twitchAutomodStagesSection'),
    xpSection: el('xpSection'),
    channelsContainer: el('channelsContainer')
};
function setTwitchSettingsAvailability(isConnected: boolean, isOwner = true) {
    const moduleLinkNotice = el('twitchModuleLinkNotice');
    const autoModSettings = el('twitchAutoModSettings');
    moduleLinkNotice.textContent = isOwner ? '' : 'Only the guild owner can link the Twitch module.';
    moduleLinkNotice.classList.toggle('hidden', isConnected);
    autoModSettings.classList.toggle('hidden', !isConnected);
    elements.connectTwitchBtn.textContent = isConnected ? 'Unlink Twitch Chat Module' : 'Link Twitch Chat Module';
    elements.connectTwitchBtn.dataset.connected = String(isConnected);
}
function setDiscordUserAvatar(user?: Pick<APIUser, 'id' | 'avatar'>) {
    const avatar = el<HTMLImageElement>('discordUserAvatar');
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
function getChannelSelectOptions(guildChannels: GuildChannel[], selectedIds: string | string[] = ''): SectionSelectOption[] {
    const grouped = new Map<string, GuildChannel[]>();
    const uncategorized: GuildChannel[] = [];
    const selected = new Set(Array.isArray(selectedIds) ? selectedIds : [selectedIds]);

    guildChannels.forEach(ch => {
        if (!ch.categoryName) { uncategorized.push(ch); return; }
        if (!grouped.has(ch.categoryName)) grouped.set(ch.categoryName, []);
        grouped.get(ch.categoryName)!.push(ch);
    });

    const toOption = (channel: GuildChannel): SectionOption => ({
        value: channel.id,
        label: `#${channel.name}`,
        selected: selected.has(channel.id),
    });
    const options: SectionSelectOption[] = [
        { value: '', label: '-- Select a channel --', selected: selected.has('') },
        ...uncategorized.map(toOption),
        ...Array.from(grouped, ([label, channels]) => ({
            label,
            options: channels.map(toOption),
        })),
    ];
    return options;
}
function populateChannelOptions(select: HTMLSelectElement, selectedId: string, guildChannels: GuildChannel[]) {
    select.replaceChildren();
    appendSectionOptions(select, getChannelSelectOptions(guildChannels));
    select.value = selectedId;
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
    const wrapper = hiddenInput.closest<HTMLElement>('[data-role-picker]');
    if (!wrapper) throw new Error('Role picker input is missing its wrapper.');
    const button = getRequiredElement<HTMLButtonElement>(wrapper, '.role-picker-btn', 'button');
    const label = getRequiredElement<HTMLElement>(wrapper, '.role-picker-label', 'span');
    const menu = getRequiredElement<HTMLElement>(wrapper, '.role-picker-menu', 'div');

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
        blank.addEventListener('click', () => {
            hiddenInput.value = '';
            hiddenInput.dispatchEvent(new Event('change', { bubbles: true }));
            menu.classList.add('hidden');
        });
        menu.appendChild(blank);

        roles.forEach(role => {
            const item = document.createElement('div');
            item.className = 'px-3 py-2 cursor-pointer hover:bg-gray-700';
            item.textContent = `@${role.name}`;
            item.style.color = roleColorHex(role.colors);
            item.addEventListener('click', () => {
                hiddenInput.value = role.id;
                hiddenInput.dispatchEvent(new Event('change', { bubbles: true }));
                menu.classList.add('hidden');
            });
            menu.appendChild(item);
        });

        const role = roleLookup.get(backingValue);
        label.textContent = role ? `@${role.name}` : '-- Select a role --';
        label.style.color = role ? roleColorHex(role.colors) : ''; // in case the currently-set value's role just became known
    }

    return { setRoles };
}
function getMessageReasonsWeightsValues(container: HTMLElement) {
    const result: Record<string, ReasonWeight> = {};
    container.querySelectorAll<HTMLElement>('[data-mrw-key]').forEach(row => {
        const key = row.dataset.mrwKey;
        const reason = getRequiredElement<HTMLInputElement>(row, '[data-mrw-reason]', 'input').value.trim();
        const weight = Number(getRequiredElement<HTMLInputElement>(row, '[data-mrw-weight]', 'input').value);
        if (key && reason && !Number.isNaN(weight)) result[key] = { reason, weight };
    });
    return result;
}
function createAutomodStageInput(container: HTMLElement, stage: PunishmentStage = { label: '', minutes: 0 }) {
    const [row] = renderSection(container, [{
        kind: 'group',
        templateId: 'automodStageInputTemplate',
        controls: [
            { kind: 'span', data: { stageIndex: '' } },
            { kind: 'input', value: stage.label, data: { stageLabel: '' } },
            { kind: 'input', value: String(stage.minutes), data: { stageMinutes: '' } },
            {
                kind: 'button', text: '↑', data: { stageUp: '' },
                onClick: row => {
                    const previous = row.previousElementSibling;
                    if (previous) container.insertBefore(row, previous);
                    updateAutomodStageControls(container);
                },
            },
            {
                kind: 'button', text: '↓', data: { stageDown: '' },
                onClick: row => {
                    const next = row.nextElementSibling;
                    if (next) container.insertBefore(next, row);
                    updateAutomodStageControls(container);
                },
            },
            {
                kind: 'button', text: '×', data: { stageRemove: '' },
                onClick: row => {
                    row.remove();
                    updateAutomodStageControls(container);
                },
            },
        ],
    }], true);
    if (!row) throw new Error('Failed to render AutoMod stage.');
    updateAutomodStageControls(container);
}
function updateAutomodStageControls(container: HTMLElement) {
    const rows = Array.from(container.children);
    rows.forEach((row, index) => {
        getRequiredElement<HTMLElement>(row, '[data-stage-index]', 'span').textContent = `Stage ${index + 1}`;
        getRequiredElement<HTMLButtonElement>(row, '[data-stage-up]', 'button').disabled = index === 0;
        getRequiredElement<HTMLButtonElement>(row, '[data-stage-down]', 'button').disabled = index === rows.length - 1;
    });
}
function getAutomodStageValues(container: HTMLElement): PunishmentStage[] {
    return Array.from(container.children).map(row => ({
        label: getRequiredElement<HTMLInputElement>(row, '[data-stage-label]', 'input').value.trim(),
        minutes: Number(getRequiredElement<HTMLInputElement>(row, '[data-stage-minutes]', 'input').value),
    }));
}
function hasValidAutomodStages(container: HTMLElement) {
    const rows = Array.from(container.children);
    return rows.length > 0 && rows.every(row => {
        const label = getRequiredElement<HTMLInputElement>(row, '[data-stage-label]', 'input').value.trim();
        const minutesInput = getRequiredElement<HTMLInputElement>(row, '[data-stage-minutes]', 'input');
        const minutes = Number(minutesInput.value);
        return label !== '' && minutesInput.value !== '' && Number.isInteger(minutes) && minutes >= 0;
    });
}
function hasValidAutomodThresholds(container: HTMLElement) {
    return Array.from(container.querySelectorAll<HTMLInputElement>('[data-automod-value]')).every(input => {
        const definition = automodThresholdDefinitions.find(item => item.key === input.dataset.automodValue);
        const value = Number(input.value);
        return !!definition
            && input.value.trim() !== ''
            && Number.isFinite(value)
            && value >= definition.min
            && (definition.max === undefined || value <= definition.max)
            && (definition.step === 'any' || Number.isInteger(value));
    });
}
function renderXpCurveSection(container: HTMLElement, settings: Partial<XpCurveSettings>) {
    renderSection(container, xpCurveFieldDefinitions.map(definition => {
        const value = settings[definition.key];
        return {
            kind: 'field' as const,
            label: definition.label,
            type: 'number' as const,
            value: String(definition.key === 'roundToNearest' && (!value || value <= 0)
                ? definition.fallback
                : value ?? definition.fallback),
            inputData: { xpField: definition.key, xpFallback: String(definition.fallback) },
        };
    }));
}
function getXpCurveValues(container: HTMLElement): XpCurveSettings {
    const getValue = (key: keyof XpCurveSettings) =>
        Number(getRequiredElement<HTMLInputElement>(container, `[data-xp-field="${key}"]`, 'input').value);
    return {
        baseMultiplier: getValue('baseMultiplier'),
        exponent: getValue('exponent'),
        flatOffset: getValue('flatOffset'),
        roundToNearest: getValue('roundToNearest'),
    };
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

    container.querySelectorAll<HTMLElement>('div, label').forEach(row => {
        const nameElement = row.matches(nameSelector)
            ? row
            : getRequiredElement<HTMLElement>(row, nameSelector);
        if (!(nameElement instanceof HTMLInputElement) && !(nameElement instanceof HTMLSpanElement)) {
            throw new Error(`${nameSelector} must match an input or span.`);
        }
        const valueElement = type === 'reaction' || type === 'public' || type === 'mod'
            ? getRequiredElement<HTMLSelectElement>(row, valueSelector, 'select')
            : getRequiredElement<HTMLInputElement>(row, valueSelector, 'input');
        const name = nameElement instanceof HTMLInputElement
            ? nameElement.value.trim()
            : nameElement.dataset[type === 'automod' ? 'automodName' : 'channelName']?.trim();
        if (!name) return;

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
function createReasonWeightInput(container: HTMLElement, ruleOptions: AutomodRule[], key = '', reason = '', weight = 1) {
    const usedIds = new Set(
        [...container.querySelectorAll<HTMLElement>('[data-rw-key]')].map(node => node.dataset.rwKey)
    );
    const options: SectionOption[] = [
        { value: '', label: '-- Select Rule --' },
        ...ruleOptions
            .filter(rule => rule.id === key || !usedIds.has(rule.id))
            .map(rule => ({ value: rule.id, label: rule.name })),
    ];
    renderSection(container, [{
        kind: 'group',
        templateId: 'reasonWeightInputTemplate',
        data: { rwKey: key },
        controls: [
            {
                kind: 'select', value: key, options, data: { rwRuleid: '' },
                onChange: (row, control) => {
                    if (control instanceof HTMLSelectElement) row.dataset.rwKey = control.value;
                },
            },
            { kind: 'input', value: reason, data: { rwReason: '' } },
            { kind: 'input', value: String(weight), data: { rwWeight: '' } },
            { kind: 'button', text: '×', data: { removeRow: '' }, onClick: row => row.remove() },
        ],
    }], true);
}
function createArrayChannelRow(value: string, guildChannels: GuildChannel[]): SectionRowDefinition {
    return {
        kind: 'group',
        templateId: 'generalChannelInputTemplate',
        controls: [
            { kind: 'select', value, options: getChannelSelectOptions(guildChannels), data: { arrayValue: 'channel' } },
            { kind: 'button', text: '×', data: { removeRow: '' }, onClick: row => row.remove() },
        ],
    };
}
function createChannelRowDefinition(
    name: string,
    value: unknown,
    type: 'public' | 'reaction' | 'response',
    guildRoles: APIRole[],
    guildChannels: GuildChannel[],
): SectionRowDefinition {
    const controls: SectionControlDefinition[] = [
        {
            kind: 'input',
            value: name,
            data: { channelName: type },
        },
    ];
    if (type === 'public') {
        controls.push({
            kind: 'select',
            value: String(value ?? ''),
            options: getChannelSelectOptions(guildChannels),
            data: { channelId: type },
        });
    } else if (type === 'reaction') {
        const selectedIds = Array.isArray(value)
            ? value.map(String)
            : String(value ?? '').split(',').map(item => item.trim()).filter(Boolean);
        controls.push({
            kind: 'select',
            options: guildRoles.map(role => ({
                value: role.id,
                label: `@${role.name}`,
                selected: selectedIds.includes(role.id),
                color: roleColorHex(role.colors),
            })),
            data: { channelId: type },
        });
    } else {
        controls.push({
            kind: 'input',
            value: String(value ?? ''),
            data: { channelId: type },
        });
    }
    controls.push({
        kind: 'button',
        text: '×',
        data: { removeRow: '' },
        onClick: row => row.remove(),
    });
    const templateId = type === 'public' ? 'publicChannelInputTemplate'
        : type === 'reaction' ? 'reactionChannelInputTemplate'
            : 'channelInputTemplate';
    return { kind: 'group', templateId, controls };
}
function renderArraySection(container: HTMLElement, items: string[], guildChannels: GuildChannel[]) {
    renderSection(container, (items || []).map(value => createArrayChannelRow(value, guildChannels)));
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
    container.querySelectorAll<HTMLElement>('[data-rw-key]').forEach(row => {
        const select = getRequiredElement<HTMLSelectElement>(row, '[data-rw-ruleid]', 'select');
            const ruleId = select.value;
        const reason = getRequiredElement<HTMLInputElement>(row, '[data-rw-reason]', 'input').value.trim();
        const weight = Number(getRequiredElement<HTMLInputElement>(row, '[data-rw-weight]', 'input').value);
            if (ruleId && reason && !Number.isNaN(weight)) result[ruleId] = { reason, weight };
        });
        return result;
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
    const twitchsettings = includeTwitchSettings ? {
        twitchAutomodSettings: {
            ...getSectionValues(elements.twitchAutomodSection, 'automod'),
            messagereasonsandweights: getMessageReasonsWeightsValues(el('twitchMessageReasonsWeightsSection')),
            stages: getAutomodStageValues(elements.twitchAutomodStagesSection),
        },
    } : {}
    return {
        modChannels, publicChannels, generalchannels, reactions,
        automodsettings: { ...automodThresholds, messagereasonsandweights, automodreasonsandweights },
        ...twitchsettings,
        Stages: getAutomodStageValues(elements.automodStagesSection),
        ...getXpCurveValues(elements.xpSection),
        responses,
        staffroles,
        verifiedRole: verifiedRoleInput.value.trim(),
    };
}
let messageTimer: ReturnType<typeof setTimeout> | null = null;
function showMessage(message: string, colorClass: string) {
    if (messageTimer) clearTimeout(messageTimer);
    const messageBox = cloneTemplateElement('messageBoxTemplate');
    const messageContainer = el('messageBox');
    messageContainer.replaceChildren(messageBox);
    messageBox.textContent = message;
    messageBox.classList.remove('hidden', 'opacity-0');
    messageBox.classList.add(colorClass);
    messageTimer = setTimeout(() => {
        messageTimer = null;
        messageBox.classList.add('opacity-0');
        setTimeout(() => messageBox.remove(), 200);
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

function renderConfigMapSection(container: HTMLElement, data: Record<string, unknown>, type: SectionType, guildRoles: APIRole[], guildChannels: GuildChannel[]) {
    const keys = Object.keys(data);
    if (type === 'automod') {
        const fields = keys.flatMap(key => {
            const definition = automodThresholdDefinitions.find(item => item.key === key);
            return definition ? [{
                kind: 'field' as const,
                label: definition.label,
                value: String(data[key] ?? ''),
                labelData: { automodName: key },
                inputData: { automodValue: key },
            }] : [];
        });
        renderSection(container, fields);
        return;
    }

    const rows = keys.map(key => {
        const value = data[key];
        if (type === 'mod') {
            const label = logChannelDefinitions.find(definition => definition.key === key)?.label || key;
            return {
                kind: 'group' as const,
                templateId: 'logChannelInputTemplate',
                controls: [
                    { kind: 'span' as const, text: label, data: { channelName: key } },
                    { kind: 'select' as const, value: String(value ?? ''), options: getChannelSelectOptions(guildChannels), data: { channelId: key } },
                ],
            };
        }

        return createChannelRowDefinition(key, value, type, guildRoles, guildChannels);
    });
    renderSection(container, rows);
}
function renderReasonsAndWeightsSection(container: HTMLElement, reasonsandweights: Record<string, ReasonWeight> | undefined, ruleOptions: AutomodRule[]) {
    container.replaceChildren();
    Object.entries(reasonsandweights || {}).forEach(([key, obj]) => createReasonWeightInput(container, ruleOptions, key, obj.reason, obj.weight));
}
function getMessageReasonCategories(twitchOnly: boolean) {
    return messageReasonCategories.filter(category => !twitchOnly || ('twitchOnly' in category && category.twitchOnly));
}
function renderMessageReasonsWeightsSection(container: HTMLElement, buttonsContainer: HTMLElement, data: Record<string, ReasonWeight>, twitchOnly = false) {
    const categories = getMessageReasonCategories(twitchOnly);
    container.innerHTML = '';
    const active = new Set(Object.keys(data || {}));

    function addRow(key: string, reason = '', weight = 1) {
        const cat = categories.find(c => c.key === key);
        renderSection(container, [{
            kind: 'group',
            templateId: 'messageReasonWeightInputTemplate',
            data: { mrwKey: key },
            controls: [
                { kind: 'span', text: cat?.label ?? key, data: { mrwLabel: '' } },
                { kind: 'input', value: reason, data: { mrwReason: '' } },
                { kind: 'input', value: String(weight), data: { mrwWeight: '' } },
                {
                    kind: 'button', text: '×', data: { removeMessageReason: '' },
                    onClick: row => {
                        row.remove();
                        active.delete(key);
                        drawButtons();
                    },
                },
            ],
        }], true);
    }

    function drawButtons() {
        const rows: SectionRowDefinition[] = categories
            .filter(category => !active.has(category.key))
            .map(category => ({
                kind: 'group',
                templateId: 'messageReasonAddButtonRowTemplate',
                controls: [{
                    kind: 'button',
                    text: `+ ${category.label}`,
                    data: { addMessageReason: category.key },
                    onClick: () => {
                        active.add(category.key);
                        addRow(category.key);
                        drawButtons();
                    },
                }],
            }));
        renderSection(buttonsContainer, rows);
    }

    categories.forEach(c => { if (active.has(c.key)) addRow(c.key, data[c.key]?.reason || '', data[c.key]?.weight ?? 1); });
    drawButtons();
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
    private saveTimer: ReturnType<typeof setTimeout> | null = null;
    private savingConfig = false;
    private pendingConfigSave = false;
    private lastSavedConfig = '';
    private currentAutomodRules: AutomodRule[] = [];
    private currentGuildRoles: APIRole[] = [];
    private currentGuildChannels: GuildChannel[] = [];
    private staffRoles: APIRole[] = [];
    private guildSummaries: GuildGridSummary[] = [];
    readonly rolePickers: {
        admin: ReturnType<typeof makeRolePicker>;
        mod: ReturnType<typeof makeRolePicker>;
        jr: ReturnType<typeof makeRolePicker>;
        verified: ReturnType<typeof makeRolePicker>;
    };
    readonly embedEditor: EmbedEditor;

    constructor(readonly ui: typeof elements) {
        this.rolePickers = { admin: makeRolePicker(ui.adminRoleInput), mod: makeRolePicker(ui.modRoleInput), jr: makeRolePicker(ui.jrRoleInput), verified: makeRolePicker(ui.verifiedRoleInput), };
        this.embedEditor = new EmbedEditor({ guildSelect: ui.guildSelect }, () => this.currentGuildRoles, () => this.currentGuildChannels, showMessage, populateChannelOptions, roleColorHex,);
    }

    renderGuildGrid() {
        const { guildSelect, guildSelectGrid } = this.ui;
        guildSelectGrid.replaceChildren();
        this.guildSummaries.sort((a, b) => getGuildRoleOrder(a.role) - getGuildRoleOrder(b.role)).forEach(guild => {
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
                    this.renderGuildGrid();
                    guildSelectGrid.querySelector<HTMLButtonElement>(`[data-guild-id="${CSS.escape(guild.guildId)}"]`)?.focus();
                    guildSelect.dispatchEvent(new Event('change', { bubbles: true }));
                });
            }
            guildSelectGrid.appendChild(card);
        });
    }
    async refreshGuildSelect() {
        const { guildSelect, loginBtn, connectTwitchBtn, authStatus, logoutBtn, guildSelectGrid } = this.ui;
        const selectedGuildId = guildSelect.value;
        if (new URLSearchParams(location.search).get('twitch') === 'connected') {
            showMessage('Twitch module connected.', 'bg-green-500');
            history.replaceState({}, document.title, location.pathname);
        }
        let auth: AuthMeResponse;
        try {
            const response = await fetch('/api/auth/me', { credentials: 'include' });
            if (!response.ok) throw new Error(`Authentication request failed (${response.status}).`);
            const payload: unknown = await response.json();
            auth = parseAuthMeResponse(payload);
        } catch (error) {
            showMessage(`Could not reach the config API: ${errMsg(error)}`, 'bg-red-500');
            return;
        }

        const placeholder = getRequiredElement<HTMLOptionElement>(guildSelect, 'option[value=""]', 'option');
        guildSelect.replaceChildren(placeholder.cloneNode(true));
        this.guildSummaries = auth.guilds ?? [];
        connectTwitchBtn.dataset.connected = String(auth.twitchConnected === true);
        connectTwitchBtn.textContent = auth.twitchConnected ? 'Unlink Twitch Chat Module' : 'Link Twitch Chat Module';
        if (auth.user) {
            setDiscordUserAvatar(auth.user);
            guildSelectGrid.classList.remove('hidden');
            loginBtn.classList.add('hidden');
            logoutBtn.classList.remove('hidden');
            connectTwitchBtn.classList.remove('hidden');
            authStatus.textContent = auth.user.username;
        } else {
            setDiscordUserAvatar();
            guildSelectGrid.classList.add('hidden');
            loginBtn.classList.remove('hidden');
            connectTwitchBtn.classList.add('hidden');
            logoutBtn.classList.add('hidden');
            authStatus.textContent = 'Not logged in';
            return;
        }

        if (this.guildSummaries.length === 0) {
            this.renderGuildGrid();
            await this.loadSelectedGuild(null);
            return;
        }

        this.guildSummaries
            .sort((a, b) => getGuildRoleOrder(a.role) - getGuildRoleOrder(b.role))
            .filter(guild => guild.hasConfig && guild.role !== 'invite')
            .forEach(guild => {
                const option = document.createElement('option');
                option.value = guild.guildId;
                option.textContent = `${guild.name ?? 'Unknown guild'} (${guild.role})`;
                guildSelect.appendChild(option);
            });
        const selectedGuild = this.guildSummaries.find(entry =>
            entry.guildId === selectedGuildId && entry.hasConfig && entry.role !== 'invite');
        guildSelect.value = selectedGuild ? selectedGuildId : '';
        this.renderGuildGrid();
        await this.loadSelectedGuild(guildSelect.value || null);
    }
    async loadSelectedGuild(guildId: string | null = null) {
        this.cancelScheduledSave();
        const { channelsContainer, adminRoleInput, modRoleInput, jrRoleInput, verifiedRoleInput, connectTwitchBtn } = this.ui;
        const buttonColumnText = el('buttoncolumnMessage');
        setTwitchSettingsAvailability(false);
        if (!guildId) {
            connectTwitchBtn.classList.add('hidden');
            this.currentGuildChannels = [];
            this.currentGuildRoles = [];
            this.currentAutomodRules = [];
            buttonColumnText.textContent = 'Please select a guild or invite the bot';
            channelsContainer.classList.add('hidden')
            return;
        }

        const guildconfig = this.guildSummaries.find(entry => entry.guildId == guildId);
        if (!guildconfig || !guildconfig.hasConfig || guildconfig.role === 'invite') {
            showMessage(`Guild ${guildId} is no longer available. Refresh and try again.`, 'bg-red-500');
            return;
        }
        const isOwner = guildconfig.role === 'owner';
        setTwitchSettingsAvailability(false, isOwner);


        connectTwitchBtn.classList.toggle('hidden', !isOwner);
        channelsContainer.classList.remove('hidden')
        buttonColumnText.textContent = '';
        try {
            const res = await fetch(`/api/${encodeURIComponent(guildId)}`, { method: 'GET', credentials: 'include', cache: 'no-store' });
            if (!res.ok) throw new Error(`Failed to load guild ${guildId} (${res.status})`);
            const payload: unknown = await res.json();
            assertGuildConfigDoc(payload);
            const doc = payload;
            setTwitchSettingsAvailability(doc.twitchConnected === true, isOwner);
            this.currentAutomodRules = doc.rules
            this.currentGuildChannels = doc.guildChannels;
            this.staffRoles = doc.staffRoles
            this.currentGuildRoles = doc.guildRoles;
            this.rolePickers.verified.setRoles(doc.guildRoles.filter(role => !role.managed && role.id !== guildId));
            this.rolePickers.admin.setRoles(this.staffRoles);
            this.rolePickers.mod.setRoles(this.staffRoles);
            this.rolePickers.jr.setRoles(this.staffRoles);
            this.renderConfig(doc);
            adminRoleInput.value = doc.staffroles[0] ?? '';
            modRoleInput.value = doc.staffroles[1] ?? '';
            jrRoleInput.value = doc.staffroles[2] ?? '';
            verifiedRoleInput.value = doc.verifiedRole;
        } catch (error) {
            showMessage(`Failed to load config: ${errMsg(error)}`, 'bg-red-500');
        }
    }
    private cancelScheduledSave() {
        if (this.saveTimer) clearTimeout(this.saveTimer);
        this.saveTimer = null;
        this.pendingConfigSave = false;
    }
    private scheduleConfigSave() {
        if (!this.ui.guildSelect.value) return;
        if (this.saveTimer) clearTimeout(this.saveTimer);
        this.saveTimer = setTimeout(() => {
            this.saveTimer = null;
            void this.saveConfig();
        }, 1000);
    }

    private async saveConfig(force = false) {
        if (this.savingConfig) { this.pendingConfigSave = true; return; }
        const { ui } = this;
        const guildId = ui.guildSelect.value;
        const includeTwitchSettings = ui.connectTwitchBtn.dataset.connected === 'true';
        if (!hasValidAutomodThresholds(ui.automodSection)
            || (includeTwitchSettings && !hasValidAutomodThresholds(ui.twitchAutomodSection))) {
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
        const snapshot = JSON.stringify({ guildId, config });
        if (!force && snapshot === this.lastSavedConfig) return;
        this.savingConfig = true;
        try {
            const res = await fetch(`/api/${encodeURIComponent(guildId)}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify(config),
            });
            if (!res.ok) {
                const body = await res.json().catch(() => ({}));
                throw new Error(body.error || `Failed to save guild ${guildId} (${res.status})`);
            }
            this.lastSavedConfig = snapshot;
            showMessage('Changes saved to database.', 'bg-green-500');
        } catch (error) {
            showMessage(`Save failed: ${errMsg(error)}`, 'bg-red-500');
        } finally {
            this.savingConfig = false;
            if (this.pendingConfigSave) {
                this.pendingConfigSave = false;
                await this.saveConfig();
            }
        }
    }

    renderConfig(config: GuildConfigDoc) {
        const { ui } = this;
        renderConfigMapSection(ui.modChannelsSection, config.modChannels || {}, 'mod', this.currentGuildRoles, this.currentGuildChannels);
        renderConfigMapSection(ui.publicChannelsSection, config.publicChannels || {}, 'public', this.currentGuildRoles, this.currentGuildChannels);
        renderConfigMapSection(ui.reactionsSection, config.reactions || {}, 'reaction', this.currentGuildRoles, this.currentGuildChannels);
        renderConfigMapSection(ui.Responses, config.responses || {}, 'response', this.currentGuildRoles, this.currentGuildChannels);
        const { messagereasonsandweights, automodreasonsandweights } = config.automodsettings;
        renderConfigMapSection(ui.automodSection, config.automodsettings, 'automod', this.currentGuildRoles, this.currentGuildChannels);
        const discordStages = config.Stages;
        ui.automodStagesSection.innerHTML = '';
        discordStages.forEach(stage => createAutomodStageInput(ui.automodStagesSection, stage));
        renderMessageReasonsWeightsSection(ui.messageReasonsWeightsSection, el('addMessageReasonButtons'), messagereasonsandweights);
        renderReasonsAndWeightsSection(ui.reasonsWeightsSection, automodreasonsandweights, this.currentAutomodRules);
        renderArraySection(ui.GeneralChannelsSection, config.generalchannels || [], this.currentGuildChannels);
        this.embedEditor.render(el('embedContentSection'), config.messageConfigs || {});
        const twitchSettings = config.twitchAutomodSettings ?? null;
        if (config.twitchConnected && twitchSettings) {
            renderConfigMapSection(ui.twitchAutomodSection, twitchSettings, 'automod', this.currentGuildRoles, this.currentGuildChannels);
            const twitchStages = twitchSettings.stages;
            ui.twitchAutomodStagesSection.innerHTML = '';
            twitchStages.forEach(stage => createAutomodStageInput(ui.twitchAutomodStagesSection, stage));
            renderXpCurveSection(ui.xpSection, config);
            const twitchMessageReasons = Object.fromEntries(Object.entries(twitchSettings.messagereasonsandweights ?? {}),);
            renderMessageReasonsWeightsSection(el('twitchMessageReasonsWeightsSection'), el('twitchAddMessageReasonButtons'), twitchMessageReasons, true,);
        }
    }

    async initialize() {
        const { ui } = this;
        ui.guildSelect.addEventListener('change', async () => { await this.loadSelectedGuild(ui.guildSelect.value || null); });
        const isEmbedEditorEvent = (event: Event) => event.target instanceof Element && Boolean(event.target.closest('#embedContent'));
        ui.channelsContainer.addEventListener('input', event => { if (!isEmbedEditorEvent(event)) this.scheduleConfigSave(); });
        ui.channelsContainer.addEventListener('change', event => { if (!isEmbedEditorEvent(event)) this.scheduleConfigSave(); });
        ui.channelsContainer.addEventListener('click', event => {
            if (isEmbedEditorEvent(event) || !(event.target instanceof Element)) return;
            const button = event.target.closest('button');
            if (button?.matches('.add-btn, .remove-btn')) this.scheduleConfigSave();
        });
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
            const { loginBtn, channelsContainer } = ui;
            setDiscordUserAvatar();
            loginBtn.classList.remove('hidden');
            ui.logoutBtn.classList.add('hidden');
            channelsContainer.classList.add('hidden');
            ui.authStatus.textContent = 'Not logged in';
            ui.guildSelect.value = '';
            await this.refreshGuildSelect();
        });
        el<HTMLButtonElement>('addPublicChannelBtn').addEventListener('click', () => {
            renderSection(ui.publicChannelsSection, [
                createChannelRowDefinition('', '', 'public', this.currentGuildRoles, this.currentGuildChannels),
            ], true);
        });
        el<HTMLButtonElement>('addMediaBtn').addEventListener('click', () => {
            renderSection(ui.GeneralChannelsSection, [createArrayChannelRow('', this.currentGuildChannels)], true);
        });
        el<HTMLButtonElement>('addReactionBtn').addEventListener('click', () => {
            renderSection(ui.reactionsSection, [
                createChannelRowDefinition('', '', 'reaction', this.currentGuildRoles, this.currentGuildChannels),
            ], true);
        });
        el<HTMLButtonElement>('addStringBtn').addEventListener('click', () => {
            renderSection(ui.Responses, [
                createChannelRowDefinition('', '', 'response', this.currentGuildRoles, this.currentGuildChannels),
            ], true);
        });
        el<HTMLButtonElement>('addReasonWeightBtn').addEventListener('click', () => createReasonWeightInput(ui.reasonsWeightsSection, this.currentAutomodRules, '', '', 1));
        el<HTMLButtonElement>('addAutomodStageBtn').addEventListener('click', () => createAutomodStageInput(ui.automodStagesSection, { label: '', minutes: 0 }));
        el<HTMLButtonElement>('addTwitchAutomodStageBtn').addEventListener('click', () => createAutomodStageInput(ui.twitchAutomodStagesSection, { label: '', minutes: 0 }));
        initTabs();
        initSubtabs();
        initSettingsTabs();
        await this.refreshGuildSelect();
    }
}
const configurator = new ConfiguratorController(elements);
await configurator.initialize();