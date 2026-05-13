(function(global) {
    'use strict';

    const crc32Table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
        let c = i;
        for (let j = 0; j < 8; j++) {
            c = c & 1 ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        }
        crc32Table[i] = c;
    }

    function crc32(data) {
        let crc = 0xFFFFFFFF;
        for (let i = 0; i < data.length; i++) {
            crc = crc32Table[(crc ^ data[i]) & 0xFF] ^ (crc >>> 8);
        }
        return crc ^ 0xFFFFFFFF;
    }

    function createZip(files) {
        const parts = [];
        const centralDir = [];
        let offset = 0;
        
        for (const file of files) {
            const nameBytes = new TextEncoder().encode(file.name);
            const data = new Uint8Array(file.data);
            const crc = crc32(data);
            
            const compressionMethod = 0;
            const compressedSize = data.length;
            
            const localHeader = new Uint8Array(30 + nameBytes.length);
            const view = new DataView(localHeader.buffer);
            
            view.setUint32(0, 0x04034b50, true);
            view.setUint16(4, 20, true);
            view.setUint16(6, 0, true);
            view.setUint16(8, compressionMethod, true);
            view.setUint16(10, 0, true);
            view.setUint16(12, 0, true);
            view.setUint32(14, crc, true);
            view.setUint32(18, compressedSize, true);
            view.setUint32(22, data.length, true);
            view.setUint16(26, nameBytes.length, true);
            view.setUint16(28, 0, true);
            
            localHeader.set(nameBytes, 30);
            
            const cdEntry = new Uint8Array(46 + nameBytes.length);
            const cdView = new DataView(cdEntry.buffer);
            
            cdView.setUint32(0, 0x02014b50, true);
            cdView.setUint16(4, 20, true);
            cdView.setUint16(6, 20, true);
            cdView.setUint16(8, 0, true);
            cdView.setUint16(10, compressionMethod, true);
            cdView.setUint16(12, 0, true);
            cdView.setUint16(14, 0, true);
            cdView.setUint32(16, crc, true);
            cdView.setUint32(20, compressedSize, true);
            cdView.setUint32(24, data.length, true);
            cdView.setUint16(28, nameBytes.length, true);
            cdView.setUint16(30, 0, true);
            cdView.setUint16(32, 0, true);
            cdView.setUint16(34, 0, true);
            cdView.setUint16(36, 0, true);
            cdView.setUint32(38, 0, true);
            cdView.setUint32(42, offset, true);
            
            cdEntry.set(nameBytes, 46);
            
            parts.push(localHeader);
            parts.push(data);
            centralDir.push(cdEntry);
            
            offset += localHeader.length + data.length;
        }
        
        const cdSize = centralDir.reduce((sum, entry) => sum + entry.length, 0);
        const eocd = new Uint8Array(22);
        const eocdView = new DataView(eocd.buffer);
        
        eocdView.setUint32(0, 0x06054b50, true);
        eocdView.setUint16(4, 0, true);
        eocdView.setUint16(6, 0, true);
        eocdView.setUint16(8, files.length, true);
        eocdView.setUint16(10, files.length, true);
        eocdView.setUint32(12, cdSize, true);
        eocdView.setUint32(16, offset, true);
        eocdView.setUint16(20, 0, true);
        
        parts.push(...centralDir);
        parts.push(eocd);
        
        let totalSize = 0;
        for (const part of parts) {
            totalSize += part.length;
        }
        
        const result = new Uint8Array(totalSize);
        let pos = 0;
        for (const part of parts) {
            result.set(part, pos);
            pos += part.length;
        }
        
        return new Blob([result], { type: 'application/zip' });
    }

    global.SimpleZip = {
        createZip: createZip
    };

})(typeof window !== 'undefined' ? window : self);