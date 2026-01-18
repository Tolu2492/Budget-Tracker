import React, {useEffect, useMemo, useRef, useState} from 'react';
import {api} from '../lib/api.js';
//Dashboard page showing budget usage category spending and monthly totals
function Stat({label, value}) {
  return (
    <div className="card">
      <div style={{fontSize: 12}} className="muted">{label}</div>
      <div style={{fontSize: 22, fontWeight: 800}}>{value}</div>
    </div>
  );
}
//hook to load Plaid Link
function usePlaidLinkScript() {
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (window.Plaid) {
      setLoaded(true);
      return;
    }
    //check if script already present
    const existing = document.querySelector('script[data-plaid-link="true"]');
    if (existing) {
      existing.addEventListener('load', () => setLoaded(true));
      return;
    }
    //inject script
    const script = document.createElement('script');
    script.src = 'https://cdn.plaid.com/link/v2/stable/link-initialize.js';
    script.async = true;
    script.dataset.plaidLink = 'true';
    script.onload = () => setLoaded(true);
    script.onerror = () => setLoaded(false);
    document.body.appendChild(script);
  }, []);

  return loaded;
}
//Dashboard page
export default function DashboardPage() {
  //state variables
  const [month, setMonth] = useState('2026-01');
  const [usage, setUsage] = useState([]);
  const [cats, setCats] = useState([]);
  const [totals, setTotals] = useState([]);
  const [plaid, setPlaid] = useState(null);
  //Plaid link token and busy state
  const [linkToken, setLinkToken] = useState(null);
  const [plaidBusy, setPlaidBusy] = useState(false);
  //loading and error state
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(null);
  //load Plaid Link script
  const plaidScriptLoaded = usePlaidLinkScript();
  const plaidHandlerRef = useRef(null);
  //load dashboard data
  async function load() {
    setLoading(true);
    setErr(null);
    try {
      //fetch all data in parallel
      const [u, c, t, p] = await Promise.all([
        api.budgetUsage(month).catch(() => []),
        api.categorySpending(month).catch(() => []),
        api.monthlyTotals().catch(() => []),
        api.plaidStatus().catch(() => null),
      ]);
      //set state
      setUsage(u);
      setCats(c);
      setTotals(t);
      setPlaid(p);
      //if plaid enabled, fetch link token
      if (p?.enabled) {
        try {
          const lt = await api.plaidLinkToken();
          setLinkToken(lt.link_token);
        } 
        catch {
          setLinkToken(null);
        }
      } 
      else {
        setLinkToken(null);
      }
    } 
    catch (e) {
      setErr(e.message);
    } 
    finally {
      setLoading(false);
    }
  }
  //load data when month change
  useEffect(() => {load();}, [month]);
  //init plaid link handler when script and link token are ready
  useEffect(() => {
    if (!plaidScriptLoaded || !linkToken || !window.Plaid) return;
    plaidHandlerRef.current = window.Plaid.create({
      token: linkToken,
      onSuccess: async (public_token, metadata) => {
        //exchange public_token for access_token and sync transactions
        try {
          setPlaidBusy(true);
          const inst = metadata?.institution?.name || null;
          await api.plaidExchange(public_token, inst);
          await api.plaidSync();
          await load();
        } 
        catch (e) {
          setErr(e.message);
        } 
        finally {
          setPlaidBusy(false);
        }
      },
      onExit: (e) => {
        if (e) setErr(e.display_message || e.error_message || 'Plaid Link exited with an error');
      },
    });
  }, [plaidScriptLoaded, linkToken]);

  async function syncPlaid() {
    //sync transactions from Plaid
    try {
      setPlaidBusy(true);
      await api.plaidSync();
      await load();
    } 
    catch (e) {
      setErr(e.message);
    } 
    finally {
      setPlaidBusy(false);
    }
  }
  //calculate total budgeted and spent amounts
  const totalBudget = useMemo(() => usage.reduce((s, x) => s + x.budget, 0), [usage]);
  const totalSpent = useMemo(() => usage.reduce((s, x) => s + x.spent, 0), [usage]);
  const canOpenLink = Boolean(plaidScriptLoaded && linkToken && plaidHandlerRef.current && !plaidBusy);

  // Plaid labels
  let plaidEnabledLabel = '';
  let plaidLinkedLabel = '';
  if (plaid) {
    if (plaid.enabled) {
      plaidEnabledLabel = 'enabled';
    } 
    else {
      plaidEnabledLabel = 'disabled';
    }

    if (plaid.linked) {
      plaidLinkedLabel = 'yes';
    } 
    else {
      plaidLinkedLabel = 'no';
    }
  }

  // Plaid action buttons / note
  let plaidActionEl = null;
  let plaidNoteEl = null;

  if (plaid && plaid.enabled) {
    plaidNoteEl = (
      <small className="muted">Sandbox: pick a test bank.</small>
    );

    if (!plaid.linked) {
      let linkButtonText = 'Link bank (Sandbox)';

      if (plaidBusy) {
        linkButtonText = 'Linking…';
      } 
      else if (!plaidScriptLoaded) {
        linkButtonText = 'Loading Plaid…';
      }

      plaidActionEl = (
        <button
          className="primary"
          disabled={!canOpenLink}
          onClick={() => {
            if (plaidHandlerRef.current && plaidHandlerRef.current.open) {
              plaidHandlerRef.current.open();
            }
          }}
        >
          {linkButtonText}
        </button>
      );
    } 
    else {
      let syncButtonText = 'Sync transactions';
      if (plaidBusy) {
        syncButtonText = 'Syncing…';
      }

      plaidActionEl = (
        <button className="primary" disabled={plaidBusy} onClick={syncPlaid}>
          {syncButtonText}
        </button>
      );
    }
  }

  // Error element
  let errorEl = null;
  if (err) {
    errorEl = (
      <div className="card" style={{borderColor: '#5c2c33', background: '#2a1416' }}>
        {err}
      </div>
    );
  }

  // Main content
  let mainEl = null;

  if (loading) {
    mainEl = <div className="card">Loading…</div>;
  } 
  else {
    let budgetUsageEl = null;
    if (usage.length === 0) {
      budgetUsageEl = (
        <small className="muted">No budgets found for this month. Create some on the Budgets page.</small>
      );
    } 
    else {
      budgetUsageEl = usage.map((u) => (
        <div key={u.budget_id} style={{display: 'grid', gap: 6}}>
          <div style={{display: 'flex', justifyContent: 'space-between', gap: 10}}>
            <div><span className="pill">{u.category}</span></div>
            <div style={{fontWeight: 700}}>${u.spent.toFixed(2)} / ${u.budget.toFixed(2)}</div>
          </div>
          <div className="progress">
            <div style={{width: `${Math.round(u.usagePct * 100)}%`}} />
          </div>
          <small className="muted">Remaining: ${u.remaining.toFixed(2)}</small>
        </div>
      ));
    }

    let categorySpendingEl = null;
    if (cats.length === 0) {
      categorySpendingEl = <small className="muted">No transactions for this month yet.</small>;
    } 
    else {
      categorySpendingEl = (
        <table className="table">
          <thead>
            <tr><th>Category</th><th>Total</th></tr>
          </thead>
          <tbody>
            {cats.map((c) => (
              <tr key={c.category}>
                <td>{c.category}</td>
                <td>${Number(c.total).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      );
    }

    let monthlyTotalsEl = null;
    if (totals.length === 0) {
      monthlyTotalsEl = <small className="muted">No transactions yet.</small>;
    } 
    else {
      monthlyTotalsEl = (
        <table className="table">
          <thead>
            <tr><th>Month</th><th>Total</th></tr>
          </thead>
          <tbody>
            {totals.map((t) => (
              <tr key={t.month}>
                <td>{t.month}</td>
                <td>${Number(t.total).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      );
    }

    mainEl = (
      <>
        <div className="row">
          <Stat label="Budgeted" value={`$${totalBudget.toFixed(2)}`} />
          <Stat label="Spent" value={`$${totalSpent.toFixed(2)}`} />
          <Stat label="Remaining" value={`$${(totalBudget - totalSpent).toFixed(2)}`} />
        </div>

        <div className="grid2">
          <div className="card">
            <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'baseline'}}>
              <div style={{fontWeight: 800}}>Budget usage ({month})</div>
              <small className="muted">{usage.length} budgets</small>
            </div>
            <div style={{marginTop: 10, display: 'grid', gap: 10}}>
              {budgetUsageEl}
            </div>
          </div>

          <div className="card">
            <div style={{fontWeight: 800}}>Category spending ({month})</div>
            <div style={{marginTop: 10}}>
              {categorySpendingEl}
            </div>
          </div>
        </div>

        <div className="card">
          <div style={{fontWeight: 800}}>Monthly totals (last 6 months)</div>
          <div style={{marginTop: 10}}>
            {monthlyTotalsEl}
          </div>
        </div>
      </>
    );
  }
  
  return (
  <div style={{display: 'grid', gap: 12}}>
    <div className="card">
      <div style={{display: 'flex', gap: 10, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap'}}>
        <div>
          <div style={{fontSize: 18, fontWeight: 800}}>Dashboard</div>
          <small className="muted">Overview of your budgets and spending</small>
        </div>
        <div style={{display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap'}}>
          <input
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            placeholder="YYYY-MM"
            style={{width: 120}}
          />
          <button className="primary" onClick={load}>Refresh</button>
        </div>
      </div>

      {plaid && (
        <div style={{marginTop: 10, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center'}}>
          <span className="pill">Plaid: {plaidEnabledLabel}</span>
          <span className="pill">Linked: {plaidLinkedLabel}</span>
          {plaidActionEl}
          {plaidNoteEl}
        </div>
      )}
    </div>

    {errorEl}
    {mainEl}
  </div>
);
}