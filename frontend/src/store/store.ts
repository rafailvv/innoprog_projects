import { isAxiosError } from 'axios';
import { makeAutoObservable, runInAction } from 'mobx';
import { idStart, signedOut } from '../http';
import { UserItem } from '../models/types';
import ApiService from '../services/ApiService';

export default class Store {
    profile?: UserItem;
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

    async checkAuth() {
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
                this.restoring = false;
                this.checking = false;
            });
        } catch (error) {
            if (isAxiosError(error) && [401, 403].includes(error.response?.status ?? 0)) {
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
