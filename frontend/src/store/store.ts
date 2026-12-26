import { accountPreview, hasNoIdSession } from '../http/accountPreview';
import { isAxiosError } from 'axios';
import { makeAutoObservable, runInAction } from 'mobx';
import { idStart, signedOut } from '../http';
import { UserItem } from '../models/types';
import ApiService from '../services/ApiService';

export default class Store {
    profile?: UserItem;
    portrait?: { name: string; photo: string } | null;
    private lookup?: AbortController;

    async refreshPortrait() {
        const key = this.profile?.profile_key;
        this.lookup?.abort();
        if (!key) { this.portrait = null; return; }
        const controller = new AbortController();
        this.lookup = controller;
        const timer = setTimeout(() => controller.abort(), 4500);
        let next = null;
        try {
            const response = await accountPreview(controller.signal);
            const data = response.status === 200 ? await response.json() : null;
            // Another tab can switch the platform session while this tab is open.
            if (data?.profile_key !== key) return;
            const name = [data.first_name, data.last_name].filter(Boolean).join(' ').trim();
            const url = new URL(data.avatar_url || '/', 'https://api.innoprog.ru');
            const photo = ['https://api.innoprog.ru', 'https://bot.innoprog.ru'].includes(url.origin)
                && url.pathname.startsWith('/image/') ? url.href : '';
            next = { name, photo };
        } catch {
            // Profile presentation must never block the catalog.
        } finally {
            clearTimeout(timer);
            if (this.lookup === controller && this.profile?.profile_key === key) {
                const value = next;
                runInAction(() => { this.portrait = value; });
            }
        }
    }
    showWelcome = false;
    restoring = true;
    signingOut = false;
    logoutFailed = false;
    private checking = false;

    constructor() {
        makeAutoObservable(this);
    }

    get isAuth() {
        return Boolean(this.profile);
    }

    async checkAuth(initial = false) {
        if (this.checking || this.signingOut) return;
        this.checking = true;
        this.restoring = true;
        try {
            const { data } = await ApiService.getProfile();
            if (!data || typeof data.username !== 'string' || !data.username) {
                throw new Error('Invalid profile');
            }
            runInAction(() => {
                if (this.profile && this.profile.username !== data.username) {
                    window.location.replace('/projects');
                    return;
                }
                this.profile = data;
                void this.refreshPortrait();
                this.restoring = false;
                this.checking = false;
            });
        } catch (error) {
            if (isAxiosError(error) && [401, 403].includes(error.response?.status ?? 0)) {
                if (initial && error.response?.status === 401 && await hasNoIdSession()) {
                    runInAction(() => {
                        this.showWelcome = true;
                        this.restoring = false;
                        this.checking = false;
                    });
                    return;
                }
                window.location.replace(idStart);
                return;
            }
            runInAction(() => {
                this.restoring = false;
                this.checking = false;
                this.profile = undefined;
            });
        }
    }

    async logout() {
        if (this.signingOut) return;
        this.signingOut = true;
        this.logoutFailed = false;
        try {
            await ApiService.logout();
            runInAction(() => { this.profile = undefined; });
            window.location.replace(signedOut);
        } catch {
            runInAction(() => {
                this.signingOut = false;
                this.logoutFailed = true;
            });
        }
    }
}
