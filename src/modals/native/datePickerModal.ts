import { App, Modal, Notice, TFile } from 'obsidian';
import type PortalsPlugin from '../../main';
import { formatLocalDate } from '../../utils/dateHelpers';
import { Frontmatter } from '../../types';

export class DatePickerModal extends Modal {
    private plugin: PortalsPlugin;
    private file: TFile;
    private onSubmit: () => void;

    constructor(app: App, plugin: PortalsPlugin, file: TFile, onSubmit: () => void) {
        super(app);
        this.plugin = plugin;
        this.file = file;
        this.onSubmit = onSubmit;
    }

    onOpen() {
        const { contentEl } = this;
        contentEl.empty();

        this.contentEl.addClass('portals-date-modal');
        this.contentEl.addClass('portals-modal');
        const prop = this.plugin.settings.reminderProperty || 'remind_at';
        const fm: Frontmatter | undefined = this.app.metadataCache.getFileCache(this.file)?.frontmatter;
        const existingDate = fm?.[prop];

        contentEl.createDiv({ text: `Reminder for ${this.file.basename}`, cls: 'portals-date-title' });

        contentEl.createEl('p', {
            text: `This will add the property "${prop}" to the frontmatter.`,
            cls: 'portals-fm-modal-select-status'
        });
        
        const initialValue = existingDate instanceof Date
            ? formatLocalDate(existingDate)
            : (typeof existingDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(existingDate)
                ? existingDate
                : formatLocalDate(new Date()));
        const input = contentEl.createEl('input', { 
            type: 'date', 
            value: initialValue,
            cls: 'portals-date-input'
        });
        
        // Focus input so pressing Enter works immediately
        contentEl.win.setTimeout(() => input.focus(), 50);

        // --- SAVE LOGIC ---
        const saveAction = () => {
            const dateStr = input.value;
            if (!dateStr) return;
            this.close(); // Instant close

            void (async () => {
                try {
                    await this.app.fileManager.processFrontMatter(this.file, (fm: Record<string, unknown>) => {
                        fm[prop] = dateStr;
                    });
                    new Notice(`Reminder set for ${dateStr}`);
                    this.onSubmit();
                } catch (err) {
                    console.error(err);
                }
            })();
        };

        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                saveAction();
            }
        });

        // --- REMOVE LOGIC ---
        const removeAction = () => {
            this.close(); // Instant close
            void (async () => {
                try {
                    await this.app.fileManager.processFrontMatter(this.file, (fm: Record<string, unknown>) => {
                        delete fm[prop];
                    });
                    new Notice('Reminder removed');
                    this.onSubmit();
                } catch (err) {
                    console.error(err);
                }
            })();
        };

        // --- BUTTONS ---
        const btnDiv = contentEl.createDiv({ cls: 'modal-button-container' });

        if (existingDate) {
            btnDiv.createEl('button', { text: 'Remove', cls: 'mod-warning' }).onclick = removeAction;
        }

        btnDiv.createEl('button', { text: 'Cancel' }).onclick = () => this.close();

        btnDiv.createEl('button', { text: 'Save', cls: 'mod-cta' }).onclick = saveAction;
    }

    onClose() {
        this.contentEl.empty();
    }
}