import type { AutomodRule, AutomodSettings, GuildChannel, GuildConfigDoc, GuildGridSummary, PunishmentStage, ReasonWeight, SectionType, SectionValue, XpCurveSettings } from './controller.types';
import { EmbedEditor } from './embedEditor';
import { automodThresholdDefinitions, guildRoleOrder, logChannelDefinitions, messageReasonCategories, xpCurveFieldDefinitions } from './configurationData';
import { type APIRole, type APIRoleColors, type APIUser } from 'discord-api-types/v10';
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
function createFieldInput(labelText: string) {
    const row = cloneTemplateElement('fieldInputTemplate');
    const label = row.querySelector<HTMLElement>('[data-field-label]');
    const input = row.querySelector<HTMLInputElement>('[data-field-input]');
    if (!label || !input) throw new Error('Invalid field input template.');
    label.textContent = labelText;
    input.setAttribute('aria-label', labelText);
    return { row, label, input };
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
    saveConfigBtn: el<HTMLButtonElement>('saveConfigBtn'),
    deleteConfigBtn: el<HTMLButtonElement>('deleteConfigBtn'),
    messageBox: el('messageBox'),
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
    moduleLinkNotice.textContent = isOwner
        ? 'Link the Twitch module first before configuring settings.'
        : 'Only the guild owner can link the Twitch module before configuring settings.';
    moduleLinkNotice.classList.toggle('hidden', isConnected);
    autoModSettings.classList.toggle('hidden', !isConnected);
    elements.connectTwitchBtn.textContent = isConnected ? 'Unlink Twitch Chat Module' : 'Link Twitch Chat Module';
    elements.connectTwitchBtn.dataset.connected = String(isConnected);
}
function setDiscordUserAvatar(user?: APIUser) {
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
    container.replaceChildren(...xpCurveFieldDefinitions.map(definition => {
        const { row, input } = createFieldInput(definition.label);
        input.type = 'number';
        input.dataset.xpField = definition.key;
        input.dataset.xpFallback = String(definition.fallback);
        input.step = 'any';
        if (definition.min !== undefined) input.min = String(definition.min);
        const value = settings[definition.key];
        input.value = String(definition.key === 'roundToNearest' && (!value || value <= 0)
            ? definition.fallback
            : value ?? definition.fallback);
        return row;
    }));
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

    container.querySelectorAll<HTMLElement>('div, label').forEach(row => {
        const nameElement = row.matches(nameSelector) ? row : row.querySelector<HTMLElement>(nameSelector);
        const valueElement = row.querySelector<HTMLInputElement | HTMLSelectElement>(valueSelector);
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
function createChannelInput(container: HTMLElement, name: string, value: string | string[], type: SectionType, guildRoles: APIRole[], guildChannels: GuildChannel[]) {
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
        modChannels, publicChannels, generalchannels, reactions,
        automodsettings: { ...automodThresholds, messagereasonsandweights, automodreasonsandweights },
        ...(includeTwitchSettings ? {
            twitchAutomodSettings: {
                ...getSectionValues(elements.twitchAutomodSection, 'automod'),
                messagereasonsandweights: getMessageReasonsWeightsValues(el('twitchMessageReasonsWeightsSection')),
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
    const { deleteConfigBtn, saveConfigBtn, channelsContainer, adminRoleInput, modRoleInput, jrRoleInput, connectTwitchBtn } = controller.ui;
    const buttonColumnText = el('buttoncolumnMessage');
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
    const { messagereasonsandweights = {}, automodreasonsandweights, ...automodThresholds } = config.automodsettings ?? ({} as AutomodSettings);
    const twitchSettings = config.twitchAutomodSettings ?? {};
    const twitchThresholds = {
        Duplicatespamthreshold: twitchSettings.Duplicatespamthreshold ?? 3,
        spamthreshold: twitchSettings.spamthreshold ?? 4,
        capsthreshold: twitchSettings.capsthreshold ?? 0.7,
    };
    renderSection(ui.automodSection, { Duplicatespamthreshold: 3, spamthreshold: 4, capsthreshold: 0.7, mediathreshold: 1, messagethreshold: 10, ...automodThresholds, }, 'automod', controller.currentGuildRoles, controller.currentGuildChannels);
    renderSection(ui.twitchAutomodSection, twitchThresholds, 'automod', controller.currentGuildRoles, controller.currentGuildChannels);
    const discordStages = config.Stages?.length ? config.Stages : [{ label: 'Warning', minutes: 0 }];
    ui.automodStagesSection.innerHTML = '';
    discordStages.forEach(stage => createAutomodStageInput(ui.automodStagesSection, stage));
    const twitchStages = twitchSettings.stages?.length ? twitchSettings.stages : [{ label: 'Warning', minutes: 0 }];
    ui.twitchAutomodStagesSection.innerHTML = '';
    twitchStages.forEach(stage => createAutomodStageInput(ui.twitchAutomodStagesSection, stage));
    renderXpCurveSection(ui.xpSection, config);
    const twitchMessageReasons = Object.fromEntries(Object.entries(twitchSettings.messagereasonsandweights ?? {}),);
    renderMessageReasonsWeightsSection(ui.messageReasonsWeightsSection, el('addMessageReasonButtons'), messagereasonsandweights,);
    renderMessageReasonsWeightsSection(el('twitchMessageReasonsWeightsSection'), el('twitchAddMessageReasonButtons'), twitchMessageReasons, true,);
    renderReasonsAndWeightsSection(ui.reasonsWeightsSection, automodreasonsandweights, controller.currentAutomodRules);
    renderArraySection(ui.GeneralChannelsSection, config.generalchannels || [], controller.currentGuildChannels);
    controller.embedEditor.render(el('embedContentSection'), config.messageConfigs || {});
}
function renderSection(container: HTMLElement, data: Record<string, unknown>, type: SectionType, guildRoles: APIRole[], guildChannels: GuildChannel[]) {
    container.innerHTML = '';
    for (const key in data) {
        if (!Object.hasOwnProperty.call(data, key)) continue;
        if (type === 'mod') {
            const row = cloneTemplateElement('logChannelInputTemplate');
            const nameElement = row.querySelector<HTMLElement>('[data-channel-name]');
            const channelSelect = row.querySelector<HTMLSelectElement>('[data-channel-id]');
            if (!nameElement || !channelSelect) throw new Error('Invalid log channel row template.');
            const label = logChannelDefinitions.find(definition => definition.key === key)?.label!;
            nameElement.textContent = label;
            nameElement.dataset.channelName = key;
            channelSelect.dataset.channelId = key;
            populateChannelOptions(channelSelect, String(data[key] ?? ''), guildChannels);
            container.appendChild(row);
        } else if (type === 'automod') {
            const thresholdDefinition = automodThresholdDefinitions.find(definition => definition.key === key);
            if (thresholdDefinition) {
                const { row, label, input } = createFieldInput(thresholdDefinition.label);
                input.type = 'number';
                input.required = true;
                label.dataset.automodName = key;
                input.dataset.automodValue = '';
                if (thresholdDefinition.min !== undefined) input.min = String(thresholdDefinition.min);
                if ('max' in thresholdDefinition) input.max = String(thresholdDefinition.max);
                input.step = thresholdDefinition.step;
                input.value = String(data[key] ?? '');
                container.appendChild(row);
            }
        } else {
            createChannelInput(container, key, data[key] as string | string[], type, guildRoles, guildChannels);
        }
    }
}
function renderReasonsAndWeightsSection(container: HTMLElement, reasonsandweights: Record<string, ReasonWeight> | undefined, ruleOptions: AutomodRule[]) {
    container.innerHTML = '';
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
        const row = cloneTemplateElement('messageReasonWeightInputTemplate');
        const label = row.querySelector<HTMLElement>('[data-mrw-label]');
        const reasonInput = row.querySelector<HTMLInputElement>('[data-mrw-reason]');
        const weightInput = row.querySelector<HTMLInputElement>('[data-mrw-weight]');
        const removeButton = row.querySelector<HTMLButtonElement>('[data-remove-message-reason]');
        if (!label || !reasonInput || !weightInput || !removeButton) throw new Error('Invalid message reason weight input template.');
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
        this.embedEditor = new EmbedEditor(
            { guildSelect: ui.guildSelect },
            () => this.currentGuildRoles,
            () => this.currentGuildChannels,
            showMessage,
            populateChannelOptions,
            roleColorHex,
        );
    }

    renderGuildGrid() { renderGuildGrid(this); }
    async refreshGuildSelect() { await refreshGuildSelect(this); }
    async loadSelectedGuild(guildId: string | null = null) { this.cancelScheduledSave(); await loadSelectedGuild(this, guildId); }
    private cancelScheduledSave() {
        if (this.saveTimer) clearTimeout(this.saveTimer);
        this.saveTimer = null;
        this.pendingConfigSave = false;
    }
    private scheduleConfigSave() {
        if (!this.ui.guildSelect.value || this.ui.saveConfigBtn.disabled || this.ui.saveConfigBtn.classList.contains('hidden')) return;
        if (this.saveTimer) clearTimeout(this.saveTimer);
        this.saveTimer = setTimeout(() => {
            this.saveTimer = null;
            void this.saveConfig();
        }, 1000);
    }

    private async saveConfig(force = false) {
        if (this.savingConfig) {
            this.pendingConfigSave = true;
            return;
        }

        const { ui } = this;
        const guildId = ui.guildSelect.value;
        if (!guildId || ui.saveConfigBtn.disabled) return;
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

    renderConfig(config: GuildConfigDoc) { renderConfig(this, config); }

    async initialize() {
        const { ui } = this;
        ui.guildSelect.addEventListener('change', async () => { await this.loadSelectedGuild(ui.guildSelect.value || null); });
        const isEmbedEditorEvent = (event: Event) =>
            event.target instanceof Element && Boolean(event.target.closest('#embedContent'));
        ui.channelsContainer.addEventListener('input', event => {
            if (!isEmbedEditorEvent(event)) this.scheduleConfigSave();
        });
        ui.channelsContainer.addEventListener('change', event => {
            if (!isEmbedEditorEvent(event)) this.scheduleConfigSave();
        });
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
        el<HTMLButtonElement>('addPublicChannelBtn').addEventListener('click', () => createChannelInput(ui.publicChannelsSection, '', '', 'public', this.currentGuildRoles, this.currentGuildChannels,));
        el<HTMLButtonElement>('addMediaBtn').addEventListener('click', () => { ui.GeneralChannelsSection.appendChild(createArrayChannelInput('', this.currentGuildChannels)); });
        el<HTMLButtonElement>('addReactionBtn').addEventListener('click', () => createChannelInput(ui.reactionsSection, '', '', 'reaction', this.currentGuildRoles, this.currentGuildChannels));
        el<HTMLButtonElement>('addStringBtn').addEventListener('click', () => createChannelInput(ui.Responses, '', '', 'response', this.currentGuildRoles, this.currentGuildChannels));
        el<HTMLButtonElement>('addReasonWeightBtn').addEventListener('click', () => createReasonWeightInput(ui.reasonsWeightsSection, this.currentAutomodRules, '', '', 1));
        el<HTMLButtonElement>('addAutomodStageBtn').addEventListener('click', () => createAutomodStageInput(ui.automodStagesSection, { label: '', minutes: 0 }));
        el<HTMLButtonElement>('addTwitchAutomodStageBtn').addEventListener('click', () => createAutomodStageInput(ui.twitchAutomodStagesSection, { label: '', minutes: 0 }));
        ui.saveConfigBtn.addEventListener('click', () => { void this.saveConfig(true); });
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