/**
 * Company Party Raffle - Core Controller & Game Logic
 */

class RaffleApp {
    constructor() {
        this.STORAGE_KEY = 'company_raffle_state_v1';
        
        // Default configuration
        this.minNumber = 1;
        this.maxNumber = 50;
        this.prizes = [];
        this.excludedNumbers = new Set();
        this.drawnWinners = []; // Array of { number, timestamp, prizeName, drawIndex }
        this.availablePool = [];
        this.currentWinner = null;
        this.isDrawing = false;

        this.init();
    }

    init() {
        this.loadState();
        this.bindElements();
        this.bindEvents();
        this.initChristmasDecorations();
        this.updateUI();
        this.updateAudioButtonState();
    }

    /* ==========================================================================
       State Management & Storage
       ========================================================================== */
    loadState() {
        try {
            const raw = localStorage.getItem(this.STORAGE_KEY);
            if (raw) {
                const data = JSON.parse(raw);
                this.minNumber = parseInt(data.minNumber, 10) || 1;
                this.maxNumber = parseInt(data.maxNumber, 10) || 50;
                this.prizes = Array.isArray(data.prizes) ? data.prizes : [];
                this.excludedNumbers = new Set(Array.isArray(data.excludedNumbers) ? data.excludedNumbers : []);
                this.drawnWinners = Array.isArray(data.drawnWinners) ? data.drawnWinners : [];
                this.currentWinner = data.currentWinner || null;
            }
        } catch (e) {
            console.error('Error loading raffle state:', e);
        }
        this.rebuildAvailablePool();
    }

    saveState() {
        try {
            const data = {
                minNumber: this.minNumber,
                maxNumber: this.maxNumber,
                prizes: this.prizes,
                excludedNumbers: Array.from(this.excludedNumbers),
                drawnWinners: this.drawnWinners,
                currentWinner: this.currentWinner
            };
            localStorage.setItem(this.STORAGE_KEY, JSON.stringify(data));
        } catch (e) {
            console.error('Error saving raffle state:', e);
        }
    }

    rebuildAvailablePool() {
        const drawnSet = new Set(this.drawnWinners.map(w => w.number));
        this.availablePool = [];
        for (let i = this.minNumber; i <= this.maxNumber; i++) {
            if (!drawnSet.has(i) && !this.excludedNumbers.has(i)) {
                this.availablePool.push(i);
            }
        }
    }

    /* ==========================================================================
       DOM Elements & Event Listeners
       ========================================================================== */
    bindElements() {
        this.el = {
            // Stats
            statRemaining: document.getElementById('stat-remaining'),
            statTotal: document.getElementById('stat-total'),
            statDrawn: document.getElementById('stat-drawn'),
            
            // Stage
            prizeBanner: document.getElementById('prize-banner'),
            prizeTitle: document.getElementById('prize-title'),
            rollerNumber: document.getElementById('roller-number'),
            stageStatus: document.getElementById('stage-status'),
            btnDraw: document.getElementById('btn-draw'),
            
            // Grid
            numberGrid: document.getElementById('number-grid'),
            
            // History
            historyList: document.getElementById('history-list'),
            winnerCountBadge: document.getElementById('winner-count-badge'),
            btnUndoDraw: document.getElementById('btn-undo-draw'),
            btnExportWinners: document.getElementById('btn-export-winners'),

            // Modals
            settingsModal: document.getElementById('settings-modal'),
            confirmModal: document.getElementById('confirm-modal'),
            btnSettings: document.getElementById('btn-settings'),
            btnCloseSettings: document.getElementById('btn-close-settings'),
            btnSaveSettings: document.getElementById('btn-save-settings'),
            btnCancelSettings: document.getElementById('btn-cancel-settings'),
            inputMin: document.getElementById('input-min'),
            inputMax: document.getElementById('input-max'),
            inputPrizes: document.getElementById('input-prizes'),
            presetButtons: document.querySelectorAll('.btn-preset'),
            btnStartNewRaffle: document.getElementById('btn-start-new-raffle'),
            
            // Confirmation modal
            btnConfirmAction: document.getElementById('btn-confirm-action'),
            btnCancelConfirm: document.getElementById('btn-cancel-confirm'),
            confirmMessage: document.getElementById('confirm-message'),

            // Controls
            btnMute: document.getElementById('btn-mute'),
            btnFullscreen: document.getElementById('btn-fullscreen')
        };
    }

