import React, {useEffect, useState} from 'react';
import {api} from '../lib/api.js';

// Load the Plaid Link script if it has not already been added to the page.
function ensurePlaidScript() {
  // Reuse Plaid when the script is already loaded.
  if (window.Plaid) {
    return Promise.resolve();
  }

  return new Promise(function (resolve, reject) {
    const existing = document.querySelector('script[data-plaid-link="true"]');

    if (existing) {
      existing.addEventListener('load', resolve, {once: true});
      existing.addEventListener('error', reject, {once: true});
      return;
    }

    // Create and append the Plaid Link script.
    const script = document.createElement('script');
    script.src = 'https://cdn.plaid.com/link/v2/stable/link-initialize.js';
    script.async = true;
    script.dataset.plaidLink = 'true';
    script.onload = resolve;
    script.onerror = reject;
    document.body.appendChild(script);
  });
}

// Display the current bank connection status and open Plaid Link when clicked.
export default function SidebarBankConnection({icon}) {
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  // Refresh the current Plaid connection status from the backend.
  async function refreshStatus() {
    try {
      const next = await api.plaidStatus();
      setStatus(next);
      return next;
    } catch {
      setStatus(null);
      return null;
    }
  }

  // Load the initial status and listen for updates from other Plaid actions.
  useEffect(function () {
    refreshStatus();

    // Refresh the status when another part of the app updates Plaid.
    function onPlaidUpdated() {
      refreshStatus();
    }

    window.addEventListener('plaid:updated', onPlaidUpdated);

    // Remove the event listener when the component is unmounted.
    return function () {
      window.removeEventListener('plaid:updated', onPlaidUpdated);
    };
  }, []);

  // Open Plaid Link and connect a Sandbox bank account.
  async function openSandboxConnection() {
    if (busy) {
      return;
    }
    setMessage(null);

    try {
      setBusy(true);

      let current = status;

      // Refresh the status when it has not been loaded yet.
      if (!current) {
        current = await refreshStatus();
      }

      // Stop when Plaid linking has been disabled.
      if (!current || !current.enabled) {
        setMessage('Bank linking is disabled');
        setBusy(false);
        return;
      }

      // Stop when Plaid credentials have not been configured.
      if (!current.configured) {
        setMessage('Bank connection unavailable');
        setBusy(false);
        return;
      }
      // Load Plaid Link and request a link token from the backend.
      await ensurePlaidScript();
      const tokenResponse = await api.plaidLinkToken();

      const handler = window.Plaid.create({
        token: tokenResponse.link_token,

        // Exchange the public token and sync transactions after a successful connection.
        onSuccess: async function (publicToken, metadata) {
          try {
            let institution = null;

            if (metadata && metadata.institution) {
              institution = metadata.institution.name;
            }
            await api.plaidExchange(publicToken, institution);
            await api.plaidSync();
            await refreshStatus();

            // Notify the rest of the application that the Plaid connection changed.
            window.dispatchEvent(new Event('plaid:updated'));
          } catch (e) {
            setMessage(e.message || 'Unable to finish bank connection');
          } finally {
            setBusy(false);
          }
        },

        onExit: function (e) {
          if (e) {
            setMessage(e.display_message || e.error_message || 'Bank connection closed');
          }

          setBusy(false);
        },
      });

      // Open the Plaid Link interface.
      handler.open();
    } catch (e) {
      setMessage(e.message || 'Unable to open bank connection');
      setBusy(false);
    }
  }

  // Determine the connection status text shown in the sidebar.
  let copy = 'Sandbox mode';

  if (busy) {
    copy = 'Opening bank connection…';
  }
  else if (message) {
    copy = message;
  }
  else if (status && !status.enabled) {
    copy = 'Unavailable';
  }
  else if (status && status.enabled && !status.configured) {
    copy = 'Unavailable';
  }
  else if (status && status.linked) {
    copy = 'Sandbox mode · Connected';
  }

  // Disable the button when Plaid has been explicitly disabled.
  const disabled = Boolean(status && !status.enabled);

  let buttonTitle = 'Open bank connections';

  if (disabled) {
    buttonTitle = 'Bank linking is unavailable';
  }

  return (
    <button
      type="button"
      className="sandbox-card sandbox-card-button"
      onClick={openSandboxConnection}
      disabled={disabled || busy}
      title={buttonTitle}
      aria-label="Bank connections"
    >
      <div className="sandbox-icon">{icon}</div>

      <div>
        <div className="sandbox-title">Bank connections</div>
        <div className="sandbox-copy">{copy}</div>
      </div>

      <svg
        className="sandbox-chevron"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        aria-hidden="true"
      >
        <path d="m9 18 6-6-6-6" />
      </svg>
    </button>
  );
}