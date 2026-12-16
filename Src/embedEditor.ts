import type { GuildChannel, MessageConfig, ReactionRole, V2ApiComponent, V2ComponentDef, V2ContainerChild, V2Kind } from './controller.types';
import { type APIEmbed, type APIEmbedField, type APIRole, type APIRoleColors, type APITextDisplayComponent, type APIThumbnailComponent, ComponentType } from 'discord-api-types/v10';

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
function setDisabledState(element: HTMLButtonElement | HTMLSelectElement, isDisabled: boolean) {
    element.disabled = isDisabled;
    element.classList.toggle('cursor-not-allowed', isDisabled);
    element.classList.toggle('opacity-50', isDisabled);
}
const errMsg = (error: unknown) => error instanceof Error ? error.message : String(error);

export class EmbedEditor {
    messageConfigsDraft: Record<string, MessageConfig> = {};
    readonly v2FileUploads = new Map<string, File>();
    activeEmbedKey = '';

    constructor(
        readonly ui: { guildSelect: HTMLSelectElement },
        private readonly getGuildRoles: () => APIRole[],
        private readonly getGuildChannels: () => GuildChannel[],
        private readonly notify: (message: string, colorClass: string) => void,
        private readonly populateChannels: (select: HTMLSelectElement, selectedId: string, guildChannels: GuildChannel[]) => void,
        private readonly getRoleColor: (colorInt: APIRoleColors) => string,
    ) { }

    get guildRoles(): APIRole[] {
        return this.getGuildRoles();
    }

    get guildChannels(): GuildChannel[] {
        return this.getGuildChannels();
    }

    showMessage(message: string, colorClass: string) { this.notify(message, colorClass); }
    roleColorHex(colorInt: APIRoleColors) { return this.getRoleColor(colorInt); }
    populateEmbedChannelOptions(select: HTMLSelectElement, selectedId: string) {
        const guildChannels = this.guildChannels;
        this.populateChannels(select, selectedId, guildChannels);
        if (!selectedId || guildChannels.some(channel => channel.id === selectedId)) return;
        const option = document.createElement('option');
        option.value = selectedId;
        option.textContent = `Unavailable channel (${selectedId})`;
        option.selected = true;
        select.insertBefore(option, select.children[1] ?? null);
    }

    queueEmbedUpload(file: File): File {
        const extension = file.name.match(/\.[a-z0-9]{1,10}$/i)?.[0] || '';
        const upload = new File([file], `embed-${crypto.randomUUID()}${extension}`, { type: file.type });
        this.v2FileUploads.set(`${this.activeEmbedKey}\0${upload.name}`, upload);
        return upload;
    }

    queueImageUpload(file: File): File | null {
        if (!file.type.startsWith('image/')) {
            this.showMessage('Choose an image file.', 'bg-yellow-500');
            return null;
        }
        return this.queueEmbedUpload(file);
    }

    render(container: HTMLElement, messageConfigs: Record<string, MessageConfig>) {
        this.messageConfigsDraft = structuredClone(messageConfigs || {});
        const keys = Object.keys(this.messageConfigsDraft);
        this.activeEmbedKey = keys.includes(this.activeEmbedKey) ? this.activeEmbedKey : (keys[0] || '');
        this.renderEmbedSection(container);
    }

