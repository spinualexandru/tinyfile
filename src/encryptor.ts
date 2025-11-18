import _sodium from 'libsodium-wrappers';
import * as nacl from 'tweetnacl';
import { encodeBase64, decodeBase64 } from 'tweetnacl-util';
import * as aesjs from 'aes-js';

export type EncryptionType = 'aes-256-cbc' | 'aes-256-ctr' | 'chacha20-poly1305' | 'xsalsa20-poly1305';

export interface EncryptionResult {
    encryptedData: Uint8Array;
    nonce?: Uint8Array;
    salt: Uint8Array;
    algorithm: EncryptionType;
}

export interface EncryptionMetadata {
    nonce?: string;
    salt: string;
    algorithm: EncryptionType;
    originalName: string;
}

export class Encryptor {
    private password: string;
    private encryptionType: EncryptionType;
    private sodium: typeof _sodium | null = null;

    constructor(password: string, encryptionType: EncryptionType = 'xsalsa20-poly1305') {
        this.password = password;
        this.encryptionType = encryptionType;
    }

    async initialize(): Promise<void> {
        await _sodium.ready;
        this.sodium = _sodium;
    }

    /**
     * Get encryption algorithm display information
     * Sorted from SLOWER to FASTER
     */
    static getEncryptionTypes(): Array<{ value: EncryptionType; label: string; speed: string }> {
        return [
            { value: 'aes-256-cbc', label: 'AES-256-CBC', speed: 'Slowest (Most Compatible)' },
            { value: 'aes-256-ctr', label: 'AES-256-CTR', speed: 'Slow (Secure)' },
            { value: 'chacha20-poly1305', label: 'ChaCha20-Poly1305', speed: 'Fast (Modern)' },
            { value: 'xsalsa20-poly1305', label: 'XSalsa20-Poly1305', speed: 'Fastest (WASM Optimized)' }
        ];
    }

    /**
     * Derive a key from password using PBKDF2-like approach
     */
    private async deriveKey(salt: Uint8Array, keyLength: number = 32): Promise<Uint8Array> {
        if (!this.sodium) await this.initialize();

        const passwordBytes = new TextEncoder().encode(this.password);

        // Use libsodium's crypto_pwhash for secure key derivation
        return this.sodium!.crypto_pwhash(
            keyLength,
            passwordBytes,
            salt,
            this.sodium!.crypto_pwhash_OPSLIMIT_INTERACTIVE,
            this.sodium!.crypto_pwhash_MEMLIMIT_INTERACTIVE,
            this.sodium!.crypto_pwhash_ALG_DEFAULT
        );
    }

    /**
     * Encrypt file using the selected algorithm
     */
    async encrypt(file: File): Promise<{ blob: Blob; metadata: EncryptionMetadata }> {
        if (!this.sodium) await this.initialize();

        const fileBytes = new Uint8Array(await file.arrayBuffer());
        const salt = this.sodium!.randombytes_buf(this.sodium!.crypto_pwhash_SALTBYTES);

        let encryptedData: Uint8Array;
        let nonce: Uint8Array | undefined;

        switch (this.encryptionType) {
            case 'aes-256-cbc':
                ({ encryptedData, nonce } = await this.encryptAES_CBC(fileBytes, salt));
                break;
            case 'aes-256-ctr':
                ({ encryptedData, nonce } = await this.encryptAES_CTR(fileBytes, salt));
                break;
            case 'chacha20-poly1305':
                ({ encryptedData, nonce } = await this.encryptChaCha20(fileBytes, salt));
                break;
            case 'xsalsa20-poly1305':
                ({ encryptedData, nonce } = await this.encryptXSalsa20(fileBytes, salt));
                break;
            default:
                throw new Error(`Unsupported encryption type: ${this.encryptionType}`);
        }

        // Create metadata
        const metadata: EncryptionMetadata = {
            algorithm: this.encryptionType,
            salt: encodeBase64(salt),
            originalName: file.name
        };

        if (nonce) {
            metadata.nonce = encodeBase64(nonce);
        }

        // Combine metadata and encrypted data
        const metadataStr = JSON.stringify(metadata);
        const metadataBytes = new TextEncoder().encode(metadataStr);
        const metadataLength = new Uint32Array([metadataBytes.length]);

        const combined = new Uint8Array(4 + metadataBytes.length + encryptedData.length);
        combined.set(new Uint8Array(metadataLength.buffer), 0);
        combined.set(metadataBytes, 4);
        combined.set(encryptedData, 4 + metadataBytes.length);

        const blob = new Blob([combined], { type: 'application/octet-stream' });

        return { blob, metadata };
    }

    /**
     * Decrypt file
     */
    async decrypt(file: File): Promise<{ blob: Blob; originalName: string }> {
        if (!this.sodium) await this.initialize();

        const fileBytes = new Uint8Array(await file.arrayBuffer());

        // Extract metadata
        const metadataLength = new Uint32Array(fileBytes.slice(0, 4).buffer)[0];
        const metadataBytes = fileBytes.slice(4, 4 + metadataLength);
        const metadata: EncryptionMetadata = JSON.parse(new TextDecoder().decode(metadataBytes));

        const encryptedData = fileBytes.slice(4 + metadataLength);
        const salt = decodeBase64(metadata.salt);
        const nonce = metadata.nonce ? decodeBase64(metadata.nonce) : undefined;

        let decryptedData: Uint8Array;

        switch (metadata.algorithm) {
            case 'aes-256-cbc':
                decryptedData = await this.decryptAES_CBC(encryptedData, salt, nonce!);
                break;
            case 'aes-256-ctr':
                decryptedData = await this.decryptAES_CTR(encryptedData, salt, nonce!);
                break;
            case 'chacha20-poly1305':
                decryptedData = await this.decryptChaCha20(encryptedData, salt, nonce!);
                break;
            case 'xsalsa20-poly1305':
                decryptedData = await this.decryptXSalsa20(encryptedData, salt, nonce!);
                break;
            default:
                throw new Error(`Unsupported encryption type: ${metadata.algorithm}`);
        }

        const blob = new Blob([decryptedData]);
        return { blob, originalName: metadata.originalName };
    }

