import {Compressor} from "./compressor.ts";
import {Encryptor} from "./encryptor.ts";
import type {EncryptionType} from "./encryptor.ts";

type Mode = 'compress' | 'encrypt' | 'decrypt';

export class FileManager {
    element: HTMLDivElement;
    fileElement: HTMLInputElement;
    fileLabelElement: HTMLLabelElement;
    submitButton: HTMLButtonElement;
    downloadButton: HTMLButtonElement;
    outputMessageElement: HTMLDivElement;
    modeRadios: NodeListOf<HTMLInputElement>;
    encryptionOptions: HTMLDivElement;
    passwordInput: HTMLInputElement;
    encryptionTypeSelect: HTMLSelectElement;
    file: File | null = null;
    processedFile: File | Blob | null = null;
    compressor: Compressor;
    encryptor: Encryptor | null = null;
    currentMode: Mode = 'compress';
    originalFileName: string = '';

    constructor(_element: HTMLDivElement) {
        this.element = _element;
        this.submitButton = document.querySelector('.submit') as HTMLButtonElement;
        this.fileElement = _element.querySelector('#file') as HTMLInputElement;
        this.fileLabelElement = _element.querySelector('label') as HTMLLabelElement;
        this.downloadButton = document.querySelector('.download') as HTMLButtonElement;
        this.outputMessageElement = document.querySelector('.output-message') as HTMLDivElement;
        this.modeRadios = document.querySelectorAll('input[name="mode"]') as NodeListOf<HTMLInputElement>;
        this.encryptionOptions = document.querySelector('.encryption-options') as HTMLDivElement;
        this.passwordInput = document.querySelector('#password') as HTMLInputElement;
        this.encryptionTypeSelect = document.querySelector('#encryption-type') as HTMLSelectElement;
        this.compressor = new Compressor(new File([], ''));
    }

    setupEvents() {
        this.fileElement.addEventListener('change', this.onFileSelected.bind(this));
        this.submitButton.addEventListener('click', this.onSubmit.bind(this));
        this.downloadButton.addEventListener('click', this.onDownload.bind(this));
        this.modeRadios.forEach(radio => {
            radio.addEventListener('change', this.onModeChange.bind(this));
        });
        this.encryptionTypeSelect.addEventListener('change', this.onEncryptionTypeChange.bind(this));
    }

    clear() {
        this.fileElement.value = '';
        this.fileLabelElement.innerHTML = 'Choose a file';
        this.downloadButton.disabled = true;
        this.downloadButton.style.display = 'none';
        this.submitButton.innerHTML = 'Submit';
        this.file = null;
        this.processedFile = null;
        this.outputMessageElement.innerHTML = '';
    }

    onModeChange(event: Event) {
        const target = event.target as HTMLInputElement;
        this.currentMode = target.value as Mode;

        // Show/hide encryption options
        if (this.currentMode === 'encrypt' || this.currentMode === 'decrypt') {
            this.encryptionOptions.style.display = 'block';
        } else {
            this.encryptionOptions.style.display = 'none';
        }

        // Hide encryption type selection for decrypt mode
        const encryptionTypeGroup = this.encryptionTypeSelect.closest('.form-group') as HTMLDivElement;
        if (this.currentMode === 'decrypt') {
            encryptionTypeGroup.style.display = 'none';
        } else {
            encryptionTypeGroup.style.display = 'block';
        }

        // Update file picker accept attribute
        if (this.currentMode === 'decrypt') {
            this.fileElement.accept = '.encrypted';
        } else {
            this.fileElement.accept = 'image/png,image/jpeg,image/gif,image/svg+xml,image/webp,image/avif';
        }

        this.clear();
    }

    onEncryptionTypeChange() {
        if (this.encryptor && this.passwordInput.value) {
            const encryptionType = this.encryptionTypeSelect.value as EncryptionType;
            this.encryptor.changeEncryptionType(encryptionType);
        }
    }

    setup() {
        this.setupEvents();
        this.clear();
    }


    onFileSelected(event: Event) {
        const file = (event.target as HTMLInputElement).files?.[0];
        if (file) {
            this.fileLabelElement.innerHTML = file.name;
            this.file = file;
            this.compressor.changeFile(file)
        }
    }

