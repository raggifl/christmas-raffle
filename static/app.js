// State Management
let apiKey = localStorage.getItem('lesmundur_gemini_key') || localStorage.getItem('scribo_gemini_key') || '';
let activeDoc = null;
let currentPageNum = 1;
let currentLanguage = 'auto';
let checkedPages = new Set(); // Set of page numbers checked
let pageErrors = {};          // page_num -> Array of error objects
let activeErrorIndex = null;  // currently selected error index on active page
let currentFilter = 'all';

// DOM Elements
const dropZone = document.getElementById('drop-zone');
const fileInput = document.getElementById('file-input');
const docDetails = document.getElementById('doc-details');
const docFilename = document.getElementById('doc-filename');
const docPageCount = document.getElementById('doc-page-count');
const thumbnailsList = document.getElementById('thumbnails-list');
const pdfViewport = document.getElementById('pdf-viewport');
const pdfWrapper = document.getElementById('pdf-wrapper');
const pdfImage = document.getElementById('pdf-image');
const highlightLayer = document.getElementById('highlight-layer');
const noDocPlaceholder = document.getElementById('no-document-placeholder');
const viewerLoader = document.getElementById('viewer-loader');
const loaderStatusText = document.getElementById('loader-status-text');
const prevPageBtn = document.getElementById('prev-page-btn');
const nextPageBtn = document.getElementById('next-page-btn');
const pageNumDisplay = document.getElementById('page-num-display');
const proofreadBtn = document.getElementById('proofread-btn');
const langSelect = document.getElementById('lang-select');
const settingsBtn = document.getElementById('settings-btn');
const settingsModal = document.getElementById('settings-modal');
const closeSettingsBtn = document.getElementById('close-settings-btn');
const saveSettingsBtn = document.getElementById('save-settings-btn');
const geminiKeyInput = document.getElementById('gemini-key-input');
const issuesList = document.getElementById('issues-list');

// Rules checkboxes in Settings
const checkQuotes = document.getElementById('check-quotes');
const checkDashes = document.getElementById('check-dashes');
const checkSpaces = document.getElementById('check-spaces');
const checkCorrupt = document.getElementById('check-corrupt');

// Set API key input on load
geminiKeyInput.value = apiKey;

// Initialize Rule Checkboxes from localStorage if saved
const savedRules = JSON.parse(localStorage.getItem('lesmundur_rules') || localStorage.getItem('scribo_rules') || '{}');
if (savedRules.checkQuotes !== undefined) checkQuotes.checked = savedRules.checkQuotes;
if (savedRules.checkDashes !== undefined) checkDashes.checked = savedRules.checkDashes;
if (savedRules.checkSpaces !== undefined) checkSpaces.checked = savedRules.checkSpaces;
if (savedRules.checkCorrupt !== undefined) checkCorrupt.checked = savedRules.checkCorrupt;

/* ---------------- Event Listeners ---------------- */

// Drag & Drop
dropZone.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
        uploadFile(e.target.files[0]);
    }
});

dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('dragover');
});

['dragleave', 'drop'].forEach(eventName => {
    dropZone.addEventListener(eventName, (e) => {
        e.preventDefault();
        dropZone.classList.remove('dragover');
    });
});

dropZone.addEventListener('drop', (e) => {
    if (e.dataTransfer.files.length > 0) {
        uploadFile(e.dataTransfer.files[0]);
    }
});

// Navigation Controls
prevPageBtn.addEventListener('click', () => {
    if (currentPageNum > 1) displayPage(currentPageNum - 1);
});

nextPageBtn.addEventListener('click', () => {
    if (currentPageNum < activeDoc.total_pages) displayPage(currentPageNum + 1);
});

// Run Check Button
proofreadBtn.addEventListener('click', runProofreading);

// Language Select
langSelect.addEventListener('change', (e) => {
    currentLanguage = e.target.value;
});

// Settings Modal Controls
settingsBtn.addEventListener('click', () => {
    geminiKeyInput.value = apiKey; // update input view
    settingsModal.classList.remove('hidden');
});

closeSettingsBtn.addEventListener('click', () => {
    settingsModal.classList.add('hidden');
});

settingsModal.addEventListener('click', (e) => {
    if (e.target === settingsModal) settingsModal.classList.add('hidden');
});

saveSettingsBtn.addEventListener('click', () => {
    apiKey = geminiKeyInput.value.trim();
    localStorage.setItem('lesmundur_gemini_key', apiKey);
    
    // Save rules checkboxes
    const rules = {
        checkQuotes: checkQuotes.checked,
        checkDashes: checkDashes.checked,
        checkSpaces: checkSpaces.checked,
        checkCorrupt: checkCorrupt.checked
    };
    localStorage.setItem('lesmundur_rules', JSON.stringify(rules));
    
    settingsModal.classList.add('hidden');
    
    // Toast notification
    showToast("Settings saved successfully!");
});