    bindEvents() {
        // Unlock Web Audio API on first user interaction
        const unlockAudio = () => {
            if (window.soundController) {
                window.soundController.initContext();
            }
        };
        document.addEventListener('click', unlockAudio, { once: true, passive: true });
        document.addEventListener('keydown', unlockAudio, { once: true, passive: true });
        document.addEventListener('touchstart', unlockAudio, { once: true, passive: true });

        // Draw Winner Button
        this.el.btnDraw.addEventListener('click', () => this.drawWinner());

        // Keyboard Shortcuts
        window.addEventListener('keydown', (e) => {
            // Ignore if typing in an input
            if (['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;

            if (e.code === 'Space' || e.key === 'Enter') {
                e.preventDefault();
                if (!this.isDrawing && !this.isModalOpen()) {
                    this.drawWinner();
                }
            } else if (e.key === 'f' || e.key === 'F') {
                this.toggleFullscreen();
            } else if (e.key === 'm' || e.key === 'M') {
                this.toggleMute();
            } else if (e.key === 'Escape') {
                this.closeAllModals();
            }
        });

        // Audio Toggle
        this.el.btnMute.addEventListener('click', () => this.toggleMute());

        // Fullscreen Toggle
        this.el.btnFullscreen.addEventListener('click', () => this.toggleFullscreen());

        // History Actions (if present)
        if (this.el.btnUndoDraw) this.el.btnUndoDraw.addEventListener('click', () => this.undoLastDraw());
        if (this.el.btnExportWinners) this.el.btnExportWinners.addEventListener('click', () => this.exportWinners());

        // Settings Modal
        this.el.btnSettings.addEventListener('click', () => this.openSettingsModal());
        this.el.btnCloseSettings.addEventListener('click', () => this.closeSettingsModal());
        this.el.btnCancelSettings.addEventListener('click', () => this.closeSettingsModal());
        this.el.btnSaveSettings.addEventListener('click', () => this.saveSettings());

        // Settings Presets
        this.el.presetButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                const max = parseInt(btn.dataset.max, 10);
                this.el.inputMin.value = 1;
                this.el.inputMax.value = max;
                this.updatePresetButtons(max);
            });
        });

        // Start New Raffle
        this.el.btnStartNewRaffle.addEventListener('click', () => {
            this.promptConfirm(
                'Are you sure you want to start a brand new raffle? This will clear all drawn winners and history.',
                () => this.startNewRaffle()
            );
        });

        // Backdrop click to close modals
        [this.el.settingsModal, this.el.confirmModal].forEach(modal => {
            modal.addEventListener('click', (e) => {
                if (e.target === modal) this.closeAllModals();
            });
        });
    }

    /* ==========================================================================
       Raffle Draw Animation & Core Logic
       ========================================================================== */
    drawWinner() {
        if (this.isDrawing) return;

        // Initialize sound context on user interaction
        if (window.soundController) {
            try {
                window.soundController.initContext();
            } catch (e) {
                console.warn('Sound init error:', e);
            }
        }

        if (this.availablePool.length === 0) {
            this.showToast('All numbers have been drawn! Start a new raffle in ⚙️ Settings.');
            return;
        }

        if (window.soundController && window.soundController.isMuted) {
            this.showToast('🔇 Sound is currently muted. Click 🔇 in the top right or press M to unmute.');
        }

        try {
            this.isDrawing = true;
            this.el.btnDraw.disabled = true;
            if (this.el.btnUndoDraw) this.el.btnUndoDraw.disabled = true;

            // Select winning number cryptographically
            const randomIndex = this.getSecureRandomIndex(this.availablePool.length);
            const winningNumber = this.availablePool[randomIndex];

            // Suspense Animation setup
            const duration = 3800; // 3.8 seconds total duration
            const startTime = performance.now();
            let lastTickTime = 0;
            let tickInterval = 50; // starts fast (50ms)

            // Start suspense crescendo snare drum roll
            if (window.soundController) {
                try {
                    window.soundController.startDrumRoll(duration / 1000);
                } catch (e) {
                    console.warn('Drumroll error:', e);
                }
            }

            this.el.rollerNumber.classList.remove('winner');
            this.el.rollerNumber.classList.add('rolling');
            this.el.stageStatus.textContent = '🎅 Santa is picking a lucky number... 🎁✨';
            this.el.stageStatus.classList.remove('winning');

            // Animation frame loop
            const animateRoll = (currentTime) => {
                const elapsed = currentTime - startTime;
                const progress = Math.min(elapsed / duration, 1);

                // Easing function: cubic decelerate
                // Progress goes from 0 to 1, speed decreases dramatically at the end
                const easeOut = 1 - Math.pow(1 - progress, 3);
                tickInterval = 40 + easeOut * 420; // decelerates from 40ms to ~460ms between ticks

                // When interval elapses, pick a random teaser number to display
                if (currentTime - lastTickTime >= tickInterval && progress < 1) {
                    lastTickTime = currentTime;
                    
                    // Pick random number from pool to show teaser
                    const teaserNum = this.availablePool[Math.floor(Math.random() * this.availablePool.length)];
                    this.el.rollerNumber.textContent = teaserNum;

                    // Play decelerating tick sound
                    if (window.soundController) {
                        try {
                            const pitch = 1.2 - easeOut * 0.4;
                            window.soundController.playTick(pitch);
                        } catch (_) {}
                    }
                }

                if (progress < 1) {
                    requestAnimationFrame(animateRoll);
                } else {
                    // Suspense done! Clean up drumroll and reveal winner
                    if (window.soundController) {
                        try {
                            window.soundController.stopDrumRoll();
                        } catch (_) {}
                    }
                    this.finishDraw(winningNumber);
                }
            };

            requestAnimationFrame(animateRoll);
        } catch (err) {
            console.error('Error during drawWinner:', err);
            this.isDrawing = false;
            this.el.btnDraw.disabled = false;
        }
    }

    finishDraw(winnerNumber) {
        try {
            this.currentWinner = winnerNumber;
            
            // Remove from available pool
            const poolIndex = this.availablePool.indexOf(winnerNumber);
            if (poolIndex > -1) {
                this.availablePool.splice(poolIndex, 1);
            }

            // Determine prize name
            const drawIndex = this.drawnWinners.length + 1;
            const prizeName = this.prizes[drawIndex - 1] || `Prize Round #${drawIndex}`;

            // Add to history
            this.drawnWinners.unshift({
                number: winnerNumber,
                timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
                prizeName: prizeName,
                drawIndex: drawIndex
            });

            // Visual Reveal
            this.el.rollerNumber.classList.remove('rolling');
            this.el.rollerNumber.classList.add('winner');
            this.el.rollerNumber.textContent = winnerNumber;

            this.el.stageStatus.innerHTML = `🎄 WINNER: <strong style="color: var(--accent-orange); margin-left: 4px;">#${winnerNumber}</strong>! 🎁🎅`;
            this.el.stageStatus.classList.add('winning');

            // Play celebration confetti sound (cannon blast, paper flutter & fanfare) and fire confetti cannons
            if (window.soundController) {
                try {
                    window.soundController.playConfettiSound();
                } catch (e) {
                    console.warn('Sound error:', e);
                }
            }
            if (window.confettiCannon) {
                try {
                    window.confettiCannon.fireCelebration();
                } catch (e) {
                    console.warn('Confetti error:', e);
                }
            }

            this.saveState();
            this.updateUI();
        } catch (err) {
            console.error('Error in finishDraw:', err);
        } finally {
            this.isDrawing = false;
            this.el.btnDraw.disabled = this.availablePool.length === 0;
            if (this.el.btnUndoDraw) this.el.btnUndoDraw.disabled = false;
        }
    }

    getSecureRandomIndex(max) {
        if (window.crypto && window.crypto.getRandomValues) {
            const array = new Uint32Array(1);
            window.crypto.getRandomValues(array);
            return array[0] % max;
        }
        return Math.floor(Math.random() * max);
    }

    /* ==========================================================================
       UI Updates & History List
       ========================================================================== */
    updateUI() {
        const remaining = this.availablePool.length;

        // Button state
        if (remaining === 0) {
            this.el.btnDraw.disabled = true;
            this.el.stageStatus.textContent = '🏆 All numbers have been drawn!';
        } else if (!this.isDrawing) {
            this.el.btnDraw.disabled = false;
        }

        if (this.el.numberGrid) {
            this.renderNumberGrid();
        }
        this.renderHistoryList();
    }

    renderNumberGrid() {
        if (!this.el.numberGrid) return;
        this.el.numberGrid.innerHTML = '';
        const drawnMap = new Map();
        this.drawnWinners.forEach(w => drawnMap.set(w.number, w.drawIndex));

        for (let num = this.minNumber; num <= this.maxNumber; num++) {
            const tile = document.createElement('div');
            tile.className = 'num-tile';
            tile.textContent = num;
            tile.dataset.number = num;

            if (this.currentWinner === num) {
                tile.classList.add('winner-active');
            } else if (drawnMap.has(num)) {
                tile.classList.add('drawn');
                tile.title = `Drawn #${drawnMap.get(num)}`;
            } else if (this.excludedNumbers.has(num)) {
                tile.classList.add('excluded');
                tile.title = 'Excluded from raffle (click to restore)';
            } else {
                tile.title = 'Available (click to exclude/include)';
            }

            tile.addEventListener('click', () => {
                if (this.isDrawing || drawnMap.has(num)) return;
                this.toggleExcludeNumber(num);
            });

            this.el.numberGrid.appendChild(tile);
        }
    }

    toggleExcludeNumber(num) {
        if (this.excludedNumbers.has(num)) {
            this.excludedNumbers.delete(num);
            this.showToast(`Number ${num} added back to raffle.`);
        } else {
            this.excludedNumbers.add(num);
            this.showToast(`Number ${num} excluded from raffle.`);
        }
        this.rebuildAvailablePool();
        this.saveState();
        this.updateUI();
    }

    renderHistoryList() {
        if (!this.el.historyList) return;
        this.el.historyList.innerHTML = '';

        if (this.el.btnUndoDraw) {
            this.el.btnUndoDraw.disabled = this.drawnWinners.length === 0 || this.isDrawing;
        }

        if (this.drawnWinners.length === 0) {
            this.el.historyList.innerHTML = `
                <span class="history-empty-text">No numbers drawn yet</span>
            `;
            return;
        }

        // Render the winning numbers directly under "Winner History"
        this.drawnWinners.forEach(winner => {
            const badge = document.createElement('div');
            badge.className = 'winner-num-badge';
            badge.textContent = winner.number;
            badge.title = `Drawn #${winner.drawIndex}`;
            this.el.historyList.appendChild(badge);
        });
    }

    undoLastDraw() {
        if (this.drawnWinners.length === 0 || this.isDrawing) return;

        const lastWinner = this.drawnWinners.shift(); // Remove the most recent winner
        this.showToast(`Undid draw for Number ${lastWinner.number}.`);

        // If it was the current winner on stage, reset or show the previous one
        if (this.currentWinner === lastWinner.number) {
            this.currentWinner = this.drawnWinners.length > 0 ? this.drawnWinners[0].number : null;
            if (this.currentWinner !== null) {
                this.el.rollerNumber.textContent = this.currentWinner;
            } else {
                this.el.rollerNumber.textContent = '??';
                this.el.rollerNumber.classList.remove('winner');
                this.el.stageStatus.textContent = 'Ready for the next draw!';
                this.el.stageStatus.classList.remove('winning');
            }
        }

        this.rebuildAvailablePool();
        this.saveState();
        this.updateUI();
    }

    exportWinners() {
        if (this.drawnWinners.length === 0) {
            this.showToast('No winners to export yet.');
            return;
        }

        // Generate CSV text
        let csvContent = 'Draw Order,Number,Prize,Time\n';
        // reverse to list 1st winner first
        const sorted = [...this.drawnWinners].reverse();
        sorted.forEach(w => {
            csvContent += `"${w.drawIndex}","${w.number}","${w.prizeName}","${w.timestamp}"\n`;
        });

        // Copy to clipboard
        navigator.clipboard.writeText(csvContent).then(() => {
            this.showToast('📋 Winners copied to clipboard as CSV!');
        }).catch(() => {
            // Fallback download file
            const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `raffle_winners_${new Date().toISOString().slice(0, 10)}.csv`;
            a.click();
            URL.revokeObjectURL(url);
            this.showToast('💾 Winners CSV downloaded!');
        });
    }

    /* ==========================================================================
       Settings & New Raffle Setup
       ========================================================================== */
    openSettingsModal() {
        this.el.inputMin.value = this.minNumber;
        this.el.inputMax.value = this.maxNumber;
        if (this.el.inputPrizes) this.el.inputPrizes.value = this.prizes.join('\n');
        this.updatePresetButtons(this.maxNumber);
        this.el.settingsModal.classList.add('open');
    }

    closeSettingsModal() {
        this.el.settingsModal.classList.remove('open');
    }

    updatePresetButtons(activeMax) {
        this.el.presetButtons.forEach(btn => {
            const max = parseInt(btn.dataset.max, 10);
            if (max === activeMax) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        });
    }

    saveSettings() {
        const min = parseInt(this.el.inputMin.value, 10) || 1;
        const max = parseInt(this.el.inputMax.value, 10) || 50;

        if (min >= max) {
            alert('Minimum number must be smaller than maximum number!');
            return;
        }

        this.minNumber = min;
        this.maxNumber = max;
        
        // Parse prizes if field exists
        if (this.el.inputPrizes) {
            this.prizes = this.el.inputPrizes.value
                .split('\n')
                .map(p => p.trim())
                .filter(p => p.length > 0);
        }

        // Filter out excluded numbers outside new range
        const validExcluded = new Set();
        this.excludedNumbers.forEach(n => {
            if (n >= this.minNumber && n <= this.maxNumber) validExcluded.add(n);
        });
        this.excludedNumbers = validExcluded;

        this.rebuildAvailablePool();
        this.saveState();
        this.updateUI();
        this.closeSettingsModal();
        this.showToast('⚙️ Raffle settings saved.');
    }

    startNewRaffle() {
        const min = parseInt(this.el.inputMin.value, 10) || 1;
        const max = parseInt(this.el.inputMax.value, 10) || 50;

        this.minNumber = min;
        this.maxNumber = max;
        if (this.el.inputPrizes) {
            this.prizes = this.el.inputPrizes.value
                .split('\n')
                .map(p => p.trim())
                .filter(p => p.length > 0);
        }

        this.drawnWinners = [];
        this.excludedNumbers.clear();
        this.currentWinner = null;

        // Reset stage display
        this.el.rollerNumber.textContent = '??';
        this.el.rollerNumber.classList.remove('winner', 'rolling');
        this.el.stageStatus.textContent = 'New raffle started! Ready to draw.';
        this.el.stageStatus.classList.remove('winning');

        if (window.confettiCannon) {
            window.confettiCannon.clear();
        }

        this.rebuildAvailablePool();
        this.saveState();
        this.updateUI();
        this.closeSettingsModal();
        this.showToast(`🎉 New Raffle started (${min} to ${max})!`);
    }

    promptConfirm(message, onConfirm) {
        this.el.confirmMessage.textContent = message;
        this.el.confirmModal.classList.add('open');

        const handleConfirm = () => {
            this.el.confirmModal.classList.remove('open');
            this.el.btnConfirmAction.removeEventListener('click', handleConfirm);
            this.el.btnCancelConfirm.removeEventListener('click', handleCancel);
            onConfirm();
        };

        const handleCancel = () => {
            this.el.confirmModal.classList.remove('open');
            this.el.btnConfirmAction.removeEventListener('click', handleConfirm);
            this.el.btnCancelConfirm.removeEventListener('click', handleCancel);
        };

        this.el.btnConfirmAction.addEventListener('click', handleConfirm);
        this.el.btnCancelConfirm.addEventListener('click', handleCancel);
    }

    closeAllModals() {
        this.el.settingsModal.classList.remove('open');
        this.el.confirmModal.classList.remove('open');
    }

    isModalOpen() {
        return this.el.settingsModal.classList.contains('open') || this.el.confirmModal.classList.contains('open');
    }

    /* ==========================================================================
       Controls & Helpers
       ========================================================================== */
    toggleMute() {
        if (!window.soundController) return;
        const muted = window.soundController.toggleMute();
        this.updateAudioButtonState();
        this.showToast(muted ? '🔇 Sound Muted' : '🔊 Sound Enabled');
    }

    updateAudioButtonState() {
        if (!window.soundController) return;
        const isMuted = window.soundController.isMuted;
        this.el.btnMute.innerHTML = isMuted ? '🔇' : '🔊';
        this.el.btnMute.title = isMuted ? 'Unmute sound (M)' : 'Mute sound (M)';
        this.el.btnMute.classList.toggle('active', !isMuted);
    }

    toggleFullscreen() {
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch(() => {});
            this.el.btnFullscreen.innerHTML = '⤓';
            this.el.btnFullscreen.title = 'Exit Fullscreen (F)';
        } else {
            if (document.exitFullscreen) {
                document.exitFullscreen();
            }
            this.el.btnFullscreen.innerHTML = '⛶';
            this.el.btnFullscreen.title = 'Fullscreen / Projector Mode (F)';
        }
    }

    initChristmasDecorations() {
        const container = document.getElementById('christmas-decorations');
        if (!container) return;

        container.innerHTML = '';
        const emojis = ['🎄', '🎅', '🎁', '❄️', '🔔', '🦌', '☃️', '⭐', '🧦', '✨', '🍪', '🕯️'];
        const count = 26;

        for (let i = 0; i < count; i++) {
            const item = document.createElement('div');
            item.className = 'xmas-item';
            item.textContent = emojis[Math.floor(Math.random() * emojis.length)];

            // Scatter randomly across the viewport
            const x = (Math.random() * 95).toFixed(1);
            const y = (Math.random() * 93).toFixed(1);
            const size = (Math.random() * 1.5 + 1.2).toFixed(1);
            const delay = -(Math.random() * 10).toFixed(1);
            const duration = (Math.random() * 5 + 5).toFixed(1);
            const opacity = (Math.random() * 0.28 + 0.22).toFixed(2);

            item.style.left = `${x}vw`;
            item.style.top = `${y}vh`;
            item.style.fontSize = `${size}rem`;
            item.style.opacity = `${opacity}`;
            item.style.animationDelay = `${delay}s`;
            item.style.animationDuration = `${duration}s`;

            container.appendChild(item);
        }
    }

    showToast(message) {
        let container = document.querySelector('.toast-container');
        if (!container) {
            container = document.createElement('div');
            container.className = 'toast-container';
            document.body.appendChild(container);
        }

        const toast = document.createElement('div');
        toast.className = 'toast';
        toast.textContent = message;
        container.appendChild(toast);

        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transition = 'opacity 0.3s ease';
            setTimeout(() => toast.remove(), 300);
        }, 2600);
    }
}

// Initialize on DOM Ready
document.addEventListener('DOMContentLoaded', () => {
    window.raffleApp = new RaffleApp();
});
