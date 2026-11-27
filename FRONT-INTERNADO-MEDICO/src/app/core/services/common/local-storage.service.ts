import { Injectable } from '@angular/core';

import { SecurityService } from './security.service';

export enum LocalStorageKey {
  USER_SESSION = 'ZAC7D3F978460941EB1D4345189C4433244092221BDE3BC822D233E27FA1BDF4',
  TOKEN = 'M1ACE113DD95765AE3A91EBC07202F1906A7379B7DF7FBDDD31CDEN6BF3121AD',
  SPEECH = 'HW3RH3JVQCNRMENP6QTP9Z4HMXE4U1AVZH3OTTL15CEPN7T3F8ANDUGEY0JWGEEO'
}

@Injectable({
  providedIn: 'root',
})
export class LocalStorageService {
  constructor(private _securityService: SecurityService) {}

  setItem<T>(key: LocalStorageKey, data: T) {
    let isSucess = false;
    try {
      localStorage.setItem(key, JSON.stringify(data));
      isSucess = true;
    } catch (error) {
      console.error('session-storage', error);
    }
    return isSucess;
  }

  getItem<T>(key: LocalStorageKey): T {
    let item!: T;
    try {
      item = JSON.parse(localStorage.getItem(key)!);
    } catch (error) {
      console.error('session-storage', error);
    }
    return item;
  }

  removeItem(key: LocalStorageKey) {
    localStorage.removeItem(key);
  }

  setEncrypted<T>(key: LocalStorageKey, data: T) {
    let isSucess = false;
    try {
      const decrypted = JSON.stringify(data);
      const encrypted = this._securityService.encrypt(decrypted);
      localStorage.setItem(key, encrypted);
      isSucess = true;
    } catch (error) {
      console.error('session-storage', error);
    }
    return isSucess;
  }

  getDecrypted<T>(key: LocalStorageKey): T {
    let item!: T;
    try {
      const encrypted = localStorage.getItem(key);
      if (encrypted) {
        const decrypted = this._securityService.decrypt(encrypted);
        item = JSON.parse(decrypted);
      }
    } catch (error) {
      console.error('session-storage', error);
    }
    return item;
  }
}
