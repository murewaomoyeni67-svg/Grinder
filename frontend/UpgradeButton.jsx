// Minimal React component that calls /api/upgrade.
// In a real app, use your auth/session token rather than X-User-Email header.
// Usage: <UpgradeButton email="murewaomoyeni67@gmail.com" />

import React, { useState } from 'react';

export default function UpgradeButton({ email }) {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  async function handleUpgrade() {
    setLoading(true);
    setMessage('');
    try {
      const res = await fetch('/api/upgrade', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-email': email, // demo auth header
        },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage('Error: ' + (data.error || JSON.stringify(data)));
        setLoading(false);
        return;
      }

      if (data.mock || data.status === 'granted') {
        // Mock mode or lifetime-free
        setMessage('Premium granted! (mock or lifetime-free)');
        setLoading(false);
        return;
      }

      if (data.url) {
        // Redirect to Stripe Checkout (test mode if using test keys)
        window.location.href = data.url;
        return;
      }

      setMessage('Unexpected response: ' + JSON.stringify(data));
    } catch (err) {
      setMessage('Request failed: ' + err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <button onClick={handleUpgrade} disabled={loading}>
        {loading ? 'Processing...' : 'Upgrade to Premium'}
      </button>
      {message && <div style={{ marginTop: 8 }}>{message}</div>}
    </div>
  );
}