    /**
     * AES-256-CBC encryption (slower, uses padding)
     */
    private async encryptAES_CBC(data: Uint8Array, salt: Uint8Array): Promise<{ encryptedData: Uint8Array; nonce: Uint8Array }> {
        const key = await this.deriveKey(salt, 32);
        const iv = this.sodium!.randombytes_buf(16);

        // Apply PKCS7 padding
        const paddedData = this.pkcs7Pad(data);

        const aesCbc = new aesjs.ModeOfOperation.cbc(key, iv);
        const encryptedData = aesCbc.encrypt(paddedData);

        return { encryptedData, nonce: iv };
    }

    /**
     * AES-256-CBC decryption
     */
    private async decryptAES_CBC(encryptedData: Uint8Array, salt: Uint8Array, iv: Uint8Array): Promise<Uint8Array> {
        const key = await this.deriveKey(salt, 32);

        const aesCbc = new aesjs.ModeOfOperation.cbc(key, iv);
        const decryptedPadded = aesCbc.decrypt(encryptedData);

        // Remove PKCS7 padding
        return this.pkcs7Unpad(new Uint8Array(decryptedPadded));
    }

    /**
     * AES-256-CTR encryption (faster than CBC)
     */
    private async encryptAES_CTR(data: Uint8Array, salt: Uint8Array): Promise<{ encryptedData: Uint8Array; nonce: Uint8Array }> {
        const key = await this.deriveKey(salt, 32);
        const counter = this.sodium!.randombytes_buf(16);

        const aesCtr = new aesjs.ModeOfOperation.ctr(key, new aesjs.Counter(counter));
        const encryptedData = aesCtr.encrypt(data);

        return { encryptedData, nonce: counter };
    }

    /**
     * AES-256-CTR decryption
     */
    private async decryptAES_CTR(encryptedData: Uint8Array, salt: Uint8Array, counter: Uint8Array): Promise<Uint8Array> {
        const key = await this.deriveKey(salt, 32);

        const aesCtr = new aesjs.ModeOfOperation.ctr(key, new aesjs.Counter(counter));
        const decryptedData = aesCtr.decrypt(encryptedData);

        return new Uint8Array(decryptedData);
    }

    /**
     * ChaCha20-Poly1305 encryption (fast, modern)
     */
    private async encryptChaCha20(data: Uint8Array, salt: Uint8Array): Promise<{ encryptedData: Uint8Array; nonce: Uint8Array }> {
        const key = await this.deriveKey(salt, 32);
        const nonce = nacl.randomBytes(24);

        const encryptedData = nacl.secretbox(data, nonce, key);

        return { encryptedData, nonce };
    }

    /**
     * ChaCha20-Poly1305 decryption
     */
    private async decryptChaCha20(encryptedData: Uint8Array, salt: Uint8Array, nonce: Uint8Array): Promise<Uint8Array> {
        const key = await this.deriveKey(salt, 32);

        const decryptedData = nacl.secretbox.open(encryptedData, nonce, key);

        if (!decryptedData) {
            throw new Error('Decryption failed. Invalid password or corrupted data.');
        }

        return decryptedData;
    }

    /**
     * XSalsa20-Poly1305 encryption (fastest, WASM-optimized via libsodium)
     */
    private async encryptXSalsa20(data: Uint8Array, salt: Uint8Array): Promise<{ encryptedData: Uint8Array; nonce: Uint8Array }> {
        const key = await this.deriveKey(salt, this.sodium!.crypto_secretbox_KEYBYTES);
        const nonce = this.sodium!.randombytes_buf(this.sodium!.crypto_secretbox_NONCEBYTES);

        const encryptedData = this.sodium!.crypto_secretbox_easy(data, nonce, key);

        return { encryptedData, nonce };
    }

    /**
     * XSalsa20-Poly1305 decryption
     */
    private async decryptXSalsa20(encryptedData: Uint8Array, salt: Uint8Array, nonce: Uint8Array): Promise<Uint8Array> {
        const key = await this.deriveKey(salt, this.sodium!.crypto_secretbox_KEYBYTES);

        const decryptedData = this.sodium!.crypto_secretbox_open_easy(encryptedData, nonce, key);

        if (!decryptedData) {
            throw new Error('Decryption failed. Invalid password or corrupted data.');
        }

        return decryptedData;
    }

    /**
     * PKCS7 padding for block ciphers
     */
    private pkcs7Pad(data: Uint8Array): Uint8Array {
        const blockSize = 16;
        const paddingLength = blockSize - (data.length % blockSize);
        const padded = new Uint8Array(data.length + paddingLength);
        padded.set(data);
        for (let i = data.length; i < padded.length; i++) {
            padded[i] = paddingLength;
        }
        return padded;
    }

    /**
     * Remove PKCS7 padding
     */
    private pkcs7Unpad(data: Uint8Array): Uint8Array {
        const paddingLength = data[data.length - 1];
        return data.slice(0, data.length - paddingLength);
    }

    /**
     * Change encryption type
     */
    changeEncryptionType(type: EncryptionType): void {
        this.encryptionType = type;
    }

    /**
     * Change password
     */
    changePassword(password: string): void {
        this.password = password;
    }
}
