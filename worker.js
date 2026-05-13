self.onmessage = async function(e) {
    try {
        const { bitmap, options } = e.data;
        
        let width = bitmap.width;
        let height = bitmap.height;
        
        if (options.maxWidth > 0 || options.maxHeight > 0) {
            const scaleW = options.maxWidth > 0 ? options.maxWidth / width : Infinity;
            const scaleH = options.maxHeight > 0 ? options.maxHeight / height : Infinity;
            const scale = Math.min(1, scaleW, scaleH);
            
            width = Math.round(width * scale);
            height = Math.round(height * scale);
        }
        
        const canvas = new OffscreenCanvas(width, height);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(bitmap, 0, 0, width, height);
        
        const quality = options.format === 'image/png' ? undefined : options.quality;
        const blob = await canvas.convertToBlob({
            type: options.format,
            quality: quality
        });
        
        const arrayBuffer = await blob.arrayBuffer();
        
        self.postMessage({
            success: true,
            data: arrayBuffer
        }, [arrayBuffer]);
        
    } catch (error) {
        self.postMessage({
            success: false,
            error: error.message
        });
    }
};