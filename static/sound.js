/**
 * Sound Controller using HTML5 Audio & Embedded WAV Data
 * 100% standalone, zero external dependencies, works offline and on file:// URLs.
 */
class SoundController {
    constructor() {
        this.isMuted = false;
        this.volume = 1.0;
        this.drumrollAudio = null;
        this.confettiAudio = null;
        this.chimeAudio = null;

        // Reset any accidental mute state in localStorage
        try {
            localStorage.removeItem('raffle_sound_muted');
        } catch (_) {}

        this.initAudio();
    }

    initAudio() {
        try {
            const data = window.AUDIO_DATA || {};
            
            // Drumroll Audio
            this.drumrollAudio = new Audio();
            this.drumrollAudio.src = data.drumroll || 'drumroll.wav';
            this.drumrollAudio.preload = 'auto';

            // Confetti Audio
            this.confettiAudio = new Audio();
            this.confettiAudio.src = data.confetti || 'confetti.wav';
            this.confettiAudio.preload = 'auto';

            // Chime Audio
            this.chimeAudio = new Audio();
            this.chimeAudio.src = data.chime || 'chime.wav';
            this.chimeAudio.preload = 'auto';
        } catch (e) {
            console.warn('Audio init error:', e);
        }
    }

    /**
     * Unmutes/unlocks audio on user interaction
     */
    initContext() {
        if (!this.drumrollAudio) {
            this.initAudio();
        }
    }

    /**
     * Plays the authentic snare drum roll during suspense
     */
    startDrumRoll() {
        if (this.isMuted) return;
        try {
            if (!this.drumrollAudio) this.initAudio();
            if (this.drumrollAudio) {
                this.drumrollAudio.pause();
                this.drumrollAudio.currentTime = 0;
                this.drumrollAudio.volume = this.volume;
                const p = this.drumrollAudio.play();
                if (p && p.catch) {
                    p.catch(err => console.warn('Drumroll play blocked:', err));
                }
            }
        } catch (e) {
            console.warn('Drumroll error:', e);
        }
    }

    /**
     * Stops the drum roll cleanly
     */
    stopDrumRoll() {
        try {
            if (this.drumrollAudio) {
                this.drumrollAudio.pause();
                this.drumrollAudio.currentTime = 0;
            }
        } catch (e) {}
    }

    /**
     * Plays cannon burst + celebration fanfare when winning number appears
     */
    playConfettiSound() {
        if (this.isMuted) return;
        try {
            this.stopDrumRoll();
            if (!this.confettiAudio) this.initAudio();
            if (this.confettiAudio) {
                this.confettiAudio.pause();
                this.confettiAudio.currentTime = 0;
                this.confettiAudio.volume = this.volume;
                const p = this.confettiAudio.play();
                if (p && p.catch) {
                    p.catch(err => console.warn('Confetti play blocked:', err));
                }
            }
        } catch (e) {
            console.warn('Confetti sound error:', e);
        }
    }

    /**
     * Play test sound when user clicks the sound button in the header
     */
    playTestSound() {
        try {
            if (!this.chimeAudio) this.initAudio();
            if (this.chimeAudio) {
                this.chimeAudio.pause();
                this.chimeAudio.currentTime = 0;
                this.chimeAudio.volume = this.volume;
                const p = this.chimeAudio.play();
                if (p && p.catch) {
                    p.catch(err => console.warn('Chime play blocked:', err));
                }
            }
        } catch (e) {
            console.warn('Test sound error:', e);
        }
    }

    playTick() {
        // Ticks are optional since the drum roll provides the full audio texture
    }

    toggleMute() {
        this.isMuted = !this.isMuted;
        if (this.isMuted) {
            this.stopDrumRoll();
        } else {
            this.playTestSound();
        }
        return this.isMuted;
    }
}

window.soundController = new SoundController();
