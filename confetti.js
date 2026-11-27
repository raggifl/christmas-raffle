/**
 * Realistic Canvas Confetti System
 * Standalone, zero external dependencies, 60fps canvas particle engine.
 */
class ConfettiCannon {
    constructor() {
        this.canvas = null;
        this.ctx = null;
        this.particles = [];
        this.animationFrame = null;
        this.colors = [
            '#f58220', // Brand Orange
            '#ffa34d', // Bright Orange
            '#ffd700', // Gold
            '#ff6200', // Deep Orange
            '#ffffff', // Brilliant White
            '#ffbe76'  // Peach Amber
        ];
        this.initCanvas();
    }

    initCanvas() {
        let canvas = document.getElementById('confetti-canvas');
        if (!canvas) {
            canvas = document.createElement('canvas');
            canvas.id = 'confetti-canvas';
            canvas.style.position = 'fixed';
            canvas.style.top = '0';
            canvas.style.left = '0';
            canvas.style.width = '100vw';
            canvas.style.height = '100vh';
            canvas.style.pointerEvents = 'none';
            canvas.style.zIndex = '9999';
            document.body.appendChild(canvas);
        }
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.resize();
        window.addEventListener('resize', () => this.resize());
    }

    resize() {
        if (!this.canvas) return;
        this.canvas.width = window.innerWidth * window.devicePixelRatio;
        this.canvas.height = window.innerHeight * window.devicePixelRatio;
        this.ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    }

    /**
     * Trigger massive dual-side cannon blast and central fountain
     */
    fireCelebration(playSound = false) {
        if (!this.canvas) this.initCanvas();
        const width = window.innerWidth;
        const height = window.innerHeight;

        // Sound trigger if requested
        if (playSound && window.soundController) {
            window.soundController.playConfettiSound();
        }

        // Left cannon burst
        this.addBurst(width * 0.1, height * 0.85, 90, 60, -45);
        // Right cannon burst
        this.addBurst(width * 0.9, height * 0.85, 90, 60, -135);
        // Center grand blast
        this.addBurst(width * 0.5, height * 0.6, 120, 80, -90);

        if (!this.animationFrame) {
            this.loop();
        }
    }

    addBurst(x, y, count, speed, baseAngleDeg) {
        const baseAngle = (baseAngleDeg * Math.PI) / 180;
        const spread = (60 * Math.PI) / 180;

        for (let i = 0; i < count; i++) {
            const angle = baseAngle + (Math.random() - 0.5) * spread;
            const velocity = (Math.random() * 0.7 + 0.5) * speed;
            const size = Math.random() * 8 + 6;
            const color = this.colors[Math.floor(Math.random() * this.colors.length)];
            const isRibbon = Math.random() > 0.4;

            this.particles.push({
                x,
                y,
                vx: Math.cos(angle) * velocity,
                vy: Math.sin(angle) * velocity,
                rotation: Math.random() * 360,
                rotSpeed: (Math.random() - 0.5) * 15,
                wobble: Math.random() * 10,
                wobbleSpeed: Math.random() * 0.1 + 0.05,
                size,
                isRibbon,
                color,
                gravity: 0.35 + Math.random() * 0.2,
                drag: 0.94 + Math.random() * 0.03,
                opacity: 1,
                decay: Math.random() * 0.005 + 0.003
            });
        }
    }

    loop() {
        const width = window.innerWidth;
        const height = window.innerHeight;
        this.ctx.clearRect(0, 0, width, height);

        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];

            // Update particle physics
            p.vx *= p.drag;
            p.vy = p.vy * p.drag + p.gravity;
            p.x += p.vx;
            p.y += p.vy;
            p.rotation += p.rotSpeed;
            p.wobble += p.wobbleSpeed;
            p.opacity -= p.decay;

            if (p.opacity <= 0 || p.y > height + 50) {
                this.particles.splice(i, 1);
                continue;
            }

            // Draw particle
            this.ctx.save();
            this.ctx.globalAlpha = Math.max(0, p.opacity);
            this.ctx.translate(p.x, p.y);
            this.ctx.rotate((p.rotation * Math.PI) / 180);

            const scaleX = Math.cos(p.wobble);
            this.ctx.scale(scaleX, 1);

            this.ctx.fillStyle = p.color;
            if (p.isRibbon) {
                this.ctx.fillRect(-p.size / 2, -p.size * 1.5, p.size, p.size * 3);
            } else {
                this.ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
            }

            this.ctx.restore();
        }

        if (this.particles.length > 0) {
            this.animationFrame = requestAnimationFrame(() => this.loop());
        } else {
            this.animationFrame = null;
            this.ctx.clearRect(0, 0, width, height);
        }
    }

    clear() {
        this.particles = [];
        if (this.animationFrame) {
            cancelAnimationFrame(this.animationFrame);
            this.animationFrame = null;
        }
        if (this.ctx && this.canvas) {
            this.ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
        }
    }
}

window.confettiCannon = new ConfettiCannon();
