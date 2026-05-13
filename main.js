(function() {
    'use strict';

    const MAX_FILES = 20;
    let images = [];
    let processing = false;

    const dropArea = document.getElementById('dropArea');
    const fileInput = document.getElementById('fileInput');
    const imagesSection = document.getElementById('imagesSection');
    const imageList = document.getElementById('imageList');
    const processBtn = document.getElementById('processBtn');
    const downloadAllBtn = document.getElementById('downloadAllBtn');
    const clearBtn = document.getElementById('clearBtn');
    const progressSection = document.getElementById('progressSection');
    const progressFill = document.getElementById('progressFill');
    const completedCountEl = document.getElementById('completedCount');
    const totalCountEl = document.getElementById('totalCount');
    const totalCompressionEl = document.getElementById('totalCompression');
    const formatSelect = document.getElementById('formatSelect');
    const qualityRange = document.getElementById('qualityRange');
    const qualityValue = document.getElementById('qualityValue');
    const maxWidthInput = document.getElementById('maxWidth');
    const maxHeightInput = document.getElementById('maxHeight');

    qualityRange.addEventListener('input', function() {
        qualityValue.textContent = qualityRange.value;
    });

    dropArea.addEventListener('dragover', function(e) {
        e.preventDefault();
        dropArea.classList.add('drag-over');
    });

    dropArea.addEventListener('dragleave', function() {
        dropArea.classList.remove('drag-over');
    });

    dropArea.addEventListener('drop', function(e) {
        e.preventDefault();
        dropArea.classList.remove('drag-over');
        handleFiles(e.dataTransfer.files);
    });

    dropArea.addEventListener('click', function() {
        fileInput.click();
    });

    fileInput.addEventListener('change', function(e) {
        handleFiles(e.target.files);
        fileInput.value = '';
    });

    function handleFiles(files) {
        const imageFiles = Array.from(files).filter(f => f.type.startsWith('image/'));
        
        if (images.length + imageFiles.length > MAX_FILES) {
            alert(`最多只能上传 ${MAX_FILES} 张图片`);
            return;
        }

        for (const file of imageFiles) {
            const reader = new FileReader();
            reader.onload = function(e) {
                const img = new Image();
                img.onload = function() {
                    images.push({
                        id: Date.now() + Math.random(),
                        file: file,
                        name: file.name,
                        originalSize: file.size,
                        width: img.width,
                        height: img.height,
                        thumbnail: e.target.result,
                        status: 'queued',
                        processedBlob: null,
                        processedSize: 0
                    });
                    renderImageList();
                };
                img.src = e.target.result;
            };
            reader.readAsDataURL(file);
        }
    }

    function renderImageList() {
        if (images.length > 0) {
            imagesSection.style.display = 'block';
        } else {
            imagesSection.style.display = 'none';
        }

        imageList.innerHTML = '';
        
        for (const img of images) {
            const item = document.createElement('div');
            item.className = 'image-item';
            item.innerHTML = `
                <img src="${img.thumbnail}" class="image-thumbnail" alt="${img.name}">
                <div class="image-info">
                    <div class="image-name">${img.name}</div>
                    <div class="image-sizes">
                        原始: ${formatSize(img.originalSize)}
                        ${img.processedSize > 0 ? ` | 处理后: ${formatSize(img.processedSize)}` : ''}
                        ${img.compressionRate !== undefined ? ` | 压缩率: <span class="compression-rate ${img.compressionRate > 0 ? 'good' : 'bad'}">${img.compressionRate > 0 ? '+' : ''}${img.compressionRate.toFixed(1)}%</span>` : ''}
                    </div>
                    <span class="image-status status-${img.status}">${getStatusText(img.status)}</span>
                </div>
                <div class="image-actions">
                    <button class="download-btn" data-id="${img.id}" ${img.status !== 'completed' ? 'disabled' : ''}>下载</button>
                </div>
            `;
            imageList.appendChild(item);
        }

        document.querySelectorAll('.download-btn').forEach(btn => {
            btn.addEventListener('click', function() {
                const id = parseFloat(this.getAttribute('data-id'));
                downloadImage(id);
            });
        });

        updateButtons();
    }

    function formatSize(bytes) {
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    }

    function getStatusText(status) {
        const texts = {
            queued: '排队中',
            processing: '处理中',
            completed: '完成',
            failed: '失败'
        };
        return texts[status] || status;
    }

    function updateButtons() {
        const completedCount = images.filter(i => i.status === 'completed').length;
        processBtn.disabled = processing || images.length === 0;
        downloadAllBtn.disabled = completedCount === 0;
    }

    processBtn.addEventListener('click', function() {
        if (processing) return;
        processImages();
    });

    async function processImages() {
        processing = true;
        processBtn.disabled = true;
        progressSection.style.display = 'block';
        
        const options = {
            format: formatSelect.value,
            quality: parseInt(qualityRange.value) / 100,
            maxWidth: parseInt(maxWidthInput.value) || 0,
            maxHeight: parseInt(maxHeightInput.value) || 0
        };

        for (const img of images) {
            img.status = 'queued';
        }
        renderImageList();

        let completed = 0;
        totalCountEl.textContent = images.length;
        completedCountEl.textContent = completed;

        const workers = [];
        const maxWorkers = Math.min(navigator.hardwareConcurrency || 4, images.length);
        
        for (let i = 0; i < maxWorkers; i++) {
            const worker = new Worker('worker.js');
            workers.push({
                worker: worker,
                busy: false
            });
        }

        const processQueue = async () => {
            while (completed < images.length) {
                const idleWorker = workers.find(w => !w.busy);
                const nextImage = images.find(img => img.status === 'queued');
                
                if (!idleWorker || !nextImage) {
                    await new Promise(resolve => setTimeout(resolve, 100));
                    continue;
                }

                nextImage.status = 'processing';
                idleWorker.busy = true;
                renderImageList();

                try {
                    const result = await processWithWorker(idleWorker.worker, nextImage, options);
                    nextImage.status = 'completed';
                    nextImage.processedBlob = result.blob;
                    nextImage.processedSize = result.size;
                    nextImage.compressionRate = ((nextImage.originalSize - nextImage.processedSize) / nextImage.originalSize) * 100;
                } catch (error) {
                    nextImage.status = 'failed';
                    console.error('处理失败:', error);
                }

                idleWorker.busy = false;
                completed++;
                completedCountEl.textContent = completed;
                progressFill.style.width = (completed / images.length * 100) + '%';
                updateTotalCompression();
                renderImageList();
            }
        };

        await processQueue();
        
        for (const w of workers) {
            w.worker.terminate();
        }

        processing = false;
        updateButtons();
    }

    function processWithWorker(worker, imageData, options) {
        return new Promise((resolve, reject) => {
            const timeout = setTimeout(() => {
                reject(new Error('处理超时'));
            }, 60000);

            worker.onmessage = function(e) {
                clearTimeout(timeout);
                if (e.data.success) {
                    resolve({
                        blob: new Blob([e.data.data], { type: options.format }),
                        size: e.data.data.byteLength
                    });
                } else {
                    reject(new Error(e.data.error || '处理失败'));
                }
            };

            worker.onerror = function(error) {
                clearTimeout(timeout);
                reject(error);
            };

            fetch(imageData.thumbnail)
                .then(res => res.blob())
                .then(blob => createImageBitmap(blob))
                .then(bitmap => {
                    worker.postMessage({
                        bitmap: bitmap,
                        options: options
                    }, [bitmap]);
                });
        });
    }

    function updateTotalCompression() {
        const completedImages = images.filter(i => i.status === 'completed');
        if (completedImages.length === 0) {
            totalCompressionEl.textContent = '0%';
            return;
        }

        let totalOriginal = 0;
        let totalProcessed = 0;
        for (const img of completedImages) {
            totalOriginal += img.originalSize;
            totalProcessed += img.processedSize;
        }

        const rate = ((totalOriginal - totalProcessed) / totalOriginal) * 100;
        totalCompressionEl.textContent = (rate > 0 ? '+' : '') + rate.toFixed(1) + '%';
    }

    function downloadImage(id) {
        const img = images.find(i => i.id === id);
        if (!img || !img.processedBlob) return;

        const ext = getExtension(img.processedBlob.type);
        const url = URL.createObjectURL(img.processedBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = img.name.replace(/\.[^.]+$/, '') + '.' + ext;
        a.click();
        URL.revokeObjectURL(url);
    }

    function getExtension(mimeType) {
        const map = {
            'image/jpeg': 'jpg',
            'image/png': 'png',
            'image/webp': 'webp'
        };
        return map[mimeType] || 'png';
    }

    downloadAllBtn.addEventListener('click', async function() {
        const completedImages = images.filter(i => i.status === 'completed' && i.processedBlob);
        if (completedImages.length === 0) return;

        const files = [];
        for (const img of completedImages) {
            const arrayBuffer = await img.processedBlob.arrayBuffer();
            const ext = getExtension(img.processedBlob.type);
            files.push({
                name: img.name.replace(/\.[^.]+$/, '') + '.' + ext,
                data: arrayBuffer
            });
        }

        const zipBlob = SimpleZip.createZip(files);
        const url = URL.createObjectURL(zipBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'processed_images.zip';
        a.click();
        URL.revokeObjectURL(url);
    });

    clearBtn.addEventListener('click', function() {
        images = [];
        renderImageList();
        progressSection.style.display = 'none';
    });

})();