// Filter Chips
document.querySelectorAll('.filter-chip').forEach(chip => {
    chip.addEventListener('click', (e) => {
        document.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        currentFilter = chip.dataset.filter;
        renderErrorCards();
        renderHighlights();
    });
});

// Keep coordinates in sync on image load and window resize
pdfImage.addEventListener('load', () => {
    renderHighlights();
});

window.addEventListener('resize', () => {
    if (activeDoc) renderHighlights();
});

/* ---------------- Functions ---------------- */

// Display Toast Message
function showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'toast-notification';
    toast.innerText = message;
    
    // Style inline to avoid bloating CSS
    Object.assign(toast.style, {
        position: 'fixed',
        bottom: '24px',
        right: '24px',
        backgroundColor: '#1e293b',
        color: '#f8fafc',
        border: '1px solid #6366f1',
        padding: '12px 24px',
        borderRadius: '8px',
        boxShadow: '0 10px 15px -3px rgba(0,0,0,0.3)',
        zIndex: '1000',
        fontFamily: 'Outfit',
        fontSize: '14px',
        fontWeight: '500',
        opacity: '0',
        transform: 'translateY(10px)',
        transition: 'opacity 0.3s ease, transform 0.3s ease'
    });
    
    document.body.appendChild(toast);
    
    // Trigger animation
    setTimeout(() => {
        toast.style.opacity = '1';
        toast.style.transform = 'translateY(0)';
    }, 10);
    
    // Fade out and remove
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(10px)';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

// Upload PDF to Server
async function uploadFile(file) {
    showLoader("Uploading & parsing PDF...");
    const formData = new FormData();
    formData.append('file', file);
    
    try {
        const response = await fetch('/api/upload', {
            method: 'POST',
            body: formData
        });
        
        if (!response.ok) {
            const err = await response.json();
            throw new Error(err.detail || "Failed to upload file.");
        }
        
        activeDoc = await response.json();
        
        // Reset states
        currentPageNum = 1;
        checkedPages.clear();
        pageErrors = {};
        activeErrorIndex = null;
        currentFilter = 'all';
        document.querySelectorAll('.filter-chip').forEach(c => {
            if (c.dataset.filter === 'all') c.classList.add('active');
            else c.classList.remove('active');
        });
        
        // Update document info UI
        docFilename.innerText = activeDoc.filename;
        docPageCount.innerText = `${activeDoc.total_pages} page${activeDoc.total_pages > 1 ? 's' : ''}`;
        
        dropZone.classList.add('hidden');
        docDetails.classList.remove('hidden');
        proofreadBtn.disabled = false;
        
        // Generate thumbnails list
        renderThumbnails();
        
        // Display first page
        displayPage(1);
        
    } catch (e) {
        console.error(e);
        alert(e.message);
    } finally {
        hideLoader();
    }
}

// Render thumbnail previews on side-bar
function renderThumbnails() {
    thumbnailsList.innerHTML = '';
    
    activeDoc.pages.forEach(page => {
        const item = document.createElement('div');
        item.className = 'thumbnail-item';
        item.dataset.page = page.page_num;
        if (page.page_num === currentPageNum) item.classList.add('active');
        
        const img = document.createElement('img');
        img.src = page.image_url;
        img.loading = 'lazy';
        
        const label = document.createElement('span');
        label.className = 'thumbnail-label';
        label.innerText = page.page_num;
        
        const badge = document.createElement('span');
        badge.className = 'thumbnail-badge none';
        badge.id = `badge-page-${page.page_num}`;
        
        item.appendChild(img);
        item.appendChild(label);
        item.appendChild(badge);
        
        item.addEventListener('click', () => {
            displayPage(page.page_num);
        });
        
        thumbnailsList.appendChild(item);
    });
}

// Update active states on page selection
function displayPage(page_num) {
    currentPageNum = page_num;
    activeErrorIndex = null;
    
    // Update active thumb
    document.querySelectorAll('.thumbnail-item').forEach(item => {
        if (parseInt(item.dataset.page) === page_num) item.classList.add('active');
        else item.classList.remove('active');
    });
    
    // Update toolbar controls
    pageNumDisplay.innerText = `Page ${page_num} / ${activeDoc.total_pages}`;
    prevPageBtn.disabled = page_num === 1;
    nextPageBtn.disabled = page_num === activeDoc.total_pages;
    
    // Show visual image wrapper
    noDocPlaceholder.classList.add('hidden');
    pdfWrapper.style.display = 'block';
    
    const pageMeta = activeDoc.pages[page_num - 1];
    pdfImage.src = pageMeta.image_url;
    
    // Render logs & visual highlights
    renderErrorCards();
    renderHighlights();
    
    // Scroll viewport to top
    pdfViewport.scrollTop = 0;
    pdfViewport.scrollLeft = 0;
}