    async onSubmit() {
        const file = this.file;
        if (!file) {
            this.showError('Please select a file first.');
            return;
        }

        try {
            this.submitButton.disabled = true;

            if (this.currentMode === 'compress') {
                await this.handleCompress(file);
            } else if (this.currentMode === 'encrypt') {
                await this.handleEncrypt(file);
            } else if (this.currentMode === 'decrypt') {
                await this.handleDecrypt(file);
            }

        } catch (error) {
            this.showError(`Error: ${(error as Error).message}`);
            this.submitButton.disabled = false;
        }
    }

    async handleCompress(file: File) {
        this.submitButton.innerHTML = 'Compressing...';
        const compressedFile = await this.compressor.compress();
        this.processedFile = compressedFile;
        this.downloadButton.disabled = false;
        this.downloadButton.style.display = 'flex';
        this.submitButton.innerHTML = 'Submit';
        this.submitButton.disabled = false;
        this.outputMessageElement.innerHTML = `File compressed successfully by ${Math.round((100 - (compressedFile.size / file.size) * 100))}%
            </br>Old size: ${Math.round(file.size / 1000)}kb
            </br>New size: ${Math.round(compressedFile.size / 1000)}kb
        `;
    }

    async handleEncrypt(file: File) {
        const password = this.passwordInput.value;
        if (!password) {
            this.showError('Please enter a password for encryption.');
            this.submitButton.disabled = false;
            return;
        }

        this.submitButton.innerHTML = 'Encrypting...';
        const encryptionType = this.encryptionTypeSelect.value as EncryptionType;
        this.encryptor = new Encryptor(password, encryptionType);
        await this.encryptor.initialize();

        const startTime = performance.now();
        const { blob, metadata } = await this.encryptor.encrypt(file);
        const endTime = performance.now();
        const timeTaken = ((endTime - startTime) / 1000).toFixed(2);

        this.processedFile = blob;
        this.originalFileName = file.name;
        this.downloadButton.disabled = false;
        this.downloadButton.style.display = 'flex';
        this.submitButton.innerHTML = 'Submit';
        this.submitButton.disabled = false;

        const algorithm = Encryptor.getEncryptionTypes().find(t => t.value === metadata.algorithm);
        this.outputMessageElement.innerHTML = `File encrypted successfully!
            </br>Algorithm: ${algorithm?.label}
            </br>Original size: ${Math.round(file.size / 1000)}kb
            </br>Encrypted size: ${Math.round(blob.size / 1000)}kb
            </br>Time taken: ${timeTaken}s
        `;
    }

    async handleDecrypt(file: File) {
        const password = this.passwordInput.value;
        if (!password) {
            this.showError('Please enter the password for decryption.');
            this.submitButton.disabled = false;
            return;
        }

        this.submitButton.innerHTML = 'Decrypting...';
        this.encryptor = new Encryptor(password);
        await this.encryptor.initialize();

        const startTime = performance.now();
        const { blob, originalName } = await this.encryptor.decrypt(file);
        const endTime = performance.now();
        const timeTaken = ((endTime - startTime) / 1000).toFixed(2);

        this.processedFile = blob;
        this.originalFileName = originalName;
        this.downloadButton.disabled = false;
        this.downloadButton.style.display = 'flex';
        this.submitButton.innerHTML = 'Submit';
        this.submitButton.disabled = false;

        this.outputMessageElement.innerHTML = `File decrypted successfully!
            </br>Original name: ${originalName}
            </br>Decrypted size: ${Math.round(blob.size / 1000)}kb
            </br>Time taken: ${timeTaken}s
        `;
    }

    showError(message: string) {
        this.outputMessageElement.innerHTML = `<span style="color: #ff4444;">${message}</span>`;
    }

    onDownload() {
        const file = this.processedFile;
        if (file) {
            const link = document.createElement('a');
            link.href = URL.createObjectURL(file);

            let downloadName: string;
            if (this.currentMode === 'compress') {
                downloadName = `${this.compressor.file.name}.compressed.${this.compressor.fileFormat}`;
            } else if (this.currentMode === 'encrypt') {
                downloadName = `${this.originalFileName}.encrypted`;
            } else {
                downloadName = this.originalFileName;
            }

            link.download = downloadName;
            link.click();
            URL.revokeObjectURL(link.href);
        }
    }
}