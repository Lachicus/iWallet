/**
 * iWallet — Offline Manager
 * Manages an IndexedDB queue for offline API mutations.
 */
const OfflineManager = {
    DB_NAME: 'iwallet_offline_v1',
    STORE_NAME: 'offline_queue',
    db: null,

    /**
     * Initialize the IndexedDB
     */
    async init() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(this.DB_NAME, 1);
            
            request.onupgradeneeded = (e) => {
                this.db = e.target.result;
                if (!this.db.objectStoreNames.contains(this.STORE_NAME)) {
                    this.db.createObjectStore(this.STORE_NAME, { keyPath: 'id' });
                }
            };

            request.onsuccess = (e) => {
                this.db = e.target.result;
                resolve();
            };

            request.onerror = (e) => {
                console.error('OfflineManager init failed', e);
                reject(e);
            };
        });
    },

    /**
     * Add a request to the offline queue
     */
    async queueRequest(method, url, body) {
        if (!this.db) await this.init();
        
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([this.STORE_NAME], 'readwrite');
            const store = transaction.objectStore(this.STORE_NAME);
            
            const reqData = {
                id: Utils.uid(), // Local queue ID
                method,
                url,
                body: JSON.stringify(body),
                timestamp: Date.now()
            };
            
            const request = store.add(reqData);
            request.onsuccess = () => resolve(reqData);
            request.onerror = (e) => reject(e);
        });
    },

    /**
     * Get all queued requests, ordered by timestamp
     */
    async getQueue() {
        if (!this.db) await this.init();
        
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([this.STORE_NAME], 'readonly');
            const store = transaction.objectStore(this.STORE_NAME);
            const request = store.getAll();
            
            request.onsuccess = () => {
                // Return sorted by timestamp just in case
                resolve((request.result || []).sort((a, b) => a.timestamp - b.timestamp));
            };
            request.onerror = (e) => reject(e);
        });
    },

    /**
     * Remove a request from the queue
     */
    async removeRequest(id) {
        if (!this.db) await this.init();
        
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([this.STORE_NAME], 'readwrite');
            const store = transaction.objectStore(this.STORE_NAME);
            const request = store.delete(id);
            request.onsuccess = () => resolve();
            request.onerror = (e) => reject(e);
        });
    },

    /**
     * Synchronize queued requests with the server
     */
    async sync() {
        if (!navigator.onLine) return;
        
        const queue = await this.getQueue();
        if (queue.length === 0) return;
        
        if (typeof App !== 'undefined' && App.toast) {
            App.toast(`Syncing ${queue.length} offline actions...`, 'info');
        }

        let syncSuccess = true;
        
        for (const req of queue) {
            try {
                // We use options.skipQueue = true to prevent infinite loops if fetch fails
                await API.request(req.method, req.url.replace(API.BASE_URL, ''), JSON.parse(req.body), { skipQueue: true });
                await this.removeRequest(req.id);
            } catch (err) {
                console.error('Sync failed for request', req, err);
                if (err.message && err.message.includes('offline')) {
                    // Stop trying if we went offline again
                    syncSuccess = false;
                    break;
                } else if (err.message && err.message.includes('Authentication')) {
                    // Auth error, might need to re-login, stop sync
                    syncSuccess = false;
                    break;
                }
                // If it's another kind of error (e.g. 400 Bad Request), we should probably delete it to not block the queue
                // But for now we just remove it to clear the queue
                await this.removeRequest(req.id);
            }
        }
        
        if (syncSuccess && typeof App !== 'undefined' && App.toast) {
            App.toast('Offline changes synced successfully.', 'success');
            // Refresh current view data just in case
            if (typeof Router !== 'undefined') Router.navigate();
        }
    }
};

// Initialize early
document.addEventListener('DOMContentLoaded', () => OfflineManager.init().catch(console.warn));
