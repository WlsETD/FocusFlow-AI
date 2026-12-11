window.focusFlowAuth = {
  async request(path, options) {
    const response = await fetch('/api/v1/auth/' + path, options);
    if (response.status === 204) return;
    const payload = await response.json();
    if (!response.ok) {
      const error = new Error(payload.message || '帳號服務暫時無法使用。');
      error.status = response.status;
      throw error;
    }
    return payload.data;
  },

  signIn(email, password) {
    return this.request('login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
  },

  lineStatus() {
    return this.request('line/status');
  },

  currentUser() {
    return this.request('me');
  },

  async signOut() {
    await this.request('logout', { method: 'POST' });
    window.location.assign('/Homepage/index.html');
  },
};