// Draw red visual annotations on top of the PDF canvas
function renderHighlights() {
    highlightLayer.innerHTML = '';
    
    const errors = pageErrors[currentPageNum] || [];
    const pageMeta = activeDoc.pages[currentPageNum - 1];
    
    // Wait until image size is valid
    if (pdfImage.clientWidth === 0 || pdfImage.clientHeight === 0) {
        return;
    }
    
    // Calculate page coordinate conversion scale
    const scaleX = pdfImage.clientWidth / pageMeta.width;
    const scaleY = pdfImage.clientHeight / pageMeta.height;
    
    errors.forEach((err, errIdx) => {
        // Skip if filter does not match
        if (currentFilter !== 'all' && err.error_type !== currentFilter) {
            return;
        }
        
        if (!err.rects) return;
        
        err.rects.forEach(rect => {
            const box = document.createElement('div');
            box.className = `highlight-box ${err.severity}`;
            if (errIdx === activeErrorIndex) {
                box.classList.add('active');
            }
            
            // Set position based on scales
            box.style.left = `${rect.x0 * scaleX}px`;
            box.style.top = `${rect.y0 * scaleY}px`;
            box.style.width = `${(rect.x1 - rect.x0) * scaleX}px`;
            box.style.height = `${(rect.y1 - rect.y0) * scaleY}px`;
            
            box.addEventListener('click', (e) => {
                e.stopPropagation();
                selectError(errIdx);
            });
            
            highlightLayer.appendChild(box);
        });
    });
}

// Select an error, highlighting it visually and in the card stack
function selectError(index) {
    activeErrorIndex = index;
    renderHighlights();
    
    // Find matching card and scroll it into view
    const cards = document.querySelectorAll('.issue-item');
    cards.forEach(card => {
        if (parseInt(card.dataset.index) === index) {
            card.classList.add('active');
            card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        } else {
            card.classList.remove('active');
        }
    });
}

// Execute spelling/grammar checks via API backend
async function runProofreading() {
    if (!activeDoc) return;
    
    const promptKey = apiKey || ''; // use browser key if local backend key is missing
    showLoader("Checking spelling & grammar...");
    
    try {
        const response = await fetch(`/api/document/${activeDoc.id}/page/${currentPageNum}/proofread`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                language: currentLanguage,
                gemini_key: promptKey
            })
        });
        
        if (!response.ok) {
            const err = await response.json();
            throw new Error(err.detail || "Proofread request failed.");
        }
        
        const data = await response.json();
        
        // Save errors for the page
        // Filter out errors that are disabled in settings
        let filteredErrors = data.errors || [];
        
        // Apply filter logic based on local rule configurations
        const rules = {
            checkQuotes: checkQuotes.checked,
            checkDashes: checkDashes.checked,
            checkSpaces: checkSpaces.checked,
            checkCorrupt: checkCorrupt.checked
        };
        
        filteredErrors = filteredErrors.filter(err => {
            if (err.source === 'local') {
                if (err.explanation.includes("smart quotes") && !rules.checkQuotes) return false;
                if (err.explanation.includes("numerical range") && !rules.checkDashes) return false;
                if (err.explanation.includes("Multiple consecutive spaces") && !rules.checkSpaces) return false;
                if (err.explanation.includes("Encoding corruption") && !rules.checkCorrupt) return false;
            }
            return true;
        });
        
        pageErrors[currentPageNum] = filteredErrors;
        checkedPages.add(currentPageNum);
        
        // Show status message if any (like warning that Gemini was skipped)
        if (data.message && !data.gemini_checked) {
            showToast(data.message);
        } else {
            showToast(`Page ${currentPageNum} proofread successfully!`);
        }
        
        // Update thumbnail count badge
        updateThumbnailBadge(currentPageNum);
        
        // Update views
        renderErrorCards();
        renderHighlights();
        
    } catch (e) {
        console.error(e);
        alert(e.message);
    } finally {
        hideLoader();
    }
}

// Update error badges on thumbnails sidebar
function updateThumbnailBadge(page_num) {
    const badge = document.getElementById(`badge-page-${page_num}`);
    if (!badge) return;
    
    const errors = pageErrors[page_num] || [];
    if (errors.length > 0) {
        badge.innerText = errors.length;
        badge.className = 'thumbnail-badge';
        
        // Check if there is any critical issue, style color badge
        const hasCritical = errors.some(e => e.severity === 'critical');
        if (hasCritical) {
            badge.style.backgroundColor = 'var(--color-critical)';
        } else {
            badge.style.backgroundColor = 'var(--color-warning)';
        }
    } else {
        badge.innerText = '';
        badge.className = 'thumbnail-badge none';
    }
}

