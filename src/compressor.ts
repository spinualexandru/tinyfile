import CompressorJS from 'compressorjs';
import imageCompression from 'browser-image-compression';

export type CompressionMethod = 'maximum' | 'high' | 'balanced' | 'fast' | 'fastest';

export const COMPRESSION_METHODS = [
    { value: 'maximum', label: 'Maximum Quality (Slowest)', description: 'Best quality, slowest processing' },
    { value: 'high', label: 'High Quality', description: 'Great quality, slower processing' },
    { value: 'balanced', label: 'Balanced (Recommended)', description: 'Good balance of quality and speed' },
    { value: 'fast', label: 'Fast', description: 'Lower quality, faster processing' },
    { value: 'fastest', label: 'Fastest (Lowest Quality)', description: 'Lowest quality, fastest processing' },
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
        const options = {
            maxSizeMB: 10,
            maxWidthOrHeight: 4096,
            useWebWorker: true,
            maxIteration: 20,
            initialQuality: 0.9,
        };
        return await imageCompression(this.file, options);
    }

    private async compressHigh(): Promise<File | Blob> {
        const options = {
            maxSizeMB: 5,
            maxWidthOrHeight: 2048,
            useWebWorker: true,
            maxIteration: 10,
            initialQuality: 0.8,
        };
        return await imageCompression(this.file, options);
    }

    private async compressBalanced(): Promise<File | Blob> {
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
        return await new Promise((resolve, reject) => {
            new CompressorJS(this.file, {
                quality: 0.4,
                convertSize: 500,
                success: resolve,
                error: reject,
            });
        });
    }

    private async compressFastest(): Promise<File | Blob> {
        return await new Promise((resolve, reject) => {
            new CompressorJS(this.file, {
                quality: 0.2,
                convertSize: 300,
                success: resolve,
                error: reject,
            });
        });
    }
}