    private addEmbedFieldRow(list: HTMLElement, field: APIEmbedField = { name: '', value: '', inline: false }) {
        if (list.children.length >= 25) {
            this.showMessage('Discord embeds allow a maximum of 25 fields.', 'bg-yellow-500');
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
    private syncActiveEmbedFromForm(formContainer: HTMLFormElement) {
        if (!this.activeEmbedKey) return;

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
        const existing: MessageConfig = this.messageConfigsDraft[this.activeEmbedKey] || { channelid: '', format: 'v1' };
        this.messageConfigsDraft[this.activeEmbedKey] = { ...existing, channelid, embeds: [embed], ...reactionsPatch, format: 'v1' };
    }
    private rerender(formContainer: HTMLElement) {
        const root = formContainer.querySelector<HTMLElement>('#v2TreeRoot')!;
        root.replaceChildren();
        const tree = this.messageConfigsDraft[this.activeEmbedKey]!.components || [];
        const commit = (nextTree: V2ApiComponent[]) => {
            this.messageConfigsDraft[this.activeEmbedKey] = { ...this.messageConfigsDraft[this.activeEmbedKey], components: nextTree, format: 'v2' };
        };
        tree.forEach((node, index) => root.appendChild(this.renderNode(node, () => tree.splice(index, 1), tree, commit, formContainer)));
        const rootButtons = formContainer.querySelector('#v2RootAddButtons')!;
        const rootOptions = document.getElementById('v2RootKindOptions');
        if (!(rootOptions instanceof HTMLTemplateElement)) throw new Error('Missing Components V2 root options.');
        rootButtons.replaceChildren(rootOptions.content.cloneNode(true));
        rootButtons.querySelectorAll<HTMLButtonElement>('[data-v2-root-kind]').forEach(button => {
            const kind = button.dataset.v2RootKind;
            if (!kind || !isV2Kind(kind)) return;
            button.addEventListener('click', () => { tree.push(createV2ApiComponent(kind)); commit(tree); this.rerender(formContainer); });
        });
    }
    private renderNode(node: V2ApiComponent, removeNode: () => void, rootTree: V2ApiComponent[], commit: (tree: V2ApiComponent[]) => void, formContainer: HTMLElement): HTMLElement {
        const kind = getV2KindForComponentType(node.type);
        if (!kind) throw new Error(`Unsupported Components V2 component type "${node.type}".`);
        const def = getV2ComponentDef(kind);
        const template = getV2ComponentTemplate(kind);
        const wrap = cloneTemplateElement('v2NodeTemplate');
        const label = wrap.querySelector<HTMLElement>('[data-v2-node-label]');
        const removeBtn = wrap.querySelector<HTMLButtonElement>('[data-v2-node-remove]');
        const fieldsContainer = wrap.querySelector<HTMLElement>('[data-v2-node-fields]');
        if (!label || !removeBtn || !fieldsContainer) throw new Error('Invalid Components V2 node template.');
        label.textContent = def.label;
        removeBtn.addEventListener('click', () => { removeNode(); commit(rootTree); this.rerender(formContainer); });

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
                        const upload = this.queueImageUpload(selected);
                        if (!upload) return;
                        const url = `attachment://${upload.name}`;
                        updateField(url);
                        control.value = url;
                    });
                }
                target.appendChild(fieldWrap);
            });
        };
        renderFields(node, fieldsContainer);

        if (node.type === ComponentType.File) {
            const uploadWrap = wrap.querySelector<HTMLElement>('[data-v2-node-file-upload]');
            const fileLabel = wrap.querySelector<HTMLElement>('[data-v2-file-label]');
            const fileInput = wrap.querySelector<HTMLInputElement>('[data-v2-file-input]');
            const selectedName = wrap.querySelector<HTMLElement>('[data-v2-file-name]');
            if (!uploadWrap || !fileLabel || !fileInput || !selectedName) {
                throw new Error('Invalid Components V2 file upload template.');
            }
            uploadWrap.classList.remove('hidden');
            fileLabel.textContent = template.dataset.v2FileUploadLabel || 'Upload file';
            selectedName.textContent = node.file.url.replace(/^attachment:\/\//, '');
            fileInput.addEventListener('change', () => {
                const file = fileInput.files?.[0];
                if (!file) return;
                const upload = this.queueEmbedUpload(file);
                node.file.url = `attachment://${upload.name}`;
                selectedName.textContent = upload.name;
                commit(rootTree);
            });
        }

        if (def.list === 'media') {
            const listWrap = wrap.querySelector<HTMLElement>('[data-v2-node-media-list]');
            const addEntry = wrap.querySelector<HTMLButtonElement>('[data-v2-node-add-media]');
            const mediaItemTemplate = template.querySelector<HTMLTemplateElement>('template[data-v2-media-item]');
            if (!listWrap || !addEntry || !mediaItemTemplate) throw new Error('Missing Components V2 media gallery template.');
            if (node.type !== ComponentType.MediaGallery) throw new Error('Media list metadata requires a media gallery.');
            listWrap.classList.remove('hidden');
            addEntry.classList.remove('hidden');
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
                    const upload = this.queueImageUpload(selected);
                    if (!upload) return;
                    entry.media.url = `attachment://${upload.name}`;
                    mediaUrl.value = entry.media.url;
                    commit(rootTree);
                });
                const remove = row.querySelector<HTMLButtonElement>('[data-v2-remove-media]')!;
                remove.addEventListener('click', () => {
                    node.items.splice(entryIndex, 1);
                    commit(rootTree); this.rerender(formContainer);
                });
                listWrap.appendChild(row);
            });
            addEntry.textContent = `+ ${template.querySelector('[data-v2-add-media]')?.textContent?.trim() || 'Add Media'}`;
            addEntry.addEventListener('click', () => {
                if (node.type !== ComponentType.MediaGallery) throw new Error('Media list metadata requires a media gallery.');
                node.items.push({ media: { url: '' } });
                commit(rootTree); this.rerender(formContainer);
            });
        }

        if (def.hasAccessory) {
            const accessoryTemplate = template.querySelector<HTMLSelectElement>('[data-v2-accessory-kind]');
            if (!accessoryTemplate) throw new Error('Missing section accessory options.');
            if (node.type !== ComponentType.Section) throw new Error('Accessory metadata requires a section.');
            const accessoryArea = wrap.querySelector<HTMLElement>('[data-v2-node-accessory]');
            const accessoryFields = wrap.querySelector<HTMLElement>('[data-v2-node-accessory-fields]');
            if (!accessoryArea || !accessoryFields) throw new Error('Invalid Components V2 accessory template.');
            accessoryArea.classList.remove('hidden');
            const accessoryType = accessoryTemplate.cloneNode(true) as HTMLSelectElement;
            accessoryType.value = getV2KindForComponentType(node.accessory.type) || '';
            accessoryType.addEventListener('change', () => {
                if (isV2Kind(accessoryType.value) && def.accessoryKinds?.includes(accessoryType.value)) {
                    const accessory = createV2ApiComponent(accessoryType.value);
                    if (accessory.type !== ComponentType.Thumbnail) throw new Error('Sections only support thumbnail accessories.');
                    node.accessory = accessory;
                } else node.accessory = emptyV2Thumbnail();
                commit(rootTree); this.rerender(formContainer);
            });
            accessoryArea.insertBefore(accessoryType, accessoryFields);
            renderFields(node.accessory, accessoryFields);
        }

        if (def.canContain.length) {
            const childrenWrap = wrap.querySelector<HTMLElement>('[data-v2-node-children]');
            const addChildButtons = wrap.querySelector<HTMLElement>('[data-v2-node-add-children]');
            if (!childrenWrap || !addChildButtons) throw new Error('Invalid Components V2 child template.');
            childrenWrap.classList.remove('hidden');
            if (node.type !== ComponentType.Container && node.type !== ComponentType.Section) {
                throw new Error('Child metadata requires a container or section.');
            }
            const children = node.components;
            children.forEach((child, i) => {
                childrenWrap.appendChild(this.renderNode(child, () => children.splice(i, 1), rootTree, commit, formContainer));
            });

            const atLimit = !!def.maxChildren && children.length >= def.maxChildren;
            if (!atLimit) {
                addChildButtons.classList.remove('hidden');
                template.querySelectorAll<HTMLElement>('[data-v2-child-kind]').forEach(childOption => {
                    const kind = childOption.dataset.v2ChildKind;
                    if (!kind || !isV2Kind(kind)) return;
                    const btn = createV2AddButton(`+ ${childOption.dataset.v2ChildLabel || getV2ComponentDef(kind).label}`);
                    btn.addEventListener('click', () => {
                        const child = createV2ApiComponent(kind);
                        if (node.type === ComponentType.Container) node.components.push(asV2ContainerChild(child));
                        else if (node.type === ComponentType.Section && child.type === ComponentType.TextDisplay) node.components.push(child);
                        else throw new Error('This component cannot be placed inside this parent.');
                        commit(rootTree); this.rerender(formContainer);
                    });
                    addChildButtons.appendChild(btn);
                });
            }
        }

        return wrap;
    }
    private renderEmbedForm(container: HTMLElement) {
        const formContainer = container.querySelector('#embedFormFields') as HTMLFormElement;
        if (!this.activeEmbedKey || !this.messageConfigsDraft[this.activeEmbedKey]) { formContainer.innerHTML = ''; return; }
        if (this.messageConfigsDraft[this.activeEmbedKey]!.format === 'v2') {
            const components = this.messageConfigsDraft[this.activeEmbedKey]!.components || [];
            if (hasUnsupportedV2Components(components)) {
                this.showMessage('This V2 message contains unsupported interactive components. They will be omitted if you save it.', 'bg-yellow-500');
            }
            const tree = sanitizeV2Components(components);
            this.messageConfigsDraft[this.activeEmbedKey] = { ...this.messageConfigsDraft[this.activeEmbedKey], components: tree, format: 'v2' };
            formContainer.replaceChildren(cloneTemplateElement('v2EmbedFormTemplate'));
            const channelSelect = formContainer.querySelector<HTMLSelectElement>('[data-embed-field="channelid"]');
            if (!channelSelect) throw new Error('Missing channel selector in V2 embed form.');
            this.populateEmbedChannelOptions(channelSelect, this.messageConfigsDraft[this.activeEmbedKey]!.channelid || '');
            channelSelect.addEventListener('change', (e) => {
                this.messageConfigsDraft[this.activeEmbedKey] = { ...this.messageConfigsDraft[this.activeEmbedKey], channelid: (e.target as HTMLSelectElement).value.trim(), format: 'v2' };
            });
            this.rerender(container);
            return;
        }
        const activeConfig = this.messageConfigsDraft[this.activeEmbedKey]!;
        this.messageConfigsDraft[this.activeEmbedKey] = { ...activeConfig, components: [] };
        const embed = this.messageConfigsDraft[this.activeEmbedKey]!.embeds?.[0] || blankEmbed();
        formContainer.replaceChildren(cloneTemplateElement('standardEmbedFormTemplate'));
        const channelSelect = formContainer.querySelector<HTMLSelectElement>('[data-embed-field="channelid"]');
        if (!channelSelect) throw new Error('Missing channel selector in embed form.');
        this.populateEmbedChannelOptions(channelSelect, this.messageConfigsDraft[this.activeEmbedKey]!.channelid || '');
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
                    ? !!this.messageConfigsDraft[this.activeEmbedKey]!.reactions?.length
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
                this.syncActiveEmbedFromForm(formContainer);
                drawButtons();
            });
            group.appendChild(removeButton);
        });

        const fieldsGroup = optionalGroups.find(group => group.dataset.optionalField === 'fields');
        if (fieldsGroup) {
            const list = fieldsGroup.querySelector<HTMLElement>('[data-embed-fields-list]')!;
            (embed.fields || []).forEach(field => this.addEmbedFieldRow(list, field));
            const addFieldBtn = fieldsGroup.querySelector<HTMLButtonElement>('[data-add-embed-field]')!;
            addFieldBtn.disabled = list.children.length >= 25;
            addFieldBtn.classList.toggle('hidden', list.children.length >= 25);
            addFieldBtn.addEventListener('click', () => { this.addEmbedFieldRow(list) });
        }

        const reactionsGroup = optionalGroups.find(group => group.dataset.optionalField === 'reactions');
        if (reactionsGroup) {
            const list = reactionsGroup.querySelector<HTMLElement>('[data-reactions-list]')!;
            const addReactionRow = (reaction?: ReactionRole) => {
                if (list.children.length >= 20) {
                    this.showMessage('Discord messages can only track up to 20 distinct reactions.', 'bg-yellow-500');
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
                this.guildRoles.forEach(role => {
                    const option = document.createElement('option');
                    option.value = role.id;
                    option.style.color = this.roleColorHex(role.colors);
                    option.selected = role.id === reaction?.roleId;
                    option.textContent = `@${role.name}`;
                    roleSelect.appendChild(option);
                });
                removeButton.addEventListener('click', () => {
                    row.remove();
                    this.syncActiveEmbedFromForm(formContainer);
                });
                list.appendChild(row);
            };
            (this.messageConfigsDraft[this.activeEmbedKey]!.reactions || []).forEach(reaction => addReactionRow(reaction));
            reactionsGroup.querySelector('[data-add-reaction]')!.addEventListener('click', () => addReactionRow());
        }

        optionalGroups.filter(group => group.dataset.optionalField === 'image' || group.dataset.optionalField === 'thumbnail').forEach(group => {
            const imageInput = group.querySelector<HTMLInputElement>('[data-embed-image-upload]')!;
            imageInput.addEventListener('change', () => {
                const selected = imageInput.files?.[0];
                if (!selected) return;
                const upload = this.queueImageUpload(selected);
                if (!upload) return;
                const urlInput = group.querySelector<HTMLInputElement>('[data-embed-field$=".url"]')!;
                urlInput.value = `attachment://${upload.name}`;
                this.syncActiveEmbedFromForm(formContainer);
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
        formContainer.addEventListener('input', () => this.syncActiveEmbedFromForm(formContainer));
        formContainer.addEventListener('change', () => this.syncActiveEmbedFromForm(formContainer));
    }
    private renderEmbedSection(container: HTMLElement) {
        const keys = Object.keys(this.messageConfigsDraft);

        const sectionTemplate = el('embedSectionTemplate');
        if (!(sectionTemplate instanceof HTMLTemplateElement)) throw new Error('Missing embed section template.');
        container.replaceChildren(sectionTemplate.content.cloneNode(true));
        const v1info = container.querySelector('#v1info')!;
        const select = container.querySelector<HTMLSelectElement>('#embedSelect')!;
        const deleteBtn = container.querySelector<HTMLButtonElement>('#deleteEmbedBtn')!;
        const orSeparator = container.querySelector('#orSeparator')!;
        const createBtn = container.querySelector<HTMLButtonElement>('#createEmbedBtn')!;
        const saveEmbedBtn = container.querySelector<HTMLButtonElement>('#saveEmbedBtn')!;
        const pushBtn = container.querySelector<HTMLButtonElement>('#pushEmbedBtn')!;
        const pushHint = container.querySelector('#pushEmbedHint')!;
        const hasEmbeds = keys.length > 0;
        const isV1 = !!this.activeEmbedKey && this.messageConfigsDraft[this.activeEmbedKey]?.format !== 'v2';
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
                option.selected = key === this.activeEmbedKey;
                select.appendChild(option);
            });
        } else {
            const option = document.createElement('option');
            option.value = '';
            option.textContent = '-- No embeds yet, create one --';
            select.appendChild(option);
        }

        select.addEventListener('change', () => { this.activeEmbedKey = select.value; this.renderEmbedForm(container); });
        saveEmbedBtn.addEventListener('click', async () => {
            if (!this.activeEmbedKey) return;
            setDisabledState(saveEmbedBtn, true);
            try {
                const res = await fetch('/api/embed', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({ guildId: this.ui.guildSelect.value, embedName: this.activeEmbedKey, config: this.messageConfigsDraft[this.activeEmbedKey] }),
                });
                const result = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(result.error || `Failed to save embed (${res.status})`);
                this.showMessage(`Saved embed "${this.activeEmbedKey}" to database.`, 'bg-green-500');
            } catch (error) { this.showMessage(`Save failed: ${errMsg(error)}`, 'bg-red-500'); }
            finally { setDisabledState(saveEmbedBtn, false); }
        });
        pushBtn.addEventListener('click', async () => {
            if (!this.activeEmbedKey) return;
            const config = this.messageConfigsDraft[this.activeEmbedKey];
            if (!config?.channelid) { this.showMessage('Set a Channel before pushing.', 'bg-yellow-500'); return; }

            const componentError = config.format === 'v2' ? validateV2Components(config.components || []) : null;
            if (componentError) { this.showMessage(componentError, 'bg-yellow-500'); return; }
            const fileNames = collectAttachmentNames(config);
            if (fileNames.length > 10) { this.showMessage('Discord messages can include at most 10 uploaded files.', 'bg-yellow-500'); return; }
            if (!config.messageId) {
                const missingUpload = fileNames.find(name => !this.v2FileUploads.has(`${this.activeEmbedKey}\0${name}`));
                if (missingUpload) { this.showMessage(`Select the file for "${missingUpload}" before creating this message.`, 'bg-yellow-500'); return; }
            }
            const hasContent = config.format === 'v2'
                ? !!config.components?.length
                : !!(config.embeds?.[0]?.title?.trim() || config.embeds?.[0]?.description?.trim() || config.embeds?.[0]?.author?.name?.trim());
            if (!hasContent) {
                this.showMessage(config.format === 'v2' ? 'You need to add some components first' : 'Add a Title, Description, or Author Name before pushing.', 'bg-yellow-500');
                return;
            }

            setDisabledState(pushBtn, true);
            pushHint.classList.remove('hidden');
            try {
                const formData = new FormData();
                formData.append('guildId', this.ui.guildSelect.value);
                formData.append('embedName', this.activeEmbedKey);
                formData.append('config', JSON.stringify(config));
                const sentFiles: string[] = [];
                fileNames.forEach(name => {
                    const file = this.v2FileUploads.get(`${this.activeEmbedKey}\0${name}`);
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
                this.messageConfigsDraft[this.activeEmbedKey] = config;
                sentFiles.forEach(name => this.v2FileUploads.delete(`${this.activeEmbedKey}\0${name}`));
                this.showMessage('Updated Discord message.', 'bg-green-500');
            } catch (error: any) {
                this.showMessage(`Push failed: ${error.message}`, 'bg-red-500');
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
                const details = document.importNode(detailsTemplate.content, true);
                const newNameInput = details.querySelector<HTMLInputElement>('#newEmbedNameInput');
                if (!newNameInput) throw new Error('New embed name input template is missing.');
                createBtn.before(details);
                newNameInput.focus();
                createBtn.textContent = 'Confirm';
                newNameInput.addEventListener('keydown', (e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); createBtn.click(); } });
                return;
            }
            const name = nameInput.value.trim();
            if (!name) { this.showMessage('Enter a key name for the new embed.', 'bg-yellow-500'); return; }
            if (this.messageConfigsDraft[name]) { this.showMessage(`"${name}" already exists.`, 'bg-yellow-500'); return; }
            const format = container.querySelector<HTMLSelectElement>('#newEmbedFormatSelect');
            if (!format) throw new Error('New embed format selector is missing.');
            this.messageConfigsDraft[name] = format.value === 'v2' ? { channelid: '', format: 'v2', components: [] } : { channelid: '', format: 'v1', embeds: [blankEmbed()] };
            this.activeEmbedKey = name;
            this.render(container, this.messageConfigsDraft);
        });

        deleteBtn.addEventListener('click', async () => {
            if (!this.activeEmbedKey) return;
            const key = this.activeEmbedKey;
            setDisabledState(deleteBtn, true);
            try {
                const res = await fetch(`/api/embed/${encodeURIComponent(this.ui.guildSelect.value ?? '')}/${encodeURIComponent(this.activeEmbedKey)}`, {
                    method: 'DELETE',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                });
                if (!res.ok) {
                    const body = await res.json().catch(() => ({}));
                    throw new Error(body.error || `Failed to delete embed "${key}" (${res.status})`);
                }
                delete this.messageConfigsDraft[key];
                this.activeEmbedKey = '';
                this.render(container, this.messageConfigsDraft);
                this.showMessage('Embed deleted.', 'bg-green-500');
            } catch (error) { this.showMessage(`Delete failed: ${errMsg(error)}`, 'bg-red-500'); }
            finally { setDisabledState(deleteBtn, false); }
        });
        this.renderEmbedForm(container);
    }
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
function createV2AddButton(label: string): HTMLButtonElement {
    const button = cloneTemplateElement('v2AddButtonTemplate');
    if (!(button instanceof HTMLButtonElement)) throw new Error('Components V2 add button template must contain a button.');
    button.textContent = label;
    return button;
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
