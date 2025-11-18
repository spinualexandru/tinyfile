import CompressorJS from 'compressorjs';
import imageCompression from 'browser-image-compression';

export type CompressionMethod = 'maximum' | 'high' | 'balanced' | 'fast' | 'fastest';

export const COMPRESSION_METHODS = [
    { value: 'maximum', label: 'Maximum Compression (Slowest)', description: 'Smallest file size, slowest processing' },
    { value: 'high', label: 'High Compression', description: 'Smaller file size, slower processing' },
    { value: 'balanced', label: 'Balanced (Recommended)', description: 'Good balance of size and speed' },
    { value: 'fast', label: 'Fast Compression', description: 'Larger file size, faster processing' },
    { value: 'fastest', label: 'Fastest (Least Compression)', description: 'Largest file size, fastest processing' },
] as const;

export class Compressor {
    file: File;
    fileFormat = "";
    compressionMethod: CompressionMethod = 'balanced';

    constructor(_file: File, _compressionMethod: CompressionMethod = 'balanced') {
        this.file = _file;
        this.compressionMethod = _compressionMethod;
        const fileExt = this.getExtension();
        if (fileExt) {
            this.fileFormat = fileExt
        }

    }

    changeFile(_file: File) {
        this.file = _file;
        const fileFormat = this.getExtension();
        if (fileFormat) {
            this.fileFormat = fileFormat;
        }
    }

    setCompressionMethod(method: CompressionMethod) {
        this.compressionMethod = method;
    }

    getExtension() {
        return this.file.name.split('.').pop();
    }

    async compress(): Promise<File | Blob> {
        switch (this.compressionMethod) {
            case 'maximum':
                return this.compressMaximum();
            case 'high':
                return this.compressHigh();
            case 'balanced':
                return this.compressBalanced();
            case 'fast':
                return this.compressFast();
            case 'fastest':
                return this.compressFastest();
            default:
                return this.compressBalanced();
        }
    }

    private async compressMaximum(): Promise<File | Blob> {
        // Maximum compression = lowest quality = smallest file
        return await new Promise((resolve, reject) => {
            new CompressorJS(this.file, {
                quality: 0.2,
                convertSize: 300,
                success: resolve,
                error: reject,
            });
        });
    }

    private async compressHigh(): Promise<File | Blob> {
        // High compression = low quality = smaller file
        return await new Promise((resolve, reject) => {
            new CompressorJS(this.file, {
                quality: 0.4,
                convertSize: 500,
                success: resolve,
                error: reject,
            });
        });
    }

    private async compressBalanced(): Promise<File | Blob> {
        // Balanced compression
        return await new Promise((resolve, reject) => {
            new CompressorJS(this.file, {
                quality: 0.6,
                convertSize: 1000,
                success: resolve,
                error: reject,
            });
        });
    }

    private async compressFast(): Promise<File | Blob> {
        // Fast compression = higher quality = larger file
        const options = {
            maxSizeMB: 5,
            maxWidthOrHeight: 2048,
            useWebWorker: true,
            maxIteration: 10,
            initialQuality: 0.8,
        };
        return await imageCompression(this.file, options);
    }

    private async compressFastest(): Promise<File | Blob> {
        // Fastest compression = highest quality = largest file
        const options = {
            maxSizeMB: 10,
            maxWidthOrHeight: 4096,
            useWebWorker: true,
            maxIteration: 20,
            initialQuality: 0.9,
        };
        return await imageCompression(this.file, options);
    }
}