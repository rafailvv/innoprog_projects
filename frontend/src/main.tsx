import { createContext } from 'react'
import ReactDOM from 'react-dom/client'
import './index.css'
import Store from './store/store.ts';
import api, { idFailed, signedOut } from './http';
import React from 'react';
import App from './App.tsx';

interface State {
  store: Store
}

const store = new Store();
if (!idFailed && location.pathname !== signedOut) {
  void store.checkAuth(true);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && store.isAuth) void store.refreshPortrait();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) window.location.reload();
  });
  // A denied write can be a permissions or CSRF error. Only a rejected
  // profile check may start sign-in. Never replay the original mutation.
  api.interceptors.response.use(undefined, error => {
    const path = error.config?.url;
    if (path !== '/profile/' && path !== '/logout/' && [401, 403].includes(error.response?.status)) {
      void store.checkAuth();
    }
    return Promise.reject(error);
  });
}
export const Context = createContext<State>({ store });


ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Context.Provider value={{ store }}>
      <App/>
    </Context.Provider>
  </React.StrictMode >,
)