// Populate the right sidebar lists with error cards
function renderErrorCards() {
    issuesList.innerHTML = '';
    
    const errors = pageErrors[currentPageNum] || [];
    const isChecked = checkedPages.has(currentPageNum);
    
    // Filter errors based on active chip
    const filteredErrors = errors.filter(err => {
        if (currentFilter === 'all') return true;
        return err.error_type === currentFilter;
    });
    
    // Update Badge Counter Numbers
    let countAll = 0;
    let countSpelling = 0;
    let countGrammar = 0;
    let countTypography = 0;
    
    errors.forEach(err => {
        countAll++;
        if (err.error_type === 'spelling') countSpelling++;
        if (err.error_type === 'grammar') countGrammar++;
        if (err.error_type === 'typography') countTypography++;
    });
    
    document.getElementById('count-all').innerText = countAll;
    document.getElementById('count-spelling').innerText = countSpelling;
    document.getElementById('count-grammar').innerText = countGrammar;
    document.getElementById('count-typography').innerText = countTypography;
    
    if (!isChecked) {
        issuesList.innerHTML = `
            <div class="empty-issues-placeholder">
                <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="feather-search"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                <p>Select a page and click "Run Check" to scan for errors</p>
            </div>
        `;
        return;
    }
    
    if (filteredErrors.length === 0) {
        issuesList.innerHTML = `
            <div class="empty-issues-placeholder">
                <div class="placeholder-icon">✨</div>
                <p>No issues found! This page is clean for the selected filters.</p>
            </div>
        `;
        return;
    }
    
    // Map over filtered list
    filteredErrors.forEach((err, originalIndex) => {
        // Find the index of this error in the original (unfiltered) list to reference it correctly
        const actualIdx = errors.findIndex(e => e === err);
        
        const card = document.createElement('div');
        card.className = `issue-item ${err.severity}`;
        if (err.error_type === 'grammar' || err.error_type === 'style') card.classList.add('warning');
        if (err.error_type === 'typography') card.classList.add('info');
        
        if (actualIdx === activeErrorIndex) {
            card.classList.add('active');
        }
        card.dataset.index = actualIdx;
        
        card.innerHTML = `
            <div class="issue-meta-row">
                <span class="badge ${err.error_type}">${err.error_type}</span>
                <span class="severity-label">${err.severity}</span>
            </div>
            <div class="issue-comparison">
                <div class="original-phrase">${escapeHtml(err.original_text)}</div>
                <div class="corrected-phrase">${escapeHtml(err.suggested_correction)}</div>
            </div>
            <div class="issue-explanation">
                ${escapeHtml(err.explanation)}
            </div>
            <div class="issue-actions">
                <button class="btn btn-secondary btn-sm ignore-btn">Ignore</button>
                <button class="btn btn-primary btn-sm quickfix-btn">Quick Fix</button>
            </div>
        `;
        
        // Clicking card selects error and highlights it visually
        card.addEventListener('click', () => {
            selectError(actualIdx);
        });
        
        // Card action event listeners
        card.querySelector('.ignore-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            ignoreError(actualIdx);
        });
        
        card.querySelector('.quickfix-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            applyQuickFix(err);
        });
        
        issuesList.appendChild(card);
    });
}

// Ignore an error card
function ignoreError(index) {
    const errors = pageErrors[currentPageNum] || [];
    errors.splice(index, 1);
    pageErrors[currentPageNum] = errors;
    
    activeErrorIndex = null;
    updateThumbnailBadge(currentPageNum);
    renderErrorCards();
    renderHighlights();
    showToast("Error ignored.");
}

// Copy suggested correction to clipboard
function applyQuickFix(err) {
    navigator.clipboard.writeText(err.suggested_correction)
        .then(() => {
            showToast(`Copied correction to clipboard: "${err.suggested_correction}"`);
        })
        .catch(err => {
            console.error('Could not copy text: ', err);
        });
}

// HTML Escaping Utility
function escapeHtml(text) {
    if (!text) return '';
    const map = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    };
    return text.replace(/[&<>"']/g, function(m) { return map[m]; });
}

// Loader UI Display Helpers
function showLoader(statusText) {
    loaderStatusText.innerText = statusText;
    viewerLoader.classList.remove('hidden');
}

function hideLoader() {
    viewerLoader.classList.add('hidden');
}
