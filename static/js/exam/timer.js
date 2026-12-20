/* exam/timer.js — timer + autosave hooks */


    async initOfflineStorage() {
        try {
            storageManager = new ExamStorageManager();
            await storageManager.init();
            syncWorker = new AnswerSyncWorker(storageManager, () => this.getToken());
            journalWorker = new AnswerJournalWorker(() => this.getToken());

            console.log('📦 Offline storage initialized');
        } catch (error) {
            console.warn('Offline storage initialization failed:', error);
        }
    }

    setupAutoSave() {
        // Periodic sync is handled by syncWorker and journalWorker; keep as clean no-op for compatibility.
        if (this.autoSaveInterval) {
            clearInterval(this.autoSaveInterval);
            this.autoSaveInterval = null;
        }
    }

    setupTimer() {
        this.updateTimer();
        this.timerInterval = setInterval(() => {
            this.updateTimer();
        }, 1000);
    }

    async updateTimer() {
        // Skip countdown if exam is paused
        if (this.globallyPaused) {
            return; // Timer frozen during pause
        }

        const now = Date.now() + this.serverTimeOffset;
        const remaining = Math.max(0, this.endTime - now);

        const hours = Math.floor(remaining / (1000 * 60 * 60));
        const minutes = Math.floor((remaining % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((remaining % (1000 * 60)) / 1000);

        const timerElement = document.getElementById('timer-value');
        const timerContainer = document.getElementById('timer-container');
        if (timerElement) {
            const nextText = hours > 0
                ? `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
                : `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
            if (timerElement.textContent !== nextText) {
                timerElement.textContent = nextText;
            }

            const nextState = remaining <= 60000
                ? 'danger'
                : (remaining <= 300000 ? 'warning' : 'normal');

            if (this._lastTimerState !== nextState) {
                this._lastTimerState = nextState;
                timerElement.classList.remove('timer-warning', 'timer-danger');
                if (timerContainer) {
                    timerContainer.classList.remove('warning', 'danger');
                }

                if (nextState === 'danger') {
                    timerElement.classList.add('timer-danger');
                    if (timerContainer) timerContainer.classList.add('danger');
                } else if (nextState === 'warning') {
                    timerElement.classList.add('timer-warning');
                    if (timerContainer) timerContainer.classList.add('warning');
                }
            }
        }

        this.pushTimerStateToNative(false);

        if (remaining <= 0) {
            clearInterval(this.timerInterval);

            // CRITICAL FIX: Don't await showAlert - it blocks auto-submit!
            // Instead, show non-blocking notification and submit immediately
            console.log('⏰ Timer expired! Auto-submitting exam...');
            showNotification('Waktu ujian telah habis! Mengumpulkan ujian...', 'warning');

            // Submit immediately without confirmation
            this.submitExam(false);
        }
    }

    disableBeforeUnload() {
        this.allowUnload = true;
        if (this._beforeUnloadHandler) {
            window.removeEventListener('beforeunload', this._beforeUnloadHandler);
            this._beforeUnloadHandler = null;
        }
    }

    setupBeforeUnload() {
        if (this._beforeUnloadHandler) {
            window.removeEventListener('beforeunload', this._beforeUnloadHandler);
        }
        this._beforeUnloadHandler = (e) => {
            if (this.allowUnload || this.submitInProgress || this.serverSubmitHandled || this.serverKickHandled) {
                return;
            }
            this.autoSave();
            e.preventDefault();
            e.returnValue = 'Anda yakin ingin meninggalkan ujian?';
            return e.returnValue;
        };
        window.addEventListener('beforeunload', this._beforeUnloadHandler);
    }
